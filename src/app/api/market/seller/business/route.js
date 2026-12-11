import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { isValidCoords, normalizeIndianPhone } from "@/lib/geo";
import { uploadAndSaveEntityPhotos } from "@/lib/listingPhotos";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "market-seller-biz-get", max: 60 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Seller business");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  const { data: business, error } = await supabase
    .from("businesses")
    .select(
      "id, owner_id, name, owner_name, phone, address, shop_photo_url, gst_no, lat, lng, is_active, is_online, rating, acceptance_rate, created_at, updated_at"
    )
    .eq("owner_id", user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ business: business || null });
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "market-seller-biz-post", max: 20 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Seller business");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const name = String(body?.name || "").trim();
    const ownerName = String(body?.owner_name || "").trim();
    const phone = normalizeIndianPhone(body?.phone || "");
    const address = String(body?.address || "").trim();
    const gstNo = String(body?.gst_no || "").trim();
    const lat = Number(body?.lat);
    const lng = Number(body?.lng);
    const isOnline = body?.is_online !== false;
    const rawPhoto = String(body?.shop_photo_url || "").trim();

    if (!name || !phone || !address || !isValidCoords(lat, lng)) {
      return NextResponse.json(
        {
          error: "Shop name, 10-digit phone, address, and valid GPS coordinates are required.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    let shopPhotoUrl = rawPhoto.startsWith("http") ? rawPhoto : "";
    if (rawPhoto.startsWith("data:image/")) {
      const uploaded = await uploadAndSaveEntityPhotos(
        supabase,
        `market-biz:${user.id}`,
        [rawPhoto]
      );
      if (uploaded[0]) shopPhotoUrl = uploaded[0];
    }

    const payload = {
      owner_id: user.id,
      name,
      owner_name: ownerName,
      phone,
      address,
      gst_no: gstNo,
      lat,
      lng,
      is_online: isOnline,
      is_active: true,
      ...(shopPhotoUrl ? { shop_photo_url: shopPhotoUrl } : {}),
    };

    const { data, error } = await supabase
      .from("businesses")
      .upsert(payload, { onConflict: "owner_id" })
      .select(
        "id, owner_id, name, owner_name, phone, address, shop_photo_url, gst_no, lat, lng, is_active, is_online, rating, acceptance_rate"
      )
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, business: data });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 400 });
  }
}

export async function PATCH(request) {
  const limit = checkRateLimit(request, { keyPrefix: "market-seller-biz-patch", max: 30 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Seller business");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const patch = {};
    if (typeof body?.is_online === "boolean") patch.is_online = body.is_online;
    if (typeof body?.name === "string" && body.name.trim()) patch.name = body.name.trim();
    if (typeof body?.address === "string" && body.address.trim()) patch.address = body.address.trim();
    if (typeof body?.gst_no === "string") patch.gst_no = body.gst_no.trim();
    if (isValidCoords(Number(body?.lat), Number(body?.lng))) {
      patch.lat = Number(body.lat);
      patch.lng = Number(body.lng);
    }

    const { data, error } = await supabase
      .from("businesses")
      .update(patch)
      .eq("owner_id", user.id)
      .select(
        "id, owner_id, name, owner_name, phone, address, shop_photo_url, gst_no, lat, lng, is_active, is_online, rating, acceptance_rate"
      )
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, business: data });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 400 });
  }
}
