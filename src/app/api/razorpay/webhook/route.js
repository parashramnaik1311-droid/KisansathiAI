import { NextResponse } from "next/server";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";
import { getSupabaseAdminClient, missingSupabaseResponse } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Razorpay Webhook");

  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");

  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return NextResponse.json(
      { error: "Invalid Razorpay webhook signature", code: "INVALID_WEBHOOK_SIGNATURE" },
      { status: 400 }
    );
  }

  try {
    const payload = JSON.parse(rawBody);
    const event = String(payload?.event || "");
    const paymentEntity = payload?.payload?.payment?.entity;
    const rzpOrderId = paymentEntity?.order_id ? String(paymentEntity.order_id) : null;
    const rzpPaymentId = paymentEntity?.id ? String(paymentEntity.id) : null;
    const amountInr = paymentEntity?.amount ? Number(paymentEntity.amount) / 100 : 0;
    const method = paymentEntity?.method ? String(paymentEntity.method) : null;
    const nowIso = new Date().toISOString();

    if (event === "payment.captured" || event === "order.paid") {
      if (rzpOrderId) {
        try {
          await supabase
            .from("razorpay_transactions")
            .update({
              razorpay_payment_id: rzpPaymentId,
              status: "paid",
              method,
              raw_payload: payload,
              updated_at: nowIso,
            })
            .eq("razorpay_order_id", rzpOrderId);

          await supabase
            .from("orders")
            .update({
              payment_status: "paid",
              payment_collected: true,
              payment_collected_at: nowIso,
              payment_reference: rzpPaymentId || rzpOrderId,
              razorpay_payment_id: rzpPaymentId,
              payment_gateway: method === "netbanking" ? "razorpay_netbanking" : "razorpay",
            })
            .eq("razorpay_order_id", rzpOrderId);
        } catch {}
      }
    } else if (event === "payment.failed" && rzpOrderId) {
      try {
        await supabase
          .from("razorpay_transactions")
          .update({
            razorpay_payment_id: rzpPaymentId,
            status: "failed",
            method,
            raw_payload: payload,
            updated_at: nowIso,
          })
          .eq("razorpay_order_id", rzpOrderId);

        await supabase
          .from("orders")
          .update({
            payment_status: "failed",
            razorpay_payment_id: rzpPaymentId,
            updated_at: nowIso,
          })
          .eq("razorpay_order_id", rzpOrderId)
          .neq("payment_status", "paid");
      } catch {}
    } else if (event === "refund.processed" && rzpPaymentId) {
      try {
        await supabase
          .from("razorpay_transactions")
          .update({
            status: "refunded",
            raw_payload: payload,
            updated_at: nowIso,
          })
          .eq("razorpay_payment_id", rzpPaymentId);
      } catch {}
    }

    return NextResponse.json({ ok: true, event, amountInr });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook error" },
      { status: 400 }
    );
  }
}
