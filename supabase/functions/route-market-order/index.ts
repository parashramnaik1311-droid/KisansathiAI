// Supabase Edge Function: route-market-order
// Hyperlocal anonymous-seller order router & timeout escalator.
// Supports:
// - action: "route" -> dispatches order to nearest eligible seller(s) within radius
// - action: "respond" -> atomic accept/reject/timeout via respond_market_dispatch RPC
// - action: "sweep_timeouts" -> expires timed-out dispatch windows (for pg_cron / scheduler)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonRes(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

async function notifyPendingSellers(
  supabase: ReturnType<typeof createClient>,
  orderId: string
) {
  const { data: order } = await supabase
    .from("market_orders")
    .select("id, order_code, total, delivery_address")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return;

  const { data: attempts } = await supabase
    .from("order_dispatch_attempts")
    .select("business_id, distance_m, expires_at")
    .eq("order_id", orderId)
    .eq("response", "pending");

  if (!attempts || attempts.length === 0) return;

  const bizIds = attempts.map((a) => a.business_id);
  const { data: businesses } = await supabase
    .from("businesses")
    .select("id, owner_id")
    .in("id", bizIds);

  const ownerMap = new Map((businesses || []).map((b) => [b.id, b.owner_id]));

  const areaShort = String(order.delivery_address || "").split(",")[0] || "Nearby";
  const rows = attempts
    .map((att) => {
      const ownerId = ownerMap.get(att.business_id);
      if (!ownerId) return null;
      return {
        target_role: "seller",
        target_user_id: ownerId,
        badge: "URGENT",
        title: `New Market Order #${order.order_code}`,
        body: `₹${order.total} • ${Math.round(att.distance_m)}m away (${areaShort}). Accept within 60s.`,
        href: "/seller/market",
        cta_label: "View Order",
      };
    })
    .filter(Boolean);

  if (rows.length > 0) {
    try {
      await supabase.from("app_notifications").insert(rows);
    } catch {
      // Non-fatal if app_notifications schema differs
    }
  }
}

async function handleUnfulfilledOrder(
  supabase: ReturnType<typeof createClient>,
  orderId: string
) {
  const { data: order } = await supabase
    .from("market_orders")
    .select("id, order_code, buyer_id, total, payment_method, payment_status")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return;

  if (order.payment_method === "wallet" || order.payment_status === "refunded") {
    try {
      const { data: existingRefund } = await supabase
        .from("buyer_wallet_transactions")
        .select("id")
        .eq("user_id", order.buyer_id)
        .eq("order_id", order.id)
        .eq("tx_type", "refund_credit")
        .maybeSingle();

      if (!existingRefund && Number(order.total) > 0) {
        await supabase.from("buyer_wallet_transactions").insert({
          user_id: order.buyer_id,
          order_id: order.id,
          tx_type: "refund_credit",
          amount: Number(order.total),
          note: `Auto-refund for unfulfilled Market order #${order.order_code}`,
        });
      }
    } catch {
      // Non-fatal if wallet table not present
    }
  }

  try {
    await supabase.from("app_notifications").insert({
      target_role: "buyer",
      target_user_id: order.buyer_id,
      badge: "ORDER_UPDATE",
      title: `Order #${order.order_code} Unfulfilled`,
      body:
        order.payment_status === "refunded"
          ? `No nearby partner could accept right now. ₹${order.total} has been refunded.`
          : "No nearby partner could accept your order right now. Please try again shortly.",
      href: "/market",
      cta_label: "Back to Market",
    });
  } catch {
    // Non-fatal
  }
}

async function notifyBuyerAccepted(
  supabase: ReturnType<typeof createClient>,
  orderId: string
) {
  const { data: order } = await supabase
    .from("market_orders")
    .select("id, order_code, buyer_id, eta_minutes")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return;

  // STRICT ANONYMITY: Never include seller name, phone, address, or business_id
  try {
    await supabase.from("app_notifications").insert({
      target_role: "buyer",
      target_user_id: order.buyer_id,
      badge: "ORDER_ACCEPTED",
      title: `Order #${order.order_code} Accepted`,
      body: `Fulfilled by Kisan OS Partner. Estimated arrival in ${order.eta_minutes || 15} mins.`,
      href: "/orders",
      cta_label: "Track Order",
    });
  } catch {
    // Non-fatal
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    if (!supabaseUrl || !serviceRoleKey) {
      return jsonRes({ ok: false, error: "Supabase service credentials missing" }, 500);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "route").trim();

    if (action === "sweep_timeouts") {
      const { data, error } = await supabase.rpc("advance_market_order_timeouts");
      if (error) return jsonRes({ ok: false, error: error.message }, 500);

      const unfulfilledIds = Array.isArray(data?.unfulfilled_order_ids)
        ? data.unfulfilled_order_ids
        : [];
      for (const oid of unfulfilledIds) {
        await handleUnfulfilledOrder(supabase, String(oid));
      }
      return jsonRes({ ok: true, result: data });
    }

    if (action === "route") {
      const orderId = String(body?.orderId || "").trim();
      if (!orderId) return jsonRes({ ok: false, error: "orderId required" }, 400);

      const { data, error } = await supabase.rpc("route_market_order", {
        p_order_id: orderId,
      });
      if (error) return jsonRes({ ok: false, error: error.message }, 500);

      if (data?.status === "routing") {
        await notifyPendingSellers(supabase, orderId);
      } else if (data?.status === "unfulfilled") {
        await handleUnfulfilledOrder(supabase, orderId);
      }
      return jsonRes({ ok: true, result: data });
    }

    if (action === "respond") {
      const orderId = String(body?.orderId || "").trim();
      const businessId = String(body?.businessId || "").trim();
      const response = String(body?.response || "").trim();
      if (!orderId || !businessId || !["accepted", "rejected", "timeout"].includes(response)) {
        return jsonRes({ ok: false, error: "orderId, businessId, and valid response required" }, 400);
      }

      const { data, error } = await supabase.rpc("respond_market_dispatch", {
        p_order_id: orderId,
        p_business_id: businessId,
        p_response: response,
      });
      if (error) return jsonRes({ ok: false, error: error.message }, 500);

      if (data?.status === "accepted") {
        await notifyBuyerAccepted(supabase, orderId);
      } else if (data?.routing?.status === "routing") {
        await notifyPendingSellers(supabase, orderId);
      } else if (data?.routing?.status === "unfulfilled") {
        await handleUnfulfilledOrder(supabase, orderId);
      }
      return jsonRes({ ok: true, result: data });
    }

    return jsonRes({ ok: false, error: "Unsupported action" }, 400);
  } catch (err) {
    return jsonRes({ ok: false, error: String(err) }, 500);
  }
});
