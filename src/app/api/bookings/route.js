import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { normalizeIndianPhone } from "@/lib/geo";
import { checkAccountSuspension } from "@/lib/suspensionCheck";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "bookings-get", max: 120 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Bookings");

  const { user } = await getAuthUserFromRequest(request);
  const { searchParams } = new URL(request.url);
  const providerId = (searchParams.get("providerId") || "").trim();
  const bookingCode = (searchParams.get("bookingCode") || "").trim();
  const scope = (searchParams.get("scope") || "").trim();

  let q = supabase
    .from("bookings")
    .select("*, providers(id, name, type, owner_name, phone, village, rate, rate_unit, user_id)")
    .not("booking_code", "like", "ENQ-%")
    .order("created_at", { ascending: false })
    .limit(50);

  if (scope === "seller") {
    if (!user) {
      return NextResponse.json(
        { error: "Sign in required for Seller Hub bookings.", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }
    const { data: ownedProviders, error: provErr } = await supabase
      .from("providers")
      .select("id")
      .eq("user_id", user.id);
    if (provErr) {
      return NextResponse.json(
        { error: "Failed to load seller providers", code: "DB_ERROR", details: provErr.message },
        { status: 500 }
      );
    }
    const provIds = (ownedProviders || []).map((p) => p.id);
    if (provIds.length === 0) {
      return NextResponse.json({
        source: "Supabase Seller Bookings",
        updated_at: new Date().toISOString(),
        bookings: [],
      });
    }
    q = q.in("provider_id", provIds);
  } else if (user) {
    if (providerId) {
      const { data: prov } = await supabase
        .from("providers")
        .select("id, user_id")
        .eq("id", providerId)
        .single();
      if (!prov || prov.user_id !== user.id) {
        return NextResponse.json({ error: "Forbidden", code: "FORBIDDEN" }, { status: 403 });
      }
      q = q.eq("provider_id", providerId);
    } else {
      q = q.eq("farmer_user_id", user.id);
    }
  } else if (bookingCode) {
    q = q.eq("booking_code", bookingCode);
  } else {
    return NextResponse.json(
      { error: "Sign in or provide bookingCode to view bookings.", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  const { data, error } = await q;
  if (error) {
    return NextResponse.json(
      { error: "Failed to load bookings", code: "DB_ERROR", details: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({
    source: "Supabase Bookings",
    updated_at: new Date().toISOString(),
    bookings: data || [],
  });
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "bookings-post", max: 15 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Bookings");

  const { user } = await getAuthUserFromRequest(request);
  const blockCheck = await checkAccountSuspension({ supabase, user });
  if (blockCheck.blocked) return blockCheck.response;

  try {
    const body = await request.json();
    const provider_id = String(body?.provider_id || "").trim();
    const farmer_name = String(body?.farmer_name || "").trim();
    const farmer_phone = normalizeIndianPhone(body?.farmer_phone);
    const village = String(body?.village || "").trim();
    const booking_date = String(body?.booking_date || "").trim();
    const acres = Number(body?.acres);

    if (
      !provider_id ||
      !farmer_name ||
      !farmer_phone ||
      !village ||
      !booking_date ||
      !Number.isFinite(acres) ||
      acres <= 0
    ) {
      return NextResponse.json(
        { error: "provider_id, farmer_name, 10-digit phone, village, date, and positive acres/units are required.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const { data: provider, error: provErr } = await supabase
      .from("providers")
      .select("id, rate, available")
      .eq("id", provider_id)
      .single();

    if (provErr || !provider) {
      return NextResponse.json({ error: "Provider not found", code: "NOT_FOUND" }, { status: 404 });
    }
    if (!provider.available) {
      return NextResponse.json({ error: "Provider is currently unavailable", code: "UNAVAILABLE" }, { status: 400 });
    }

    const estimated_amount = Number((Number(provider.rate) * acres).toFixed(2));
    const booking_code = `BK-${Date.now().toString(36).toUpperCase().slice(-6)}`;

    const { data, error } = await supabase
      .from("bookings")
      .insert({
        booking_code,
        provider_id,
        farmer_user_id: user?.id || null,
        farmer_name,
        farmer_phone,
        village,
        booking_date,
        acres,
        estimated_amount,
        status: "pending",
      })
      .select("*, providers(id, name, type, owner_name, phone, village, rate, rate_unit)")
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Failed to create booking", code: "DB_ERROR", details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, booking: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid booking payload", code: "BAD_REQUEST", details: String(err) },
      { status: 400 }
    );
  }
}

export async function PATCH(request) {
  const limit = checkRateLimit(request, { keyPrefix: "bookings-patch", max: 20 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Bookings");

  const { user } = await getAuthUserFromRequest(request);
  const blockCheck = await checkAccountSuspension({ supabase, user });
  if (blockCheck.blocked) return blockCheck.response;

  try {
    const body = await request.json();
    const id = String(body?.id || "").trim();
    const status = String(body?.status || "").trim();
    if (!id || !["accepted", "rejected", "done", "cancelled"].includes(status)) {
      return NextResponse.json({ error: "Valid id and status required", code: "VALIDATION_ERROR" }, { status: 400 });
    }

    const { data: existing } = await supabase
      .from("bookings")
      .select("*, providers(user_id)")
      .eq("id", id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: "Booking not found", code: "NOT_FOUND" }, { status: 404 });
    }

    const ownerId = existing.providers?.user_id;
    const farmerId = existing.farmer_user_id;
    if ((ownerId || farmerId) && (!user || (user.id !== ownerId && user.id !== farmerId))) {
      return NextResponse.json({ error: "Forbidden", code: "FORBIDDEN" }, { status: 403 });
    }

    const { data, error } = await supabase
      .from("bookings")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select("*, providers(id, name, type, owner_name, phone, village, rate, rate_unit)")
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Failed to update booking", code: "DB_ERROR", details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, booking: data });
  } catch (err) {
    return NextResponse.json({ error: "Invalid update payload", details: String(err) }, { status: 400 });
  }
}
