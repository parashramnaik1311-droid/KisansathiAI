import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { isValidCoords } from "@/lib/geo";
import { sanitizeBuyerProduct } from "@/lib/marketTypes";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "market-catalog-get", max: 90 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Market catalog");

  const { searchParams } = new URL(request.url);
  const lat = searchParams.get("lat") !== null ? Number(searchParams.get("lat")) : NaN;
  const lng = searchParams.get("lng") !== null ? Number(searchParams.get("lng")) : NaN;
  const categoryId = (searchParams.get("categoryId") || "").trim() || null;
  const search = (searchParams.get("search") || "").trim() || null;
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const pageSize = Math.min(50, Math.max(1, Number(searchParams.get("pageSize") || 20)));

  try {
    const [catsRes, bannersRes, settingsRes] = await Promise.all([
      supabase
        .from("categories")
        .select("id, slug, name_en, name_mr, name_hi, icon_name, tint_bg, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("banners")
        .select(
          "id, title_en, title_mr, subtitle_en, subtitle_mr, cta_label_en, cta_label_mr, category_slug, image_url, sort_order"
        )
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("app_settings")
        .select("delivery_radius_km, routing_mode, accept_window_seconds")
        .eq("key", "default")
        .maybeSingle(),
    ]);

    const categories = Array.isArray(catsRes.data) ? catsRes.data : [];
    const banners = Array.isArray(bannersRes.data) ? bannersRes.data : [];
    const deliveryRadiusKm = Number(settingsRes.data?.delivery_radius_km ?? 1.0);

    if (!isValidCoords(lat, lng)) {
      return NextResponse.json({
        categories,
        banners,
        deliveryRadiusKm,
        hasNearbySellers: false,
        products: [],
        totalCount: 0,
        page,
        pageSize,
        hasMore: false,
        locationRequired: true,
      });
    }

    const [{ data: rpcRows, error: rpcErr }, { data: hasSellers, error: sellerErr }] =
      await Promise.all([
        supabase.rpc("get_market_products", {
          buyer_lat: lat,
          buyer_lng: lng,
          p_category_id: categoryId,
          p_search: search,
          p_page: page,
          p_page_size: pageSize,
        }),
        supabase.rpc("has_nearby_market_sellers", {
          buyer_lat: lat,
          buyer_lng: lng,
        }),
      ]);

    if (rpcErr) {
      return NextResponse.json(
        { error: "Failed to load market products", code: "DB_ERROR", details: rpcErr.message },
        { status: 500 }
      );
    }

    const rows = Array.isArray(rpcRows) ? rpcRows : [];
    const totalCount = rows.length > 0 ? Number(rows[0].total_count || rows.length) : 0;
    // Strict allowlist sanitizer guarantees zero seller identity columns
    const products = rows.map((row) => sanitizeBuyerProduct(row));

    const res = NextResponse.json({
      categories,
      banners,
      deliveryRadiusKm,
      hasNearbySellers: sellerErr ? products.length > 0 : Boolean(hasSellers),
      products,
      totalCount,
      page,
      pageSize,
      hasMore: page * pageSize < totalCount,
      locationRequired: false,
    });
    res.headers.set("Cache-Control", "no-store, max-age=0");
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to load market catalog", code: "INTERNAL_ERROR", details: String(err) },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "market-notify-post", max: 15 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Market notify");

  const { user } = await getAuthUserFromRequest(request);

  try {
    const body = await request.json();
    if (body?.action !== "notify_me") {
      return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
    }
    const lat = Number(body?.lat);
    const lng = Number(body?.lng);
    const address = String(body?.address || "").trim();
    const phone = String(body?.phone || "").trim();

    if (!isValidCoords(lat, lng)) {
      return NextResponse.json(
        { error: "Valid GPS coordinates are required.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const { error } = await supabase.from("market_notify_requests").insert({
      user_id: user?.id || null,
      lat,
      lng,
      address,
      phone,
    });

    if (error) {
      return NextResponse.json(
        { error: "Could not save notification request", details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 400 });
  }
}
