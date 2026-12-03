// Supabase Edge Function: create-razorpay-dynamic-qr
// Generates a single-use, fixed-amount Dynamic UPI QR Code via Razorpay API
// branded "Me-Kisan OS" for an assigned MK Delivery partner at Buyer drop-off.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-device-id",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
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
    const razorpayKeyId = Deno.env.get("RAZORPAY_KEY_ID") ?? "";
    const razorpayKeySecret = Deno.env.get("RAZORPAY_KEY_SECRET") ?? "";

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: "Supabase service credentials missing" }, 500);
    }
    if (!razorpayKeyId || !razorpayKeySecret) {
      return jsonResponse({ error: "Razorpay API credentials not configured" }, 500);
    }

    const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return jsonResponse({ error: "Missing authorization bearer token" }, 401);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 1. Verify authenticated MK Delivery user and partner profile
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return jsonResponse({ error: "Unauthorized partner session" }, 401);
    }

    const { data: partner, error: partnerError } = await supabase
      .from("delivery_partners")
      .select("id, user_id, full_name")
      .eq("user_id", user.id)
      .maybeSingle();

    if (partnerError || !partner) {
      return jsonResponse({ error: "Delivery partner profile not found" }, 403);
    }

    // 2. Parse request and validate order ownership + PENDING payment state
    const body = await req.json();
    const orderId = String(body?.order_id || body?.orderId || "").trim();
    if (!orderId) {
      return jsonResponse({ error: "order_id is required" }, 400);
    }

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .maybeSingle();

    if (orderError || !order) {
      return jsonResponse({ error: "Order not found" }, 404);
    }

    if (order.delivery_partner_id !== partner.id) {
      return jsonResponse(
        { error: "Forbidden: You are not assigned to this order" },
        403
      );
    }

    if (
      String(order.payment_status || "PENDING").toUpperCase() === "PAID" ||
      order.payment_collected === true
    ) {
      return jsonResponse(
        {
          error: "Order payment is already PAID",
          alreadyPaid: true,
          paymentStatus: "PAID",
          orderNumber: order.order_code || order.id,
        },
        409
      );
    }

    const orderNumber = String(order.order_code || order.order_number || order.id);
    const amountInRupees = Number(order.total_amount ?? 0);
    const amountInPaise = Math.round(amountInRupees * 100);
    if (!Number.isFinite(amountInPaise) || amountInPaise < 100) {
      return jsonResponse({ error: "Order amount must be at least ₹1.00" }, 400);
    }

    // 3. Reuse active unexpired QR code if one already exists
    if (
      order.razorpay_qr_id &&
      order.razorpay_qr_image_url &&
      order.razorpay_qr_expires_at &&
      new Date(order.razorpay_qr_expires_at).getTime() > Date.now()
    ) {
      return jsonResponse({
        qrId: order.razorpay_qr_id,
        imageUrl: order.razorpay_qr_image_url,
        expiresAt: order.razorpay_qr_expires_at,
        amount: amountInRupees,
        orderNumber,
        reused: true,
      });
    }

    // 4. Create new single-use fixed-amount UPI QR on Razorpay
    const closeByUnix = Math.floor(Date.now() / 1000) + 15 * 60;
    const authToken = btoa(`${razorpayKeyId}:${razorpayKeySecret}`);

    const rzpRes = await fetch("https://api.razorpay.com/v1/payments/qr_codes", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "upi_qr",
        name: "Me-Kisan OS",
        usage: "single_use",
        fixed_amount: true,
        payment_amount: amountInPaise,
        description: `Me-Kisan OS • Order #${orderNumber}`,
        close_by: closeByUnix,
        notes: {
          brand: "Me-Kisan OS",
          order_id: order.id,
          order_number: orderNumber,
          delivery_partner_id: partner.id,
        },
      }),
    });

    const rzpText = await rzpRes.text();
    let rzpData: Record<string, unknown> = {};
    try {
      rzpData = JSON.parse(rzpText);
    } catch {
      rzpData = { raw: rzpText };
    }

    if (!rzpRes.ok) {
      const errObj = rzpData.error as Record<string, unknown> | undefined;
      const errMsg = String(errObj?.description || rzpData.error || "Razorpay QR API failed");
      return jsonResponse({ error: errMsg, details: rzpData }, 502);
    }

    const qrId = String(rzpData.id || "");
    const imageUrl = String(rzpData.image_url || "");
    const resolvedCloseBy = Number(rzpData.close_by || closeByUnix);
    const expiresAt = new Date(resolvedCloseBy * 1000).toISOString();

    if (!qrId || !imageUrl) {
      return jsonResponse({ error: "Razorpay response missing QR ID or image URL" }, 502);
    }

    const { error: updateErr } = await supabase
      .from("orders")
      .update({
        razorpay_qr_id: qrId,
        razorpay_qr_image_url: imageUrl,
        razorpay_qr_expires_at: expiresAt,
        payment_method: "COD_UPI_QR",
        payment_status: "PENDING",
        payment_gateway: "razorpay_dynamic_qr",
        updated_at: new Date().toISOString(),
      })
      .eq("id", order.id);

    if (updateErr) {
      return jsonResponse(
        { error: `QR created on Razorpay but DB update failed: ${updateErr.message}` },
        500
      );
    }

    return jsonResponse({
      qrId,
      imageUrl,
      expiresAt,
      amount: amountInRupees,
      orderNumber,
      reused: false,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Internal server error" },
      500
    );
  }
});
