import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  handleUnfulfilledMarketOrder,
  notifyBuyerMarketUpdate,
  notifyDispatchedSellers,
  sweepMarketOrderTimeouts,
} from "@/lib/marketServer";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "market-seller-orders-get", max: 90 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Seller market orders");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    // Opportunistically sweep expired 60s windows so escalations happen smoothly
    await sweepMarketOrderTimeouts(supabase);

    const { data: business } = await supabase
      .from("businesses")
      .select("id, is_online")
      .eq("owner_id", user.id)
      .maybeSingle();

    if (!business?.id) {
      return NextResponse.json({ business: null, incoming: [], active: [] });
    }

    const [{ data: attempts }, { data: activeOrders }] = await Promise.all([
      supabase
        .from("order_dispatch_attempts")
        .select(
          "id, order_id, distance_m, attempted_at, expires_at, response, market_orders(id, order_code, delivery_address, total, payment_method, status)"
        )
        .eq("business_id", business.id)
        .eq("response", "pending")
        .order("attempted_at", { ascending: false }),
      supabase
        .from("market_orders")
        .select(
          "id, order_code, status, buyer_name, buyer_phone, delivery_address, delivery_lat, delivery_lng, total, payment_method, payment_status, accepted_at, created_at"
        )
        .eq("accepted_business_id", business.id)
        .order("created_at", { ascending: false })
        .limit(40),
    ]);

    const allOrderIds = Array.from(
      new Set([
        ...(attempts || []).map((a) => a.order_id),
        ...(activeOrders || []).map((o) => o.id),
      ])
    );

    const itemsByOrder = new Map();
    if (allOrderIds.length > 0) {
      const { data: itemRows } = await supabase
        .from("market_order_items")
        .select("id, order_id, master_product_id, product_name, unit, image_url, quantity, unit_price, line_total")
        .in("order_id", allOrderIds);
      for (const row of itemRows || []) {
        const list = itemsByOrder.get(row.order_id) || [];
        list.push(row);
        itemsByOrder.set(row.order_id, list);
      }
    }

    const nowMs = Date.now();
    // Pre-accept: ONLY general area hint, NOT buyer name or phone!
    const incoming = (attempts || [])
      .filter(
        (a) =>
          a.market_orders &&
          ["placed", "routing"].includes(a.market_orders.status) &&
          new Date(a.expires_at).getTime() > nowMs
      )
      .map((a) => {
        const areaParts = String(a.market_orders.delivery_address || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const areaHint = areaParts.slice(-2).join(", ") || "Local delivery area";
        const remSec = Math.max(
          0,
          Math.ceil((new Date(a.expires_at).getTime() - nowMs) / 1000)
        );
        return {
          attempt_id: a.id,
          order_id: a.order_id,
          order_code: a.market_orders.order_code,
          distance_m: Math.round(Number(a.distance_m || 0)),
          attempted_at: a.attempted_at,
          expires_at: a.expires_at,
          remaining_seconds: remSec,
          total: Number(a.market_orders.total || 0),
          payment_method: a.market_orders.payment_method,
          delivery_area_hint: areaHint,
          items: (itemsByOrder.get(a.order_id) || []).map((it) => ({
            product_name: it.product_name,
            unit: it.unit,
            quantity: it.quantity,
            unit_price: it.unit_price,
          })),
        };
      });

    // Post-accept: full buyer delivery details revealed to the accepted seller
    const active = (activeOrders || []).map((o) => ({
      ...o,
      items: itemsByOrder.get(o.id) || [],
    }));

    const res = NextResponse.json({
      business,
      incoming,
      active,
    });
    res.headers.set("Cache-Control", "no-store, max-age=0");
    return res;
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "market-seller-orders-post", max: 40 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Seller market orders");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const { data: business } = await supabase
      .from("businesses")
      .select("id")
      .eq("owner_id", user.id)
      .maybeSingle();

    if (!business?.id) {
      return NextResponse.json({ error: "Seller business not found", code: "NOT_FOUND" }, { status: 404 });
    }

    const body = await request.json();
    const orderId = String(body?.orderId || "").trim();
    const response = String(body?.response || "").trim();
    if (!orderId || !["accepted", "rejected"].includes(response)) {
      return NextResponse.json(
        { error: "orderId and response ('accepted' | 'rejected') required", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const { data: rpcRes, error: rpcErr } = await supabase.rpc("respond_market_dispatch", {
      p_order_id: orderId,
      p_business_id: business.id,
      p_response: response,
    });

    if (rpcErr) {
      return NextResponse.json({ error: rpcErr.message }, { status: 500 });
    }

    if (!rpcRes?.ok) {
      return NextResponse.json(
        { error: rpcRes?.error || "Order already claimed or closed", result: rpcRes },
        { status: 409 }
      );
    }

    if (rpcRes.status === "accepted") {
      const { data: order } = await supabase
        .from("market_orders")
        .select("buyer_id, order_code, eta_minutes")
        .eq("id", orderId)
        .maybeSingle();
      if (order?.buyer_id) {
        await notifyBuyerMarketUpdate(supabase, {
          buyerId: order.buyer_id,
          orderCode: order.order_code,
          badge: "ORDER_ACCEPTED",
          title: `Order #${order.order_code} Accepted`,
          body: `Fulfilled by Kisan OS Partner. Arriving in ~${order.eta_minutes || 15} mins.`,
          href: "/market",
        });
      }
    } else if (rpcRes?.routing?.status === "routing") {
      await notifyDispatchedSellers(supabase, orderId);
    } else if (rpcRes?.routing?.status === "unfulfilled") {
      await handleUnfulfilledMarketOrder(supabase, orderId);
    }

    return NextResponse.json({ ok: true, result: rpcRes });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 400 });
  }
}

export async function PATCH(request) {
  const limit = checkRateLimit(request, { keyPrefix: "market-seller-orders-patch", max: 40 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Seller market orders");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const { data: business } = await supabase
      .from("businesses")
      .select("id")
      .eq("owner_id", user.id)
      .maybeSingle();
    if (!business?.id) {
      return NextResponse.json({ error: "Seller business not found" }, { status: 404 });
    }

    const body = await request.json();
    const orderId = String(body?.orderId || "").trim();
    const status = String(body?.status || "").trim();
    if (!orderId || !["packed", "out_for_delivery", "delivered"].includes(status)) {
      return NextResponse.json({ error: "Valid orderId and status required" }, { status: 400 });
    }

    const { data: order, error } = await supabase
      .from("market_orders")
      .update({
        status,
        updated_at: new Date().toISOString(),
        ...(status === "delivered" ? { payment_status: "paid" } : {}),
      })
      .eq("id", orderId)
      .eq("accepted_business_id", business.id)
      .select("id, order_code, buyer_id, status")
      .single();

    if (error || !order) {
      return NextResponse.json({ error: error?.message || "Order not found" }, { status: 404 });
    }

    const statusLabels = {
      packed: "packed and ready for dispatch",
      out_for_delivery: "out for delivery",
      delivered: "delivered",
    };

    await notifyBuyerMarketUpdate(supabase, {
      buyerId: order.buyer_id,
      orderCode: order.order_code,
      badge: "ORDER_UPDATE",
      title: `Order #${order.order_code} Update`,
      body: `Your order is ${statusLabels[status] || status}. Fulfilled by Kisan OS Partner.`,
      href: "/market",
    });

    return NextResponse.json({ ok: true, order });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 400 });
  }
}
