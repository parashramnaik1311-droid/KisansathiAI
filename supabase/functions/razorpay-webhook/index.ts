// Supabase Edge Function: razorpay-webhook
// Server-to-server webhook backup verifying X-Razorpay-Signature (HMAC-SHA256)
// for payment.captured and payment.failed events to guarantee Net Banking confirmation
// even if the mobile client drops connection during bank redirection.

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
    const signature =
      req.headers.get("x-razorpay-signature") ?? req.headers.get("X-Razorpay-Signature") ?? "";
    if (!signature) {
      return jsonResponse({ error: "Missing X-Razorpay-Signature header" }, 401);
    }

    const expectedHex = await computeHmacSha256Hex(webhookSecret, rawBody);
    if (!constantTimeEqualHex(expectedHex, signature)) {
      return jsonResponse({ error: "Invalid webhook signature" }, 401);
    }

    const body = JSON.parse(rawBody) as {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            amount?: number;
            method?: string;
            bank?: string;
            error_description?: string;
            notes?: Record<string, unknown>;
          };
        };
      };
    };

    const eventName = String(body.event || "");
    const paymentEntity = body.payload?.payment?.entity;
    const rzpOrderId = String(paymentEntity?.order_id || "").trim();
    const rzpPaymentId = String(paymentEntity?.id || "").trim();
    const nowIso = new Date().toISOString();

    if (!rzpOrderId) {
      return jsonResponse({ ok: true, ignored: true, reason: "No razorpay order_id on payload" });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: order } = await supabase
      .from("orders")
      .select("*")
      .eq("razorpay_order_id", rzpOrderId)
      .maybeSingle();

    if (eventName === "payment.captured" || eventName === "order.paid") {
      if (order) {
        const alreadyPaid =
          String(order.payment_status || "").toLowerCase() === "paid" &&
          order.payment_collected === true;

        if (!alreadyPaid) {
          await supabase
            .from("orders")
            .update({
              payment_status: "paid",
              payment_method: order.payment_method || String(paymentEntity?.method || "netbanking"),
              bank_code: order.bank_code || order.selected_bank_code || paymentEntity?.bank || null,
              selected_bank_code: order.selected_bank_code || order.bank_code || paymentEntity?.bank || null,
              payment_collected: true,
              payment_collected_at: nowIso,
              razorpay_payment_id: rzpPaymentId || order.razorpay_payment_id || null,
              payment_reference: rzpPaymentId || order.payment_reference || null,
              payment_gateway: "razorpay_netbanking",
              updated_at: nowIso,
            })
            .eq("id", order.id);
        }
      }

      try {
        await supabase.from("razorpay_transactions").upsert(
          {
            app_source: "buyer_order",
            order_id: order?.id ?? null,
            user_id: order?.farmer_user_id ?? null,
            razorpay_order_id: rzpOrderId,
            razorpay_payment_id: rzpPaymentId || undefined,
            amount:
              typeof paymentEntity?.amount === "number"
                ? Number((paymentEntity.amount / 100).toFixed(2))
                : Number(order?.total_amount ?? 0),
            currency: "INR",
            status: "paid",
            method: String(paymentEntity?.method || "netbanking"),
            notes: paymentEntity?.notes ?? {},
            raw_payload: body as unknown as Record<string, unknown>,
            updated_at: nowIso,
          },
          { onConflict: "razorpay_payment_id" }
        );
      } catch {}

      return jsonResponse({ ok: true, event: eventName, orderId: order?.id ?? null, status: "paid" });
    }

    if (eventName === "payment.failed") {
      if (order && String(order.payment_status || "").toLowerCase() !== "paid") {
        await supabase
          .from("orders")
          .update({
            payment_status: "failed",
            razorpay_payment_id: rzpPaymentId || order.razorpay_payment_id || null,
            updated_at: nowIso,
          })
          .eq("id", order.id);
      }

      try {
        if (rzpPaymentId) {
          await supabase.from("razorpay_transactions").upsert(
            {
              app_source: "buyer_order",
              order_id: order?.id ?? null,
              user_id: order?.farmer_user_id ?? null,
              razorpay_order_id: rzpOrderId,
              razorpay_payment_id: rzpPaymentId,
              amount:
                typeof paymentEntity?.amount === "number"
                  ? Number((paymentEntity.amount / 100).toFixed(2))
                  : Number(order?.total_amount ?? 0),
              currency: "INR",
              status: "failed",
              method: String(paymentEntity?.method || "netbanking"),
              raw_payload: body as unknown as Record<string, unknown>,
              updated_at: nowIso,
            },
            { onConflict: "razorpay_payment_id" }
          );
        }
      } catch {}

      return jsonResponse({
        ok: true,
        event: eventName,
        orderId: order?.id ?? null,
        status: "failed",
      });
    }

    return jsonResponse({ ok: true, ignored: true, event: eventName });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Webhook processing error" },
      500
    );
  }
});
