import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { DEFAULT_PLATFORM_CONFIG } from "@/lib/billing";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";
import {
  getSellerBankDetails,
  getSellerBankPlainForPayout,
  getSellerRejectionPenalties,
  insertSellerWithdrawal,
  listSellerWithdrawals,
  saveSellerBankDetails,
} from "@/lib/walletStore";
import { getRazorpayConfig, initiateRazorpayXPayout } from "@/lib/razorpay";
import { reconcileAndComputeSellerReferralBonuses } from "@/lib/referral";

export const dynamic = "force-dynamic";

async function computeSellerWalletSummary(supabase, userId) {
  let shopList = [];
  const primaryShops = await supabase
    .from("agro_shops")
    .select("id, shop_name, owner_name, phone, village, verified, seller_rejection_count")
    .eq("owner_user_id", userId);
  if (!primaryShops.error && Array.isArray(primaryShops.data)) {
    shopList = primaryShops.data;
  } else {
    const fallbackShops = await supabase
      .from("agro_shops")
      .select("id, shop_name, owner_name, phone, village, verified")
      .eq("owner_user_id", userId);
    shopList = Array.isArray(fallbackShops.data) ? fallbackShops.data : [];
  }

  const shopIds = shopList.map((s) => s.id);
  const sellerRejectionCount = shopList.reduce(
    (sum, s) => sum + Number(s.seller_rejection_count || 0),
    0
  );

  let orders = [];
  if (shopIds.length > 0) {
    const { data: ordRows } = await supabase
      .from("orders")
      .select(
        "id, order_code, total_amount, item_total, delivery_fee, platform_fee, seller_payout, commission_amount, status, payment_method, payment_collected, created_at"
      )
      .in("shop_id", shopIds)
      .order("created_at", { ascending: false })
      .limit(200);
    orders = Array.isArray(ordRows) ? ordRows : [];
  }

  const activeOrders = orders.filter((o) => {
    const code = String(o.order_code || "").toUpperCase();
    return (
      !code.startsWith("ENQ-") &&
      o.status !== "cancelled" &&
      o.status !== "rejected"
    );
  });

  let onlineEarnings = 0;
  let codOrderSales = 0;

  for (const ord of activeOrders) {
    const itemTot =
      typeof ord.item_total === "number" && ord.item_total > 0
        ? ord.item_total
        : Math.max(
            0,
            Number(ord.total_amount || 0) -
              Number(ord.delivery_fee || 0) -
              Number(ord.platform_fee || 0)
          );
    const defaultComm =
      Math.round(((itemTot * DEFAULT_PLATFORM_CONFIG.default_commission_percentage) / 100) * 100) /
      100;
    const netSellerAmt =
      typeof ord.seller_payout === "number" && ord.seller_payout > 0
        ? ord.seller_payout
        : Math.max(0, Math.round((itemTot - Number(ord.commission_amount ?? defaultComm)) * 100) / 100);

    const isPrepaidOnline =
      Boolean(ord.payment_collected) ||
      ord.payment_method === "upi_qr" ||
      ord.payment_method === "razorpay" ||
      ord.payment_method === "netbanking" ||
      ord.payment_method === "wallet";

    if (isPrepaidOnline) {
      onlineEarnings += netSellerAmt;
    } else {
      codOrderSales += netSellerAmt;
    }
  }

  onlineEarnings = Math.round(onlineEarnings * 100) / 100;
  codOrderSales = Math.round(codOrderSales * 100) / 100;

  const [{ bankConfigured, bankSummary }, withdrawals, penaltyInfo, referralInfo] = await Promise.all([
    getSellerBankDetails(supabase, userId),
    listSellerWithdrawals(supabase, userId),
    getSellerRejectionPenalties(supabase, userId),
    reconcileAndComputeSellerReferralBonuses(supabase, userId),
  ]);

  const totalWithdrawn =
    Math.round(
      withdrawals
        .filter((w) => w.status !== "failed")
        .reduce((sum, w) => sum + Number(w.amount || 0), 0) * 100
    ) / 100;

  const penaltyDeductions = penaltyInfo.totalPenalties;
  const referralBonusTotal = referralInfo.totalBonus || 0;

  const availableBalance = Math.max(
    0,
    Math.round((onlineEarnings + referralBonusTotal - totalWithdrawn - penaltyDeductions) * 100) / 100
  );

  const hasShopProfile = shopList.some(
    (s) => Boolean(s.owner_name?.trim()) && Boolean(s.phone?.trim()) && Boolean(s.village?.trim())
  );
  const hasVerifiedShop = shopList.some((s) => Boolean(s.verified));

  const rzpCfg = getRazorpayConfig();

  return {
    availableBalance,
    onlineEarnings,
    referralBonusTotal,
    referralBonuses: referralInfo.bonuses,
    referralClaim: referralInfo.claim,
    codOrderSales,
    totalWithdrawn,
    penaltyDeductions,
    penalties: penaltyInfo.penalties,
    sellerRejectionCount,
    bankConfigured,
    bankSummary,
    hasShopProfile,
    hasVerifiedShop,
    withdrawals,
    razorpayConfigured: rzpCfg.configured,
    razorpayPayoutReady: rzpCfg.payoutsConfigured,
  };
}

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "seller-wallet-get", max: 60 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Seller Wallet");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required.", code: "UNAUTHORIZED" }, { status: 401 });
  }

  const summary = await computeSellerWalletSummary(supabase, user.id);
  return NextResponse.json(summary);
}

export async function PATCH(request) {
  const limit = checkRateLimit(request, { keyPrefix: "seller-wallet-patch", max: 20 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Seller Wallet");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required.", code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const preCheck = await computeSellerWalletSummary(supabase, user.id);
    if (preCheck.hasShopProfile && !preCheck.hasVerifiedShop) {
      return NextResponse.json(
        {
          error:
            "Seller Wallet Locked: Upload your Shop KYC documents and wait for Admin approval before adding bank details.",
          code: "SELLER_KYC_PENDING",
        },
        { status: 403 }
      );
    }
    const body = await request.json();
    const accountHolder = String(body?.account_holder || "").trim();
    const rawAcc = String(body?.account_number || "").replace(/\s+/g, "");
    const accountNumber = rawAcc.includes("•") ? "" : rawAcc.replace(/\D/g, "");
    const ifsc = String(body?.ifsc || "").trim().toUpperCase();
    const bankName = String(body?.bank_name || "").trim();

    if (!accountHolder || accountHolder.length < 2) {
      return NextResponse.json(
        { error: "Account holder name is required.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }
    if (!accountNumber || accountNumber.length < 6) {
      return NextResponse.json(
        { error: "Valid bank account number (min 6 digits) is required.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
      return NextResponse.json(
        { error: "Enter valid 11-character IFSC code (e.g. SBIN0001234).", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    await saveSellerBankDetails(supabase, user.id, {
      accountHolder,
      accountNumber,
      ifsc,
      bankName,
    });

    const summary = await computeSellerWalletSummary(supabase, user.id);
    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save bank details" },
      { status: 400 }
    );
  }
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "seller-wallet-post", max: 15 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Seller Wallet");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required.", code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const preCheck = await computeSellerWalletSummary(supabase, user.id);
    if (preCheck.hasShopProfile && !preCheck.hasVerifiedShop) {
      return NextResponse.json(
        {
          error:
            "Seller Wallet Locked: Upload your Shop KYC documents and wait for Admin approval before adding bank details.",
          code: "SELLER_KYC_PENDING",
        },
        { status: 403 }
      );
    }
    const body = await request.json();
    const amount = Math.round(Number(body?.amount || 0) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Enter a valid withdrawal amount." }, { status: 400 });
    }

    const summary = await computeSellerWalletSummary(supabase, user.id);
    if (summary.hasShopProfile && !summary.hasVerifiedShop) {
      return NextResponse.json(
        {
          error:
            "Seller Wallet Locked: Withdrawals are disabled until Admin approves your shop KYC documents.",
          code: "SELLER_KYC_PENDING",
        },
        { status: 403 }
      );
    }
    if (!summary.bankConfigured || !summary.bankSummary) {
      return NextResponse.json(
        { error: "Add encrypted bank account details before withdrawing.", code: "BANK_REQUIRED" },
        { status: 400 }
      );
    }
    if (amount > summary.availableBalance) {
      return NextResponse.json(
        { error: `Insufficient balance (₹${summary.availableBalance} available).`, code: "INSUFFICIENT_BALANCE" },
        { status: 400 }
      );
    }

    const refId = `MK-SEL-${Date.now().toString(36).toUpperCase()}`;
    let payoutResult = { mode: "queued_pre_live", payoutId: null, status: "queued" };
    try {
      const plainBank = await getSellerBankPlainForPayout(supabase, user.id);
      if (plainBank) {
        payoutResult = await initiateRazorpayXPayout({
          accountHolder: plainBank.account_holder,
          accountNumber: plainBank.account_number,
          ifsc: plainBank.ifsc,
          amountInr: amount,
          referenceId: refId,
          purpose: "vendor bill",
        });
      }
    } catch {}

    const withdrawal = await insertSellerWithdrawal(supabase, user.id, {
      amount,
      bank_account_holder: summary.bankSummary.account_holder,
      bank_account_number_masked: summary.bankSummary.account_number_masked,
      bank_ifsc_masked: summary.bankSummary.ifsc_masked,
      bank_name: summary.bankSummary.bank_name,
      reference_id: payoutResult.payoutId || refId,
    });

    const updated = await computeSellerWalletSummary(supabase, user.id);
    return NextResponse.json(
      { ok: true, withdrawal, razorpayPayout: payoutResult, ...updated },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process withdrawal" },
      { status: 400 }
    );
  }
}
