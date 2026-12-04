// Supabase Edge Function: verify-netbanking-payment
// Verifies Razorpay checkout HMAC-SHA256 signature on server and atomically marks
// the Net Banking order as 'paid' in Supabase PostgreSQL.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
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

async function computeHmacSha256Hex(secret: string, payload: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuffer = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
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
    const razorpayKeySecret = Deno.env.get("RAZORPAY_KEY_SECRET") ?? "";

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: "Supabase service credentials missing" }, 500);
    }
    if (!razorpayKeySecret) {
      return jsonResponse({ error: "RAZORPAY_KEY_SECRET not configured" }, 500);
    }

    const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return jsonResponse({ error: "Unauthorized: Bearer token required" }, 401);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser(token);
    if (authErr || !user) {
      return jsonResponse({ error: "Unauthorized user session" }, 401);
    }

    const body = (await req.json()) as {
      order_id?: string;
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    };

    const razorpayOrderId = String(body.razorpay_order_id || "").trim();
    const razorpayPaymentId = String(body.razorpay_payment_id || "").trim();
    const razorpaySignature = String(body.razorpay_signature || "").trim();
    const orderId = String(body.order_id || "").trim();

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return jsonResponse(
        { verified: false, error: "razorpay_order_id, razorpay_payment_id, and razorpay_signature are required" },
        400
      );
    }

    // 1. Verify Razorpay HMAC SHA256 signature (`order_id|payment_id`)
    const expectedSignature = await computeHmacSha256Hex(
      razorpayKeySecret,
      `${razorpayOrderId}|${razorpayPaymentId}`
    );

    if (!constantTimeEqualHex(expectedSignature, razorpaySignature)) {
      return jsonResponse(
        { verified: false, error: "Invalid Razorpay payment signature", code: "SIGNATURE_MISMATCH" },
        400
      );
    }

    // 2. Locate matching order and verify ownership
    let orderQuery = supabase.from("orders").select("*");
    orderQuery = orderId
      ? orderQuery.eq("id", orderId)
      : orderQuery.eq("razorpay_order_id", razorpayOrderId);

    const { data: order, error: ordErr } = await orderQuery.maybeSingle();
    if (ordErr || !order) {
      return jsonResponse({ verified: false, error: "Order not found" }, 404);
    }

    if (order.farmer_user_id && order.farmer_user_id !== user.id) {
      return jsonResponse({ verified: false, error: "Forbidden" }, 403);
    }

    if (order.razorpay_order_id && order.razorpay_order_id !== razorpayOrderId) {
      return jsonResponse({ verified: false, error: "Order ID mismatch" }, 400);
    }

    const nowIso = new Date().toISOString();
    const alreadyPaid =
      String(order.payment_status || "").toLowerCase() === "paid" &&
      order.payment_collected === true;

    let updatedOrder = order;
    if (!alreadyPaid) {
      const { data: saved, error: updErr } = await supabase
        .from("orders")
        .update({
          payment_status: "paid",
          payment_method: order.payment_method || "netbanking",
          payment_collected: true,
          payment_collected_at: nowIso,
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_signature: razorpaySignature,
          payment_reference: razorpayPaymentId,
          payment_gateway: "razorpay_netbanking",
          updated_at: nowIso,
        })
        .eq("id", order.id)
        .select("*")
        .single();

      if (updErr) {
        return jsonResponse({ verified: true, error: updErr.message }, 500);
      }
      updatedOrder = saved;

      try {
        await supabase.from("razorpay_transactions").upsert(
          {
            app_source: "buyer_order",
            user_id: user.id,
            order_id: order.id,
            razorpay_order_id: razorpayOrderId,
            razorpay_payment_id: razorpayPaymentId,
            razorpay_signature: razorpaySignature,
            amount: Number(order.total_amount ?? 0),
            currency: "INR",
            status: "verified",
            method: "netbanking",
            notes: { selected_bank_code: order.selected_bank_code ?? null },
            updated_at: nowIso,
          },
          { onConflict: "razorpay_payment_id" }
        );
      } catch {
        // Audit table insert is best-effort
      }
    }

    return jsonResponse({
      ok: true,
      verified: true,
      idempotent: alreadyPaid,
      order: {
        id: updatedOrder.id,
        order_code: updatedOrder.order_code,
        payment_status: "paid",
        selected_bank_code: updatedOrder.selected_bank_code,
        total_amount: updatedOrder.total_amount,
        razorpay_order_id: razorpayOrderId,
        razorpay_payment_id: razorpayPaymentId,
      },
    });
  } catch (err) {
    return jsonResponse(
      { verified: false, error: err instanceof Error ? err.message : "Payment verification failed" },
      500
    );
  }
});
