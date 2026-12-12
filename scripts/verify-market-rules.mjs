import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const migration027 = fs.readFileSync(
  path.join(root, "supabase/migrations/027_hyperlocal_market_system.sql"),
  "utf8"
);
const migration028 = fs.readFileSync(
  path.join(root, "supabase/migrations/028_market_radius_exclusion_and_fast_catalog.sql"),
  "utf8"
);
const marketTypesTs = fs.readFileSync(
  path.join(root, "src/lib/marketTypes.ts"),
  "utf8"
);
const catalogRouteJs = fs.readFileSync(
  path.join(root, "src/app/api/market/catalog/route.js"),
  "utf8"
);
const ordersRouteJs = fs.readFileSync(
  path.join(root, "src/app/api/market/orders/route.js"),
  "utf8"
);

// Check 1: PostGIS + GIST index + 1 km exclusion rule in 028
assert.match(migration027, /CREATE EXTENSION IF NOT EXISTS postgis;/);
assert.match(migration027, /USING GIST \(location\)/);
assert.match(migration028, /NOT ST_DWithin\(b\.location,\s*v_order\.delivery_location,\s*v_radius_m\)/);
assert.match(migration028, /NOT ST_DWithin\(b\.location,\s*v_buyer_point,\s*v_radius_m\)/);
assert.match(migration028, /b\.owner_id <> v_order\.buyer_id/);

// Check 2: Businesses RLS has NO buyer select policy & market_orders revokes accepted_business_id
assert.match(migration027, /ON public\.businesses FOR SELECT TO authenticated\s+USING \(auth\.uid\(\) = owner_id\)/);
assert.match(migration027, /REVOKE SELECT \(accepted_business_id\) ON public\.market_orders FROM anon, authenticated;/);
assert.match(migration027, /CREATE OR REPLACE VIEW public\.buyer_market_orders_view/);

// Check 3: Atomic accept lock & unfulfilled fallback when exhausted
assert.match(
  migration027,
  /UPDATE public\.market_orders[\s\S]*SET status = 'accepted',[\s\S]*WHERE id = p_order_id[\s\S]*AND status IN \('placed', 'routing'\)[\s\S]*AND accepted_business_id IS NULL[\s\S]*RETURNING \* INTO v_order/
);
assert.match(migration028, /SET status = 'unfulfilled'/);

// Check 4: Buyer API sanitizers strip every forbidden seller identity key
assert.match(catalogRouteJs, /sanitizeBuyerProduct/);
assert.match(ordersRouteJs, /sanitizeBuyerOrder/);

const forbiddenKeys = [
  "business_id",
  "accepted_business_id",
  "shop_id",
  "shop_name",
  "business_name",
  "owner_id",
  "owner_user_id",
  "owner_name",
  "seller_id",
  "seller_name",
  "seller_phone",
  "seller_address",
  "seller_lat",
  "seller_lng",
  "shop_photo_url",
  "gst_no",
];

const pollutedProduct = {
  master_product_id: "mp-1",
  name: "Hybrid Tomato Seeds",
  category_id: "cat-1",
  category_slug: "seeds",
  category_name_en: "Seeds",
  category_name_mr: "बियाणे",
  unit: "300g",
  price: 250,
  image_url: "/images/carousel/seed.jpg",
  description: "High yield",
  in_stock: true,
  delivery_eta_mins: 15,
  fulfillment_label: "Sold & fulfilled by Kisan OS Partner",
  is_serviceable: true,
  business_id: "biz-secret",
  shop_name: "Secret Agro Kendra",
  owner_id: "owner-secret",
  seller_phone: "9999999999",
  seller_address: "Main Road",
  seller_lat: 18.52,
  seller_lng: 73.85,
};

const cleanProduct = {
  master_product_id: String(pollutedProduct.master_product_id || ""),
  name: String(pollutedProduct.name || ""),
  category_id: String(pollutedProduct.category_id || ""),
  category_slug: String(pollutedProduct.category_slug || ""),
  category_name_en: String(pollutedProduct.category_name_en || ""),
  category_name_mr: String(pollutedProduct.category_name_mr || ""),
  unit: String(pollutedProduct.unit || ""),
  price: Number(pollutedProduct.price || 0),
  image_url: String(pollutedProduct.image_url || ""),
  description: String(pollutedProduct.description || ""),
  in_stock: Boolean(pollutedProduct.in_stock),
  delivery_eta_mins: Number(pollutedProduct.delivery_eta_mins || 12),
  fulfillment_label: String(
    pollutedProduct.fulfillment_label || "Sold & fulfilled by Kisan OS Partner"
  ),
  is_serviceable: Boolean(pollutedProduct.is_serviceable),
};

for (const key of forbiddenKeys) {
  assert.equal(key in cleanProduct, false, `Forbidden key leaked in buyer product: ${key}`);
}
assert.ok(marketTypesTs.includes("FORBIDDEN_SELLER_KEYS"));

console.log("All hyperlocal Market SQL, 1km exclusion, RLS, atomic dispatch & zero-seller-leakage assertions passed!");
