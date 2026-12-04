import { createHash } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptSensitiveValue } from "./crypto";
import { haversineKm, normalizeIndianPhone } from "./geo";

export const DEFAULT_POLICY_CONFIG = {
  buyer_cancellation_fee: 30,
  seller_rejection_penalty: 50,
  partner_cancel_penalty: 50,
  default_cod_limit: 2500,
};

export function hashBankAccountNumber(raw: string | null | undefined): string | null {
  const plain = decryptSensitiveValue(raw).replace(/\D/g, "");
  if (!plain || plain.length < 6) return null;
  return createHash("sha256").update(`mekisan-bank-v1:${plain}`).digest("hex");
}

export function normPhone10(v: unknown): string {
  return normalizeIndianPhone(String(v || "")) || "";
}

export function normEmail(v: unknown): string {
  return String(v || "").trim().toLowerCase();
}

export function normTextId(v: unknown): string {
  return String(v || "").trim().toLowerCase();
}

export async function loadPolicyConfig(supabase: SupabaseClient) {
  try {
    const { data } = await supabase
      .from("platform_config")
      .select("buyer_cancellation_fee, seller_rejection_penalty, partner_cancel_penalty, default_cod_limit")
      .eq("config_key", "default")
      .maybeSingle();
    if (!data) return DEFAULT_POLICY_CONFIG;
    return {
      buyer_cancellation_fee: Number(data.buyer_cancellation_fee ?? DEFAULT_POLICY_CONFIG.buyer_cancellation_fee),
      seller_rejection_penalty: Number(data.seller_rejection_penalty ?? DEFAULT_POLICY_CONFIG.seller_rejection_penalty),
      partner_cancel_penalty: Number(data.partner_cancel_penalty ?? DEFAULT_POLICY_CONFIG.partner_cancel_penalty),
      default_cod_limit: Number(data.default_cod_limit ?? DEFAULT_POLICY_CONFIG.default_cod_limit),
    };
  } catch {
    return DEFAULT_POLICY_CONFIG;
  }
}

export async function syncUserSecurityProfile(
  supabase: SupabaseClient,
  params: {
    userId?: string | null;
    phone?: string | null;
    email?: string | null;
    deviceId?: string | null;
    upiId?: string | null;
    bankAccountHash?: string | null;
    buyerTermsAccepted?: boolean;
    sellerTermsAccepted?: boolean;
  }
) {
  if (!params.userId) return;
  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = {
    user_id: params.userId,
    updated_at: nowIso,
  };
  const phone = normPhone10(params.phone);
  if (phone) patch.phone_number = phone;
  const email = normEmail(params.email);
  if (email) patch.email = email;
  const device = String(params.deviceId || "").trim();
  if (device) patch.device_fingerprint_id = device;
  if (params.upiId && String(params.upiId).trim()) {
    patch.upi_id = String(params.upiId).trim().toLowerCase();
  }
  if (params.bankAccountHash) {
    patch.bank_account_hash = params.bankAccountHash;
  }
  if (params.buyerTermsAccepted) {
    patch.buyer_terms_accepted = true;
    patch.buyer_terms_accepted_at = nowIso;
  }
  if (params.sellerTermsAccepted) {
    patch.seller_terms_accepted = true;
    patch.seller_terms_accepted_at = nowIso;
  }

  try {
    await supabase.from("user_security_profiles").upsert(patch, { onConflict: "user_id" });
  } catch {
    // Non-fatal if migration 014 not yet applied
  }
}

export async function createFraudAlert(
  supabase: SupabaseClient,
  payload: {
    orderId?: string | null;
    alertType: string;
    severity?: "low" | "medium" | "high" | "critical";
    buyerUserId?: string | null;
    sellerUserId?: string | null;
    riderId?: string | null;
    matchedIdentifiers?: string[];
    gpsDistanceM?: number | null;
    details: string;
  }
) {
  try {
    const { data } = await supabase
      .from("admin_fraud_alerts")
      .insert({
        order_id: payload.orderId || null,
        alert_type: payload.alertType,
        severity: payload.severity || "high",
        buyer_user_id: payload.buyerUserId || null,
        seller_user_id: payload.sellerUserId || null,
        rider_id: payload.riderId || null,
        matched_identifiers: payload.matchedIdentifiers || [],
        gps_distance_m: payload.gpsDistanceM ?? null,
        details: payload.details,
      })
      .select("id")
      .maybeSingle();
    return data?.id || null;
  } catch {
    return null;
  }
}

/**
 * Validates that the Buyer and Seller are NOT the same person or linked across
 * user ID, phone, email, device fingerprint, bank account hash, or UPI ID.
 */
export async function validateBuyerSellerSeparation(
  supabase: SupabaseClient,
  params: {
    buyerUserId?: string | null;
    buyerPhone?: string | null;
    buyerEmail?: string | null;
    buyerDeviceId?: string | null;
    shopId: string;
  }
): Promise<{
  allowed: boolean;
  reason?: string;
  matchedIdentifiers: string[];
  shopOwnerId: string | null;
  sellerDeviceId: string | null;
}> {
  const { data: shop } = await supabase
    .from("agro_shops")
    .select("*")
    .eq("id", params.shopId)
    .maybeSingle();

  const shopOwnerId = shop?.owner_user_id ? String(shop.owner_user_id) : null;
  const sellerDeviceId = shop?.device_fingerprint_id ? String(shop.device_fingerprint_id) : null;

  const matched: string[] = [];
  if (params.buyerUserId && shopOwnerId && params.buyerUserId === shopOwnerId) {
    matched.push("user_id (buyer===seller_owner)");
  }

  let buyerSec: Record<string, unknown> | null = null;
  let sellerSec: Record<string, unknown> | null = null;
  let sellerEmail = "";
  try {
    const [bSec, sSec, sUser] = await Promise.all([
      params.buyerUserId
        ? supabase.from("user_security_profiles").select("*").eq("user_id", params.buyerUserId).maybeSingle()
        : Promise.resolve({ data: null }),
      shopOwnerId
        ? supabase.from("user_security_profiles").select("*").eq("user_id", shopOwnerId).maybeSingle()
        : Promise.resolve({ data: null }),
      shopOwnerId
        ? supabase.auth.admin.getUserById(shopOwnerId).catch(() => ({ data: null }))
        : Promise.resolve({ data: null }),
    ]);
    buyerSec = (bSec?.data as Record<string, unknown>) || null;
    sellerSec = (sSec?.data as Record<string, unknown>) || null;
    sellerEmail = normEmail(sUser?.data?.user?.email || sellerSec?.email);
  } catch {}

  const bPhones = new Set([normPhone10(params.buyerPhone), normPhone10(buyerSec?.phone_number)].filter(Boolean));
  const sPhones = new Set(
    [normPhone10(shop?.phone), normPhone10(shop?.whatsapp), normPhone10(sellerSec?.phone_number)].filter(Boolean)
  );
  for (const p of bPhones) {
    if (sPhones.has(p)) matched.push(`phone_number:${p}`);
  }

  const bEmail = normEmail(params.buyerEmail || buyerSec?.email);
  if (bEmail && sellerEmail && bEmail === sellerEmail) {
    matched.push("email");
  }

  const bDevices = new Set([normTextId(params.buyerDeviceId), normTextId(buyerSec?.device_fingerprint_id)].filter(Boolean));
  const sDevices = new Set([normTextId(sellerDeviceId), normTextId(sellerSec?.device_fingerprint_id)].filter(Boolean));
  for (const d of bDevices) {
    if (sDevices.has(d)) matched.push("device_fingerprint_id");
  }

  const bBank = normTextId(buyerSec?.bank_account_hash);
  const sBank = normTextId(shop?.bank_account_hash || sellerSec?.bank_account_hash);
  if (bBank && sBank && bBank === sBank) {
    matched.push("bank_account_number");
  }

  const bUpi = normTextId(buyerSec?.upi_id);
  const sUpi = normTextId(shop?.upi_id || sellerSec?.upi_id);
  if (bUpi && sUpi && bUpi === sUpi) {
    matched.push("upi_id");
  }

  if (matched.length > 0) {
    const reason =
      "Self-order / same-entity order blocked: Buyer and Seller share linked account or device identifiers.";
    await createFraudAlert(supabase, {
      alertType: "SELF_ORDER_BLOCKED",
      severity: "critical",
      buyerUserId: params.buyerUserId || null,
      sellerUserId: shopOwnerId,
      matchedIdentifiers: matched,
      details: `${reason} (${matched.join(", ")})`,
    });
    return {
      allowed: false,
      reason,
      matchedIdentifiers: matched,
      shopOwnerId,
      sellerDeviceId,
    };
  }

  return {
    allowed: true,
    matchedIdentifiers: [],
    shopOwnerId,
    sellerDeviceId,
  };
}

export async function validateSellerBuyerRadiusAndProximity(
  supabase: SupabaseClient,
  params: {
    buyerUserId?: string | null;
    buyerPhone?: string | null;
    buyerDeviceId?: string | null;
    buyerLat: number;
    buyerLng: number;
    deliveryMode: string;
    targetShop: {
      id: string;
      shop_name?: string | null;
      owner_user_id?: string | null;
      lat?: number | null;
      lng?: number | null;
    };
  }
): Promise<{
  allowed: boolean;
  code?: string;
  reason?: string;
  distanceKm?: number | null;
  ownShopName?: string | null;
}> {
  const bPhone = normPhone10(params.buyerPhone);
  const bDev = normTextId(params.buyerDeviceId);

  // 1. Check if this buyer owns (or is linked to) any Seller Agro Shop
  try {
    const orFilters: string[] = [];
    if (params.buyerUserId) orFilters.push(`owner_user_id.eq.${params.buyerUserId}`);
    if (bPhone) {
      orFilters.push(`phone.ilike.%${bPhone}`);
      orFilters.push(`whatsapp.ilike.%${bPhone}`);
    }
    if (bDev) {
      orFilters.push(`device_fingerprint_id.eq.${params.buyerDeviceId}`);
    }

    if (orFilters.length > 0) {
      const { data: linkedShops } = await supabase
        .from("agro_shops")
        .select("id, shop_name, owner_user_id, lat, lng")
        .or(orFilters.join(","))
        .limit(10);

      for (const ownShop of linkedShops || []) {
        if (!ownShop?.id || String(ownShop.id) === String(params.targetShop.id)) continue;
        const sLat = Number(ownShop.lat);
        const sLng = Number(ownShop.lng);
        const kmFromOwn = haversineKm(params.buyerLat, params.buyerLng, sLat, sLng);
        const metersFromOwn = calcMetersBetweenCoords(params.buyerLat, params.buyerLng, sLat, sLng);

        if (kmFromOwn !== null && (kmFromOwn <= 1.0 || (metersFromOwn !== null && metersFromOwn <= 1000))) {
          const distLabel =
            metersFromOwn !== null && metersFromOwn < 1000
              ? `${Math.round(metersFromOwn)}m`
              : `${kmFromOwn.toFixed(2)} km`;
          const reason = `1 km Violated Zone: Seller as Buyer cannot order within 1 km (${distLabel}) of your own Seller Shop "${String(
            ownShop.shop_name || "Your Shop"
          )}". Move beyond 1 km from your shop location to order from other shops.`;

          await createFraudAlert(supabase, {
            alertType: "SELLER_1KM_RADIUS_VIOLATION",
            severity: "high",
            buyerUserId: params.buyerUserId || null,
            sellerUserId: ownShop.owner_user_id ? String(ownShop.owner_user_id) : null,
            gpsDistanceM: metersFromOwn,
            matchedIdentifiers: [
              `own_shop:${String(ownShop.id)}`,
              `target_shop:${String(params.targetShop.id)}`,
              `distance:${distLabel}`,
            ],
            details: reason,
          });

          return {
            allowed: false,
            code: "ANTI_FRAUD_SELLER_RADIUS_BLOCKED",
            reason,
            distanceKm: kmFromOwn,
            ownShopName: ownShop.shop_name ? String(ownShop.shop_name) : null,
          };
        }
      }
    }
  } catch {
    // Graceful fallback if query fails
  }

  // 2. If Buyer GPS & Target Seller Shop GPS are identical (<= 50m) on a Delivery order, block same-spot fake delivery
  if (params.deliveryMode === "delivery") {
    const tLat = Number(params.targetShop.lat);
    const tLng = Number(params.targetShop.lng);
    const metersToTarget = calcMetersBetweenCoords(params.buyerLat, params.buyerLng, tLat, tLng);
    if (metersToTarget !== null && metersToTarget <= 50) {
      const reason = `Same Location Blocked: Buyer delivery GPS and Seller shop "${String(
        params.targetShop.shop_name || "Shop"
      )}" are at the exact same location (${Math.round(
        metersToTarget
      )}m). Delivery orders from the shop's own location are restricted.`;

      await createFraudAlert(supabase, {
        alertType: "SAME_LOCATION_ORDER_BLOCKED",
        severity: "high",
        buyerUserId: params.buyerUserId || null,
        sellerUserId: params.targetShop.owner_user_id
          ? String(params.targetShop.owner_user_id)
          : null,
        gpsDistanceM: metersToTarget,
        matchedIdentifiers: [
          `target_shop:${String(params.targetShop.id)}`,
          `gps_overlap:${Math.round(metersToTarget)}m`,
        ],
        details: reason,
      });

      return {
        allowed: false,
        code: "ANTI_FRAUD_SAME_LOCATION_BLOCKED",
        reason,
        distanceKm: Math.round((metersToTarget / 1000) * 100) / 100,
      };
    }
  }

  return { allowed: true };
}

export function calcMetersBetweenCoords(
  lat1?: number | null,
  lng1?: number | null,
  lat2?: number | null,
  lng2?: number | null
): number | null {
  const km = haversineKm(lat1, lng1, lat2, lng2);
  if (km === null || !Number.isFinite(km)) return null;
  return Math.round(km * 1000 * 10) / 10;
}

export function isValidGstOrAgroLicense(val: string | null | undefined, shopType: string): boolean {
  const clean = String(val || "").trim().toUpperCase();
  if (!clean) return shopType === "nursery";
  const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  const licenseRegex = /^[A-Z0-9\-\/]{6,25}$/;
  return gstRegex.test(clean) || licenseRegex.test(clean);
}
