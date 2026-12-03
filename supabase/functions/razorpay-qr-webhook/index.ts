// Supabase Edge Function: razorpay-qr-webhook
// Verifies x-razorpay-signature via HMAC-SHA256 and idempotently settles
// Me-Kisan OS Dynamic UPI QR "Pay on Delivery" orders into Supabase orders.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-razorpay-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function constantTimeEqualHex(a: string, b: string): boolean {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  if (!normA || normA.length !== normB.length) return false;
  let diff = 0;
  for (let i = 0; i < normA.length; i += 1) {
    diff |= normA.charCodeAt(i) ^ normB.charCodeAt(i);
  }
  return diff === 0;
}

async function computeHmacSha256Hex(secret: string, rawBody: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuffer = await crypto.subtle.sign("HMAC", key, encoder.encode(rawBody));
  return Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const webhookSecret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET") ?? "";

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: "Supabase service credentials missing" }, 500);
    }
    if (!webhookSecret) {
      return jsonResponse({ error: "RAZORPAY_WEBHOOK_SECRET not configured" }, 500);
    }

    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature") ?? "";
    if (!signature) {
      return jsonResponse({ error: "Missing x-razorpay-signature header" }, 401);
    }

    const expectedHex = await computeHmacSha256Hex(webhookSecret, rawBody);
    if (!constantTimeEqualHex(expectedHex, signature)) {
      return jsonResponse({ error: "Invalid webhook signature" }, 401);
    }

    const body = JSON.parse(rawBody) as {
      event?: string;
      payload?: {
        qr_code?: { entity?: Record<string, unknown> };
        payment?: { entity?: Record<string, unknown> };
      };
    };

    const eventName = String(body.event || "");
    const qrEntity = body.payload?.qr_code?.entity ?? {};
    const paymentEntity = body.payload?.payment?.entity ?? {};
    const qrNotes = (qrEntity.notes as Record<string, unknown> | undefined) ?? {};
    const payNotes = (paymentEntity.notes as Record<string, unknown> | undefined) ?? {};

    const orderId = String(qrNotes.order_id || payNotes.order_id || "").trim();
    const qrId = String(qrEntity.id || paymentEntity.qr_code_id || "").trim();
    const paymentId = String(paymentEntity.id || "").trim();
    const nowIso = new Date().toISOString();

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Only process payment completion or explicit failure events
    if (eventName === "qr_code.credited" || eventName === "payment.captured") {
      let order: Record<string, unknown> | null = null;

      if (orderId) {
        const res = await supabase.from("orders").select("*").eq("id", orderId).maybeSingle();
        order = (res.data as Record<string, unknown> | null) ?? null;
      }
      if (!order && qrId) {
        const res = await supabase
          .from("orders")
          .select("*")
          .eq("razorpay_qr_id", qrId)
          .maybeSingle();
        order = (res.data as Record<string, unknown> | null) ?? null;
      }

      if (!order) {
        return jsonResponse({ ok: true, ignored: true, reason: "Order not found for webhook" });
      }

      if (
        String(order.payment_status || "").toUpperCase() === "PAID" &&
        order.payment_collected === true
      ) {
        return jsonResponse({ ok: true, idempotent: true, orderId: order.id });
      }

      const resolvedOrderId = String(order.id);
      const { error: updErr } = await supabase
        .from("orders")
        .update({
          payment_status: "PAID",
          payment_method: "COD_UPI_QR",
          payment_collected: true,
          payment_collected_at: nowIso,
          razorpay_payment_id: paymentId || order.razorpay_payment_id || null,
          payment_reference: paymentId || qrId || order.payment_reference || null,
          payment_gateway: "razorpay_dynamic_qr",
          updated_at: nowIso,
        })
        .eq("id", resolvedOrderId);

      if (updErr) {
        return jsonResponse({ error: updErr.message }, 500);
      }

      try {
        await supabase.from("order_tracking_events").insert({
          order_id: resolvedOrderId,
          event_type: "PAYMENT_COLLECTED",
          partner_id: (order.delivery_partner_id as string | null) ?? null,
          note: `Razorpay Dynamic UPI QR paid into Me-Kisan OS company account (${paymentId || qrId}).`,
          created_at: nowIso,
        });
      } catch {
        // Non-fatal if tracking events table is absent
      }

      try {
        const amountRupees =
          typeof paymentEntity.amount === "number"
            ? Number((paymentEntity.amount / 100).toFixed(2))
            : Number(order.total_amount ?? 0);
        if (paymentId) {
          await supabase.from("razorpay_transactions").upsert(
            {
              app_source: "cod_upi_qr",
              order_id: resolvedOrderId,
              partner_id: (order.delivery_partner_id as string | null) ?? null,
              razorpay_payment_id: paymentId,
              amount: amountRupees,
              currency: "INR",
              status: "paid",
              method: String(paymentEntity.method || "upi"),
              notes: qrNotes,
              raw_payload: body as unknown as Record<string, unknown>,
              updated_at: nowIso,
            },
            { onConflict: "razorpay_payment_id" }
          );
        }
      } catch {
        // Ignore audit insert errors
      }

      return jsonResponse({
        ok: true,
        event: eventName,
        orderId: resolvedOrderId,
        paymentId: paymentId || null,
      });
    }

    if (eventName === "payment.failed" && orderId) {
      await supabase
        .from("orders")
        .update({
          payment_status: "FAILED",
          updated_at: nowIso,
        })
        .eq("id", orderId)
        .neq("payment_status", "PAID");

      return jsonResponse({ ok: true, event: eventName, orderId, paymentStatus: "FAILED" });
    }

    return jsonResponse({ ok: true, ignored: true, event: eventName });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Webhook processing failed" },
      500
    );
  }
});
