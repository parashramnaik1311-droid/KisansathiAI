import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "market-cart-get", max: 90 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Market cart");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ items: [], wishlistIds: [] });
  }

  try {
    const [{ data: cart }, { data: wishlistRows }] = await Promise.all([
      supabase.from("carts").select("id").eq("buyer_id", user.id).maybeSingle(),
      supabase.from("wishlist").select("master_product_id").eq("buyer_id", user.id),
    ]);

    const wishlistIds = (wishlistRows || []).map((w) => w.master_product_id);

    if (!cart?.id) {
      return NextResponse.json({ items: [], wishlistIds });
    }

    const { data: items } = await supabase
      .from("cart_items")
      .select("master_product_id, quantity, master_products(id, name, unit, image_url)")
      .eq("cart_id", cart.id);

    const formatted = (items || []).map((row) => ({
      master_product_id: row.master_product_id,
      quantity: Number(row.quantity || 1),
      name: row.master_products?.name || "",
      unit: row.master_products?.unit || "",
      image_url: row.master_products?.image_url || "",
    }));

    return NextResponse.json({ items: formatted, wishlistIds });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "market-cart-post", max: 90 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Market cart");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required", code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const action = String(body?.action || "");
    const masterProductId = String(body?.master_product_id || "").trim();

    if (action === "toggle_wishlist") {
      if (!masterProductId) {
        return NextResponse.json({ error: "master_product_id required" }, { status: 400 });
      }
      const { data: existing } = await supabase
        .from("wishlist")
        .select("id")
        .eq("buyer_id", user.id)
        .eq("master_product_id", masterProductId)
        .maybeSingle();

      if (existing?.id) {
        await supabase.from("wishlist").delete().eq("id", existing.id);
        return NextResponse.json({ ok: true, wishlisted: false });
      } else {
        await supabase
          .from("wishlist")
          .insert({ buyer_id: user.id, master_product_id: masterProductId });
        return NextResponse.json({ ok: true, wishlisted: true });
      }
    }

    if (action === "set_qty") {
      if (!masterProductId) {
        return NextResponse.json({ error: "master_product_id required" }, { status: 400 });
      }
      const quantity = Math.floor(Number(body?.quantity || 0));

      let { data: cart } = await supabase
        .from("carts")
        .select("id")
        .eq("buyer_id", user.id)
        .maybeSingle();

      if (!cart?.id) {
        const { data: created, error: createErr } = await supabase
          .from("carts")
          .insert({ buyer_id: user.id })
          .select("id")
          .single();
        if (createErr) {
          return NextResponse.json({ error: createErr.message }, { status: 500 });
        }
        cart = created;
      }

      if (quantity <= 0) {
        await supabase
          .from("cart_items")
          .delete()
          .eq("cart_id", cart.id)
          .eq("master_product_id", masterProductId);
      } else {
        await supabase.from("cart_items").upsert(
          {
            cart_id: cart.id,
            master_product_id: masterProductId,
            quantity,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "cart_id,master_product_id" }
        );
      }
      return NextResponse.json({ ok: true, quantity: Math.max(0, quantity) });
    }

    if (action === "clear_cart") {
      const { data: cart } = await supabase
        .from("carts")
        .select("id")
        .eq("buyer_id", user.id)
        .maybeSingle();
      if (cart?.id) {
        await supabase.from("cart_items").delete().eq("cart_id", cart.id);
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported cart action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 400 });
  }
}
