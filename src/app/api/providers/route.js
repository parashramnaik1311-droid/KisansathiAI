import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { haversineKm, isValidCoords, normalizeIndianPhone } from "@/lib/geo";
import {
  loadAllEntityPhotos,
  uploadAndSaveEntityPhotos,
  checkSellerListingQuota,
} from "@/lib/listingPhotos";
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

  const [{ data, error }, photoMap] = await Promise.all([
    q,
    loadAllEntityPhotos(supabase),
  ]);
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
      const storedPhotos = Array.isArray(p.photos) && p.photos.length > 0
        ? p.photos
        : photoMap[`provider:${p.id}`] || [];
      return {
        ...p,
        rate: Number(p.rate),
        distanceKm,
        photos: storedPhotos,
      };
    })
    .filter(
      (p) =>
        (ownerOnly && user && p.user_id === user.id) ||
        (isValidCoords(Number(p.lat), Number(p.lng)) &&
          (p.distanceKm === null || p.distanceKm <= maxDistKm))
    )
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
  if (!user) {
    return NextResponse.json(
      { error: "Login with live GPS verification is required before listing a service.", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  const quota = await checkSellerListingQuota(supabase, user.id, 2);
  if (!quota.allowed) {
    return NextResponse.json(
      {
        error: "Maximum 2 entities (Shops + Machinery/Services combined) allowed per user.",
        code: "LIMIT_REACHED",
      },
      { status: 400 }
    );
  }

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

    if (!isValidCoords(lat, lng) || body?.gps_captured !== true) {
      return NextResponse.json(
        { error: "Compulsory Live GPS Location required before listing.", code: "GPS_LOCATION_REQUIRED" },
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

    const rawPhotos = Array.isArray(body?.photos) ? body.photos : [];
    const savedPhotos =
      rawPhotos.length > 0
        ? await uploadAndSaveEntityPhotos(supabase, `provider:${data.id}`, rawPhotos)
        : [];

    return NextResponse.json(
      { ok: true, provider: { ...data, photos: savedPhotos } },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid provider payload", code: "BAD_REQUEST", details: String(err) },
      { status: 400 }
    );
  }
}

export async function PATCH(request) {
  const limit = checkRateLimit(request, { keyPrefix: "providers-patch", max: 20 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Providers");

  const { user } = await getAuthUserFromRequest(request);

  try {
    const body = await request.json();
    const id = String(body?.id || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Provider id required", code: "VALIDATION_ERROR" }, { status: 400 });
    }

    const { data: existing } = await supabase
      .from("providers")
      .select("*")
      .eq("id", id)
      .single();
    if (!existing) {
      return NextResponse.json({ error: "Provider not found", code: "NOT_FOUND" }, { status: 404 });
    }
    if (existing.user_id && (!user || user.id !== existing.user_id)) {
      return NextResponse.json({ error: "Forbidden", code: "FORBIDDEN" }, { status: 403 });
    }

    const updates = {};
    if (typeof body?.available === "boolean") updates.available = body.available;
    if (typeof body?.name === "string" && body.name.trim()) updates.name = body.name.trim();
    if (["tractor", "drone", "harvester", "labor_team"].includes(body?.type)) updates.type = body.type;
    if (typeof body?.owner_name === "string" && body.owner_name.trim()) updates.owner_name = body.owner_name.trim();
    if (body?.phone) {
      const p10 = normalizeIndianPhone(body.phone);
      if (!p10) return NextResponse.json({ error: "Valid 10-digit phone required", code: "VALIDATION_ERROR" }, { status: 400 });
      updates.phone = p10;
    }
    if (typeof body?.village === "string" && body.village.trim()) updates.village = body.village.trim();
    if (typeof body?.district === "string") updates.district = body.district.trim();
    if (body?.rate !== undefined) {
      const r = Number(body.rate);
      if (!Number.isFinite(r) || r <= 0) {
        return NextResponse.json({ error: "Valid positive rate required", code: "VALIDATION_ERROR" }, { status: 400 });
      }
      updates.rate = r;
    }
    if (["per_day", "per_acre", "per_hour", "per_person"].includes(body?.rate_unit)) {
      updates.rate_unit = body.rate_unit;
    }
    if (body?.lat !== undefined && body?.lng !== undefined && isValidCoords(Number(body.lat), Number(body.lng))) {
      updates.lat = Number(body.lat);
      updates.lng = Number(body.lng);
    }

    let updatedRow = existing;
    if (Object.keys(updates).length > 0) {
      const { data, error } = await supabase
        .from("providers")
        .update(updates)
        .eq("id", id)
        .select()
        .single();

      if (error) {
        return NextResponse.json(
          { error: "Failed to update provider", code: "DB_ERROR", details: error.message },
          { status: 500 }
        );
      }
      updatedRow = data;
    }

    let savedPhotos;
    if (Array.isArray(body?.photos)) {
      savedPhotos = await uploadAndSaveEntityPhotos(supabase, `provider:${id}`, body.photos);
    } else {
      const map = await loadAllEntityPhotos(supabase);
      savedPhotos = map[`provider:${id}`] || [];
    }

    return NextResponse.json({ ok: true, provider: { ...updatedRow, photos: savedPhotos } });
  } catch (err) {
    return NextResponse.json({ error: "Invalid payload", details: String(err) }, { status: 400 });
  }
}
