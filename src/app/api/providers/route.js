import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { haversineKm, isValidCoords, normalizeIndianPhone } from "@/lib/geo";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "providers-get", max: 30 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Machinery & labor directory");

  const { searchParams } = new URL(request.url);
  const type = (searchParams.get("type") || "").trim();
  const availableOnly = searchParams.get("availableOnly") === "true";
  const ownerOnly = searchParams.get("ownerOnly") === "true";
  const lat = searchParams.get("lat") !== null ? Number(searchParams.get("lat")) : NaN;
  const lng = searchParams.get("lng") !== null ? Number(searchParams.get("lng")) : NaN;
  const maxDistKm = Number(searchParams.get("maxDistKm") || 100);

  const { user } = await getAuthUserFromRequest(request);

  let q = supabase
    .from("providers")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  if (type && type !== "all") q = q.eq("type", type);
  if (availableOnly) q = q.eq("available", true);
  if (ownerOnly && user) q = q.eq("user_id", user.id);

  const { data, error } = await q;
  if (error) {
    return NextResponse.json(
      { error: "Failed to load providers", code: "DB_ERROR", details: error.message },
      { status: 500 }
    );
  }

  const providers = (data || [])
    .map((p) => {
      const distanceKm = isValidCoords(lat, lng)
        ? haversineKm(lat, lng, Number(p.lat), Number(p.lng))
        : null;
      return {
        ...p,
        rate: Number(p.rate),
        distanceKm,
      };
    })
    .filter((p) => p.distanceKm === null || p.distanceKm <= maxDistKm)
    .sort((a, b) => {
      if (a.distanceKm === null && b.distanceKm === null) return 0;
      if (a.distanceKm === null) return 1;
      if (b.distanceKm === null) return -1;
      return a.distanceKm - b.distanceKm;
    });

  return NextResponse.json({
    source: "Supabase Machinery & Labor Providers",
    updated_at: new Date().toISOString(),
    count: providers.length,
    providers,
  });
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "providers-post", max: 10 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Provider registration");

  const { user } = await getAuthUserFromRequest(request);

  try {
    const body = await request.json();
    const type = String(body?.type || "").trim();
    const rawName = String(body?.name || "").trim();
    const specs = String(body?.specs || "").trim();
    const servicesList = Array.isArray(body?.services)
      ? body.services.map((s) => String(s).trim()).filter(Boolean)
      : [];
    const available = body?.available !== false;

    const fullDetails = [
      rawName,
      specs ? `(${specs})` : "",
      servicesList.length > 0 ? servicesList.join(", ") : "",
    ]
      .filter(Boolean)
      .join(" • ");

    const owner_name = String(body?.owner_name || "").trim();
    const phone = normalizeIndianPhone(body?.phone);
    const village = String(body?.village || "").trim();
    const district = String(body?.district || "").trim();
    const lat = Number(body?.lat);
    const lng = Number(body?.lng);
    const rate = Number(body?.rate);
    const rate_unit = String(body?.rate_unit || "per_acre").trim();

    if (
      !["tractor", "drone", "harvester", "labor_team"].includes(type) ||
      !fullDetails ||
      !owner_name ||
      !phone ||
      !village ||
      !Number.isFinite(rate) ||
      rate <= 0 ||
      !["per_day", "per_acre", "per_hour", "per_person"].includes(rate_unit)
    ) {
      return NextResponse.json(
        { error: "All provider fields including valid type, 10-digit phone, rate, and rate_unit are required.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    if (!isValidCoords(lat, lng)) {
      return NextResponse.json(
        { error: "Valid GPS latitude and longitude are required.", code: "INVALID_COORDS" },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("providers")
      .insert({
        user_id: user?.id || null,
        type,
        name: fullDetails,
        owner_name,
        phone,
        village,
        district: district || village,
        lat,
        lng,
        rate,
        rate_unit,
        available,
        verified: false,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Failed to register provider", code: "DB_ERROR", details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, provider: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid provider payload", code: "BAD_REQUEST", details: String(err) },
      { status: 400 }
    );
  }
}

export async function PATCH(request) {
  const limit = checkRateLimit(request, { keyPrefix: "providers-patch", max: 15 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Providers");

  const { user } = await getAuthUserFromRequest(request);

  try {
    const body = await request.json();
    const id = String(body?.id || "").trim();
    const available = Boolean(body?.available);

    const { data: existing } = await supabase
      .from("providers")
      .select("id, user_id")
      .eq("id", id)
      .single();
    if (!existing) {
      return NextResponse.json({ error: "Provider not found", code: "NOT_FOUND" }, { status: 404 });
    }
    if (existing.user_id && (!user || user.id !== existing.user_id)) {
      return NextResponse.json({ error: "Forbidden", code: "FORBIDDEN" }, { status: 403 });
    }

    const { data, error } = await supabase
      .from("providers")
      .update({ available })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Failed to update availability", code: "DB_ERROR", details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, provider: data });
  } catch (err) {
    return NextResponse.json({ error: "Invalid payload", details: String(err) }, { status: 400 });
  }
}
