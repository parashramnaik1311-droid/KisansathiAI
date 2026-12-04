// Supabase Edge Function: create-netbanking-order
// Validates cart items and server-side prices against Supabase catalog,
// generates a Razorpay Order locked for Net Banking, and inserts a pending order.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-device-id",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface CartItemInput {
  product_id?: string;
  name?: string;
  quantity?: number;
}

interface CatalogProduct {
  id?: string;
  name?: string;
  price?: number;
  in_stock?: boolean;
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function calcDistanceKm(
  lat1?: number | null,
  lng1?: number | null,
  lat2?: number | null,
  lng2?: number | null
): number | null {
  if (
    typeof lat1 !== "number" ||
    typeof lng1 !== "number" ||
    typeof lat2 !== "number" ||
    typeof lng2 !== "number" ||
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return null;
  }
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a))));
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
      return jsonResponse({ error: "Razorpay credentials not configured" }, 500);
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
      return jsonResponse({ error: "Invalid or expired user session" }, 401);
    }

    const body = (await req.json()) as {
      shop_id?: string;
      selected_bank_code?: string;
      cart_items?: CartItemInput[];
      delivery_mode?: "delivery" | "pickup" | "SELLER_SELF_DELIVERY";
      farmer_name?: string;
      mobile?: string;
      village?: string;
      buyer_lat?: number;
      buyer_lng?: number;
      device_fingerprint_id?: string;
    };

    const shopId = String(body.shop_id || "").trim();
    const selectedBankCode = String(body.selected_bank_code || "").trim().toUpperCase();
    const cartItems = Array.isArray(body.cart_items) ? body.cart_items : [];
    const deliveryMode = body.delivery_mode || "delivery";

    if (!shopId) {
      return jsonResponse({ error: "shop_id is required" }, 400);
    }
    if (!/^[A-Z0-9]{4,8}$/.test(selectedBankCode)) {
      return jsonResponse({ error: "Valid selected_bank_code (e.g. HDFC, SBIN) is required" }, 400);
    }
    if (cartItems.length === 0) {
      return jsonResponse({ error: "cart_items cannot be empty" }, 400);
    }

    // 1. Fetch shop & authoritative product catalog from database
    const [{ data: shop, error: shopErr }, { data: dbProducts }] = await Promise.all([
      supabase
        .from("agro_shops")
        .select("id, owner_user_id, shop_name, lat, lng, products")
        .eq("id", shopId)
        .maybeSingle(),
      supabase
        .from("shop_products")
        .select("id, name, price, in_stock")
        .eq("shop_id", shopId),
    ]);

    if (shopErr || !shop) {
      return jsonResponse({ error: "Selected shop not found" }, 404);
    }

    const productLookup = new Map<string, CatalogProduct>();
    if (Array.isArray(dbProducts)) {
      for (const p of dbProducts as CatalogProduct[]) {
        if (p.id) productLookup.set(String(p.id), p);
        if (p.name) productLookup.set(String(p.name).trim().toLowerCase(), p);
      }
    }
    if (Array.isArray(shop.products)) {
      for (const p of shop.products as CatalogProduct[]) {
        if (p.id && !productLookup.has(String(p.id))) productLookup.set(String(p.id), p);
        if (p.name && !productLookup.has(String(p.name).trim().toLowerCase())) {
          productLookup.set(String(p.name).trim().toLowerCase(), p);
        }
      }
    }

    // 2. Compute authoritative cart subtotal strictly from server catalog prices
    let itemTotal = 0;
    const verifiedItems: Array<{ id: string | null; name: string; quantity: number; price: number }> = [];

    for (const reqItem of cartItems) {
      const qty = Math.max(1, Math.min(999, Math.floor(Number(reqItem.quantity ?? 1))));
      const keyById = reqItem.product_id ? productLookup.get(String(reqItem.product_id)) : undefined;
      const keyByName = reqItem.name
        ? productLookup.get(String(reqItem.name).trim().toLowerCase())
        : undefined;
      const catalogMatch = keyById || keyByName;

      if (!catalogMatch || typeof catalogMatch.price !== "number" || catalogMatch.price <= 0) {
        return jsonResponse(
          { error: `Invalid or unavailable product in cart: ${reqItem.product_id || reqItem.name || "unknown"}` },
          400
        );
      }
      if (catalogMatch.in_stock === false) {
        return jsonResponse(
          { error: `Product out of stock: ${catalogMatch.name || reqItem.name}` },
          409
        );
      }

      const lineTotal = catalogMatch.price * qty;
      itemTotal += lineTotal;
      verifiedItems.push({
        id: catalogMatch.id ?? reqItem.product_id ?? null,
        name: String(catalogMatch.name || reqItem.name || "Agro Item"),
        quantity: qty,
        price: catalogMatch.price,
      });
    }

    // 3. Server-side delivery & platform fee calculation
    let deliveryFee = 0;
    if (deliveryMode === "delivery") {
      const distKm = calcDistanceKm(shop.lat, shop.lng, body.buyer_lat, body.buyer_lng) ?? 2;
      deliveryFee = Math.max(20, Math.min(250, Math.round(20 + Math.max(0, distKm - 1) * 12)));
    }
    const platformFee = 5;
    const grandTotal = Math.round((itemTotal + deliveryFee + platformFee) * 100) / 100;
    const amountPaise = Math.round(grandTotal * 100);

    if (!Number.isFinite(amountPaise) || amountPaise < 100) {
      return jsonResponse({ error: "Final payable amount must be at least ₹1.00" }, 400);
    }

    // 4. Create Razorpay Order via Razorpay Orders API
    const orderCode = `ORD-${Date.now().toString(36).toUpperCase().slice(-5)}${Math.floor(
      10 + Math.random() * 89
    )}`;
    const basicAuth = btoa(`${razorpayKeyId}:${razorpayKeySecret}`);

    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt: orderCode,
        notes: {
          brand: "Me-Kisan OS",
          order_code: orderCode,
          shop_id: shopId,
          buyer_user_id: user.id,
          payment_method: "netbanking",
          selected_bank_code: selectedBankCode,
        },
      }),
    });

    const rzpData = (await rzpRes.json().catch(() => ({}))) as {
      id?: string;
      amount?: number;
      currency?: string;
      error?: { description?: string };
    };

    if (!rzpRes.ok || !rzpData?.id) {
      return jsonResponse(
        { error: rzpData?.error?.description || `Razorpay Orders API failed (${rzpRes.status})` },
        502
      );
    }

    const userMeta = (user.user_metadata || {}) as Record<string, unknown>;
    const farmerName = String(
      body.farmer_name || userMeta.full_name || userMeta.name || "Me-Kisan Farmer"
    ).trim();
    const mobile = String(
      body.mobile || userMeta.farmer_phone || userMeta.phone || user.phone || "0000000000"
    )
      .replace(/\D/g, "")
      .slice(-10);
    const village = String(body.village || userMeta.farmer_village || "Maharashtra").trim();

    // 5. Insert pending order into Supabase public.orders
    const nowIso = new Date().toISOString();
    const { data: createdOrder, error: insErr } = await supabase
      .from("orders")
      .insert({
        order_code: orderCode,
        farmer_user_id: user.id,
        farmer_name: farmerName,
        mobile: mobile || "0000000000",
        village,
        shop_id: shopId,
        items: verifiedItems,
        total_amount: grandTotal,
        delivery_fee: deliveryFee,
        delivery_mode: deliveryMode,
        buyer_lat: typeof body.buyer_lat === "number" ? body.buyer_lat : null,
        buyer_lng: typeof body.buyer_lng === "number" ? body.buyer_lng : null,
        buyer_device_id: body.device_fingerprint_id ?? null,
        status: "pending",
        payment_method: "netbanking",
        bank_code: selectedBankCode,
        selected_bank_code: selectedBankCode,
        payment_status: "pending",
        payment_collected: false,
        razorpay_order_id: rzpData.id,
        payment_gateway: "razorpay_netbanking",
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select("id, order_code, total_amount, razorpay_order_id, bank_code, selected_bank_code, payment_status")
      .single();

    if (insErr || !createdOrder) {
      return jsonResponse(
        { error: insErr?.message || "Failed to save pending order in database" },
        500
      );
    }

    return jsonResponse({
      ok: true,
      order_id: createdOrder.id,
      order_code: createdOrder.order_code,
      razorpay_order_id: rzpData.id,
      amount: Number(rzpData.amount || amountPaise),
      amount_inr: grandTotal,
      item_total: itemTotal,
      delivery_fee: deliveryFee,
      platform_fee: platformFee,
      currency: rzpData.currency || "INR",
      key_id: razorpayKeyId,
      bank_code: selectedBankCode,
      selected_bank_code: selectedBankCode,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Failed to create Net Banking order" },
      500
    );
  }
});
