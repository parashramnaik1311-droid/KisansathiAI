import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { isValidCoords, normalizeIndianPhone } from "@/lib/geo";
import { sanitizeBuyerOrder } from "@/lib/marketTypes";
import {
  handleUnfulfilledMarketOrder,
  notifyDispatchedSellers,
  sweepMarketOrderTimeouts,
} from "@/lib/marketServer";
import {
  creditBuyerWalletRefund,
  debitBuyerWalletForOrder,
  getBuyerWalletState,
} from "@/lib/walletStore";
import { getRazorpayConfig, verifyRazorpaySignature } from "@/lib/razorpay";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "market-orders-get", max: 90 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Market orders");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    // Advance any expired 60s sequential dispatch windows before returning orders
    await sweepMarketOrderTimeouts(supabase);

    const { data: orders, error } = await supabase
      .from("buyer_market_orders_view")
      .select("*")
      .eq("buyer_id", user.id)
      .order("created_at", { ascending: false })
      .limit(30);

    if (error) {
      return NextResponse.json({ error: error.message, code: "DB_ERROR" }, { status: 500 });
    }

    const orderIds = (orders || []).map((o) => o.id);
    let itemsByOrder = new Map();
    if (orderIds.length > 0) {
      const { data: itemRows } = await supabase
        .from("market_order_items")
        .select("id, order_id, master_product_id, product_name, unit, image_url, quantity, unit_price, line_total")
        .in("order_id", orderIds);

      for (const row of itemRows || []) {
        const list = itemsByOrder.get(row.order_id) || [];
        list.push(row);
        itemsByOrder.set(row.order_id, list);
      }
    }

    // Strict allowlist sanitizer guarantees ZERO seller identity columns
    const safeOrders = (orders || []).map((o) =>
      sanitizeBuyerOrder(o, itemsByOrder.get(o.id) || [])
    );

    const res = NextResponse.json({ orders: safeOrders });
    res.headers.set("Cache-Control", "no-store, max-age=0");
    return res;
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "market-orders-post", max: 20 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Market orders");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const deliveryLat = Number(body?.delivery_lat);
    const deliveryLng = Number(body?.delivery_lng);
    const deliveryAddress = String(body?.delivery_address || "").trim();
    const buyerName = String(body?.buyer_name || "").trim() || "Kisan Buyer";
    const buyerPhone = normalizeIndianPhone(body?.buyer_phone || "");
    const rawItems = Array.isArray(body?.items) ? body.items : [];
    const paymentMethod = ["cod", "wallet", "razorpay", "upi_qr"].includes(body?.payment_method)
      ? body.payment_method
      : "cod";

    if (!isValidCoords(deliveryLat, deliveryLng) || !deliveryAddress) {
      return NextResponse.json(
        { error: "Valid delivery GPS location and address are required.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    if (rawItems.length === 0) {
      return NextResponse.json(
        { error: "At least one cart item is required.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const items = rawItems
      .map((it) => ({
        master_product_id: String(it?.master_product_id || "").trim(),
        quantity: Math.max(1, Math.floor(Number(it?.quantity || 1))),
      }))
      .filter((it) => it.master_product_id);

    if (items.length === 0) {
      return NextResponse.json({ error: "Invalid cart items.", code: "VALIDATION_ERROR" }, { status: 400 });
    }

    let paymentReference = null;
    if (paymentMethod === "razorpay") {
      const rzpCfg = getRazorpayConfig();
      if (!rzpCfg.configured) {
        return NextResponse.json(
          { error: "Razorpay keys are not configured.", code: "RAZORPAY_NOT_CONFIGURED" },
          { status: 503 }
        );
      }
      const okSig = verifyRazorpaySignature({
        orderId: String(body?.razorpay_order_id || ""),
        paymentId: String(body?.razorpay_payment_id || ""),
        signature: String(body?.razorpay_signature || ""),
      });
      if (!okSig) {
        return NextResponse.json(
          { error: "Invalid Razorpay payment signature.", code: "RAZORPAY_SIGNATURE_INVALID" },
          { status: 400 }
        );
      }
      paymentReference = String(body?.razorpay_payment_id || "");
    }

    // Pre-check wallet balance against server-computed prices before placing order
    if (paymentMethod === "wallet") {
      const { data: previewRows } = await supabase.rpc("get_market_products", {
        buyer_lat: deliveryLat,
        buyer_lng: deliveryLng,
        p_category_id: null,
        p_search: null,
        p_page: 1,
        p_page_size: 100,
      });
      const priceMap = new Map(
        (previewRows || []).map((r) => [String(r.master_product_id), Number(r.price || 0)])
      );
      const estimatedTotal = items.reduce(
        (sum, it) => sum + (priceMap.get(it.master_product_id) || 0) * it.quantity,
        0
      );
      const walletState = await getBuyerWalletState(supabase, user.id);
      if (walletState.balance < estimatedTotal) {
        return NextResponse.json(
          {
            error: `Wallet balance (₹${walletState.balance}) is less than order total (₹${estimatedTotal}).`,
            code: "INSUFFICIENT_WALLET",
          },
          { status: 400 }
        );
      }
      paymentReference = `WALLET-${Date.now().toString(36).toUpperCase()}`;
    }

    // Place order via server-authoritative RPC (computes price & radius on DB)
    const { data: rpcRes, error: rpcErr } = await supabase.rpc("place_market_order", {
      p_buyer_id: user.id,
      p_buyer_name: buyerName,
      p_buyer_phone: buyerPhone,
      p_delivery_lat: deliveryLat,
      p_delivery_lng: deliveryLng,
      p_delivery_address: deliveryAddress,
      p_items: items,
      p_payment_method: paymentMethod,
      p_payment_reference: paymentReference,
    });

    if (rpcErr || !rpcRes?.ok) {
      const msg = rpcErr?.message || rpcRes?.error || "Could not place order";
      const isUnavailable =
        /ITEM_OUT_OF_STOCK_OR_OUT_OF_RADIUS|SERVICE_NOT_AVAILABLE_OR_OUT_OF_STOCK/i.test(
          msg
        );
      return NextResponse.json(
        {
          error: isUnavailable
            ? "Service is currently not available for your delivery location (sellers within 1 km of buyer or same-account sellers cannot receive orders)."
            : msg,
          code: isUnavailable ? "SERVICE_UNAVAILABLE_FOR_LOCATION" : "ORDER_FAILED",
        },
        { status: isUnavailable ? 409 : 400 }
      );
    }

    const orderId = String(rpcRes.order_id);
    const total = Number(rpcRes.total || 0);
    const orderCode = String(rpcRes.order_code || "");

    if (paymentMethod === "wallet" && total > 0) {
      await debitBuyerWalletForOrder(supabase, {
        userId: user.id,
        orderId,
        amount: total,
        note: `Paid for Market order #${orderCode}`,
      });
    }

    const routingStatus = rpcRes?.routing?.status;
    if (routingStatus === "routing") {
      await notifyDispatchedSellers(supabase, orderId);
    } else if (routingStatus === "unfulfilled") {
      await handleUnfulfilledMarketOrder(supabase, orderId);
    }

    const [{ data: orderRow }, { data: itemRows }] = await Promise.all([
      supabase.from("buyer_market_orders_view").select("*").eq("id", orderId).single(),
      supabase
        .from("market_order_items")
        .select("id, master_product_id, product_name, unit, image_url, quantity, unit_price, line_total")
        .eq("order_id", orderId),
    ]);

    return NextResponse.json(
      {
        ok: true,
        order: sanitizeBuyerOrder(orderRow || {}, itemRows || []),
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 400 });
  }
}

export async function PATCH(request) {
  const limit = checkRateLimit(request, { keyPrefix: "market-orders-patch", max: 20 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Market orders");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const orderId = String(body?.orderId || "").trim();
    const action = String(body?.action || "cancel").trim();
    const reason = String(body?.reason || "Cancelled by buyer").trim();

    if (!orderId || action !== "cancel") {
      return NextResponse.json({ error: "orderId and action='cancel' required" }, { status: 400 });
    }

    const { data: order } = await supabase
      .from("market_orders")
      .select("id, order_code, buyer_id, status, total, payment_method, payment_status")
      .eq("id", orderId)
      .maybeSingle();

    if (!order || order.buyer_id !== user.id) {
      return NextResponse.json({ error: "Order not found", code: "NOT_FOUND" }, { status: 404 });
    }

    if (!["placed", "routing", "accepted"].includes(order.status)) {
      return NextResponse.json(
        { error: "Order cannot be cancelled after packing/dispatch.", code: "INVALID_STATE" },
        { status: 409 }
      );
    }

    const nextPaymentStatus =
      order.payment_status === "paid" ? "refunded" : order.payment_status;

    const { error: updErr } = await supabase
      .from("market_orders")
      .update({
        status: "cancelled",
        cancel_reason: reason,
        payment_status: nextPaymentStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", orderId);

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    await supabase
      .from("order_dispatch_attempts")
      .update({ response: "timeout", responded_at: new Date().toISOString() })
      .eq("order_id", orderId)
      .eq("response", "pending");

    if (order.payment_status === "paid" && Number(order.total || 0) > 0) {
      await creditBuyerWalletRefund(supabase, {
        userId: user.id,
        orderId: order.id,
        amount: Number(order.total),
        note: `Refund for cancelled Market order #${order.order_code}`,
      });
    }

    return NextResponse.json({ ok: true, status: "cancelled" });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 400 });
  }
}
