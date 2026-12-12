import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { haversineKm, isValidCoords } from "@/lib/geo";
import { sanitizeBuyerProduct } from "@/lib/marketTypes";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

function mapLegacyCategoryToSlug(rawCat) {
  const c = String(rawCat || "").toLowerCase();
  if (c === "seed" || c === "seeds") return "seeds";
  if (c === "fertilizer" || c === "fertilizers") return "fertilizers";
  if (c === "tool" || c === "tools" || c === "pump") return "tools";
  if (c === "vet" || c === "animal-feed") return "animal-feed";
  if (c === "nursery" || c === "vegetables") return "vegetables";
  return "pesticides";
}

function getFallbackProductImage(name, categorySlug) {
  const lower = String(name || "").toLowerCase();
  if (lower.includes("neem") || lower.includes("azadirachtin")) return "/images/carousel/neem-oil.jpg";
  if (lower.includes("milk") || lower.includes("dairy") || lower.includes("cattle") || categorySlug === "animal-feed" || categorySlug === "dairy") {
    return "/images/carousel/vet.jpg";
  }
  if (categorySlug === "fertilizers") return "/images/carousel/fertilizer.jpg";
  if (categorySlug === "pesticides") return "/images/carousel/medicine.jpg";
  if (categorySlug === "tools") return "/images/carousel/tool.jpg";
  return "/images/carousel/seed.jpg";
}

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "market-catalog-get", max: 120 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Market catalog");

  const { searchParams } = new URL(request.url);
  const lat = searchParams.get("lat") !== null ? Number(searchParams.get("lat")) : NaN;
  const lng = searchParams.get("lng") !== null ? Number(searchParams.get("lng")) : NaN;
  const hasCoords = isValidCoords(lat, lng);
  const categoryId = (searchParams.get("categoryId") || "").trim() || null;
  const search = (searchParams.get("search") || "").trim() || null;
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const pageSize = Math.min(50, Math.max(1, Number(searchParams.get("pageSize") || 20)));

  const { user } = await getAuthUserFromRequest(request);
  const viewerId = user?.id || null;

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
        .select("delivery_radius_km")
        .eq("key", "default")
        .maybeSingle(),
    ]);

    const categories = Array.isArray(catsRes.data) ? catsRes.data : [];
    const banners = Array.isArray(bannersRes.data) ? bannersRes.data : [];
    const deliveryRadiusKm = Number(settingsRes.data?.delivery_radius_km ?? 1.0);

    // Primary fast path: try PostGIS RPC (supports 7-arg migration 028, or fallback to 6-arg migration 027)
    let rpcRows = null;
    const rpc7 = await supabase.rpc("get_market_products", {
      buyer_lat: hasCoords ? lat : null,
      buyer_lng: hasCoords ? lng : null,
      p_category_id: categoryId,
      p_search: search,
      p_page: page,
      p_page_size: pageSize,
      p_viewer_id: viewerId,
    });

    if (!rpc7.error && Array.isArray(rpc7.data) && rpc7.data.length > 0) {
      rpcRows = rpc7.data;
    } else if (rpc7.error && hasCoords) {
      // Compatibility if migration 028 has not been applied in SQL Editor yet
      const rpc6 = await supabase.rpc("get_market_products", {
        buyer_lat: lat,
        buyer_lng: lng,
        p_category_id: categoryId,
        p_search: search,
        p_page: page,
        p_page_size: pageSize,
      });
      if (!rpc6.error && Array.isArray(rpc6.data) && rpc6.data.length > 0) {
        rpcRows = rpc6.data;
      }
    }

    let products = [];
    let totalCount = 0;

    if (Array.isArray(rpcRows) && rpcRows.length > 0) {
      totalCount = Number(rpcRows[0].total_count || rpcRows.length);
      products = rpcRows.map((row) =>
        sanitizeBuyerProduct({
          ...row,
          image_url:
            row.image_url ||
            getFallbackProductImage(row.name, row.category_slug),
        })
      );
    } else {
      // Open-catalog fallback: show all active market_products (or legacy shop_products if market_products empty)
      // strictly passing through sanitizeBuyerProduct so ZERO seller identity fields leave the server.
      const catById = new Map(categories.map((c) => [c.id, c]));
      const catBySlug = new Map(categories.map((c) => [c.slug, c]));

      const { data: mpRows } = await supabase
        .from("market_products")
        .select(
          "master_product_id, name, category_id, unit, price, stock, images, description, businesses!inner(owner_id, lat, lng, is_active, is_online)"
        )
        .eq("is_active", true)
        .gt("stock", 0)
        .eq("businesses.is_active", true)
        .eq("businesses.is_online", true);

      const dedupMap = new Map();
      for (const row of mpRows || []) {
        const biz = row.businesses;
        if (!biz) continue;
        const cat = catById.get(row.category_id);
        if (categoryId && row.category_id !== categoryId) continue;
        if (search) {
          const q = search.toLowerCase();
          const hay = `${row.name} ${cat?.name_en || ""} ${cat?.name_mr || ""}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }
        const distKm =
          hasCoords && typeof biz.lat === "number" && typeof biz.lng === "number"
            ? haversineKm(lat, lng, biz.lat, biz.lng)
            : null;
        const isOwn = Boolean(viewerId && biz.owner_id === viewerId);
        const withinExclusion = distKm !== null && distKm <= deliveryRadiusKm;
        const canFulfill = !isOwn && !withinExclusion;

        const key = String(row.master_product_id);
        const prev = dedupMap.get(key);
        const candidate = {
          master_product_id: key,
          name: row.name,
          category_id: row.category_id,
          category_slug: cat?.slug || "seeds",
          category_name_en: cat?.name_en || "",
          category_name_mr: cat?.name_mr || "",
          unit: row.unit,
          price: Number(row.price),
          image_url: Array.isArray(row.images) ? row.images[0] || "" : "",
          description: row.description || "",
          in_stock: true,
          delivery_eta_mins:
            distKm !== null ? Math.max(15, Math.min(60, Math.round(15 + distKm))) : 20,
          fulfillment_label: "Sold & fulfilled by Kisan OS Partner",
          is_serviceable: canFulfill,
        };

        if (
          !prev ||
          (candidate.is_serviceable && !prev.is_serviceable) ||
          (candidate.is_serviceable === prev.is_serviceable && candidate.price < prev.price)
        ) {
          dedupMap.set(key, candidate);
        }
      }

      // If market_products is still empty, surface active legacy shop_products anonymously
      if (dedupMap.size === 0) {
        const { data: spRows } = await supabase
          .from("shop_products")
          .select(
            "id, price, in_stock, agro_shops!inner(owner_user_id, lat, lng, is_open), products!inner(id, name, category, pack_size, banned)"
          )
          .eq("in_stock", true)
          .gt("price", 0)
          .eq("products.banned", false);

        for (const row of spRows || []) {
          const shop = row.agro_shops;
          const prod = row.products;
          if (!shop || !prod || shop.is_open === false) continue;
          const slug = mapLegacyCategoryToSlug(prod.category);
          const cat = catBySlug.get(slug) || categories[0];
          if (categoryId && cat?.id !== categoryId) continue;
          if (search) {
            const q = search.toLowerCase();
            const hay = `${prod.name} ${cat?.name_en || ""} ${cat?.name_mr || ""}`.toLowerCase();
            if (!hay.includes(q)) continue;
          }
          const distKm =
            hasCoords && typeof shop.lat === "number" && typeof shop.lng === "number"
              ? haversineKm(lat, lng, shop.lat, shop.lng)
              : null;
          const isOwn = Boolean(viewerId && shop.owner_user_id === viewerId);
          const withinExclusion = distKm !== null && distKm <= deliveryRadiusKm;
          const canFulfill = !isOwn && !withinExclusion;

          const key = String(prod.id);
          const candidate = {
            master_product_id: key,
            name: prod.name,
            category_id: cat?.id || "",
            category_slug: cat?.slug || slug,
            category_name_en: cat?.name_en || "",
            category_name_mr: cat?.name_mr || "",
            unit: prod.pack_size || "1 Unit",
            price: Number(row.price),
            image_url: `/images/carousel/${slug === "animal-feed" ? "vet" : slug === "pesticides" ? "medicine" : slug === "fertilizers" ? "fertilizer" : "seed"}.jpg`,
            description: "",
            in_stock: true,
            delivery_eta_mins:
              distKm !== null ? Math.max(15, Math.min(60, Math.round(15 + distKm))) : 20,
            fulfillment_label: "Sold & fulfilled by Kisan OS Partner",
            is_serviceable: canFulfill,
          };
          const prev = dedupMap.get(key);
          if (
            !prev ||
            (candidate.is_serviceable && !prev.is_serviceable) ||
            (candidate.is_serviceable === prev.is_serviceable && candidate.price < prev.price)
          ) {
            dedupMap.set(key, candidate);
          }
        }
      }

      const allItems = Array.from(dedupMap.values()).sort((a, b) => {
        if (a.is_serviceable !== b.is_serviceable) return a.is_serviceable ? -1 : 1;
        return a.price - b.price;
      });
      totalCount = allItems.length;
      const offset = (page - 1) * pageSize;
      products = allItems
        .slice(offset, offset + pageSize)
        .map((item) => sanitizeBuyerProduct(item));
    }

    const hasServiceableSellers = products.some((p) => p.is_serviceable !== false);

    const res = NextResponse.json({
      categories,
      banners,
      deliveryRadiusKm,
      hasNearbySellers: products.length > 0,
      hasServiceableSellers,
      products,
      totalCount,
      page,
      pageSize,
      hasMore: page * pageSize < totalCount,
      locationRequired: false,
    });
    res.headers.set(
      "Cache-Control",
      viewerId ? "private, max-age=10" : "public, s-maxage=15, stale-while-revalidate=60"
    );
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
