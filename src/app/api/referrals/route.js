import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  claimReferralCodeForRole,
  ensureUserReferralCode,
  isMissingReferralSchemaError,
  loadReferralSettings,
  reconcileAndComputeSellerReferralBonuses,
} from "@/lib/referral";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "referrals-get", max: 120 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Referrals");

  const { searchParams } = new URL(request.url);
  const roleParam = (searchParams.get("role") || "all").toLowerCase();

  const settings = await loadReferralSettings(supabase);
  const { user } = await getAuthUserFromRequest(request);

  if (!user) {
    return NextResponse.json(
      {
        settings,
        authenticated: false,
        buyer: null,
        seller: null,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  let ownShopId = null;
  try {
    const { data: ownShop } = await supabase
      .from("agro_shops")
      .select("id")
      .eq("owner_user_id", user.id)
      .limit(1)
      .maybeSingle();
    if (ownShop?.id) ownShopId = String(ownShop.id);
  } catch {}

  const [buyerCode, sellerCode] = await Promise.all([
    ensureUserReferralCode(supabase, { userId: user.id, role: "buyer" }),
    ensureUserReferralCode(supabase, {
      userId: user.id,
      role: "seller",
      shopId: ownShopId,
    }),
  ]);

  let buyerClaim = null;
  let sellerClaim = null;
  let buyerReferredCount = 0;
  let sellerReferredCount = 0;
  let migrationMissing = false;

  try {
    const [claimsRes, referredRes] = await Promise.all([
      supabase
        .from("referral_claims")
        .select("*")
        .eq("referee_user_id", user.id),
      supabase
        .from("referral_claims")
        .select("id, referrer_role, status")
        .eq("referrer_user_id", user.id),
    ]);

    if (claimsRes.error && isMissingReferralSchemaError(claimsRes.error)) {
      migrationMissing = true;
    } else {
      for (const row of claimsRes.data || []) {
        if (row.referee_role === "buyer") buyerClaim = row;
        if (row.referee_role === "seller") sellerClaim = row;
      }
    }

    if (!referredRes.error && Array.isArray(referredRes.data)) {
      for (const r of referredRes.data) {
        if (r.status === "cancelled") continue;
        if (r.referrer_role === "seller") sellerReferredCount += 1;
        else buyerReferredCount += 1;
      }
    }
  } catch {}

  let sellerBonusSummary = { totalBonus: 0, bonuses: [] };
  if (roleParam === "seller" || roleParam === "all") {
    const reconciled = await reconcileAndComputeSellerReferralBonuses(supabase, user.id);
    sellerBonusSummary = {
      totalBonus: reconciled.totalBonus,
      bonuses: reconciled.bonuses,
    };
    if (reconciled.claim) {
      sellerClaim = reconciled.claim;
    }
  }

  return NextResponse.json(
    {
      settings,
      authenticated: true,
      migrationMissing,
      buyer: {
        ownCode: buyerCode,
        claim: buyerClaim,
        referredCount: buyerReferredCount,
      },
      seller: {
        ownCode: sellerCode,
        claim: sellerClaim,
        referredCount: sellerReferredCount,
        totalBonusEarned: sellerBonusSummary.totalBonus,
        bonuses: sellerBonusSummary.bonuses,
      },
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "referrals-post", max: 20 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Referrals");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json(
      { error: "Sign in required to apply a referral code.", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const role = body?.role === "seller" ? "seller" : "buyer";
    const rawCode = String(body?.referral_code ?? body?.code ?? "").trim();
    const shopId = body?.shop_id ? String(body.shop_id).trim() : null;
    const deviceId =
      String(body?.device_fingerprint_id || request.headers.get("x-device-id") || "").trim() ||
      null;
    const phone = body?.phone ? String(body.phone).trim() : null;

    const result = await claimReferralCodeForRole(supabase, {
      user,
      role,
      rawCode,
      shopId,
      deviceId,
      phone,
      email: user.email || null,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, code: result.code },
        { status: result.status }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        claim: result.claim,
        settings: result.settings,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to apply referral code." },
      { status: 400 }
    );
  }
}
