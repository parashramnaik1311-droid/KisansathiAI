import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { normalizeProductKey } from "@/lib/marketTypes";
import { uploadAndSaveEntityPhotos } from "@/lib/listingPhotos";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

async function resolveMasterProduct(
  supabase,
  { name, unit, category_id, image_url, description }
) {
  const { normalized_name, normalized_unit } = normalizeProductKey(name, unit);

  const { data: existing } = await supabase
    .from("master_products")
    .select("id, image_url")
    .eq("normalized_name", normalized_name)
    .eq("normalized_unit", normalized_unit)
    .maybeSingle();

  if (existing?.id) {
    if (!existing.image_url && image_url) {
      await supabase
        .from("master_products")
        .update({ image_url })
        .eq("id", existing.id);
    }
    return existing.id;
  }

  const { data: created, error } = await supabase
    .from("master_products")
    .insert({
      name: name.trim(),
      normalized_name,
      category_id,
      unit: unit.trim(),
      normalized_unit,
      image_url: image_url || "",
      description: description || "",
    })
    .select("id")
    .single();

  if (error) throw new Error(error.message);
  return created.id;
}

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "market-seller-prod-get", max: 60 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Seller products");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  const [{ data: business }, { data: categories }] = await Promise.all([
    supabase.from("businesses").select("id").eq("owner_id", user.id).maybeSingle(),
    supabase
      .from("categories")
      .select("id, slug, name_en, name_mr, icon_name, tint_bg")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
  ]);

  if (!business?.id) {
    return NextResponse.json({ products: [], categories: categories || [] });
  }

  const { data: products, error } = await supabase
    .from("market_products")
    .select("*")
    .eq("business_id", business.id)
    .order("updated_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    products: products || [],
    categories: categories || [],
  });
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "market-seller-prod-post", max: 30 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Seller products");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const { data: business } = await supabase
      .from("businesses")
      .select("id")
      .eq("owner_id", user.id)
      .maybeSingle();

    if (!business?.id) {
      return NextResponse.json(
        { error: "Create your Seller Business profile first.", code: "BUSINESS_REQUIRED" },
        { status: 400 }
      );
    }

    const body = await request.json();
    const name = String(body?.name || "").trim();
    const categoryId = String(body?.category_id || "").trim();
    const unit = String(body?.unit || "").trim();
    const price = Number(body?.price);
    const stock = Math.max(0, Math.floor(Number(body?.stock ?? 0)));
    const description = String(body?.description || "").trim();
    const rawImages = Array.isArray(body?.images) ? body.images : [];
    const isActive = body?.is_active !== false;

    if (!name || !categoryId || !unit || !Number.isFinite(price) || price <= 0) {
      return NextResponse.json(
        { error: "Name, category, unit, and positive price are required.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const uploadedImages =
      rawImages.length > 0
        ? await uploadAndSaveEntityPhotos(
            supabase,
            `market-prod:${business.id}:${Date.now()}`,
            rawImages
          )
        : [];

    const masterProductId = await resolveMasterProduct(supabase, {
      name,
      unit,
      category_id: categoryId,
      image_url: uploadedImages[0] || "",
      description,
    });

    const { data, error } = await supabase
      .from("market_products")
      .upsert(
        {
          business_id: business.id,
          master_product_id: masterProductId,
          name,
          category_id: categoryId,
          unit,
          price,
          stock,
          images: uploadedImages,
          description,
          is_active: isActive,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "business_id,master_product_id" }
      )
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, product: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 400 });
  }
}

export async function PATCH(request) {
  const limit = checkRateLimit(request, { keyPrefix: "market-seller-prod-patch", max: 40 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Seller products");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const { data: business } = await supabase
      .from("businesses")
      .select("id")
      .eq("owner_id", user.id)
      .maybeSingle();
    if (!business?.id) {
      return NextResponse.json({ error: "Business not found", code: "NOT_FOUND" }, { status: 404 });
    }

    const body = await request.json();
    const id = String(body?.id || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Product id required" }, { status: 400 });
    }

    const patch = { updated_at: new Date().toISOString() };
    if (typeof body?.name === "string" && body.name.trim()) patch.name = body.name.trim();
    if (typeof body?.unit === "string" && body.unit.trim()) patch.unit = body.unit.trim();
    if (typeof body?.category_id === "string" && body.category_id.trim()) {
      patch.category_id = body.category_id.trim();
    }
    if (typeof body?.description === "string") patch.description = body.description.trim();
    if (typeof body?.is_active === "boolean") patch.is_active = body.is_active;
    if (body?.price !== undefined && Number(body.price) > 0) patch.price = Number(body.price);
    if (body?.stock !== undefined && Number(body.stock) >= 0) {
      patch.stock = Math.floor(Number(body.stock));
    }
    if (Array.isArray(body?.images)) {
      patch.images = await uploadAndSaveEntityPhotos(
        supabase,
        `market-prod:${business.id}:${id}`,
        body.images
      );
    }

    const { data, error } = await supabase
      .from("market_products")
      .update(patch)
      .eq("id", id)
      .eq("business_id", business.id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, product: data });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 400 });
  }
}

export async function DELETE(request) {
  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Seller products");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = (searchParams.get("id") || "").trim();
  if (!id) {
    return NextResponse.json({ error: "Product id required" }, { status: 400 });
  }

  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!business?.id) {
    return NextResponse.json({ error: "Business not found" }, { status: 404 });
  }

  const { error } = await supabase
    .from("market_products")
    .delete()
    .eq("id", id)
    .eq("business_id", business.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
