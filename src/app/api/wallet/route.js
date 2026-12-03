import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";
import { creditBuyerWalletTopup, getBuyerWalletState } from "@/lib/walletStore";
import { getRazorpayConfig, verifyRazorpaySignature } from "@/lib/razorpay";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "buyer-wallet-get", max: 60 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Buyer Wallet");

  const rzpCfg = getRazorpayConfig();
  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({
      balance: 0,
      transactions: [],
      withdrawable: false,
      razorpayConfigured: rzpCfg.configured,
      razorpayMode: rzpCfg.mode,
    });
  }

  const wallet = await getBuyerWalletState(supabase, user.id);
  return NextResponse.json({
    balance: wallet.balance,
    transactions: wallet.transactions,
    withdrawable: false,
    razorpayConfigured: rzpCfg.configured,
    razorpayMode: rzpCfg.mode,
  });
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "buyer-wallet-post", max: 20 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Buyer Wallet");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required.", code: "UNAUTHORIZED" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  if (body?.action !== "topup_razorpay") {
    return NextResponse.json(
      {
        error: "Buyer wallet balance cannot be withdrawn. Use it to pay for your next Market order.",
        code: "WITHDRAWAL_NOT_ALLOWED",
      },
      { status: 403 }
    );
  }

  const amount = Math.round(Number(body?.amount || 0) * 100) / 100;
  const rzpOrderId = String(body?.razorpay_order_id || "").trim();
  const rzpPaymentId = String(body?.razorpay_payment_id || "").trim();
  const rzpSignature = String(body?.razorpay_signature || "").trim();

  if (!Number.isFinite(amount) || amount < 1 || amount > 50000) {
    return NextResponse.json(
      { error: "Enter valid top-up amount (₹1 to ₹50,000).", code: "VALIDATION_ERROR" },
      { status: 400 }
    );
  }

  const rzpCfg = getRazorpayConfig();
  if (!rzpCfg.configured) {
    return NextResponse.json(
      { error: "Razorpay keys are not configured yet.", code: "RAZORPAY_NOT_CONFIGURED" },
      { status: 503 }
    );
  }

  if (!verifyRazorpaySignature({ orderId: rzpOrderId, paymentId: rzpPaymentId, signature: rzpSignature })) {
    return NextResponse.json(
      { error: "Invalid Razorpay signature for wallet top-up.", code: "RAZORPAY_SIGNATURE_INVALID" },
      { status: 400 }
    );
  }

  await creditBuyerWalletTopup(supabase, {
    userId: user.id,
    amount,
    paymentId: rzpPaymentId,
    orderId: rzpOrderId,
  });

  try {
    await supabase
      .from("razorpay_transactions")
      .update({
        razorpay_payment_id: rzpPaymentId,
        razorpay_signature: rzpSignature,
        status: "verified",
        updated_at: new Date().toISOString(),
      })
      .eq("razorpay_order_id", rzpOrderId);
  } catch {}

  const updated = await getBuyerWalletState(supabase, user.id);
  return NextResponse.json(
    {
      ok: true,
      balance: updated.balance,
      transactions: updated.transactions,
      withdrawable: false,
      razorpayConfigured: rzpCfg.configured,
      razorpayMode: rzpCfg.mode,
    },
    { status: 201 }
  );
}
