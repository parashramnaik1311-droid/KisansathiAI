export interface MarketCategory {
  id: string;
  slug: string;
  name_en: string;
  name_mr: string;
  name_hi?: string;
  icon_name: string;
  tint_bg: string;
  sort_order: number;
}

export interface MarketBanner {
  id: string;
  title_en: string;
  title_mr: string;
  subtitle_en: string;
  subtitle_mr: string;
  cta_label_en: string;
  cta_label_mr: string;
  category_slug: string | null;
  image_url: string;
  sort_order: number;
}

export interface MarketProduct {
  master_product_id: string;
  name: string;
  category_id: string;
  category_slug: string;
  category_name_en: string;
  category_name_mr: string;
  unit: string;
  price: number;
  image_url: string;
  description: string;
  in_stock: boolean;
  delivery_eta_mins: number;
  fulfillment_label: string;
  is_serviceable?: boolean;
}

export interface MarketCartItem {
  master_product_id: string;
  name: string;
  unit: string;
  price: number;
  image_url: string;
  quantity: number;
  delivery_eta_mins?: number;
}

export type MarketOrderStatus =
  | "placed"
  | "routing"
  | "accepted"
  | "packed"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "unfulfilled";

export interface BuyerMarketOrderItem {
  id: string;
  master_product_id: string;
  product_name: string;
  unit: string;
  image_url: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface BuyerMarketOrder {
  id: string;
  order_code: string;
  delivery_address: string;
  delivery_lat: number;
  delivery_lng: number;
  total: number;
  payment_method: string;
  payment_status: string;
  status: MarketOrderStatus;
  routing_mode: "sequential" | "broadcast_top_n";
  eta_minutes: number;
  fulfillment_label: string;
  cancel_reason?: string | null;
  accepted_at?: string | null;
  created_at: string;
  updated_at: string;
  items: BuyerMarketOrderItem[];
}

export interface SellerBusinessProfile {
  id: string;
  owner_id: string;
  name: string;
  owner_name: string;
  phone: string;
  address: string;
  shop_photo_url: string;
  gst_no: string;
  lat: number;
  lng: number;
  is_active: boolean;
  is_online: boolean;
  rating: number;
  acceptance_rate: number;
}

export interface SellerMarketProduct {
  id: string;
  business_id: string;
  master_product_id: string;
  name: string;
  category_id: string;
  unit: string;
  price: number;
  stock: number;
  images: string[];
  description: string;
  is_active: boolean;
  updated_at: string;
}

export interface SellerIncomingDispatch {
  attempt_id: string;
  order_id: string;
  order_code: string;
  distance_m: number;
  attempted_at: string;
  expires_at: string;
  remaining_seconds: number;
  total: number;
  payment_method: string;
  delivery_area_hint: string;
  items: Array<{
    product_name: string;
    unit: string;
    quantity: number;
    unit_price: number;
  }>;
}

export interface SellerActiveOrder {
  id: string;
  order_code: string;
  status: MarketOrderStatus;
  buyer_name: string;
  buyer_phone: string;
  delivery_address: string;
  delivery_lat: number;
  delivery_lng: number;
  total: number;
  payment_method: string;
  payment_status: string;
  accepted_at: string | null;
  created_at: string;
  items: BuyerMarketOrderItem[];
}

export const FORBIDDEN_SELLER_KEYS = [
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
] as const;

/**
 * Strict allowlist sanitizer for buyer-facing product payloads.
 * Guarantees zero seller identity fields ever cross the API boundary.
 */
export function sanitizeBuyerProduct(row: Record<string, unknown>): MarketProduct {
  return {
    master_product_id: String(row.master_product_id || ""),
    name: String(row.name || ""),
    category_id: String(row.category_id || ""),
    category_slug: String(row.category_slug || ""),
    category_name_en: String(row.category_name_en || ""),
    category_name_mr: String(row.category_name_mr || ""),
    unit: String(row.unit || ""),
    price: Number(row.price || 0),
    image_url: String(row.image_url || ""),
    description: String(row.description || ""),
    in_stock: Boolean(row.in_stock),
    delivery_eta_mins: Number(row.delivery_eta_mins || 12),
    fulfillment_label: String(
      row.fulfillment_label || "Sold & fulfilled by Kisan OS Partner"
    ),
    is_serviceable:
      row.is_serviceable === undefined ? true : Boolean(row.is_serviceable),
  };
}

/**
 * Strict allowlist sanitizer for buyer-facing order payloads.
 * Never returns accepted_business_id, seller phone, seller name, or seller location.
 */
export function sanitizeBuyerOrder(
  row: Record<string, unknown>,
  items: BuyerMarketOrderItem[] = []
): BuyerMarketOrder {
  return {
    id: String(row.id || ""),
    order_code: String(row.order_code || ""),
    delivery_address: String(row.delivery_address || ""),
    delivery_lat: Number(row.delivery_lat || 0),
    delivery_lng: Number(row.delivery_lng || 0),
    total: Number(row.total || 0),
    payment_method: String(row.payment_method || "cod"),
    payment_status: String(row.payment_status || "pending"),
    status: String(row.status || "placed") as MarketOrderStatus,
    routing_mode:
      row.routing_mode === "broadcast_top_n" ? "broadcast_top_n" : "sequential",
    eta_minutes: Number(row.eta_minutes || 15),
    fulfillment_label: String(
      row.fulfillment_label || "Sold & fulfilled by Kisan OS Partner"
    ),
    cancel_reason: row.cancel_reason ? String(row.cancel_reason) : null,
    accepted_at: row.accepted_at ? String(row.accepted_at) : null,
    created_at: String(row.created_at || ""),
    updated_at: String(row.updated_at || ""),
    items: items.map((it) => ({
      id: String(it.id || ""),
      master_product_id: String(it.master_product_id || ""),
      product_name: String(it.product_name || ""),
      unit: String(it.unit || ""),
      image_url: String(it.image_url || ""),
      quantity: Number(it.quantity || 1),
      unit_price: Number(it.unit_price || 0),
      line_total: Number(it.line_total || 0),
    })),
  };
}

export function normalizeProductKey(name: string, unit: string): {
  normalized_name: string;
  normalized_unit: string;
} {
  const norm = (s: string) =>
    String(s || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  return {
    normalized_name: norm(name),
    normalized_unit: norm(unit).replace(/\s+/g, ""),
  };
}

const SLUG_TO_TRANS_KEY: Record<string, string> = {
  seeds: "marketCatSeeds",
  fertilizers: "marketCatFertilizers",
  pesticides: "marketCatPesticides",
  tools: "marketCatTools",
  "animal-feed": "marketCatAnimalFeed",
  vegetables: "marketCatVegetables",
  fruits: "marketCatFruits",
  dairy: "marketCatDairy",
};

export function getLocalizedCategoryName(
  slug: string | undefined,
  t: Record<string, string>,
  fallback?: { name_en?: string; name_mr?: string; name_hi?: string },
  language?: string
): string {
  const key = slug ? SLUG_TO_TRANS_KEY[slug] : undefined;
  if (key && t[key]) return t[key];
  if (language === "mr" && fallback?.name_mr) return fallback.name_mr;
  if (language === "hi" && fallback?.name_hi) return fallback.name_hi;
  return fallback?.name_en || fallback?.name_mr || slug || "";
}

const STATUS_TO_TRANS_KEY: Record<string, string> = {
  placed: "marketStatusPlaced",
  routing: "marketStatusRouting",
  accepted: "marketStatusAccepted",
  packed: "marketStatusPacked",
  out_for_delivery: "marketStatusOutForDelivery",
  delivered: "marketStatusDelivered",
  cancelled: "marketStatusCancelled",
  unfulfilled: "marketStatusUnfulfilled",
};

export function getLocalizedOrderStatus(
  status: string,
  t: Record<string, string>
): string {
  const key = STATUS_TO_TRANS_KEY[status];
  if (key && t[key]) return t[key];
  return status.replace(/_/g, " ");
}
