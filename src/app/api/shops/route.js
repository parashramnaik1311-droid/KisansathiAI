import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { haversineKm, isValidCoords, normalizeIndianPhone } from "@/lib/geo";
import { isBannedPesticide } from "@/lib/pesticideSafety";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

async function fetchOsmNearbyShops(lat, lng, radiusMeters = 15000) {
  if (!isValidCoords(lat, lng)) return [];
  const query = `[out:json][timeout:6];(node["shop"~"agrarian|farm|garden_centre"](around:${radiusMeters},${lat},${lng});way["shop"~"agrarian|farm|garden_centre"](around:${radiusMeters},${lat},${lng});node["name"~"Krishi|Krushi|Agro|Fertilizer|Seeds",i](around:${radiusMeters},${lat},${lng}););out center 15;`;
  const endpoints = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
          "User-Agent": "KisanOS/1.0 (agricultural advisory app)",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(6500),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const elements = Array.isArray(data?.elements) ? data.elements : [];
      const seen = new Set();
      const results = [];

      for (const el of elements) {
        const tags = el.tags || {};
        const name = String(tags.name || "").trim();
        const elLat = el.lat ?? el.center?.lat;
        const elLng = el.lon ?? el.center?.lon;
        if (!name || !isValidCoords(Number(elLat), Number(elLng))) continue;

        const key = `${name.toLowerCase()}:${Number(elLat).toFixed(4)}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const dist = haversineKm(lat, lng, Number(elLat), Number(elLng));
        const phone = normalizeIndianPhone(tags.phone || tags["contact:phone"] || "");
        const village =
          tags["addr:village"] ||
          tags["addr:town"] ||
          tags["addr:city"] ||
          tags["addr:suburb"] ||
          tags["addr:district"] ||
          "OpenStreetMap";

        results.push({
          id: `osm-${el.type}-${el.id}`,
          shop_name: name,
          owner_name: "",
          phone,
          whatsapp: phone,
          address: tags["addr:full"] || tags["addr:street"] || village,
          village,
          taluka: "",
          district: tags["addr:district"] || "",
          lat: Number(elLat),
          lng: Number(elLng),
          distanceKm: dist,
          license_no: "",
          verified: false,
          isOsmUnverified: true,
          listingNote: "Unverified listing - call to confirm",
          avgRating: null,
          reviewCount: 0,
          products: [],
          source: "OpenStreetMap Overpass API",
          updated_at: new Date().toISOString(),
        });
      }
      return results;
    } catch {
      continue;
    }
  }
  return [];
}

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "shops-get", max: 30 });
  if (!limit.allowed) return limit.response;

  const { searchParams } = new URL(request.url);
  const lat = searchParams.get("lat") !== null ? Number(searchParams.get("lat")) : NaN;
  const lng = searchParams.get("lng") !== null ? Number(searchParams.get("lng")) : NaN;
  const radiusKm = Math.min(200, Math.max(1, Number(searchParams.get("radiusKm") || 50)));
  const includeOsm = searchParams.get("includeOsm") !== "false";
  const ownerOnly = searchParams.get("ownerOnly") === "true";
  const technicalFilter = (searchParams.get("technicalNames") || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const supabase = getSupabaseAdminClient();
  const { user } = await getAuthUserFromRequest(request);

  let dbShops = [];
  let supabaseMissing = false;

  if (!supabase) {
    supabaseMissing = true;
  } else {
    let query = supabase
      .from("agro_shops")
      .select(
        `
        id, owner_user_id, shop_name, owner_name, phone, whatsapp,
        address, village, taluka, district, lat, lng, license_no, verified, created_at,
        shop_products (
          id, price, in_stock, updated_at,
          products ( id, name, technical_name, type, pack_size, banned )
        ),
        shop_reviews ( rating )
      `
      )
      .order("created_at", { ascending: false })
      .limit(100);

    if (ownerOnly && user) {
      query = query.eq("owner_user_id", user.id);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json(
        { error: "Failed to load shops from Supabase", code: "DB_ERROR", details: error.message },
        { status: 500 }
      );
    }

    dbShops = (data || [])
      .map((shop) => {
        const dist = isValidCoords(lat, lng)
          ? haversineKm(lat, lng, Number(shop.lat), Number(shop.lng))
          : null;

        const reviews = Array.isArray(shop.shop_reviews) ? shop.shop_reviews : [];
        const reviewCount = reviews.length;
        const avgRating =
          reviewCount > 0
            ? Number(
                (
                  reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / reviewCount
                ).toFixed(1)
              )
            : null;

        const shopProducts = (Array.isArray(shop.shop_products) ? shop.shop_products : [])
          .filter((sp) => sp.products && !sp.products.banned && !isBannedPesticide(sp.products.technical_name))
          .map((sp) => {
            const techLower = String(sp.products.technical_name || "").toLowerCase();
            const matchesScan =
              technicalFilter.length > 0 &&
              technicalFilter.some(
                (tf) => techLower.includes(tf) || tf.includes(techLower.split(" ")[0])
              );
            return {
              id: sp.id,
              product_id: sp.products.id,
              name: sp.products.name,
              technical_name: sp.products.technical_name,
              type: sp.products.type,
              pack_size: sp.products.pack_size,
              price: Number(sp.price),
              in_stock: Boolean(sp.in_stock),
              updated_at: sp.updated_at,
              matchesScan,
            };
          });

        return {
          id: shop.id,
          owner_user_id: shop.owner_user_id,
          shop_name: shop.shop_name,
          owner_name: shop.owner_name,
          phone: shop.phone,
          whatsapp: shop.whatsapp || shop.phone,
          address: shop.address,
          village: shop.village,
          taluka: shop.taluka,
          district: shop.district,
          lat: Number(shop.lat),
          lng: Number(shop.lng),
          distanceKm: dist,
          license_no: shop.license_no,
          verified: Boolean(shop.verified),
          isOsmUnverified: false,
          listingNote: shop.verified ? "Verified Shop" : "Pending Admin Verification",
          avgRating,
          reviewCount,
          products: shopProducts,
          source: "Supabase Agro Directory",
          updated_at: shop.created_at,
        };
      })
      .filter((s) => s.distanceKm === null || s.distanceKm <= radiusKm);
  }

  let osmShops = [];
  if (includeOsm && !ownerOnly && isValidCoords(lat, lng)) {
    osmShops = await fetchOsmNearbyShops(lat, lng, Math.min(radiusKm, 25) * 1000);
  }

  const combined = [...dbShops, ...osmShops].sort((a, b) => {
    if (a.distanceKm === null && b.distanceKm === null) return 0;
    if (a.distanceKm === null) return 1;
    if (b.distanceKm === null) return -1;
    return a.distanceKm - b.distanceKm;
  });

  return NextResponse.json({
    source: osmShops.length > 0 ? "Supabase + OpenStreetMap Overpass" : "Supabase Agro Directory",
    updated_at: new Date().toISOString(),
    supabaseConfigured: !supabaseMissing,
    count: combined.length,
    shops: combined,
  });
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "shops-post", max: 10 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Krushi Seva Kendra registration");

  const { user } = await getAuthUserFromRequest(request);

  try {
    const body = await request.json();
    const shop_name = String(body?.shop_name || "").trim();
    const owner_name = String(body?.owner_name || "").trim();
    const phone = normalizeIndianPhone(body?.phone);
    const whatsapp = normalizeIndianPhone(body?.whatsapp || body?.phone) || phone;
    const address = String(body?.address || "").trim();
    const village = String(body?.village || "").trim();
    const taluka = String(body?.taluka || "").trim();
    const district = String(body?.district || "").trim();
    const lat = Number(body?.lat);
    const lng = Number(body?.lng);
    const license_no = String(body?.license_no || "").trim();

    if (!shop_name || !owner_name || !phone || !village || !license_no) {
      return NextResponse.json(
        {
          error: "shop_name, owner_name, valid 10-digit phone, village, and license_no are required.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    if (!isValidCoords(lat, lng)) {
      return NextResponse.json(
        {
          error: "Valid GPS pin latitude and longitude are required.",
          code: "INVALID_COORDS",
        },
        { status: 400 }
      );
    }

    const rawProducts = Array.isArray(body?.products) ? body.products : [];
    for (const item of rawProducts) {
      if (isBannedPesticide(item?.name) || isBannedPesticide(item?.technical_name)) {
        return NextResponse.json(
          {
            error: "Banned pesticides in India cannot be listed in shop inventory.",
            code: "BANNED_PESTICIDE",
          },
          { status: 400 }
        );
      }
    }

    const { data, error } = await supabase
      .from("agro_shops")
      .insert({
        owner_user_id: user?.id || null,
        shop_name,
        owner_name,
        phone,
        whatsapp,
        address: address || village,
        village,
        taluka,
        district: district || village,
        lat,
        lng,
        license_no,
        verified: false,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Failed to register shop", code: "DB_ERROR", details: error.message },
        { status: 500 }
      );
    }

    const savedProducts = [];
    for (const item of rawProducts) {
      const price = Number(item?.price);
      if (!Number.isFinite(price) || price <= 0) continue;

      let productId = String(item?.product_id || "").trim();
      if (!productId) {
        const pname = String(item?.name || "").trim();
        const tech = String(item?.technical_name || "").trim();
        const ptype = item?.type === "organic" ? "organic" : "chemical";
        const pack = String(item?.pack_size || "1 Pack").trim();
        if (!pname || !tech) continue;

        const { data: prodRow } = await supabase
          .from("products")
          .upsert(
            { name: pname, technical_name: tech, type: ptype, pack_size: pack, banned: false },
            { onConflict: "technical_name" }
          )
          .select()
          .single();
        if (!prodRow?.id) continue;
        productId = prodRow.id;
      }

      const { data: spRow } = await supabase
        .from("shop_products")
        .upsert(
          {
            shop_id: data.id,
            product_id: productId,
            price,
            in_stock: item?.in_stock !== false,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "shop_id,product_id" }
        )
        .select("*, products(*)")
        .single();

      if (spRow) savedProducts.push(spRow);
    }

    return NextResponse.json(
      {
        ok: true,
        source: "Supabase Agro Directory",
        updated_at: data.created_at,
        shop: {
          ...data,
          avgRating: null,
          reviewCount: 0,
          products: savedProducts,
          isOsmUnverified: false,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: "Invalid shop registration payload",
        code: "BAD_REQUEST",
        details: err instanceof Error ? err.message : String(err),
      },
      { status: 400 }
    );
  }
}
