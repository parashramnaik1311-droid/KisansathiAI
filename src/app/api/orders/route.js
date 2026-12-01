import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { normalizeIndianPhone } from "@/lib/geo";
import { isBannedPesticide } from "@/lib/pesticideSafety";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

function generateFourDigitOtp() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function calcDistanceKm(lat1, lng1, lat2, lng2) {
  if (
    typeof lat1 !== "number" ||
    typeof lng1 !== "number" ||
    typeof lat2 !== "number" ||
    typeof lng2 !== "number" ||
    Number.isNaN(lat1) ||
    Number.isNaN(lng1) ||
    Number.isNaN(lat2) ||
    Number.isNaN(lng2)
  ) {
    return null;
  }
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function computeDeliveryFee(distanceKm, deliveryMode) {
  if (deliveryMode !== "delivery") return 0;
  const km = typeof distanceKm === "number" && Number.isFinite(distanceKm) && distanceKm > 0 ? distanceKm : 1;
  if (km <= 1) return 20;
  return Math.max(20, Math.round(km * 20));
}

function computeCommissionSplit(deliveryFee) {
  const fee = Math.max(0, Number(deliveryFee || 0));
  const companyFee = Math.round(fee * 0.25);
  const partnerEarning = Math.max(0, fee - companyFee);
  return { companyFee, partnerEarning };
}

const memCancelMap = new Map();

async function attachDeliveryPartners(supabase, rows) {
  const list = Array.isArray(rows) ? rows : [];
  const partnerIds = Array.from(
    new Set(list.map((r) => r.delivery_partner_id).filter(Boolean))
  );
  let partnerMap = new Map();
  if (partnerIds.length > 0) {
    try {
      const { data: partners } = await supabase
        .from("delivery_partners")
        .select("id, full_name, phone, vehicle_type, vehicle_number, lat, lng, is_online")
        .in("id", partnerIds);
      partnerMap = new Map((partners || []).map((p) => [p.id, p]));
    } catch {}
  }

  // Fallback tracking cancel note lookup for cancelled orders if 008 columns aren't applied yet
  const cancelledIds = list
    .filter((r) => (r.status === "cancelled" || r.status === "rejected") && !r.cancel_reason)
    .map((r) => r.id);
  const trackingCancelMap = new Map();
  if (cancelledIds.length > 0) {
    try {
      const { data: events } = await supabase
        .from("order_tracking_events")
        .select("order_id, status, note")
        .in("order_id", cancelledIds)
        .in("status", ["cancelled", "rejected"])
        .order("created_at", { ascending: false });
      for (const ev of events || []) {
        if (!trackingCancelMap.has(ev.order_id)) {
          trackingCancelMap.set(ev.order_id, ev.note);
        }
      }
    } catch {}
  }

  return list.map((r) => {
    const fee = Number(r.delivery_fee ?? (r.delivery_mode === "delivery" ? 20 : 0));
    const { companyFee, partnerEarning } = computeCommissionSplit(fee);
    const memCancel = memCancelMap.get(r.id);
    return {
      ...r,
      delivery_fee: fee,
      company_fee: typeof r.company_fee === "number" ? r.company_fee : companyFee,
      partner_earning: typeof r.partner_earning === "number" ? r.partner_earning : partnerEarning,
      cancel_reason: r.cancel_reason || memCancel?.reason || trackingCancelMap.get(r.id) || null,
      cancelled_by: r.cancelled_by || memCancel?.by || null,
      delivery_partner: r.delivery_partner_id ? partnerMap.get(r.delivery_partner_id) || null : null,
    };
  });
}

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "orders-get", max: 120 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Orders");

  const { user } = await getAuthUserFromRequest(request);
  const { searchParams } = new URL(request.url);
  const shopId = (searchParams.get("shopId") || "").trim();
  const orderCode = (searchParams.get("orderCode") || "").trim();
  const scope = (searchParams.get("scope") || "").trim();

  let query = supabase
    .from("orders")
    .select("*, agro_shops(id, shop_name, owner_user_id, phone, village)")
    .not("order_code", "like", "ENQ-%")
    .order("created_at", { ascending: false })
    .limit(50);

  if (scope === "seller") {
    if (!user) {
      return NextResponse.json(
        { error: "Sign in required for Seller Hub orders.", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }
    const { data: ownedShops, error: shopErr } = await supabase
      .from("agro_shops")
      .select("id")
      .eq("owner_user_id", user.id);
    if (shopErr) {
      return NextResponse.json(
        { error: "Failed to load seller shops", code: "DB_ERROR", details: shopErr.message },
        { status: 500 }
      );
    }
    const shopIds = (ownedShops || []).map((s) => s.id);
    if (shopIds.length === 0) {
      return NextResponse.json({
        source: "Supabase Seller Orders",
        updated_at: new Date().toISOString(),
        orders: [],
      });
    }
    query = query.in("shop_id", shopIds);
  } else if (user) {
    if (shopId) {
      const { data: ownedShop } = await supabase
        .from("agro_shops")
        .select("id, owner_user_id")
        .eq("id", shopId)
        .single();
      if (!ownedShop || ownedShop.owner_user_id !== user.id) {
        return NextResponse.json(
          { error: "Forbidden for this shop", code: "FORBIDDEN" },
          { status: 403 }
        );
      }
      query = query.eq("shop_id", shopId);
    } else {
      query = query.eq("farmer_user_id", user.id);
    }
  } else if (orderCode) {
    query = query.eq("order_code", orderCode);
  } else if (shopId) {
    // Allow shop-scoped read only if shop has no bound auth owner yet
    const { data: shop } = await supabase
      .from("agro_shops")
      .select("id, owner_user_id")
      .eq("id", shopId)
      .single();
    if (!shop || shop.owner_user_id) {
      return NextResponse.json(
        { error: "Sign in required to view shop orders.", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }
    query = query.eq("shop_id", shopId);
  } else {
    return NextResponse.json(
      { error: "Sign in or provide orderCode to view orders.", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json(
      { error: "Failed to load orders", code: "DB_ERROR", details: error.message },
      { status: 500 }
    );
  }

  const enrichedOrders = await attachDeliveryPartners(supabase, data || []);

  const res = NextResponse.json({
    source: "Supabase Orders",
    updated_at: new Date().toISOString(),
    orders: enrichedOrders,
  });
  res.headers.set("Cache-Control", "no-store, max-age=0");
  return res;
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "orders-post", max: 15 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Medicine orders");

  const { user } = await getAuthUserFromRequest(request);

  try {
    const body = await request.json();
    const farmer_name = String(body?.farmer_name || "").trim();
    const mobile = normalizeIndianPhone(body?.mobile);
    const village = String(body?.village || "").trim();
    const shop_id = String(body?.shop_id || "").trim();
    const delivery_mode = body?.delivery_mode === "pickup" ? "pickup" : "delivery";
    const items = Array.isArray(body?.items) ? body.items : [];

    if (!farmer_name || !mobile || !village || !shop_id || items.length === 0) {
      return NextResponse.json(
        {
          error: "farmer_name, 10-digit mobile, village, shop_id, and at least one item are required.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    for (const item of items) {
      if (isBannedPesticide(item?.name) || isBannedPesticide(item?.technical_name)) {
        return NextResponse.json(
          { error: "Banned pesticides cannot be ordered.", code: "BANNED_PESTICIDE" },
          { status: 400 }
        );
      }
    }

    const { data: shop, error: shopErr } = await supabase
      .from("agro_shops")
      .select("id, shop_name, lat, lng")
      .eq("id", shop_id)
      .single();

    if (shopErr || !shop) {
      return NextResponse.json(
        { error: "Selected Krushi Seva Kendra not found in database.", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    const itemsSubtotal = items.reduce((sum, it) => {
      const qty = Math.max(1, Number(it.quantity || 1));
      const unitPrice = Math.max(0, Number(it.price || 0));
      return sum + qty * unitPrice;
    }, 0);

    if (itemsSubtotal <= 0) {
      return NextResponse.json(
        { error: "Products must have a valid positive price (> ₹0) to place order.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const buyerLat = typeof body?.buyer_lat === "number" && Number.isFinite(body.buyer_lat) ? body.buyer_lat : null;
    const buyerLng = typeof body?.buyer_lng === "number" && Number.isFinite(body.buyer_lng) ? body.buyer_lng : null;
    const clientDistKm = typeof body?.distance_km === "number" && Number.isFinite(body.distance_km) ? body.distance_km : null;
    const computedDistKm = calcDistanceKm(shop.lat, shop.lng, buyerLat, buyerLng) ?? clientDistKm ?? 1;
    const isDelivery = delivery_mode === "delivery";
    const delivery_fee = computeDeliveryFee(computedDistKm, delivery_mode);
    const { companyFee, partnerEarning } = computeCommissionSplit(delivery_fee);
    const total_amount = itemsSubtotal + delivery_fee;
    const paymentMethod = body?.payment_method === "upi_qr" ? "upi_qr" : "cod";
    const paymentCollected = paymentMethod === "upi_qr" && Boolean(body?.payment_collected);
    const paymentReference = paymentCollected
      ? String(body?.payment_reference || `PREPAID-${Date.now().toString(36).toUpperCase()}`)
      : null;

    const order_code = `ORD-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const nowIso = new Date().toISOString();
    const insertPayload = {
      order_code,
      farmer_user_id: user?.id || null,
      farmer_name,
      mobile,
      village,
      shop_id,
      items,
      total_amount,
      delivery_mode,
      status: "pending",
      payment_method: paymentMethod,
      payment_collected: paymentCollected,
      ...(paymentCollected ? { payment_collected_at: nowIso, payment_reference: paymentReference } : {}),
      ...(isDelivery
        ? {
            delivery_fee,
            partner_earning: partnerEarning,
            company_fee: companyFee,
            delivery_otp: generateFourDigitOtp(),
            pickup_otp: generateFourDigitOtp(),
            buyer_lat: buyerLat,
            buyer_lng: buyerLng,
            distance_km: computedDistKm,
          }
        : { delivery_fee: 0, partner_earning: 0, company_fee: 0 }),
    };

    let { data, error } = await supabase
      .from("orders")
      .insert(insertPayload)
      .select("*, agro_shops(id, shop_name, phone, village)")
      .single();

    // Fallback cleanly to base 005 columns if 006/007/008 columns aren't applied yet
    if (error) {
      const retry = await supabase
        .from("orders")
        .insert({
          order_code,
          farmer_user_id: user?.id || null,
          farmer_name,
          mobile,
          village,
          shop_id,
          items,
          total_amount,
          delivery_mode,
          status: "pending",
          ...(isDelivery
            ? {
                delivery_fee,
                delivery_otp: insertPayload.delivery_otp,
                pickup_otp: insertPayload.pickup_otp,
              }
            : {}),
        })
        .select("*, agro_shops(id, shop_name, phone, village)")
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      return NextResponse.json(
        { error: "Failed to save order", code: "DB_ERROR", details: error.message },
        { status: 500 }
      );
    }

    if (data?.id) {
      try {
        await supabase.from("order_tracking_events").insert({
          order_id: data.id,
          status: "pending",
          note: "Order placed by Farmer",
        });
      } catch {}
    }

    const [enriched] = await attachDeliveryPartners(supabase, [data]);

    return NextResponse.json(
      {
        ok: true,
        source: "Supabase Orders",
        updated_at: data.created_at,
        order: enriched || data,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid order request", code: "BAD_REQUEST", details: String(err) },
      { status: 400 }
    );
  }
}

export async function PATCH(request) {
  const limit = checkRateLimit(request, { keyPrefix: "orders-patch", max: 20 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Orders");

  const { user } = await getAuthUserFromRequest(request);

  try {
    const body = await request.json();
    const id = String(body?.id || "").trim();
    const status = String(body?.status || "").trim();
    if (!id || !["accepted", "rejected", "delivered", "cancelled"].includes(status)) {
      return NextResponse.json(
        { error: "Valid order id and status required.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const { data: existing } = await supabase
      .from("orders")
      .select("*, agro_shops(owner_user_id)")
      .eq("id", id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: "Order not found", code: "NOT_FOUND" }, { status: 404 });
    }

    const ownerId = existing.agro_shops?.owner_user_id;
    const farmerId = existing.farmer_user_id;
    if ((ownerId || farmerId) && (!user || (user.id !== ownerId && user.id !== farmerId))) {
      return NextResponse.json(
        { error: "Not authorized to update this order.", code: "FORBIDDEN" },
        { status: 403 }
      );
    }

    const isSellerActor = Boolean(user && ownerId && user.id === ownerId);
    const cancelledBy = isSellerActor ? "seller" : "buyer";
    const cancelReason = String(body?.cancel_reason || "").trim();

    if (status === "cancelled" || status === "rejected") {
      if (!cancelReason || cancelReason.length < 3) {
        return NextResponse.json(
          { error: "Please select or enter a valid cancellation reason.", code: "REASON_REQUIRED" },
          { status: 400 }
        );
      }
      if (
        existing.status === "delivered" ||
        existing.delivery_status === "delivered"
      ) {
        return NextResponse.json(
          { error: "Delivered orders cannot be cancelled.", code: "CANNOT_CANCEL" },
          { status: 409 }
        );
      }
      if (existing.delivery_status === "out_for_delivery") {
        return NextResponse.json(
          {
            error: "Order is already Out for Delivery — only the Delivery Partner at customer drop location can cancel with reason.",
            code: "OUT_FOR_DELIVERY_LOCKED",
          },
          { status: 409 }
        );
      }
    }

    const nowIso = new Date().toISOString();
    const updatePatch = { status, updated_at: nowIso };
    if (status === "accepted" && existing.delivery_mode === "delivery") {
      updatePatch.delivery_status = existing.delivery_status || "ready_for_pickup";
      if (!existing.pickup_otp) updatePatch.pickup_otp = generateFourDigitOtp();
      if (!existing.delivery_otp) updatePatch.delivery_otp = generateFourDigitOtp();
    } else if (status === "delivered" && existing.delivery_mode === "delivery") {
      updatePatch.delivery_status = "delivered";
      updatePatch.delivered_at = existing.delivered_at || nowIso;
    } else if (status === "cancelled" || status === "rejected") {
      updatePatch.cancel_reason = cancelReason;
      updatePatch.cancelled_by = cancelledBy;
      updatePatch.cancelled_at = nowIso;
      memCancelMap.set(id, { reason: cancelReason, by: cancelledBy });
    }

    let { data, error } = await supabase
      .from("orders")
      .update(updatePatch)
      .eq("id", id)
      .select("*, agro_shops(id, shop_name, phone, village)")
      .single();

    if (error) {
      const fallbackPatch = {
        status,
        updated_at: nowIso,
        ...(updatePatch.delivery_status ? { delivery_status: updatePatch.delivery_status } : {}),
      };
      const retry = await supabase
        .from("orders")
        .update(fallbackPatch)
        .eq("id", id)
        .select("*, agro_shops(id, shop_name, phone, village)")
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      return NextResponse.json(
        { error: "Failed to update order status", code: "DB_ERROR", details: error.message },
        { status: 500 }
      );
    }

    try {
      await supabase.from("order_tracking_events").insert({
        order_id: id,
        partner_id: data?.delivery_partner_id || null,
        status:
          status === "accepted" && existing.delivery_mode === "delivery"
            ? "ready_for_pickup"
            : status,
        note:
          status === "cancelled" || status === "rejected"
            ? `Cancelled by ${cancelledBy}: ${cancelReason}`
            : status === "accepted"
            ? existing.delivery_mode === "delivery"
              ? "Order accepted by Shop & live on Delivery Partner radar"
              : "Order accepted by Shop"
            : `Order marked ${status}`,
      });
    } catch {}

    const [enriched] = await attachDeliveryPartners(supabase, [data]);

    return NextResponse.json({ ok: true, order: enriched || data });
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid update payload", code: "BAD_REQUEST", details: String(err) },
      { status: 400 }
    );
  }
}
