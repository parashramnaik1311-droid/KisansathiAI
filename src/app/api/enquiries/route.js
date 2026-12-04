import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { normalizeIndianPhone } from "@/lib/geo";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

const VALID_CHANNELS = ["online", "whatsapp", "call"];
const VALID_STATUSES = ["pending", "contacted", "resolved", "closed"];

function isMissingTableError(error) {
  const code = String(error?.code || "");
  const msg = String(error?.message || "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("seller_enquiries") && (msg.includes("does not exist") || msg.includes("could not find"))
  );
}

function mapStatusFromFallback(dbStatus) {
  if (dbStatus === "accepted") return "contacted";
  if (dbStatus === "delivered" || dbStatus === "done") return "resolved";
  if (dbStatus === "cancelled" || dbStatus === "rejected") return "closed";
  return "pending";
}

function mapStatusToOrderFallback(status) {
  if (status === "contacted") return "accepted";
  if (status === "resolved") return "delivered";
  if (status === "closed") return "cancelled";
  return "pending";
}

function mapStatusToBookingFallback(status) {
  if (status === "contacted") return "accepted";
  if (status === "resolved") return "done";
  if (status === "closed") return "cancelled";
  return "pending";
}

function packProviderEnquiryVillage(village, channel, message) {
  return JSON.stringify({ v: village, c: channel, m: message });
}

function unpackProviderEnquiryVillage(raw) {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && ("m" in parsed || "v" in parsed)) {
      return {
        village: String(parsed.v || ""),
        channel: VALID_CHANNELS.includes(parsed.c) ? parsed.c : "online",
        message: String(parsed.m || ""),
      };
    }
  } catch {}
  return { village: String(raw || ""), channel: "online", message: "" };
}

function mapFallbackOrderToEnquiry(row) {
  const first = Array.isArray(row.items) ? row.items[0] || {} : {};
  return {
    id: `ord:${row.id}`,
    raw_id: row.id,
    storage: "orders",
    enquiry_code: row.order_code,
    target_type: "shop",
    shop_id: row.shop_id,
    provider_id: null,
    target_name: first.target_name || row.agro_shops?.shop_name || "Krushi Seva Kendra",
    seller_phone: row.agro_shops?.phone || "",
    buyer_name: row.farmer_name,
    buyer_phone: row.mobile,
    village: row.village,
    message: first.message || "",
    channel: VALID_CHANNELS.includes(first.channel) ? first.channel : "online",
    status: mapStatusFromFallback(row.status),
    created_at: row.created_at,
  };
}

function mapFallbackBookingToEnquiry(row) {
  const unpacked = unpackProviderEnquiryVillage(row.village);
  return {
    id: `bk:${row.id}`,
    raw_id: row.id,
    storage: "bookings",
    enquiry_code: row.booking_code,
    target_type: "provider",
    shop_id: null,
    provider_id: row.provider_id,
    target_name: row.providers?.name || "Machinery / Labor Service",
    seller_phone: row.providers?.phone || "",
    buyer_name: row.farmer_name,
    buyer_phone: row.farmer_phone,
    village: unpacked.village,
    message: unpacked.message,
    channel: unpacked.channel,
    status: mapStatusFromFallback(row.status),
    created_at: row.created_at,
  };
}

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "enquiries-get", max: 120 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Enquiries");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json(
      { error: "Sign in required to view enquiries.", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const scope = (searchParams.get("scope") || "buyer").trim();

  // 1. Try native seller_enquiries table first
  let nativeQ = supabase
    .from("seller_enquiries")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(80);
  nativeQ =
    scope === "seller"
      ? nativeQ.eq("seller_user_id", user.id)
      : nativeQ.eq("buyer_user_id", user.id);

  const { data: nativeRows, error: nativeErr } = await nativeQ;
  if (!nativeErr) {
    return NextResponse.json({
      source: "Supabase Seller Enquiries",
      updated_at: new Date().toISOString(),
      enquiries: nativeRows || [],
    });
  }

  if (!isMissingTableError(nativeErr)) {
    return NextResponse.json(
      { error: "Failed to load enquiries", code: "DB_ERROR", details: nativeErr.message },
      { status: 500 }
    );
  }

  // 2. Seamless fallback using existing orders (ENQ-S-*) and bookings (ENQ-P-*)
  if (scope === "seller") {
    const [{ data: ownedShops }, { data: ownedProviders }] = await Promise.all([
      supabase.from("agro_shops").select("id").eq("owner_user_id", user.id),
      supabase.from("providers").select("id").eq("user_id", user.id),
    ]);
    const shopIds = (ownedShops || []).map((s) => s.id);
    const provIds = (ownedProviders || []).map((p) => p.id);

    const [shopEnqRes, provEnqRes] = await Promise.all([
      shopIds.length > 0
        ? supabase
            .from("orders")
            .select("*, agro_shops(id, shop_name, phone, village)")
            .like("order_code", "ENQ-%")
            .in("shop_id", shopIds)
            .order("created_at", { ascending: false })
            .limit(50)
        : Promise.resolve({ data: [] }),
      provIds.length > 0
        ? supabase
            .from("bookings")
            .select("*, providers(id, name, phone, village)")
            .like("booking_code", "ENQ-%")
            .in("provider_id", provIds)
            .order("created_at", { ascending: false })
            .limit(50)
        : Promise.resolve({ data: [] }),
    ]);

    const combined = [
      ...((shopEnqRes.data || []).map(mapFallbackOrderToEnquiry)),
      ...((provEnqRes.data || []).map(mapFallbackBookingToEnquiry)),
    ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return NextResponse.json({
      source: "Supabase Enquiries",
      updated_at: new Date().toISOString(),
      enquiries: combined,
    });
  }

  const [myShopEnq, myProvEnq] = await Promise.all([
    supabase
      .from("orders")
      .select("*, agro_shops(id, shop_name, phone, village)")
      .like("order_code", "ENQ-%")
      .eq("farmer_user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("bookings")
      .select("*, providers(id, name, phone, village)")
      .like("booking_code", "ENQ-%")
      .eq("farmer_user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const combined = [
    ...((myShopEnq.data || []).map(mapFallbackOrderToEnquiry)),
    ...((myProvEnq.data || []).map(mapFallbackBookingToEnquiry)),
  ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return NextResponse.json({
    source: "Supabase Enquiries",
    updated_at: new Date().toISOString(),
    enquiries: combined,
  });
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "enquiries-post", max: 20 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Enquiries");

  const { user } = await getAuthUserFromRequest(request);

  try {
    const body = await request.json();
    const target_type = body?.shop_id ? "shop" : "provider";
    const provider_id = body?.provider_id ? String(body.provider_id).trim() : null;
    const shop_id = body?.shop_id ? String(body.shop_id).trim() : null;
    const buyer_name = String(body?.buyer_name || "").trim();
    const buyer_phone = normalizeIndianPhone(body?.buyer_phone);
    const village = String(body?.village || "").trim();
    const channel = VALID_CHANNELS.includes(body?.channel) ? body.channel : "online";
    const message = String(body?.message || "").trim();

    if ((!provider_id && !shop_id) || !buyer_name || !buyer_phone || !village || !message) {
      return NextResponse.json(
        {
          error: "provider_id or shop_id, buyer_name, 10-digit buyer_phone, village, and message are required.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    let seller_user_id = null;
    let target_name = String(body?.target_name || "").trim();

    if (target_type === "shop" && shop_id) {
      const { data: shop } = await supabase
        .from("agro_shops")
        .select("id, owner_user_id, shop_name")
        .eq("id", shop_id)
        .single();
      if (!shop) {
        return NextResponse.json({ error: "Shop not found", code: "NOT_FOUND" }, { status: 404 });
      }
      seller_user_id = shop.owner_user_id || null;
      target_name = target_name || shop.shop_name;
    } else if (provider_id) {
      const { data: prov } = await supabase
        .from("providers")
        .select("id, user_id, name")
        .eq("id", provider_id)
        .single();
      if (!prov) {
        return NextResponse.json({ error: "Provider not found", code: "NOT_FOUND" }, { status: 404 });
      }
      seller_user_id = prov.user_id || null;
      target_name = target_name || prov.name;
    }

    const suffix = Date.now().toString(36).toUpperCase().slice(-6);
    const enquiry_code =
      target_type === "shop" ? `ENQ-S-${suffix}` : `ENQ-P-${suffix}`;

    // Try native seller_enquiries table first
    const { data: nativeData, error: nativeErr } = await supabase
      .from("seller_enquiries")
      .insert({
        enquiry_code,
        target_type,
        provider_id: target_type === "provider" ? provider_id : null,
        shop_id: target_type === "shop" ? shop_id : null,
        seller_user_id,
        buyer_user_id: user?.id || null,
        buyer_name,
        buyer_phone,
        village,
        target_name,
        message,
        channel,
        status: "pending",
      })
      .select()
      .single();

    if (!nativeErr) {
      return NextResponse.json({ ok: true, enquiry: nativeData }, { status: 201 });
    }

    if (!isMissingTableError(nativeErr)) {
      return NextResponse.json(
        { error: "Failed to save enquiry", code: "DB_ERROR", details: nativeErr.message },
        { status: 500 }
      );
    }

    // Fallback storage into orders / bookings
    if (target_type === "shop" && shop_id) {
      const { data: ordData, error: ordErr } = await supabase
        .from("orders")
        .insert({
          order_code: enquiry_code,
          farmer_user_id: user?.id || null,
          farmer_name: buyer_name,
          mobile: buyer_phone,
          village,
          shop_id,
          items: [
            {
              kind: "enquiry",
              target_name,
              message,
              channel,
              buyer_phone,
            },
          ],
          total_amount: 0,
          delivery_mode: "pickup",
          status: "pending",
        })
        .select("*, agro_shops(id, shop_name, phone, village)")
        .single();

      if (ordErr) {
        return NextResponse.json(
          { error: "Failed to save shop enquiry", code: "DB_ERROR", details: ordErr.message },
          { status: 500 }
        );
      }
      return NextResponse.json(
        { ok: true, enquiry: mapFallbackOrderToEnquiry(ordData) },
        { status: 201 }
      );
    }

    const { data: bkData, error: bkErr } = await supabase
      .from("bookings")
      .insert({
        booking_code: enquiry_code,
        provider_id,
        farmer_user_id: user?.id || null,
        farmer_name: buyer_name,
        farmer_phone: buyer_phone,
        village: packProviderEnquiryVillage(village, channel, message),
        booking_date: new Date().toISOString().slice(0, 10),
        acres: 1,
        estimated_amount: 0,
        status: "pending",
      })
      .select("*, providers(id, name, phone, village)")
      .single();

    if (bkErr) {
      return NextResponse.json(
        { error: "Failed to save provider enquiry", code: "DB_ERROR", details: bkErr.message },
        { status: 500 }
      );
    }
    return NextResponse.json(
      { ok: true, enquiry: mapFallbackBookingToEnquiry(bkData) },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid enquiry payload", code: "BAD_REQUEST", details: String(err) },
      { status: 400 }
    );
  }
}

export async function PATCH(request) {
  const limit = checkRateLimit(request, { keyPrefix: "enquiries-patch", max: 20 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Enquiries");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const id = String(body?.id || "").trim();
    const status = String(body?.status || "").trim();
    if (!id || !VALID_STATUSES.includes(status)) {
      return NextResponse.json(
        { error: "Valid enquiry id and status required", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    if (id.startsWith("ord:")) {
      const rawId = id.slice(4);
      const { data: existing } = await supabase
        .from("orders")
        .select("*, agro_shops(owner_user_id, verified)")
        .eq("id", rawId)
        .single();
      if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
      const ownerId = existing.agro_shops?.owner_user_id;
      if (user.id !== ownerId && user.id !== existing.farmer_user_id) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      if (user.id === ownerId && !existing.agro_shops?.verified) {
        return NextResponse.json(
          {
            error: "Seller options are disabled until Admin approves your shop KYC documents.",
            code: "SELLER_KYC_PENDING",
          },
          { status: 403 }
        );
      }
      const { data, error } = await supabase
        .from("orders")
        .update({ status: mapStatusToOrderFallback(status), updated_at: new Date().toISOString() })
        .eq("id", rawId)
        .select("*, agro_shops(id, shop_name, phone, village)")
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true, enquiry: mapFallbackOrderToEnquiry(data) });
    }

    if (id.startsWith("bk:")) {
      const rawId = id.slice(3);
      const { data: existing } = await supabase
        .from("bookings")
        .select("*, providers(user_id)")
        .eq("id", rawId)
        .single();
      if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
      const ownerId = existing.providers?.user_id;
      if (user.id !== ownerId && user.id !== existing.farmer_user_id) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const { data, error } = await supabase
        .from("bookings")
        .update({ status: mapStatusToBookingFallback(status), updated_at: new Date().toISOString() })
        .eq("id", rawId)
        .select("*, providers(id, name, phone, village)")
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true, enquiry: mapFallbackBookingToEnquiry(data) });
    }

    const { data: existing, error: findErr } = await supabase
      .from("seller_enquiries")
      .select("*")
      .eq("id", id)
      .single();
    if (findErr || !existing) {
      return NextResponse.json({ error: "Enquiry not found" }, { status: 404 });
    }
    if (user.id !== existing.seller_user_id && user.id !== existing.buyer_user_id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { data, error } = await supabase
      .from("seller_enquiries")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, enquiry: data });
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid update payload", details: String(err) },
      { status: 400 }
    );
  }
}
