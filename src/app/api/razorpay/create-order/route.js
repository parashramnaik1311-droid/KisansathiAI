import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { createRazorpayOrder, getRazorpayConfig } from "@/lib/razorpay";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = getRazorpayConfig();
  return NextResponse.json({
    configured: cfg.configured,
    mode: cfg.mode,
    keyId: cfg.configured ? cfg.keyId : null,
    payoutsConfigured: cfg.payoutsConfigured,
  });
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "rzp-create-order", max: 20 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Razorpay Order");

  const { user } = await getAuthUserFromRequest(request);

  try {
    const body = await request.json();
    const amount = Number(body?.amount || 0);
    if (!Number.isFinite(amount) || amount < 1) {
      return NextResponse.json(
        { error: "Valid payment amount (>= ₹1) is required.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const purpose = String(body?.purpose || "buyer_order");
    if (purpose === "buyer_wallet_topup") {
      return NextResponse.json(
        {
          error: "Buyer Wallet is refund-only and does not accept manual top-ups.",
          code: "BUYER_WALLET_REFUND_ONLY",
        },
        { status: 403 }
      );
    }
    const receipt = String(
      body?.receipt || `MK-${Date.now().toString(36).toUpperCase()}`
    ).slice(0, 40);

    const rzpResult = await createRazorpayOrder({
      amountInr: amount,
      receipt,
      notes: {
        purpose,
        user_id: user?.id || "guest",
        shop_id: String(body?.shopId || ""),
      },
    });

    try {
      await supabase.from("razorpay_transactions").insert({
        app_source: "buyer_order",
        user_id: user?.id || null,
        razorpay_order_id: rzpResult.order.id,
        amount,
        currency: "INR",
        status: "created",
        notes: { purpose, receipt, mode: rzpResult.mode },
      });
    } catch {}

    return NextResponse.json({
      ok: true,
      configured: rzpResult.configured,
      mode: rzpResult.mode,
      keyId: rzpResult.keyId,
      order: rzpResult.order,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to initialize Razorpay order" },
      { status: 500 }
    );
  }
}
