import type { SupabaseClient } from "@supabase/supabase-js";
import { creditBuyerWalletRefund } from "./walletStore";

/**
 * Opportunistically advances expired dispatch windows (sequential escalation
 * or marking unfulfilled) and processes refunds/notifications for any orders
 * that transitioned to unfulfilled.
 */
export async function sweepMarketOrderTimeouts(supabase: SupabaseClient) {
  try {
    const { data, error } = await supabase.rpc("advance_market_order_timeouts");
    if (error || !data) return null;

    const unfulfilledIds: string[] = Array.isArray(data.unfulfilled_order_ids)
      ? data.unfulfilled_order_ids.map(String)
      : [];

    for (const orderId of unfulfilledIds) {
      await handleUnfulfilledMarketOrder(supabase, orderId);
    }

    // Also notify any newly escalated pending sellers
    const { data: recentPending } = await supabase
      .from("order_dispatch_attempts")
      .select("order_id, business_id, distance_m")
      .eq("response", "pending")
      .gte("attempted_at", new Date(Date.now() - 12000).toISOString());

    if (Array.isArray(recentPending) && recentPending.length > 0) {
      const orderIds = Array.from(new Set(recentPending.map((r) => r.order_id)));
      for (const oid of orderIds) {
        await notifyDispatchedSellers(supabase, oid);
      }
    }

    return data;
  } catch {
    return null;
  }
}

export async function notifyDispatchedSellers(
  supabase: SupabaseClient,
  orderId: string
) {
  try {
    const [{ data: order }, { data: attempts }] = await Promise.all([
      supabase
        .from("market_orders")
        .select("id, order_code, total, delivery_address")
        .eq("id", orderId)
        .maybeSingle(),
      supabase
        .from("order_dispatch_attempts")
        .select("business_id, distance_m")
        .eq("order_id", orderId)
        .eq("response", "pending"),
    ]);

    if (!order || !Array.isArray(attempts) || attempts.length === 0) return;

    const bizIds = attempts.map((a) => a.business_id);
    const { data: businesses } = await supabase
      .from("businesses")
      .select("id, owner_id")
      .in("id", bizIds);

    const ownerMap = new Map((businesses || []).map((b) => [b.id, b.owner_id]));
    const areaShort =
      String(order.delivery_address || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)[0] || "Nearby area";

    const notifications = attempts.flatMap((att) => {
      const ownerId = ownerMap.get(att.business_id);
      if (!ownerId) return [];
      return [
        {
          target_role: "seller",
          target_user_id: String(ownerId),
          badge: "URGENT",
          title: `New Market Order #${order.order_code}`,
          body: `₹${order.total} • ${Math.round(Number(att.distance_m || 0))}m away (${areaShort}). Tap to accept.`,
          href: "/seller/market",
          cta_label: "Accept / Reject",
        },
      ];
    });

    if (notifications.length > 0) {
      await supabase.from("app_notifications").insert(notifications);
    }
  } catch {
    // Non-fatal
  }
}

export async function notifyBuyerMarketUpdate(
  supabase: SupabaseClient,
  params: {
    buyerId: string;
    orderCode: string;
    title: string;
    body: string;
    badge?: string;
    href?: string;
  }
) {
  try {
    await supabase.from("app_notifications").insert({
      target_role: "buyer",
      target_user_id: params.buyerId,
      badge: params.badge || "ORDER_UPDATE",
      title: params.title,
      body: params.body,
      href: params.href || "/market",
      cta_label: "View Order",
    });
  } catch {
    // Non-fatal
  }
}

export async function handleUnfulfilledMarketOrder(
  supabase: SupabaseClient,
  orderId: string
) {
  try {
    const { data: order } = await supabase
      .from("market_orders")
      .select("id, order_code, buyer_id, total, payment_method, payment_status")
      .eq("id", orderId)
      .maybeSingle();

    if (!order) return;

    const isPrepaid =
      order.payment_method === "wallet" ||
      order.payment_method === "razorpay" ||
      order.payment_method === "upi_qr" ||
      order.payment_status === "refunded" ||
      order.payment_status === "paid";

    let refunded = false;
    if (isPrepaid && Number(order.total || 0) > 0 && order.buyer_id) {
      const tx = await creditBuyerWalletRefund(supabase, {
        userId: order.buyer_id,
        orderId: order.id,
        amount: Number(order.total),
        note: `Auto-refund for unfulfilled Market order #${order.order_code}`,
      });
      refunded = Boolean(tx);
      if (order.payment_status !== "refunded") {
        await supabase
          .from("market_orders")
          .update({ payment_status: "refunded", updated_at: new Date().toISOString() })
          .eq("id", order.id);
      }
    }

    await notifyBuyerMarketUpdate(supabase, {
      buyerId: order.buyer_id,
      orderCode: order.order_code,
      badge: "ORDER_UNFULFILLED",
      title: `Order #${order.order_code} Unfulfilled`,
      body: refunded
        ? `No nearby partner could accept right now. ₹${order.total} has been refunded to your wallet.`
        : "No nearby partner could accept your order right now. Please try again.",
      href: "/market",
    });
  } catch {
    // Non-fatal
  }
}
