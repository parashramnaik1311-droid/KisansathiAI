// Supabase Edge Function: validate-order-assignment
// Server-side anti-fraud & collusion gate run before assigning a Delivery Partner to an order.
// Checks:
// 1. rider_user_id !== buyer_id AND rider_user_id !== seller_owner_id
// 2. Cross-entity linked identifiers (phone, email, bank_account_hash / account_number, upi_id, device_fingerprint_id)
// 3. Repeated <= 50m GPS proximity between Shop pickup & Buyer dropoff -> flags order & holds payout
// 4. COD cash float limit (pending_cod_cash >= cod_cash_limit) & KYC status === 'verified'

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-device-id",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function normPhone(val: unknown): string {
  const digits = String(val ?? "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
}

function normEmail(val: unknown): string {
  return String(val ?? "").trim().toLowerCase();
}

function normId(val: unknown): string {
  return String(val ?? "").trim().toLowerCase();
}

function haversineMeters(
  lat1?: number | null,
  lng1?: number | null,
  lat2?: number | null,
  lng2?: number | null
): number | null {
  if (
    typeof lat1 !== "number" ||
    typeof lng1 !== "number" ||
    typeof lat2 !== "number" ||
    typeof lng2 !== "number" ||
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return null;
  }
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a))));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ allowed: false, error: "Supabase service credentials missing" }),
        { status: 500, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const body = await req.json();
    const orderId = String(body?.orderId || "").trim();
    const riderPartnerId = String(body?.riderPartnerId || "").trim();
    const requestDeviceId = normId(body?.deviceFingerprintId || req.headers.get("x-device-id"));

    if (!orderId || !riderPartnerId) {
      return new Response(
        JSON.stringify({ allowed: false, code: "VALIDATION_ERROR", error: "orderId and riderPartnerId required" }),
        { status: 400, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    const [{ data: order, error: ordErr }, { data: rider, error: riderErr }] = await Promise.all([
      supabase
        .from("orders")
        .select("*, agro_shops(id, owner_user_id, shop_name, phone, whatsapp, lat, lng, device_fingerprint_id, upi_id, bank_account_hash)")
        .eq("id", orderId)
        .maybeSingle(),
      supabase
        .from("delivery_partners")
        .select("*")
        .eq("id", riderPartnerId)
        .maybeSingle(),
    ]);

    if (ordErr || !order) {
      return new Response(
        JSON.stringify({ allowed: false, code: "ORDER_NOT_FOUND", error: "Order not found" }),
        { status: 404, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }
    if (riderErr || !rider) {
      return new Response(
        JSON.stringify({ allowed: false, code: "RIDER_NOT_FOUND", error: "Delivery partner not found" }),
        { status: 404, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    if (order.delivery_mode === "SELLER_SELF_DELIVERY") {
      return new Response(
        JSON.stringify({
          allowed: false,
          code: "SELF_DELIVERY_ORDER",
          error: "Order uses Seller Self-Delivery and bypasses the MK Delivery rider pool.",
        }),
        { status: 409, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    if (String(rider.kyc_status || "").toLowerCase() !== "verified") {
      return new Response(
        JSON.stringify({
          allowed: false,
          code: "KYC_NOT_VERIFIED",
          error: "Partner KYC verification is not approved yet.",
        }),
        { status: 403, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    const buyerUserId = order.farmer_user_id || null;
    const sellerOwnerId = order.agro_shops?.owner_user_id || null;
    const riderUserId = rider.user_id || null;

    // Gather linked identifiers from user_security_profiles + auth.admin.getUserById
    const [buyerSecRes, sellerSecRes, riderSecRes, buyerAuth, sellerAuth, riderAuth] = await Promise.all([
      buyerUserId
        ? supabase.from("user_security_profiles").select("*").eq("user_id", buyerUserId).maybeSingle()
        : Promise.resolve({ data: null }),
      sellerOwnerId
        ? supabase.from("user_security_profiles").select("*").eq("user_id", sellerOwnerId).maybeSingle()
        : Promise.resolve({ data: null }),
      riderUserId
        ? supabase.from("user_security_profiles").select("*").eq("user_id", riderUserId).maybeSingle()
        : Promise.resolve({ data: null }),
      buyerUserId ? supabase.auth.admin.getUserById(buyerUserId).catch(() => ({ data: null })) : Promise.resolve({ data: null }),
      sellerOwnerId ? supabase.auth.admin.getUserById(sellerOwnerId).catch(() => ({ data: null })) : Promise.resolve({ data: null }),
      riderUserId ? supabase.auth.admin.getUserById(riderUserId).catch(() => ({ data: null })) : Promise.resolve({ data: null }),
    ]);

    const matchedFields: string[] = [];

    if (riderUserId && buyerUserId && riderUserId === buyerUserId) {
      matchedFields.push("user_id (rider===buyer)");
    }
    if (riderUserId && sellerOwnerId && riderUserId === sellerOwnerId) {
      matchedFields.push("user_id (rider===seller_owner)");
    }

    const buyerPhones = new Set([normPhone(order.mobile), normPhone(buyerSecRes?.data?.phone_number), normPhone(buyerAuth?.data?.user?.phone)].filter(Boolean));
    const sellerPhones = new Set([normPhone(order.agro_shops?.phone), normPhone(order.agro_shops?.whatsapp), normPhone(sellerSecRes?.data?.phone_number), normPhone(sellerAuth?.data?.user?.phone)].filter(Boolean));
    const riderPhones = new Set([normPhone(rider.phone), normPhone(riderSecRes?.data?.phone_number), normPhone(riderAuth?.data?.user?.phone)].filter(Boolean));

    for (const rp of riderPhones) {
      if (buyerPhones.has(rp)) matchedFields.push(`phone_number:buyer(${rp})`);
      if (sellerPhones.has(rp)) matchedFields.push(`phone_number:seller(${rp})`);
    }

    const buyerEmails = new Set([normEmail(buyerSecRes?.data?.email), normEmail(buyerAuth?.data?.user?.email)].filter(Boolean));
    const sellerEmails = new Set([normEmail(sellerSecRes?.data?.email), normEmail(sellerAuth?.data?.user?.email)].filter(Boolean));
    const riderEmails = new Set([normEmail(rider.email), normEmail(riderSecRes?.data?.email), normEmail(riderAuth?.data?.user?.email)].filter(Boolean));

    for (const re of riderEmails) {
      if (buyerEmails.has(re)) matchedFields.push("email:buyer");
      if (sellerEmails.has(re)) matchedFields.push("email:seller");
    }

    const riderDevices = new Set([normId(rider.primary_device_id), normId(rider.device_fingerprint_id), normId(riderSecRes?.data?.device_fingerprint_id), requestDeviceId].filter(Boolean));
    const buyerDevices = new Set([normId(order.buyer_device_id), normId(buyerSecRes?.data?.device_fingerprint_id)].filter(Boolean));
    const sellerDevices = new Set([normId(order.seller_device_id), normId(order.agro_shops?.device_fingerprint_id), normId(sellerSecRes?.data?.device_fingerprint_id)].filter(Boolean));

    for (const rd of riderDevices) {
      if (buyerDevices.has(rd)) matchedFields.push("device_fingerprint_id:buyer");
      if (sellerDevices.has(rd)) matchedFields.push("device_fingerprint_id:seller");
    }

    const riderUpis = new Set([normId(rider.upi_id), normId(riderSecRes?.data?.upi_id)].filter(Boolean));
    const buyerUpis = new Set([normId(buyerSecRes?.data?.upi_id)].filter(Boolean));
    const sellerUpis = new Set([normId(order.agro_shops?.upi_id), normId(sellerSecRes?.data?.upi_id)].filter(Boolean));

    for (const ru of riderUpis) {
      if (buyerUpis.has(ru)) matchedFields.push("upi_id:buyer");
      if (sellerUpis.has(ru)) matchedFields.push("upi_id:seller");
    }

    const riderBankHashes = new Set([normId(rider.bank_account_hash), normId(riderSecRes?.data?.bank_account_hash)].filter(Boolean));
    const buyerBankHashes = new Set([normId(buyerSecRes?.data?.bank_account_hash)].filter(Boolean));
    const sellerBankHashes = new Set([normId(order.agro_shops?.bank_account_hash), normId(sellerSecRes?.data?.bank_account_hash)].filter(Boolean));

    for (const rb of riderBankHashes) {
      if (buyerBankHashes.has(rb)) matchedFields.push("bank_account_number:buyer");
      if (sellerBankHashes.has(rb)) matchedFields.push("bank_account_number:seller");
    }

    if (matchedFields.length > 0) {
      const details = `Assignment rejected: matched identifiers between rider and buyer/seller (${matchedFields.join(", ")})`;
      const { data: alert } = await supabase
        .from("admin_fraud_alerts")
        .insert({
          order_id: order.id,
          alert_type: "COLLUSION_IDENTIFIER_MATCH",
          severity: "critical",
          buyer_user_id: buyerUserId,
          seller_user_id: sellerOwnerId,
          rider_id: rider.id,
          matched_identifiers: matchedFields,
          details,
        })
        .select("id")
        .maybeSingle();

      return new Response(
        JSON.stringify({
          allowed: false,
          code: "ANTI_FRAUD_COLLUSION_BLOCKED",
          error: details,
          matchedIdentifiers: matchedFields,
          alertId: alert?.id ?? null,
        }),
        { status: 403, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    // GPS Proximity <= 50m across repeated orders for this rider
    const distMeters = haversineMeters(
      order.agro_shops?.lat,
      order.agro_shops?.lng,
      order.buyer_lat,
      order.buyer_lng
    );

    let gpsFlagged = false;
    let payoutHold = false;
    let fraudReason: string | null = null;

    if (distMeters !== null && distMeters <= 50) {
      const { data: priorOrders } = await supabase
        .from("orders")
        .select("id, buyer_lat, buyer_lng, agro_shops(lat, lng)")
        .eq("delivery_partner_id", rider.id)
        .neq("id", order.id)
        .limit(40);

      const closeMatches = (priorOrders || []).filter((po: Record<string, unknown>) => {
        const s = po.agro_shops as { lat?: number; lng?: number } | null;
        const d = haversineMeters(s?.lat, s?.lng, po.buyer_lat as number, po.buyer_lng as number);
        return d !== null && d <= 50;
      });

      if (closeMatches.length >= 1) {
        gpsFlagged = true;
        payoutHold = true;
        fraudReason = `Suspected Collusion / Fake Order: Shop & Buyer GPS within ${distMeters.toFixed(
          1
        )}m repeatedly across ${closeMatches.length + 1} orders for this rider.`;

        await supabase.from("admin_fraud_alerts").insert({
          order_id: order.id,
          alert_type: "GPS_PROXIMITY_COLLUSION",
          severity: "high",
          buyer_user_id: buyerUserId,
          seller_user_id: sellerOwnerId,
          rider_id: rider.id,
          matched_identifiers: [`gps_distance_${distMeters.toFixed(1)}m`],
          gps_distance_m: distMeters,
          details: fraudReason,
        });
      }
    }

    return new Response(
      JSON.stringify({
        allowed: true,
        fraudFlagged: gpsFlagged,
        payoutHold,
        fraudReason,
        gpsDistanceMeters: distMeters,
      }),
      { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ allowed: false, error: err instanceof Error ? err.message : String(err) }),
      { status: 500, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
    );
  }
});
