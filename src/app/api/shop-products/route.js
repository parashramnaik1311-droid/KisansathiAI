import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { isValidCoords } from "@/lib/geo";
import { isBannedPesticide } from "@/lib/pesticideSafety";
import { loadAllEntityPhotos, uploadAndSaveEntityPhotos } from "@/lib/listingPhotos";
import {
  CATALOG_PRESETS,
  inferProductCategory,
  normalizeCategoryId,
  PRODUCT_CATEGORY_META,
} from "@/lib/productCategories";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

async function upsertProductWithCategoryFallback(
  supabase,
  { name, technical_name, category, type, pack_size }
) {
  const catId = normalizeCategoryId(category || (type === "organic" ? "organic" : "medicine"));
  const dbType =
    type === "organic" || PRODUCT_CATEGORY_META[catId]?.dbType === "organic"
      ? "organic"
      : "chemical";

  const fallbackTech =
    catId === "vet" && !String(technical_name || "").toLowerCase().includes("[vet]")
      ? `[VET] ${technical_name || name}`
      : technical_name;

  let res = await supabase
    .from("products")
    .upsert(
      { name, technical_name, type: dbType, category: catId, pack_size, banned: false },
      { onConflict: "technical_name" }
    )
    .select()
    .single();

  if (res.error && String(res.error.message || "").toLowerCase().includes("category")) {
    res = await supabase
      .from("products")
      .upsert(
        { name, technical_name: fallbackTech, type: dbType, pack_size, banned: false },
        { onConflict: "technical_name" }
      )
      .select()
      .single();
  }
  return res;
}

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "shop-products-get", max: 30 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Product catalog");

  const { searchParams } = new URL(request.url);
  const shopId = (searchParams.get("shopId") || "").trim();

  const { data: catalog, error: catErr } = await supabase
    .from("products")
    .select("*")
    .eq("banned", false)
    .order("name", { ascending: true });

  if (catErr) {
    return NextResponse.json(
      { error: "Failed to fetch product catalog", code: "DB_ERROR", details: catErr.message },
      { status: 500 }
    );
  }

  const dbCatalog = (catalog || [])
    .filter((p) => !isBannedPesticide(p.technical_name))
    .map((p) => ({
      ...p,
      category: inferProductCategory(p),
    }));

  const seenTech = new Set(
    dbCatalog.map((p) => String(p.technical_name || "").trim().toLowerCase())
  );
  const missingPresets = CATALOG_PRESETS.filter(
    (preset) => !seenTech.has(preset.technical_name.trim().toLowerCase())
  );
  const fullCatalog = [...dbCatalog, ...missingPresets];

  let shopProducts = [];
  if (shopId) {
    const [{ data, error }, photoMap] = await Promise.all([
      supabase
        .from("shop_products")
        .select("*, products(*)")
        .eq("shop_id", shopId)
        .order("updated_at", { ascending: false }),
      loadAllEntityPhotos(supabase),
    ]);
    if (error) {
      return NextResponse.json(
        { error: "Failed to fetch shop inventory", code: "DB_ERROR", details: error.message },
        { status: 500 }
      );
    }
    shopProducts = (data || [])
      .filter(
        (item) => item.products && !item.products.banned && !isBannedPesticide(item.products.technical_name)
      )
      .map((item) => ({
        ...item,
        products: {
          ...item.products,
          category: inferProductCategory(item.products),
        },
        photo: photoMap[`shop-product:${item.id}`]?.[0] || "",
      }));
  }

  return NextResponse.json({
    source: "Supabase Products & Shop Inventory",
    updated_at: new Date().toISOString(),
    catalog: fullCatalog,
    shopProducts,
  });
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "shop-products-post", max: 20 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Shop inventory");

  const { user } = await getAuthUserFromRequest(request);

  try {
    const body = await request.json();
    const shop_id = String(body?.shop_id || "").trim();
    let product_id = String(body?.product_id || "").trim();
    const price = Number(body?.price);
    const in_stock = body?.in_stock !== false;

    if (!shop_id || !Number.isFinite(price) || price <= 0) {
      return NextResponse.json(
        { error: "Valid shop_id and positive price are required.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const { data: shop, error: shopErr } = await supabase
      .from("agro_shops")
      .select("id, owner_user_id, lat, lng, verified")
      .eq("id", shop_id)
      .single();

    if (shopErr || !shop) {
      return NextResponse.json(
        { error: "Shop not found", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    if (!shop.verified) {
      return NextResponse.json(
        {
          error:
            "Seller Account Locked: Please upload your KYC documents and wait for Admin approval before adding or editing shop products.",
          code: "SELLER_KYC_PENDING",
        },
        { status: 403 }
      );
    }

    if (!isValidCoords(Number(shop.lat), Number(shop.lng))) {
      return NextResponse.json(
        {
          error: "Shop GPS coordinates are missing. Capture Shop GPS in Seller Hub before listing products.",
          code: "SHOP_GPS_REQUIRED",
        },
        { status: 400 }
      );
    }

    if (shop.owner_user_id && (!user || user.id !== shop.owner_user_id)) {
      return NextResponse.json(
        { error: "Only the shop owner can manage this shop's inventory.", code: "FORBIDDEN" },
        { status: 403 }
      );
    }

    if (product_id.startsWith("preset:")) {
      const preset = CATALOG_PRESETS.find((p) => p.id === product_id);
      if (!preset) {
        return NextResponse.json(
          { error: "Invalid preset product selection.", code: "VALIDATION_ERROR" },
          { status: 400 }
        );
      }
      const { data: createdProd, error: prodErr } = await upsertProductWithCategoryFallback(
        supabase,
        preset
      );
      if (prodErr || !createdProd?.id) {
        return NextResponse.json(
          { error: "Failed to save preset product", code: "DB_ERROR", details: prodErr?.message },
          { status: 500 }
        );
      }
      product_id = createdProd.id;
    } else if (!product_id) {
      const name = String(body?.name || "").trim();
      const category = normalizeCategoryId(body?.category || body?.type);
      const pack_size = String(body?.pack_size || "").trim() || "1 Unit";
      const catTag = PRODUCT_CATEGORY_META[category]?.labels?.en || category;
      const technical_name =
        String(body?.technical_name || "").trim() || `${name} - ${catTag}`;
      const type =
        body?.type === "organic" || PRODUCT_CATEGORY_META[category]?.dbType === "organic"
          ? "organic"
          : "chemical";

      if (!name) {
        return NextResponse.json(
          { error: "Select a product_id or provide product name.", code: "VALIDATION_ERROR" },
          { status: 400 }
        );
      }

      if (isBannedPesticide(name) || isBannedPesticide(technical_name)) {
        return NextResponse.json(
          { error: "Banned pesticides in India cannot be listed.", code: "BANNED_PESTICIDE" },
          { status: 400 }
        );
      }

      const { data: createdProd, error: prodErr } = await upsertProductWithCategoryFallback(
        supabase,
        { name, technical_name, category, type, pack_size }
      );

      if (prodErr || !createdProd?.id) {
        return NextResponse.json(
          { error: "Failed to save product", code: "DB_ERROR", details: prodErr?.message },
          { status: 500 }
        );
      }
      product_id = createdProd.id;
    } else {
      const { data: prod } = await supabase
        .from("products")
        .select("id, name, technical_name, banned")
        .eq("id", product_id)
        .single();
      if (!prod || prod.banned || isBannedPesticide(prod.technical_name)) {
        return NextResponse.json(
          { error: "Product is unavailable or banned.", code: "BANNED_PESTICIDE" },
          { status: 400 }
        );
      }
    }

    const { data, error } = await supabase
      .from("shop_products")
      .upsert(
        {
          shop_id,
          product_id,
          price,
          in_stock,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "shop_id,product_id" }
      )
      .select("*, products(*)")
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Failed to update shop product", code: "DB_ERROR", details: error.message },
        { status: 500 }
      );
    }

    let itemPhoto = "";
    if (typeof body?.photo === "string" && body.photo.trim()) {
      const uploaded = await uploadAndSaveEntityPhotos(
        supabase,
        `shop-product:${data.id}`,
        [body.photo]
      );
      itemPhoto = uploaded[0] || "";
      if (itemPhoto && data.products?.name) {
        try {
          const { data: mp } = await supabase
            .from("master_products")
            .select("id")
            .eq("name", data.products.name)
            .maybeSingle();
          if (mp?.id) {
            await Promise.all([
              supabase.from("master_products").update({ image_url: itemPhoto }).eq("id", mp.id),
              supabase.from("market_products").update({ images: [itemPhoto] }).eq("master_product_id", mp.id),
            ]);
          }
        } catch {}
      }
    }

    return NextResponse.json({
      ok: true,
      source: "Supabase Shop Inventory",
      updated_at: data.updated_at,
      item: {
        ...data,
        products: data.products
          ? { ...data.products, category: inferProductCategory(data.products) }
          : data.products,
        photo: itemPhoto,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid request", code: "BAD_REQUEST", details: String(err) },
      { status: 400 }
    );
  }
}

export async function DELETE(request) {
  const limit = checkRateLimit(request, { keyPrefix: "shop-products-del", max: 20 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Shop inventory");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = (searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Product id is required", code: "VALIDATION_ERROR" }, { status: 400 });
    }

    const { data: existing } = await supabase
      .from("shop_products")
      .select("id, shop_id, agro_shops(owner_user_id, verified)")
      .eq("id", id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: "Product not found", code: "NOT_FOUND" }, { status: 404 });
    }
    if (existing.agro_shops?.owner_user_id && existing.agro_shops.owner_user_id !== user.id) {
      return NextResponse.json({ error: "Forbidden", code: "FORBIDDEN" }, { status: 403 });
    }
    if (!existing.agro_shops?.verified) {
      return NextResponse.json(
        {
          error: "Seller Account Locked: Your shop KYC documents must be approved by Admin first.",
          code: "SELLER_KYC_PENDING",
        },
        { status: 403 }
      );
    }

    const { error } = await supabase.from("shop_products").delete().eq("id", id);
    if (error) {
      return NextResponse.json({ error: error.message, code: "DB_ERROR" }, { status: 500 });
    }
    return NextResponse.json({ ok: true, deletedId: id });
  } catch (err) {
    return NextResponse.json({ error: String(err), code: "BAD_REQUEST" }, { status: 400 });
  }
}
