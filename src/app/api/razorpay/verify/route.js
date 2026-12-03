import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { getRazorpayConfig, verifyRazorpaySignature } from "@/lib/razorpay";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "rzp-verify", max: 30 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Razorpay Verify");

  const { user } = await getAuthUserFromRequest(request);

  try {
    const body = await request.json();
    const orderId = String(body?.razorpay_order_id || "").trim();
    const paymentId = String(body?.razorpay_payment_id || "").trim();
    const signature = String(body?.razorpay_signature || "").trim();

    if (!orderId || !paymentId || !signature) {
      return NextResponse.json(
        { error: "Missing Razorpay payment verification fields.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const cfg = getRazorpayConfig();
    if (!cfg.configured) {
      return NextResponse.json(
        {
          error: "Razorpay live/test keys are not configured on this server yet.",
          code: "RAZORPAY_NOT_CONFIGURED",
        },
        { status: 503 }
      );
    }

    const valid = verifyRazorpaySignature({ orderId, paymentId, signature });
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid Razorpay payment signature.", code: "RAZORPAY_SIGNATURE_INVALID" },
        { status: 400 }
      );
    }

    try {
      await supabase
        .from("razorpay_transactions")
        .update({
          razorpay_payment_id: paymentId,
          razorpay_signature: signature,
          status: "verified",
          updated_at: new Date().toISOString(),
        })
        .eq("razorpay_order_id", orderId);
    } catch {}

    return NextResponse.json({
      ok: true,
      verified: true,
      orderId,
      paymentId,
      userId: user?.id || null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Razorpay verification failed" },
      { status: 400 }
    );
  }
}
