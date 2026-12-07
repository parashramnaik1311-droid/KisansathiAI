import type { SupabaseClient, User } from "@supabase/supabase-js";
import { normEmail, normPhone10 } from "./antiFraud";

export type ReferralRole = "buyer" | "seller" | "partner";

export interface ReferralProgramSettings {
  referral_enabled: boolean;
  buyer_referral_enabled: boolean;
  buyer_referral_discount_pct: number;
  buyer_referral_max_discount: number;
  buyer_referral_min_order: number;
  seller_referral_enabled: boolean;
  seller_referral_bonus_pct: number;
  seller_referral_max_bonus: number;
  partner_referral_enabled: boolean;
  partner_referral_bonus_amount: number;
  referrer_bonus_enabled: boolean;
  referral_bonus_referrer: number;
}

export const DEFAULT_REFERRAL_SETTINGS: ReferralProgramSettings = {
  referral_enabled: true,
  buyer_referral_enabled: true,
  buyer_referral_discount_pct: 10,
  buyer_referral_max_discount: 500,
  buyer_referral_min_order: 0,
  seller_referral_enabled: true,
  seller_referral_bonus_pct: 10,
  seller_referral_max_bonus: 1000,
  partner_referral_enabled: true,
  partner_referral_bonus_amount: 25,
  referrer_bonus_enabled: false,
  referral_bonus_referrer: 50,
};

export interface ReferralClaimRow {
  id: string;
  referral_code: string;
  referrer_user_id: string | null;
  referrer_role: ReferralRole | null;
  referee_user_id: string;
  referee_role: ReferralRole;
  shop_id: string | null;
  partner_id: string | null;
  reward_type: "buyer_next_order_pct" | "seller_bonus_pct" | "partner_bonus_flat";
  configured_value: number;
  max_cap_amount: number;
  status: "pending" | "applied" | "rewarded" | "cancelled";
  order_id: string | null;
  reward_amount: number;
  referrer_reward_amount: number;
  referrer_rewarded: boolean;
  note: string | null;
  claimed_at: string;
  rewarded_at: string | null;
}

export function isMissingReferralSchemaError(err?: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = String(err.code || "").toUpperCase();
  if (code === "PGRST205" || code === "PGRST204" || code === "42P01" || code === "42703") {
    return true;
  }
  const msg = String(err.message || "").toLowerCase();
  return msg.includes("does not exist") || msg.includes("schema cache") || msg.includes("could not find");
}

export function buildDeterministicReferralCode(seedId: string, role: ReferralRole): string {
  const clean = String(seedId || "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 6)
    .toUpperCase();
  const suffix = clean || "2026";
  if (role === "partner") return `MK-${suffix}`;
  if (role === "seller") return `MKSELL-${suffix}`;
  return `MKBUY-${suffix}`;
}

export function normalizeReferralSettingsRow(row?: Record<string, unknown> | null): ReferralProgramSettings {
  if (!row) return { ...DEFAULT_REFERRAL_SETTINGS };
  const num = (key: string, def: number, min = 0, max = 100000) => {
    const raw = row[key];
    if (raw === undefined || raw === null || raw === "") return def;
    const v = Number(raw);
    if (!Number.isFinite(v)) return def;
    return Math.max(min, Math.min(max, v));
  };
  const bool = (key: string, def: boolean) =>
    typeof row[key] === "boolean" ? (row[key] as boolean) : def;

  return {
    referral_enabled: bool("referral_enabled", DEFAULT_REFERRAL_SETTINGS.referral_enabled),
    buyer_referral_enabled: bool("buyer_referral_enabled", DEFAULT_REFERRAL_SETTINGS.buyer_referral_enabled),
    buyer_referral_discount_pct: num(
      "buyer_referral_discount_pct",
      DEFAULT_REFERRAL_SETTINGS.buyer_referral_discount_pct,
      0,
      100
    ),
    buyer_referral_max_discount: num(
      "buyer_referral_max_discount",
      DEFAULT_REFERRAL_SETTINGS.buyer_referral_max_discount,
      0,
      50000
    ),
    buyer_referral_min_order: num(
      "buyer_referral_min_order",
      DEFAULT_REFERRAL_SETTINGS.buyer_referral_min_order,
      0,
      50000
    ),
    seller_referral_enabled: bool("seller_referral_enabled", DEFAULT_REFERRAL_SETTINGS.seller_referral_enabled),
    seller_referral_bonus_pct: num(
      "seller_referral_bonus_pct",
      DEFAULT_REFERRAL_SETTINGS.seller_referral_bonus_pct,
      0,
      100
    ),
    seller_referral_max_bonus: num(
      "seller_referral_max_bonus",
      DEFAULT_REFERRAL_SETTINGS.seller_referral_max_bonus,
      0,
      50000
    ),
    partner_referral_enabled: bool("partner_referral_enabled", DEFAULT_REFERRAL_SETTINGS.partner_referral_enabled),
    partner_referral_bonus_amount: num(
      "partner_referral_bonus_amount",
      DEFAULT_REFERRAL_SETTINGS.partner_referral_bonus_amount,
      0,
      10000
    ),
    referrer_bonus_enabled: bool("referrer_bonus_enabled", DEFAULT_REFERRAL_SETTINGS.referrer_bonus_enabled),
    referral_bonus_referrer: num(
      "referral_bonus_referrer",
      DEFAULT_REFERRAL_SETTINGS.referral_bonus_referrer,
      0,
      10000
    ),
  };
}

export async function loadReferralSettings(supabase: SupabaseClient): Promise<ReferralProgramSettings> {
  try {
    const { data, error } = await supabase
      .from("app_system_settings")
      .select("*")
      .eq("setting_key", "default")
      .maybeSingle();
    if (error || !data) return { ...DEFAULT_REFERRAL_SETTINGS };
    return normalizeReferralSettingsRow(data as Record<string, unknown>);
  } catch {
    return { ...DEFAULT_REFERRAL_SETTINGS };
  }
}

export async function ensureUserReferralCode(
  supabase: SupabaseClient,
  params: {
    userId: string;
    role: ReferralRole;
    shopId?: string | null;
    partnerId?: string | null;
  }
): Promise<string> {
  const seed = params.role === "partner" && params.partnerId ? params.partnerId : params.userId;
  const fallbackCode = buildDeterministicReferralCode(seed, params.role);

  try {
    const { data: existing, error } = await supabase
      .from("referral_codes")
      .select("code")
      .eq("user_id", params.userId)
      .eq("role", params.role)
      .maybeSingle();

    if (!error && existing?.code) {
      return String(existing.code);
    }

    if (error && isMissingReferralSchemaError(error)) {
      return fallbackCode;
    }

    const { data: inserted, error: insErr } = await supabase
      .from("referral_codes")
      .upsert(
        {
          user_id: params.userId,
          role: params.role,
          code: fallbackCode,
          shop_id: params.shopId || null,
          partner_id: params.partnerId || null,
        },
        { onConflict: "user_id,role" }
      )
      .select("code")
      .maybeSingle();

    if (!insErr && inserted?.code) {
      return String(inserted.code);
    }
  } catch {}

  return fallbackCode;
}

export async function resolveReferralCodeOwner(
  supabase: SupabaseClient,
  rawCode: string
): Promise<{
  code: string;
  userId: string;
  role: ReferralRole;
  shopId: string | null;
  partnerId: string | null;
} | null> {
  const cleanCode = String(rawCode || "").trim().toUpperCase().replace(/\s+/g, "");
  if (!cleanCode || cleanCode.length < 4) return null;

  // 1. Check referral_codes table first
  try {
    const { data, error } = await supabase
      .from("referral_codes")
      .select("code, user_id, role, shop_id, partner_id")
      .eq("code", cleanCode)
      .maybeSingle();

    if (!error && data?.user_id) {
      return {
        code: String(data.code),
        userId: String(data.user_id),
        role: (data.role as ReferralRole) || "buyer",
        shopId: data.shop_id ? String(data.shop_id) : null,
        partnerId: data.partner_id ? String(data.partner_id) : null,
      };
    }
  } catch {}

  // 2. Dynamic prefix resolution if owner hasn't opened Refer & Earn page yet
  if (cleanCode.startsWith("MK-")) {
    const suffix = cleanCode.slice(3);
    if (suffix.length >= 4) {
      const { data: partners } = await supabase
        .from("delivery_partners")
        .select("id, user_id")
        .limit(500);
      for (const p of partners || []) {
        if (!p.user_id || !p.id) continue;
        const candidate = buildDeterministicReferralCode(String(p.id), "partner");
        if (candidate === cleanCode) {
          await ensureUserReferralCode(supabase, {
            userId: String(p.user_id),
            role: "partner",
            partnerId: String(p.id),
          });
          return {
            code: cleanCode,
            userId: String(p.user_id),
            role: "partner",
            shopId: null,
            partnerId: String(p.id),
          };
        }
      }
    }
  }

  if (cleanCode.startsWith("MKSELL-")) {
    const { data: shops } = await supabase
      .from("agro_shops")
      .select("id, owner_user_id")
      .not("owner_user_id", "is", null)
      .limit(500);
    for (const s of shops || []) {
      if (!s.owner_user_id) continue;
      const candidate = buildDeterministicReferralCode(String(s.owner_user_id), "seller");
      if (candidate === cleanCode) {
        await ensureUserReferralCode(supabase, {
          userId: String(s.owner_user_id),
          role: "seller",
          shopId: String(s.id),
        });
        return {
          code: cleanCode,
          userId: String(s.owner_user_id),
          role: "seller",
          shopId: String(s.id),
          partnerId: null,
        };
      }
    }
  }

  if (cleanCode.startsWith("MKBUY-") || cleanCode.startsWith("MKSELL-")) {
    const targetRole: ReferralRole = cleanCode.startsWith("MKSELL-") ? "seller" : "buyer";
    try {
      const { data: userList } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
      for (const u of userList?.users || []) {
        const candidate = buildDeterministicReferralCode(u.id, targetRole);
        if (candidate === cleanCode) {
          await ensureUserReferralCode(supabase, {
            userId: u.id,
            role: targetRole,
          });
          return {
            code: cleanCode,
            userId: u.id,
            role: targetRole,
            shopId: null,
            partnerId: null,
          };
        }
      }
    } catch {}
  }

  return null;
}

async function checkAntiFraudSelfReferral(
  supabase: SupabaseClient,
  params: {
    refereeUser: User;
    referrerUserId: string;
    deviceId?: string | null;
    phone?: string | null;
    email?: string | null;
  }
): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (params.refereeUser.id === params.referrerUserId) {
    return { ok: false, reason: "You cannot apply your own referral code." };
  }

  try {
    const [{ data: refSec }, { data: meSec }] = await Promise.all([
      supabase
        .from("user_security_profiles")
        .select("phone_number, email, device_fingerprint_id, bank_account_hash")
        .eq("user_id", params.referrerUserId)
        .maybeSingle(),
      supabase
        .from("user_security_profiles")
        .select("phone_number, email, device_fingerprint_id, bank_account_hash")
        .eq("user_id", params.refereeUser.id)
        .maybeSingle(),
    ]);

    const myPhone = normPhone10(
      params.phone || meSec?.phone_number || params.refereeUser.phone || ""
    );
    const myEmail = normEmail(
      params.email || meSec?.email || params.refereeUser.email || ""
    );
    const myDevice = String(
      params.deviceId || meSec?.device_fingerprint_id || ""
    ).trim();

    if (refSec) {
      if (myPhone && refSec.phone_number && normPhone10(refSec.phone_number) === myPhone) {
        return { ok: false, reason: "Self-referral using the same phone number is not allowed." };
      }
      if (myEmail && refSec.email && normEmail(refSec.email) === myEmail) {
        return { ok: false, reason: "Self-referral using the same email is not allowed." };
      }
      if (myDevice && refSec.device_fingerprint_id && refSec.device_fingerprint_id === myDevice) {
        return { ok: false, reason: "Referral from the same device is not allowed." };
      }
      if (
        meSec?.bank_account_hash &&
        refSec.bank_account_hash &&
        meSec.bank_account_hash === refSec.bank_account_hash
      ) {
        return { ok: false, reason: "Referral using the same bank account is not allowed." };
      }
    }
  } catch {}

  return { ok: true };
}

export async function claimReferralCodeForRole(
  supabase: SupabaseClient,
  params: {
    user: User;
    role: ReferralRole;
    rawCode: string;
    shopId?: string | null;
    partnerId?: string | null;
    deviceId?: string | null;
    phone?: string | null;
    email?: string | null;
  }
): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  code?: string;
  claim?: ReferralClaimRow;
  settings?: ReferralProgramSettings;
}> {
  const settings = await loadReferralSettings(supabase);

  if (!settings.referral_enabled) {
    return {
      ok: false,
      status: 403,
      code: "REFERRAL_DISABLED",
      error: "Referral program is currently turned off by Admin.",
    };
  }

  const roleEnabled =
    params.role === "buyer"
      ? settings.buyer_referral_enabled
      : params.role === "seller"
      ? settings.seller_referral_enabled
      : settings.partner_referral_enabled;

  if (!roleEnabled) {
    return {
      ok: false,
      status: 403,
      code: "ROLE_REFERRAL_DISABLED",
      error: `Referral benefit for ${params.role} app is currently turned off by Admin.`,
    };
  }

  const cleanCode = String(params.rawCode || "").trim().toUpperCase().replace(/\s+/g, "");
  if (!cleanCode || cleanCode.length < 4) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_CODE",
      error: "Please enter a valid referral code.",
    };
  }

  // Check if user already claimed a referral code in this role
  const { data: existingClaim, error: existingErr } = await supabase
    .from("referral_claims")
    .select("*")
    .eq("referee_user_id", params.user.id)
    .eq("referee_role", params.role)
    .maybeSingle();

  if (existingErr && isMissingReferralSchemaError(existingErr)) {
    return {
      ok: false,
      status: 503,
      code: "MIGRATION_REQUIRED",
      error: "Database migration 026_referral_program_system.sql is required.",
    };
  }

  if (existingClaim) {
    return {
      ok: false,
      status: 409,
      code: "ALREADY_CLAIMED",
      error: `Referral code ${existingClaim.referral_code} is already applied on this ${params.role} account.`,
    };
  }

  const owner = await resolveReferralCodeOwner(supabase, cleanCode);
  if (!owner) {
    return {
      ok: false,
      status: 404,
      code: "CODE_NOT_FOUND",
      error: "Referral code not found. Please verify the code with your friend.",
    };
  }

  const fraudCheck = await checkAntiFraudSelfReferral(supabase, {
    refereeUser: params.user,
    referrerUserId: owner.userId,
    deviceId: params.deviceId,
    phone: params.phone,
    email: params.email,
  });
  if (!fraudCheck.ok) {
    return {
      ok: false,
      status: 403,
      code: "SELF_REFERRAL_BLOCKED",
      error: fraudCheck.reason,
    };
  }

  let resolvedShopId = params.shopId || null;
  if (params.role === "seller" && !resolvedShopId) {
    const { data: ownShop } = await supabase
      .from("agro_shops")
      .select("id")
      .eq("owner_user_id", params.user.id)
      .limit(1)
      .maybeSingle();
    if (ownShop?.id) resolvedShopId = String(ownShop.id);
  }

  let resolvedPartnerId = params.partnerId || null;
  if (params.role === "partner" && !resolvedPartnerId) {
    const { data: ownPartner } = await supabase
      .from("delivery_partners")
      .select("id")
      .eq("user_id", params.user.id)
      .maybeSingle();
    if (ownPartner?.id) resolvedPartnerId = String(ownPartner.id);
  }

  const rewardType =
    params.role === "buyer"
      ? "buyer_next_order_pct"
      : params.role === "seller"
      ? "seller_bonus_pct"
      : "partner_bonus_flat";

  const configuredValue =
    params.role === "buyer"
      ? settings.buyer_referral_discount_pct
      : params.role === "seller"
      ? settings.seller_referral_bonus_pct
      : settings.partner_referral_bonus_amount;

  const maxCapAmount =
    params.role === "buyer"
      ? settings.buyer_referral_max_discount
      : params.role === "seller"
      ? settings.seller_referral_max_bonus
      : 0;

  const note =
    params.role === "buyer"
      ? `${configuredValue}% OFF on next order`
      : params.role === "seller"
      ? `${configuredValue}% extra bonus on next completed order`
      : `₹${configuredValue} extra bonus on next completed delivery`;

  const nowIso = new Date().toISOString();
  const { data: inserted, error: insErr } = await supabase
    .from("referral_claims")
    .insert({
      referral_code: owner.code,
      referrer_user_id: owner.userId,
      referrer_role: owner.role,
      referee_user_id: params.user.id,
      referee_role: params.role,
      shop_id: resolvedShopId,
      partner_id: resolvedPartnerId,
      reward_type: rewardType,
      configured_value: configuredValue,
      max_cap_amount: maxCapAmount,
      status: "pending",
      note,
      claimed_at: nowIso,
      updated_at: nowIso,
    })
    .select("*")
    .single();

  if (insErr) {
    return {
      ok: false,
      status: 500,
      code: "DB_ERROR",
      error: insErr.message,
    };
  }

  return {
    ok: true,
    status: 201,
    claim: inserted as ReferralClaimRow,
    settings,
  };
}

export async function getPendingBuyerReferralDiscount(
  supabase: SupabaseClient,
  userId: string | null | undefined,
  itemsSubtotal: number
): Promise<{
  eligible: boolean;
  discountAmount: number;
  discountPct: number;
  minOrderRequired: number;
  claim: ReferralClaimRow | null;
  reason?: string;
}> {
  if (!userId) {
    return {
      eligible: false,
      discountAmount: 0,
      discountPct: 0,
      minOrderRequired: 0,
      claim: null,
    };
  }

  const settings = await loadReferralSettings(supabase);
  if (!settings.referral_enabled || !settings.buyer_referral_enabled || settings.buyer_referral_discount_pct <= 0) {
    return {
      eligible: false,
      discountAmount: 0,
      discountPct: 0,
      minOrderRequired: settings.buyer_referral_min_order,
      claim: null,
      reason: "disabled",
    };
  }

  try {
    const { data: claim, error } = await supabase
      .from("referral_claims")
      .select("*")
      .eq("referee_user_id", userId)
      .eq("referee_role", "buyer")
      .eq("status", "pending")
      .maybeSingle();

    if (error || !claim) {
      return {
        eligible: false,
        discountAmount: 0,
        discountPct: settings.buyer_referral_discount_pct,
        minOrderRequired: settings.buyer_referral_min_order,
        claim: null,
      };
    }

    const subtotal = Math.max(0, Number(itemsSubtotal || 0));
    if (subtotal <= 0 || subtotal < settings.buyer_referral_min_order) {
      return {
        eligible: false,
        discountAmount: 0,
        discountPct: settings.buyer_referral_discount_pct,
        minOrderRequired: settings.buyer_referral_min_order,
        claim: claim as ReferralClaimRow,
        reason: "min_order",
      };
    }

    const rawDiscount = Math.round(((subtotal * settings.buyer_referral_discount_pct) / 100) * 100) / 100;
    const capped =
      settings.buyer_referral_max_discount > 0
        ? Math.min(rawDiscount, settings.buyer_referral_max_discount)
        : rawDiscount;
    const discountAmount = Math.max(0, Math.min(subtotal, Math.round(capped * 100) / 100));

    return {
      eligible: discountAmount > 0,
      discountAmount,
      discountPct: settings.buyer_referral_discount_pct,
      minOrderRequired: settings.buyer_referral_min_order,
      claim: claim as ReferralClaimRow,
    };
  } catch {
    return {
      eligible: false,
      discountAmount: 0,
      discountPct: 0,
      minOrderRequired: 0,
      claim: null,
    };
  }
}

export async function creditOptionalReferrerReward(
  supabase: SupabaseClient,
  claim: ReferralClaimRow,
  settings: ReferralProgramSettings
): Promise<void> {
  if (
    !settings.referral_enabled ||
    !settings.referrer_bonus_enabled ||
    settings.referral_bonus_referrer <= 0 ||
    !claim.referrer_user_id ||
    claim.referrer_rewarded
  ) {
    return;
  }

  const refAmt = Math.round(settings.referral_bonus_referrer * 100) / 100;
  const nowIso = new Date().toISOString();

  try {
    const { data: updated } = await supabase
      .from("referral_claims")
      .update({
        referrer_reward_amount: refAmt,
        referrer_rewarded: true,
        updated_at: nowIso,
      })
      .eq("id", claim.id)
      .eq("referrer_rewarded", false)
      .select("id")
      .maybeSingle();

    if (!updated) return;

    if (claim.referrer_role === "buyer") {
      await supabase.from("buyer_wallet_transactions").insert({
        user_id: claim.referrer_user_id,
        order_id: claim.order_id,
        tx_type: "referral_credit",
        amount: refAmt,
        note: `Referral reward for code ${claim.referral_code}`,
        created_at: nowIso,
      });
    }
  } catch {}
}

/**
 * Idempotently checks if a seller has a pending referral claim and a qualifying delivered order,
 * rewards it once, and returns total seller referral bonuses earned.
 */
export async function reconcileAndComputeSellerReferralBonuses(
  supabase: SupabaseClient,
  sellerUserId: string
): Promise<{
  totalBonus: number;
  claim: ReferralClaimRow | null;
  bonuses: Array<{ id: string; code: string; amount: number; order_id: string | null; rewarded_at: string | null; kind: "referee" | "referrer" }>;
}> {
  try {
    const settings = await loadReferralSettings(supabase);

    const { data: myClaimRow, error: claimErr } = await supabase
      .from("referral_claims")
      .select("*")
      .eq("referee_user_id", sellerUserId)
      .eq("referee_role", "seller")
      .maybeSingle();

    if (claimErr && isMissingReferralSchemaError(claimErr)) {
      return { totalBonus: 0, claim: null, bonuses: [] };
    }

    let myClaim = (myClaimRow as ReferralClaimRow | null) || null;

    if (
      myClaim &&
      myClaim.status === "pending" &&
      settings.referral_enabled &&
      settings.seller_referral_enabled &&
      settings.seller_referral_bonus_pct > 0
    ) {
      const { data: ownedShops } = await supabase
        .from("agro_shops")
        .select("id")
        .eq("owner_user_id", sellerUserId);
      const shopIds = (ownedShops || []).map((s) => s.id).filter(Boolean);

      if (shopIds.length > 0) {
        const { data: deliveredOrders } = await supabase
          .from("orders")
          .select("id, order_code, shop_id, item_total, total_amount, delivery_fee, platform_fee, status, delivery_status, created_at, delivered_at")
          .in("shop_id", shopIds)
          .or("status.eq.delivered,delivery_status.eq.delivered")
          .gte("created_at", myClaim.claimed_at)
          .order("created_at", { ascending: true })
          .limit(20);

        const eligibleOrder = (deliveredOrders || []).find((o) => {
          const code = String(o.order_code || "").toUpperCase();
          return !code.startsWith("ENQ-") && o.status !== "cancelled" && o.status !== "rejected";
        });

        if (eligibleOrder) {
          const itemTot =
            typeof eligibleOrder.item_total === "number" && eligibleOrder.item_total > 0
              ? eligibleOrder.item_total
              : Math.max(
                  0,
                  Number(eligibleOrder.total_amount || 0) -
                    Number(eligibleOrder.delivery_fee || 0) -
                    Number(eligibleOrder.platform_fee || 0)
                );

          if (itemTot > 0) {
            const rawBonus =
              Math.round(((itemTot * settings.seller_referral_bonus_pct) / 100) * 100) / 100;
            const bonus =
              settings.seller_referral_max_bonus > 0
                ? Math.min(rawBonus, settings.seller_referral_max_bonus)
                : rawBonus;
            const nowIso = new Date().toISOString();

            const { data: updatedClaim } = await supabase
              .from("referral_claims")
              .update({
                status: "rewarded",
                order_id: eligibleOrder.id,
                shop_id: eligibleOrder.shop_id,
                configured_value: settings.seller_referral_bonus_pct,
                max_cap_amount: settings.seller_referral_max_bonus,
                reward_amount: bonus,
                rewarded_at: nowIso,
                updated_at: nowIso,
                note: `${settings.seller_referral_bonus_pct}% bonus on order #${eligibleOrder.order_code || String(eligibleOrder.id).slice(0, 6)}`,
              })
              .eq("id", myClaim.id)
              .eq("status", "pending")
              .select("*")
              .maybeSingle();

            if (updatedClaim) {
              myClaim = updatedClaim as ReferralClaimRow;
              try {
                await supabase
                  .from("orders")
                  .update({ seller_referral_bonus: bonus })
                  .eq("id", eligibleOrder.id);
              } catch {}
              await creditOptionalReferrerReward(supabase, myClaim, settings);
            }
          }
        }
      }
    }

    const bonuses: Array<{
      id: string;
      code: string;
      amount: number;
      order_id: string | null;
      rewarded_at: string | null;
      kind: "referee" | "referrer";
    }> = [];

    if (myClaim && myClaim.status === "rewarded" && Number(myClaim.reward_amount || 0) > 0) {
      bonuses.push({
        id: myClaim.id,
        code: myClaim.referral_code,
        amount: Number(myClaim.reward_amount),
        order_id: myClaim.order_id,
        rewarded_at: myClaim.rewarded_at,
        kind: "referee",
      });
    }

    const { data: referrerClaims } = await supabase
      .from("referral_claims")
      .select("id, referral_code, referrer_reward_amount, order_id, rewarded_at")
      .eq("referrer_user_id", sellerUserId)
      .eq("referrer_role", "seller")
      .eq("referrer_rewarded", true)
      .gt("referrer_reward_amount", 0);

    for (const rc of referrerClaims || []) {
      bonuses.push({
        id: String(rc.id),
        code: String(rc.referral_code),
        amount: Number(rc.referrer_reward_amount || 0),
        order_id: rc.order_id ? String(rc.order_id) : null,
        rewarded_at: rc.rewarded_at ? String(rc.rewarded_at) : null,
        kind: "referrer",
      });
    }

    const totalBonus =
      Math.round(bonuses.reduce((s, b) => s + Number(b.amount || 0), 0) * 100) / 100;

    return { totalBonus, claim: myClaim, bonuses };
  } catch {
    return { totalBonus: 0, claim: null, bonuses: [] };
  }
}
