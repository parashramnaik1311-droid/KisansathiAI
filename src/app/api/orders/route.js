import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { computeOrderBilling, DEFAULT_PLATFORM_CONFIG } from "@/lib/billing";
import { isValidCoords, normalizeIndianPhone } from "@/lib/geo";
import { isBannedPesticide } from "@/lib/pesticideSafety";
import { getRazorpayConfig, verifyRazorpaySignature } from "@/lib/razorpay";
import {
  creditBuyerWalletRefund,
  debitBuyerWalletForOrder,
  getBuyerWalletState,
  recordSellerSettlementPenalty,
} from "@/lib/walletStore";
import {
  loadPolicyConfig,
  syncUserSecurityProfile,
  validateBuyerSellerSeparation,
  validateSellerBuyerRadiusAndProximity,
} from "@/lib/antiFraud";
import {
  creditOptionalReferrerReward,
  getPendingBuyerReferralDiscount,
  loadReferralSettings,
  reconcileAndComputeSellerReferralBonuses,
} from "@/lib/referral";
import { checkAccountSuspension } from "@/lib/suspensionCheck";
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
  if (km <= 1) return 25;
  return Math.max(25, Math.round(km * 25));
}

function computeCommissionSplit(deliveryFee) {
  const fee = Math.max(0, Number(deliveryFee || 0));
  const companyFee = Math.round(fee * 0.25);
  const partnerEarning = Math.max(0, fee - companyFee);
  return { companyFee, partnerEarning };
}

const memCancelMap = new Map();

async function loadPlatformConfig(supabase) {
  try {
    const { data, error } = await supabase
      .from("platform_config")
      .select(
        "platform_fee, default_commission_percentage, base_delivery_fee, per_km_delivery_fee, partner_delivery_share_pct, company_delivery_share_pct"
      )
      .eq("config_key", "default")
      .maybeSingle();
    if (!error && data) {
      return {
        platform_fee: Number(data.platform_fee ?? DEFAULT_PLATFORM_CONFIG.platform_fee),
        default_commission_percentage: Number(
          data.default_commission_percentage ??
            DEFAULT_PLATFORM_CONFIG.default_commission_percentage
        ),
        base_delivery_fee: Number(
          data.base_delivery_fee ?? DEFAULT_PLATFORM_CONFIG.base_delivery_fee
        ),
        per_km_delivery_fee: Number(
          data.per_km_delivery_fee ?? DEFAULT_PLATFORM_CONFIG.per_km_delivery_fee
        ),
        partner_delivery_share_pct: Number(
          data.partner_delivery_share_pct ??
            DEFAULT_PLATFORM_CONFIG.partner_delivery_share_pct
        ),
        company_delivery_share_pct: Number(
          data.company_delivery_share_pct ??
            DEFAULT_PLATFORM_CONFIG.company_delivery_share_pct
        ),
      };
    }
  } catch {}
  return DEFAULT_PLATFORM_CONFIG;
}

function resolveCanonicalOrderStatus(row) {
  if (row.status === "cancelled" || row.status === "rejected") return row.status;
  if (row.status === "delivered" || row.delivery_status === "delivered") return "delivered";
  if (row.delivery_status === "out_for_delivery" || row.order_status === "out_for_delivery") {
    return "out_for_delivery";
  }
  if (row.delivery_status === "picked_up" || row.order_status === "picked_up") {
    return "picked_up";
  }
  if (row.order_status === "packed") return "packed";
  if (row.order_status === "placed" && !row.delivery_partner_id) return "placed";
  if (row.status === "accepted" || row.order_status === "accepted") return "accepted";
  return row.order_status || "placed";
}

async function attachDeliveryPartners(supabase, rows) {
  const list = Array.isArray(rows) ? rows : [];
  const partnerIds = Array.from(
    new Set(list.map((r) => r.delivery_partner_id).filter(Boolean))
  );
  const orderIds = list.map((r) => r.id).filter(Boolean);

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

  let billingMap = new Map();
  if (orderIds.length > 0) {
    try {
      const { data: breakdowns } = await supabase
        .from("order_billing_breakdown")
        .select("*")
        .in("order_id", orderIds);
      billingMap = new Map((breakdowns || []).map((b) => [b.order_id, b]));
    } catch {}
  }

  // Fallback tracking lookup for cancel reasons & status timestamps
  const trackingMap = new Map();
  const trackingCancelMap = new Map();
  if (orderIds.length > 0) {
    try {
      const { data: events } = await supabase
        .from("order_tracking_events")
        .select("order_id, status, note, created_at")
        .in("order_id", orderIds)
        .order("created_at", { ascending: true });
      for (const ev of events || []) {
        const tsMap = trackingMap.get(ev.order_id) || {};
        if (ev.status === "pending") tsMap.placed = tsMap.placed || ev.created_at;
        else tsMap[ev.status] = ev.created_at;
        trackingMap.set(ev.order_id, tsMap);
        if (ev.status === "cancelled" || ev.status === "rejected") {
          trackingCancelMap.set(ev.order_id, ev.note);
        }
      }
    } catch {}
  }

  return list.map((r) => {
    const fee = Number(r.delivery_fee ?? (r.delivery_mode === "delivery" ? 25 : 0));
    const { companyFee, partnerEarning } = computeCommissionSplit(fee);
    const memCancel = memCancelMap.get(r.id);
    const dbBilling = billingMap.get(r.id);

    const inferredPlatformFee =
      typeof r.platform_fee === "number" && Number.isFinite(r.platform_fee)
        ? r.platform_fee
        : typeof dbBilling?.platform_fee === "number"
        ? Number(dbBilling.platform_fee)
        : 0;
    const inferredItemTotal =
      typeof r.item_total === "number" && r.item_total > 0
        ? r.item_total
        : typeof dbBilling?.item_total === "number" && dbBilling.item_total > 0
        ? Number(dbBilling.item_total)
        : Math.max(0, Number(r.total_amount || 0) - fee - inferredPlatformFee);
    const commissionPct = Number(
      r.commission_percentage ??
        dbBilling?.commission_percentage ??
        DEFAULT_PLATFORM_CONFIG.default_commission_percentage
    );
    const commissionAmt = Number(
      r.commission_amount ??
        dbBilling?.commission_amount ??
        Math.round(((inferredItemTotal * commissionPct) / 100) * 100) / 100
    );
    const sellerPayout = Number(
      r.seller_payout ??
        dbBilling?.seller_net_payout ??
        Math.max(0, Math.round((inferredItemTotal - commissionAmt) * 100) / 100)
    );

    const statusTimestamps = {
      placed: r.created_at,
      ...(trackingMap.get(r.id) || {}),
      ...(r.status_timestamps && typeof r.status_timestamps === "object"
        ? r.status_timestamps
        : {}),
      ...(r.picked_up_at ? { picked_up: r.picked_up_at } : {}),
      ...(r.delivered_at ? { delivered: r.delivered_at } : {}),
    };

    return {
      ...r,
      order_status: resolveCanonicalOrderStatus(r),
      status_timestamps: statusTimestamps,
      item_total: inferredItemTotal,
      platform_fee: inferredPlatformFee,
      delivery_fee: fee,
      commission_percentage: commissionPct,
      commission_amount: commissionAmt,
      seller_payout: sellerPayout,
      company_fee: typeof r.company_fee === "number" ? r.company_fee : companyFee,
      partner_earning: typeof r.partner_earning === "number" ? r.partner_earning : partnerEarning,
      referral_discount_amount: Number(r.referral_discount_amount ?? dbBilling?.referral_discount_amount ?? 0),
      referral_discount_pct: Number(r.referral_discount_pct ?? 0),
      referral_code_used: r.referral_code_used || null,
      billing_breakdown: dbBilling || {
        order_id: r.id,
        item_total: inferredItemTotal,
        platform_fee: inferredPlatformFee,
        delivery_fee: fee,
        referral_discount_amount: Number(r.referral_discount_amount ?? 0),
        commission_percentage: commissionPct,
        commission_amount: commissionAmt,
        seller_net_payout: sellerPayout,
        partner_earning: typeof r.partner_earning === "number" ? r.partner_earning : partnerEarning,
        company_delivery_share: typeof r.company_fee === "number" ? r.company_fee : companyFee,
        grand_total: Number(r.total_amount || 0),
      },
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
    .select("*, agro_shops(id, shop_name, owner_user_id, phone, village, lat, lng)")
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
  const finalOrders =
    scope === "seller"
      ? enrichedOrders.map((o) => {
          const rest = { ...o };
          delete rest.delivery_otp;
          return rest;
        })
      : enrichedOrders;

  const res = NextResponse.json({
    source: "Supabase Orders",
    updated_at: new Date().toISOString(),
    orders: finalOrders,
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
  const buyerBlock = await checkAccountSuspension({ supabase, user });
  if (buyerBlock.blocked) return buyerBlock.response;

  try {
    const body = await request.json();
    const farmer_name = String(body?.farmer_name || "").trim();
    const mobile = normalizeIndianPhone(body?.mobile);
    const village = String(body?.village || "").trim();
    const shop_id = String(body?.shop_id || "").trim();
    const delivery_mode =
      body?.delivery_mode === "pickup"
        ? "pickup"
        : body?.delivery_mode === "SELLER_SELF_DELIVERY"
        ? "SELLER_SELF_DELIVERY"
        : "delivery";
    const items = Array.isArray(body?.items) ? body.items : [];
    const buyerDeviceId =
      String(body?.device_fingerprint_id || request.headers.get("x-device-id") || "").trim() ||
      null;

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
      .select("id, shop_name, owner_user_id, lat, lng, allow_self_delivery")
      .eq("id", shop_id)
      .single();

    if (shopErr || !shop) {
      return NextResponse.json(
        { error: "Selected Krushi Seva Kendra not found in database.", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    // Critical Anti-Fraud: Block Buyer ordering from own shop or linked accounts/devices
    const sepCheck = await validateBuyerSellerSeparation(supabase, {
      buyerUserId: user?.id || null,
      buyerPhone: mobile,
      buyerEmail: user?.email || body?.buyer_email || null,
      buyerDeviceId,
      shopId: shop_id,
    });
    if (!sepCheck.allowed) {
      return NextResponse.json(
        {
          error: sepCheck.reason,
          code: "ANTI_FRAUD_SELF_ORDER_BLOCKED",
          matchedIdentifiers: sepCheck.matchedIdentifiers,
        },
        { status: 403 }
      );
    }

    if (user?.id) {
      await syncUserSecurityProfile(supabase, {
        userId: user.id,
        phone: mobile,
        email: user.email || null,
        deviceId: buyerDeviceId,
      });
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
    const buyerGpsSource = String(body?.buyer_gps_source || "").trim().toLowerCase();
    if (!isValidCoords(buyerLat, buyerLng) || buyerGpsSource !== "gps") {
      return NextResponse.json(
        {
          error:
            "Compulsory Live GPS Location required: Please capture your current GPS location before placing an order.",
          code: "GPS_LOCATION_REQUIRED",
        },
        { status: 400 }
      );
    }

    // Seller-as-Buyer 1 km Violated Radius & Same-Location Guard
    const radiusCheck = await validateSellerBuyerRadiusAndProximity(supabase, {
      buyerUserId: user?.id || null,
      buyerPhone: mobile,
      buyerDeviceId,
      buyerLat,
      buyerLng,
      deliveryMode: delivery_mode,
      targetShop: shop,
    });
    if (!radiusCheck.allowed) {
      return NextResponse.json(
        {
          error: radiusCheck.reason,
          code: radiusCheck.code || "ANTI_FRAUD_SELLER_RADIUS_BLOCKED",
          distanceKm: radiusCheck.distanceKm ?? null,
        },
        { status: 403 }
      );
    }
    const clientDistKm = typeof body?.distance_km === "number" && Number.isFinite(body.distance_km) ? body.distance_km : null;
    const computedDistKm = calcDistanceKm(shop.lat, shop.lng, buyerLat, buyerLng) ?? clientDistKm ?? 1;
    const isDelivery = delivery_mode === "delivery";
    const billingMode = delivery_mode === "delivery" ? "delivery" : "pickup";
    const platformConfig = await loadPlatformConfig(supabase);
    const buyerReferral = await getPendingBuyerReferralDiscount(
      supabase,
      user?.id || null,
      itemsSubtotal
    );
    const referralDiscountAmount = buyerReferral.eligible ? buyerReferral.discountAmount : 0;
    const billing = computeOrderBilling({
      itemTotal: itemsSubtotal,
      distanceKm: computedDistKm,
      deliveryMode: billingMode,
      config: platformConfig,
      referralDiscountAmount,
    });
    const delivery_fee = billing.delivery_fee;
    const partnerEarning = billing.partner_earning;
    const companyFee = billing.company_delivery_share;
    const total_amount = billing.grand_total;
    const requestedMethod = String(body?.payment_method || "cod");
    const paymentMethod =
      requestedMethod === "upi_qr"
        ? "upi_qr"
        : requestedMethod === "wallet"
        ? "wallet"
        : requestedMethod === "netbanking"
        ? "netbanking"
        : requestedMethod === "razorpay"
        ? "razorpay"
        : "cod";

    const rzpOrderId = body?.razorpay_order_id ? String(body.razorpay_order_id).trim() : null;
    const rzpPaymentId = body?.razorpay_payment_id ? String(body.razorpay_payment_id).trim() : null;
    const rzpSignature = body?.razorpay_signature ? String(body.razorpay_signature).trim() : null;
    const selectedBankCode = body?.selected_bank_code || body?.bank_code
      ? String(body.selected_bank_code || body.bank_code).trim().toUpperCase()
      : null;

    if (paymentMethod === "razorpay" || paymentMethod === "netbanking") {
      const rzpCfg = getRazorpayConfig();
      if (!rzpCfg.configured) {
        return NextResponse.json(
          {
            error: "Razorpay keys are not configured yet on this server.",
            code: "RAZORPAY_NOT_CONFIGURED",
          },
          { status: 503 }
        );
      }
      if (!verifyRazorpaySignature({ orderId: rzpOrderId || "", paymentId: rzpPaymentId || "", signature: rzpSignature || "" })) {
        return NextResponse.json(
          { error: "Invalid Razorpay payment signature.", code: "RAZORPAY_SIGNATURE_INVALID" },
          { status: 400 }
        );
      }
    }

    if (paymentMethod === "wallet") {
      if (!user) {
        return NextResponse.json(
          { error: "Sign in required to pay using Buyer Wallet.", code: "UNAUTHORIZED" },
          { status: 401 }
        );
      }
      const walletState = await getBuyerWalletState(supabase, user.id);
      if (walletState.balance < total_amount) {
        return NextResponse.json(
          {
            error: `Wallet balance (₹${walletState.balance}) is less than order total (₹${total_amount}).`,
            code: "INSUFFICIENT_WALLET",
          },
          { status: 400 }
        );
      }
    }

    const paymentCollected =
      (paymentMethod === "upi_qr" && Boolean(body?.payment_collected)) ||
      paymentMethod === "razorpay" ||
      paymentMethod === "netbanking" ||
      paymentMethod === "wallet";
    const paymentReference = paymentCollected
      ? String(
          rzpPaymentId ||
            body?.payment_reference ||
            `${paymentMethod === "wallet" ? "WALLET" : paymentMethod === "razorpay" || paymentMethod === "netbanking" ? "RZP" : "PREPAID"}-${Date.now()
              .toString(36)
              .toUpperCase()}`
        )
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
      item_total: billing.item_total,
      platform_fee: billing.platform_fee,
      commission_percentage: billing.commission_percentage,
      commission_amount: billing.commission_amount,
      seller_payout: billing.seller_net_payout,
      ...(buyerReferral.eligible && buyerReferral.claim
        ? {
            referral_claim_id: buyerReferral.claim.id,
            referral_code_used: buyerReferral.claim.referral_code,
            referral_discount_pct: buyerReferral.discountPct,
            referral_discount_amount: billing.referral_discount_amount,
          }
        : {}),
      order_status: "placed",
      status_timestamps: { placed: nowIso },
      total_amount,
      delivery_mode,
      status: "accepted",
      buyer_device_id: buyerDeviceId,
      seller_device_id: sepCheck.sellerDeviceId,
      rider_delivery_payout: isDelivery ? partnerEarning : 0,
      payment_method: paymentMethod,
      payment_collected: paymentCollected,
      ...(rzpOrderId ? { razorpay_order_id: rzpOrderId } : {}),
      ...(rzpPaymentId ? { razorpay_payment_id: rzpPaymentId } : {}),
      ...(rzpSignature ? { razorpay_signature: rzpSignature } : {}),
      ...(selectedBankCode ? { bank_code: selectedBankCode, selected_bank_code: selectedBankCode } : {}),
      ...(paymentMethod === "razorpay" || paymentMethod === "netbanking"
        ? {
            payment_gateway:
              paymentMethod === "netbanking" ? "razorpay_netbanking" : "razorpay",
            payment_status: "paid",
          }
        : {}),
      ...(paymentCollected ? { payment_collected_at: nowIso, payment_reference: paymentReference } : {}),
      ...(isDelivery
        ? {
            delivery_status: "ready_for_pickup",
            delivery_fee,
            partner_earning: partnerEarning,
            company_fee: companyFee,
            delivery_otp: generateFourDigitOtp(),
            pickup_otp: generateFourDigitOtp(),
            buyer_lat: buyerLat,
            buyer_lng: buyerLng,
            distance_km: computedDistKm,
          }
        : {
            delivery_status:
              delivery_mode === "SELLER_SELF_DELIVERY" ? "seller_self_delivery" : null,
            delivery_fee: 0,
            partner_earning: 0,
            company_fee: 0,
            buyer_lat: buyerLat,
            buyer_lng: buyerLng,
          }),
    };

    let { data, error } = await supabase
      .from("orders")
      .insert(insertPayload)
      .select("*, agro_shops(id, shop_name, phone, village, lat, lng)")
      .single();

    // Fallback cleanly to base 005/008/009 columns if 026 or 009 columns aren't applied yet
    if (error) {
      if (
        /referral_claim_id|referral_code_used|referral_discount_pct|referral_discount_amount/i.test(
          error.message || ""
        )
      ) {
        const {
          referral_claim_id: _rc,
          referral_code_used: _rcu,
          referral_discount_pct: _rdp,
          referral_discount_amount: _rda,
          ...withoutReferralCols
        } = insertPayload;
        const retryWithoutRef = await supabase
          .from("orders")
          .insert(withoutReferralCols)
          .select("*, agro_shops(id, shop_name, phone, village, lat, lng)")
          .single();
        data = retryWithoutRef.data;
        error = retryWithoutRef.error;
      }
    }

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
          status: "accepted",
          ...(isDelivery
            ? {
                delivery_status: "ready_for_pickup",
                delivery_fee,
                delivery_otp: insertPayload.delivery_otp,
                pickup_otp: insertPayload.pickup_otp,
              }
            : {}),
        })
        .select("*, agro_shops(id, shop_name, phone, village, lat, lng)")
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
      if (buyerReferral.eligible && buyerReferral.claim && billing.referral_discount_amount > 0) {
        try {
          const refSettings = await loadReferralSettings(supabase);
          const { data: rewardedClaim } = await supabase
            .from("referral_claims")
            .update({
              status: "rewarded",
              order_id: data.id,
              configured_value: buyerReferral.discountPct,
              reward_amount: billing.referral_discount_amount,
              rewarded_at: nowIso,
              updated_at: nowIso,
              note: `${buyerReferral.discountPct}% OFF applied on order #${order_code}`,
            })
            .eq("id", buyerReferral.claim.id)
            .eq("status", "pending")
            .select("*")
            .maybeSingle();
          if (rewardedClaim) {
            await creditOptionalReferrerReward(supabase, rewardedClaim, refSettings);
          }
        } catch {}
      }

      if (paymentMethod === "wallet" && user) {
        await debitBuyerWalletForOrder(supabase, {
          userId: user.id,
          orderId: data.id,
          amount: total_amount,
          note: `Wallet payment for order #${order_code}`,
        });
      }

      try {
        const breakdownPayload = {
          order_id: data.id,
          item_total: billing.item_total,
          platform_fee: billing.platform_fee,
          delivery_fee: billing.delivery_fee,
          referral_discount_amount: billing.referral_discount_amount,
          commission_percentage: billing.commission_percentage,
          commission_amount: billing.commission_amount,
          seller_net_payout: billing.seller_net_payout,
          partner_earning: billing.partner_earning,
          company_delivery_share: billing.company_delivery_share,
          grand_total: billing.grand_total,
        };
        const bdRes = await supabase
          .from("order_billing_breakdown")
          .upsert(breakdownPayload, { onConflict: "order_id" });
        if (bdRes.error && /referral_discount_amount/i.test(bdRes.error.message || "")) {
          const { referral_discount_amount: _rda, ...legacyBreakdown } = breakdownPayload;
          await supabase
            .from("order_billing_breakdown")
            .upsert(legacyBreakdown, { onConflict: "order_id" });
        }
      } catch {}

      try {
        await supabase.from("order_tracking_events").insert({
          order_id: data.id,
          status: isDelivery ? "ready_for_pickup" : "accepted",
          note: isDelivery
            ? "Order placed & auto-confirmed — live on nearby Delivery Partner radar"
            : "Order placed & auto-confirmed at Agro Shop",
        });
      } catch {}
    }

    const [enriched] = await attachDeliveryPartners(supabase, [
      {
        ...data,
        item_total: data.item_total ?? billing.item_total,
        platform_fee: data.platform_fee ?? billing.platform_fee,
        commission_percentage: data.commission_percentage ?? billing.commission_percentage,
        commission_amount: data.commission_amount ?? billing.commission_amount,
        seller_payout: data.seller_payout ?? billing.seller_net_payout,
      },
    ]);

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
    const orderStatusInput = String(body?.order_status || "").trim();
    const requestedDeliveryMode = String(body?.delivery_mode || "").trim();

    if (!id) {
      return NextResponse.json(
        { error: "Valid order id is required.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const { data: existing } = await supabase
      .from("orders")
      .select("*, agro_shops(owner_user_id, seller_rejection_count, allow_self_delivery, verified)")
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
    if (isSellerActor && !existing.agro_shops?.verified) {
      return NextResponse.json(
        {
          error:
            "Seller Account Locked: Order actions remain disabled until Admin approves your uploaded KYC documents.",
          code: "SELLER_KYC_PENDING",
        },
        { status: 403 }
      );
    }

    const actorBlock = await checkAccountSuspension({
      supabase,
      user,
      shopId: user && ownerId && user.id === ownerId ? existing.shop_id : null,
    });
    if (actorBlock.blocked) return actorBlock.response;

    // Merchant Self-Delivery Option (bypass rider pool, rider payout = 0)
    if (requestedDeliveryMode === "SELLER_SELF_DELIVERY" && !status && !orderStatusInput) {
      if (!isSellerActor) {
        return NextResponse.json(
          { error: "Only the Shop Seller can switch an order to Self-Delivery.", code: "FORBIDDEN" },
          { status: 403 }
        );
      }
      if (
        existing.delivery_status === "picked_up" ||
        existing.delivery_status === "out_for_delivery" ||
        existing.status === "delivered"
      ) {
        return NextResponse.json(
          { error: "Cannot switch to self-delivery after rider pickup.", code: "INVALID_STATE" },
          { status: 409 }
        );
      }

      const selfNow = new Date().toISOString();
      const prevTs =
        existing.status_timestamps && typeof existing.status_timestamps === "object"
          ? existing.status_timestamps
          : {};
      const selfPatch = {
        delivery_mode: "SELLER_SELF_DELIVERY",
        delivery_partner_id: null,
        offered_partner_id: null,
        delivery_status: "seller_self_delivery",
        partner_earning: 0,
        partner_total_payout: 0,
        rider_delivery_payout: 0,
        company_fee: 0,
        status: "accepted",
        order_status: "accepted",
        status_timestamps: { ...prevTs, accepted: prevTs.accepted || selfNow },
        updated_at: selfNow,
      };
      let { data: sdRow, error: sdErr } = await supabase
        .from("orders")
        .update(selfPatch)
        .eq("id", id)
        .select("*, agro_shops(id, shop_name, phone, village, lat, lng)")
        .single();
      if (sdErr) {
        const { rider_delivery_payout: _r, partner_total_payout: _p, ...fallbackSelf } = selfPatch;
        const retry = await supabase
          .from("orders")
          .update(fallbackSelf)
          .eq("id", id)
          .select("*, agro_shops(id, shop_name, phone, village, lat, lng)")
          .single();
        sdRow = retry.data;
        sdErr = retry.error;
      }
      if (sdErr) {
        return NextResponse.json(
          { error: sdErr.message || "Failed to switch to self-delivery" },
          { status: 500 }
        );
      }
      // Best-effort enable shop self-delivery setting
      try {
        await supabase
          .from("agro_shops")
          .update({ allow_self_delivery: true })
          .eq("id", existing.shop_id);
      } catch {}

      try {
        await supabase.from("order_tracking_events").insert({
          order_id: id,
          status: "seller_self_delivery",
          note: "Merchant switched order to Shop Self-Delivery (₹0 rider payout)",
        });
      } catch {}

      const [enrichedSelf] = await attachDeliveryPartners(supabase, [sdRow]);
      return NextResponse.json({ ok: true, order: enrichedSelf || sdRow });
    }

    const canonicalStatus = orderStatusInput || status;
    if (
      ![
        "placed",
        "accepted",
        "packed",
        "picked_up",
        "out_for_delivery",
        "rejected",
        "delivered",
        "cancelled",
      ].includes(canonicalStatus)
    ) {
      return NextResponse.json(
        { error: "Valid order id and status required.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const policyConfig = await loadPolicyConfig(supabase);
    const cancelledBy = isSellerActor ? "seller" : "buyer";
    const cancelReason = String(body?.cancel_reason || "").trim();
    const cancelReasonCode = String(body?.cancel_reason_code || "").trim().toUpperCase();
    let buyerCancellationFee = 0;

    if (canonicalStatus === "cancelled" || canonicalStatus === "rejected") {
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
      if (
        !isSellerActor &&
        (existing.delivery_status === "picked_up" ||
          existing.delivery_status === "out_for_delivery" ||
          existing.order_status === "picked_up" ||
          existing.order_status === "out_for_delivery")
      ) {
        return NextResponse.json(
          {
            error:
              "Free and paid order cancellation is disabled once the order has been dispatched.",
            code: "DISPATCHED_CANCEL_LOCKED",
          },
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

      // Buyer cancellation lock fee once shop accepts / packs / rider assigns
      if (!isSellerActor) {
        const canonicalExisting = resolveCanonicalOrderStatus(existing);
        if (
          canonicalExisting === "accepted" ||
          canonicalExisting === "packed" ||
          Boolean(existing.delivery_partner_id)
        ) {
          buyerCancellationFee = policyConfig.buyer_cancellation_fee;
        }
      }
    }

    const nowIso = new Date().toISOString();
    const mappedBaseStatus = ["packed", "picked_up", "out_for_delivery"].includes(canonicalStatus)
      ? "accepted"
      : canonicalStatus === "placed"
      ? "pending"
      : canonicalStatus;
    const prevTimestamps =
      existing.status_timestamps && typeof existing.status_timestamps === "object"
        ? existing.status_timestamps
        : {};
    const nextTimestamps = {
      ...prevTimestamps,
      [canonicalStatus]: prevTimestamps[canonicalStatus] || nowIso,
    };

    const updatePatch = {
      status: mappedBaseStatus,
      order_status: canonicalStatus,
      status_timestamps: nextTimestamps,
      updated_at: nowIso,
    };
    if (canonicalStatus === "accepted" && existing.delivery_mode === "delivery") {
      updatePatch.delivery_status = existing.delivery_status || "ready_for_pickup";
      if (!existing.pickup_otp) updatePatch.pickup_otp = generateFourDigitOtp();
      if (!existing.delivery_otp) updatePatch.delivery_otp = generateFourDigitOtp();
    } else if (canonicalStatus === "picked_up" && existing.delivery_mode === "delivery") {
      updatePatch.delivery_status = "picked_up";
      updatePatch.picked_up_at = existing.picked_up_at || nowIso;
    } else if (canonicalStatus === "out_for_delivery" && (existing.delivery_mode === "delivery" || existing.delivery_mode === "SELLER_SELF_DELIVERY")) {
      updatePatch.delivery_status = "out_for_delivery";
    } else if (canonicalStatus === "delivered" && (existing.delivery_mode === "delivery" || existing.delivery_mode === "SELLER_SELF_DELIVERY")) {
      updatePatch.delivery_status = "delivered";
      updatePatch.delivered_at = existing.delivered_at || nowIso;
    } else if (canonicalStatus === "cancelled" || canonicalStatus === "rejected") {
      updatePatch.cancel_reason = cancelReason;
      updatePatch.cancelled_by = cancelledBy;
      updatePatch.cancelled_at = nowIso;
      if (buyerCancellationFee > 0) {
        updatePatch.cancellation_fee = buyerCancellationFee;
      }
      memCancelMap.set(id, { reason: cancelReason, by: cancelledBy });
    }

    let { data, error } = await supabase
      .from("orders")
      .update(updatePatch)
      .eq("id", id)
      .select("*, agro_shops(id, shop_name, phone, village, lat, lng)")
      .single();

    if (error) {
      const fallbackPatch = {
        status: mappedBaseStatus,
        updated_at: nowIso,
        ...(updatePatch.delivery_status ? { delivery_status: updatePatch.delivery_status } : {}),
      };
      const retry = await supabase
        .from("orders")
        .update(fallbackPatch)
        .eq("id", id)
        .select("*, agro_shops(id, shop_name, phone, village, lat, lng)")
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
          canonicalStatus === "accepted" && existing.delivery_mode === "delivery"
            ? "ready_for_pickup"
            : canonicalStatus,
        note:
          canonicalStatus === "cancelled" || canonicalStatus === "rejected"
            ? `Cancelled by ${cancelledBy}: ${cancelReason}`
            : canonicalStatus === "accepted"
            ? existing.delivery_mode === "delivery"
              ? "Order accepted by Shop & live on Delivery Partner radar"
              : "Order accepted by Shop"
            : `Order marked ${canonicalStatus}`,
      });
    } catch {}

    // Seller Rejection Penalty for confirmed/paid orders without valid out-of-stock reason
    let sellerPenaltyApplied = 0;
    if (
      isSellerActor &&
      (canonicalStatus === "cancelled" || canonicalStatus === "rejected")
    ) {
      const wasConfirmedOrPaid =
        Boolean(existing.payment_collected) ||
        existing.payment_method === "wallet" ||
        existing.payment_method === "upi_qr" ||
        existing.payment_method === "razorpay" ||
        existing.payment_method === "netbanking" ||
        existing.order_status === "accepted" ||
        existing.order_status === "packed" ||
        existing.status === "accepted";
      const isOutOfStock =
        cancelReasonCode === "OUT_OF_STOCK" ||
        /out of stock|stock nahi|उपलब्ध नाही/i.test(cancelReason);
      if (wasConfirmedOrPaid && !isOutOfStock && ownerId) {
        sellerPenaltyApplied = policyConfig.seller_rejection_penalty;
        await recordSellerSettlementPenalty(supabase, {
          sellerUserId: ownerId,
          shopId: existing.shop_id,
          orderId: existing.id,
          amount: sellerPenaltyApplied,
          reason: `Rejected/cancelled order #${existing.order_code || existing.id.slice(0, 6)}: ${cancelReason}`,
        });
        try {
          const nextCount = Number(existing.agro_shops?.seller_rejection_count || 0) + 1;
          await supabase
            .from("agro_shops")
            .update({ seller_rejection_count: nextCount })
            .eq("id", existing.shop_id);
        } catch {}
      }
    }

    if (canonicalStatus === "delivered" && ownerId) {
      try {
        await reconcileAndComputeSellerReferralBonuses(supabase, ownerId);
      } catch {}
    }

    // If seller cancelled/rejected a buyer's discounted order, restore the buyer's pending referral discount
    if (
      isSellerActor &&
      (canonicalStatus === "cancelled" || canonicalStatus === "rejected") &&
      existing.referral_claim_id
    ) {
      try {
        await supabase
          .from("referral_claims")
          .update({
            status: "pending",
            order_id: null,
            reward_amount: 0,
            rewarded_at: null,
            updated_at: nowIso,
            note: `Restored after order #${existing.order_code || existing.id.slice(0, 6)} was cancelled by seller`,
          })
          .eq("id", existing.referral_claim_id)
          .eq("status", "rewarded");
      } catch {}
    }

    let refundCredited = false;
    let refundAmount = 0;
    if (
      (canonicalStatus === "cancelled" || canonicalStatus === "rejected") &&
      existing.farmer_user_id &&
      (Boolean(existing.payment_collected) ||
        existing.payment_method === "upi_qr" ||
        existing.payment_method === "razorpay" ||
        existing.payment_method === "netbanking" ||
        existing.payment_method === "wallet")
    ) {
      refundAmount = Math.max(
        0,
        Math.round((Number(existing.total_amount || 0) - buyerCancellationFee) * 100) / 100
      );
      if (refundAmount > 0) {
        const credited = await creditBuyerWalletRefund(supabase, {
          userId: existing.farmer_user_id,
          orderId: existing.id,
          amount: refundAmount,
          note:
            buyerCancellationFee > 0
              ? `Refund for cancelled order #${existing.order_code || existing.id.slice(0, 6)} (after ₹${buyerCancellationFee} cancellation fee)`
              : `Refund for cancelled order #${existing.order_code || existing.id.slice(0, 6)}`,
        });
        refundCredited = Boolean(credited);
      }
    }

    const [enriched] = await attachDeliveryPartners(supabase, [data]);

    return NextResponse.json({
      ok: true,
      order: enriched || data,
      refundCreditedToWallet: refundCredited,
      refundAmount,
      cancellationFeeApplied: buyerCancellationFee,
      sellerPenaltyApplied,
    });
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid update payload", code: "BAD_REQUEST", details: String(err) },
      { status: 400 }
    );
  }
}
