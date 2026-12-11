-- ============================================================================
-- Migration 027: Hyperlocal Anonymous-Seller Market System (Buyer + Seller)
-- Safe & Idempotent for Supabase / PostgreSQL
--
-- Design Notes (adapting to existing 001_kisan_schema.sql):
--  - Existing `public.products` & `public.orders` serve the legacy Medicine /
--    Agro-Shop booking flow (`/bookings`, `/scan`). To avoid breaking existing
--    screens, the new hyperlocal anonymous marketplace uses `businesses`,
--    `categories`, `banners`, `master_products`, `market_products`, `wishlist`,
--    `carts`, `cart_items`, `market_orders`, `market_order_items`, and
--    `order_dispatch_attempts`.
--  - Seller identity (name, owner, phone, address, location, id) is strictly
--    hidden from buyers at BOTH the RLS / column-privilege level and RPC level.
-- ============================================================================

-- 1. Enable PostGIS for geospatial radius & distance queries
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Global Market Settings (radius, routing mode, accept timeout)
CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY DEFAULT 'default',
  delivery_radius_km NUMERIC(6, 2) NOT NULL DEFAULT 1.00 CHECK (delivery_radius_km > 0),
  routing_mode TEXT NOT NULL DEFAULT 'sequential' CHECK (routing_mode IN ('sequential', 'broadcast_top_n')),
  accept_window_seconds INTEGER NOT NULL DEFAULT 60 CHECK (accept_window_seconds >= 15),
  broadcast_top_n INTEGER NOT NULL DEFAULT 3 CHECK (broadcast_top_n >= 1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.app_settings (key, delivery_radius_km, routing_mode, accept_window_seconds, broadcast_top_n)
VALUES ('default', 1.00, 'sequential', 60, 3)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "app_settings_public_read" ON public.app_settings;
CREATE POLICY "app_settings_public_read"
  ON public.app_settings FOR SELECT TO anon, authenticated
  USING (TRUE);

-- 3. Market Categories (data-driven horizontal chips)
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_mr TEXT NOT NULL,
  name_hi TEXT NOT NULL DEFAULT '',
  icon_name TEXT NOT NULL DEFAULT 'sprout',
  tint_bg TEXT NOT NULL DEFAULT '#E8F5E9',
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.categories (slug, name_en, name_mr, name_hi, icon_name, tint_bg, sort_order) VALUES
  ('seeds', 'Seeds', 'बियाणे', 'बीज', 'sprout', '#E8F5E9', 1),
  ('fertilizers', 'Fertilizers', 'खते', 'खाद', 'flask-conical', '#F1F8E9', 2),
  ('pesticides', 'Pesticides', 'कीटकनाशके', 'कीटनाशक', 'shield-check', '#DCEDC8', 3),
  ('tools', 'Tools', 'अवजारे', 'औजार', 'wrench', '#E8F5E9', 4),
  ('animal-feed', 'Animal Feed', 'पशुखाद्य', 'पशु आहार', 'wheat', '#F1F8E9', 5),
  ('vegetables', 'Vegetables', 'भाजीपाला', 'सब्जियां', 'carrot', '#E8F5E9', 6),
  ('fruits', 'Fruits', 'फळे', 'फल', 'apple', '#F1F8E9', 7),
  ('dairy', 'Dairy', 'दुग्धजन्य', 'डेयरी', 'milk', '#DCEDC8', 8)
ON CONFLICT (slug) DO UPDATE SET
  name_en = EXCLUDED.name_en,
  name_mr = EXCLUDED.name_mr,
  name_hi = EXCLUDED.name_hi,
  icon_name = EXCLUDED.icon_name,
  tint_bg = EXCLUDED.tint_bg,
  sort_order = EXCLUDED.sort_order;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "categories_public_read" ON public.categories;
CREATE POLICY "categories_public_read"
  ON public.categories FOR SELECT TO anon, authenticated
  USING (is_active = TRUE);

-- 4. Market Promo Banners (admin controlled)
CREATE TABLE IF NOT EXISTS public.banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title_en TEXT NOT NULL,
  title_mr TEXT NOT NULL,
  subtitle_en TEXT NOT NULL DEFAULT '',
  subtitle_mr TEXT NOT NULL DEFAULT '',
  cta_label_en TEXT NOT NULL DEFAULT 'Shop Now',
  cta_label_mr TEXT NOT NULL DEFAULT 'आता खरेदी करा',
  category_slug TEXT,
  image_url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.banners (title_en, title_mr, subtitle_en, subtitle_mr, cta_label_en, cta_label_mr, category_slug, image_url, sort_order)
SELECT
  v.title_en, v.title_mr, v.subtitle_en, v.subtitle_mr, v.cta_label_en, v.cta_label_mr, v.category_slug, v.image_url, v.sort_order
FROM (
  VALUES
    (
      'This week''s fresh picks',
      'या आठवड्याची ताजी निवड',
      'Certified seeds, fertilizers & farm inputs delivered in minutes',
      'प्रमाणित बियाणे, खते आणि शेती साहित्य त्वरित घरपोच',
      'Shop Now',
      'खरेदी करा',
      'seeds',
      '/images/carousel/seed.jpg',
      1
    ),
    (
      'Crop protection essentials',
      'पीक संरक्षण आवश्यक उत्पादने',
      'Organic neem & trusted sprays from verified partners near you',
      'जवळच्या विश्वासू केंद्रातून सेंद्रिय आणि सुरक्षित फवारणी उत्पादने',
      'Explore',
      'पहा',
      'pesticides',
      '/images/carousel/neem-oil.jpg',
      2
    ),
    (
      'Dairy & Pashu Khadya',
      'दुग्धव्यवसाय व पशुखाद्य',
      'Balanced cattle feed & mineral supplements at best local rates',
      'संतुलित गोळी पेंड व मिनरल मिक्सचर सर्वोत्तम स्थानिक दरात',
      'Order Fast',
      'ऑर्डर करा',
      'animal-feed',
      '/images/carousel/vet.jpg',
      3
    )
) AS v(title_en, title_mr, subtitle_en, subtitle_mr, cta_label_en, cta_label_mr, category_slug, image_url, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM public.banners);

ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "banners_public_read" ON public.banners;
CREATE POLICY "banners_public_read"
  ON public.banners FOR SELECT TO anon, authenticated
  USING (is_active = TRUE);

-- 5. Seller Businesses (STRICTLY PRIVATE: ZERO BUYER ACCESS VIA RLS)
CREATE TABLE IF NOT EXISTS public.businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  owner_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  shop_photo_url TEXT DEFAULT '',
  gst_no TEXT DEFAULT '',
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  location geography(Point, 4326) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_online BOOLEAN NOT NULL DEFAULT TRUE,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 5.00,
  acceptance_rate NUMERIC(5, 2) NOT NULL DEFAULT 100.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id)
);

CREATE INDEX IF NOT EXISTS idx_businesses_location_gist
  ON public.businesses USING GIST (location);

CREATE INDEX IF NOT EXISTS idx_businesses_active_online
  ON public.businesses (is_active, is_online);

-- Keep geography location synced automatically with lat/lng
CREATE OR REPLACE FUNCTION public.sync_business_location_point()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.lat IS NOT NULL AND NEW.lng IS NOT NULL THEN
    NEW.location := ST_SetSRID(ST_MakePoint(NEW.lng, NEW.lat), 4326)::geography;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_business_location ON public.businesses;
CREATE TRIGGER trg_sync_business_location
  BEFORE INSERT OR UPDATE ON public.businesses
  FOR EACH ROW EXECUTE FUNCTION public.sync_business_location_point();

ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;

-- ONLY the business owner can read/write their own business row. Buyers have ZERO access.
DROP POLICY IF EXISTS "businesses_owner_select" ON public.businesses;
CREATE POLICY "businesses_owner_select"
  ON public.businesses FOR SELECT TO authenticated
  USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "businesses_owner_insert" ON public.businesses;
CREATE POLICY "businesses_owner_insert"
  ON public.businesses FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "businesses_owner_update" ON public.businesses;
CREATE POLICY "businesses_owner_update"
  ON public.businesses FOR UPDATE TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "businesses_owner_delete" ON public.businesses;
CREATE POLICY "businesses_owner_delete"
  ON public.businesses FOR DELETE TO authenticated
  USING (auth.uid() = owner_id);

-- 6. Master Products (for deduplication across nearby sellers)
CREATE TABLE IF NOT EXISTS public.master_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  unit TEXT NOT NULL,
  normalized_unit TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (normalized_name, normalized_unit)
);

CREATE INDEX IF NOT EXISTS idx_master_products_cat ON public.master_products (category_id);

ALTER TABLE public.master_products ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "master_products_public_read" ON public.master_products;
CREATE POLICY "master_products_public_read"
  ON public.master_products FOR SELECT TO anon, authenticated
  USING (TRUE);

-- 7. Seller Market Products (Seller-private inventory; buyers read ONLY deduped RPC)
CREATE TABLE IF NOT EXISTS public.market_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  master_product_id UUID NOT NULL REFERENCES public.master_products(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  unit TEXT NOT NULL,
  price NUMERIC(10, 2) NOT NULL CHECK (price > 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  images TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, master_product_id)
);

CREATE INDEX IF NOT EXISTS idx_market_products_business ON public.market_products (business_id, is_active);
CREATE INDEX IF NOT EXISTS idx_market_products_master ON public.market_products (master_product_id, is_active, stock, price);
CREATE INDEX IF NOT EXISTS idx_market_products_category ON public.market_products (category_id, is_active);

ALTER TABLE public.market_products ENABLE ROW LEVEL SECURITY;

-- ONLY owning seller can select/insert/update/delete `market_products`.
-- Buyers must go through `get_market_products` RPC which strips business_id & seller identity!
DROP POLICY IF EXISTS "market_products_owner_all" ON public.market_products;
CREATE POLICY "market_products_owner_all"
  ON public.market_products FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = market_products.business_id AND b.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = market_products.business_id AND b.owner_id = auth.uid()
    )
  );

-- 8. Buyer Wishlist (keyed by master_product_id — zero seller coupling)
CREATE TABLE IF NOT EXISTS public.wishlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  master_product_id UUID NOT NULL REFERENCES public.master_products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (buyer_id, master_product_id)
);

ALTER TABLE public.wishlist ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "wishlist_buyer_own" ON public.wishlist;
CREATE POLICY "wishlist_buyer_own"
  ON public.wishlist FOR ALL TO authenticated
  USING (auth.uid() = buyer_id)
  WITH CHECK (auth.uid() = buyer_id);

-- 9. Buyer Cart & Cart Items (keyed by master_product_id — zero seller coupling)
CREATE TABLE IF NOT EXISTS public.carts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id UUID NOT NULL REFERENCES public.carts(id) ON DELETE CASCADE,
  master_product_id UUID NOT NULL REFERENCES public.master_products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (cart_id, master_product_id)
);

ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "carts_buyer_own" ON public.carts;
CREATE POLICY "carts_buyer_own"
  ON public.carts FOR ALL TO authenticated
  USING (auth.uid() = buyer_id)
  WITH CHECK (auth.uid() = buyer_id);

DROP POLICY IF EXISTS "cart_items_buyer_own" ON public.cart_items;
CREATE POLICY "cart_items_buyer_own"
  ON public.cart_items FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.carts c
      WHERE c.id = cart_items.cart_id AND c.buyer_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.carts c
      WHERE c.id = cart_items.cart_id AND c.buyer_id = auth.uid()
    )
  );

-- 10. Hyperlocal Market Orders & Dispatch Attempts
CREATE TABLE IF NOT EXISTS public.market_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code TEXT NOT NULL UNIQUE,
  buyer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  buyer_name TEXT NOT NULL DEFAULT '',
  buyer_phone TEXT NOT NULL DEFAULT '',
  delivery_lat DOUBLE PRECISION NOT NULL,
  delivery_lng DOUBLE PRECISION NOT NULL,
  delivery_location geography(Point, 4326) NOT NULL,
  delivery_address TEXT NOT NULL,
  total NUMERIC(10, 2) NOT NULL CHECK (total >= 0),
  payment_method TEXT NOT NULL DEFAULT 'cod' CHECK (payment_method IN ('cod', 'wallet', 'razorpay', 'upi_qr')),
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'refunded')),
  payment_reference TEXT,
  status TEXT NOT NULL DEFAULT 'placed' CHECK (
    status IN ('placed', 'routing', 'accepted', 'packed', 'out_for_delivery', 'delivered', 'cancelled', 'unfulfilled')
  ),
  accepted_business_id UUID REFERENCES public.businesses(id) ON DELETE SET NULL,
  routing_mode TEXT NOT NULL DEFAULT 'sequential' CHECK (routing_mode IN ('sequential', 'broadcast_top_n')),
  eta_minutes INTEGER NOT NULL DEFAULT 15,
  fulfillment_label TEXT NOT NULL DEFAULT 'Sold & fulfilled by Kisan OS Partner',
  cancel_reason TEXT,
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_market_orders_buyer ON public.market_orders (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_market_orders_status ON public.market_orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_market_orders_accepted_biz ON public.market_orders (accepted_business_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.sync_market_order_location()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.delivery_lat IS NOT NULL AND NEW.delivery_lng IS NOT NULL THEN
    NEW.delivery_location := ST_SetSRID(ST_MakePoint(NEW.delivery_lng, NEW.delivery_lat), 4326)::geography;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_market_order_location ON public.market_orders;
CREATE TRIGGER trg_sync_market_order_location
  BEFORE INSERT OR UPDATE ON public.market_orders
  FOR EACH ROW EXECUTE FUNCTION public.sync_market_order_location();

CREATE TABLE IF NOT EXISTS public.market_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.market_orders(id) ON DELETE CASCADE,
  master_product_id UUID NOT NULL REFERENCES public.master_products(id) ON DELETE RESTRICT,
  product_name TEXT NOT NULL,
  unit TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
  line_total NUMERIC(10, 2) NOT NULL CHECK (line_total >= 0)
);

CREATE INDEX IF NOT EXISTS idx_market_order_items_order ON public.market_order_items (order_id);

CREATE TABLE IF NOT EXISTS public.order_dispatch_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.market_orders(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  attempt_rank INTEGER NOT NULL DEFAULT 1,
  distance_m DOUBLE PRECISION NOT NULL DEFAULT 0,
  response TEXT NOT NULL DEFAULT 'pending' CHECK (response IN ('pending', 'accepted', 'rejected', 'timeout')),
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '60 seconds'),
  responded_at TIMESTAMPTZ,
  UNIQUE (order_id, business_id)
);

CREATE INDEX IF NOT EXISTS idx_dispatch_attempts_biz_pending
  ON public.order_dispatch_attempts (business_id, response, expires_at);
CREATE INDEX IF NOT EXISTS idx_dispatch_attempts_order
  ON public.order_dispatch_attempts (order_id, attempt_rank);

-- Area "Notify me" requests when no seller is within radius
CREATE TABLE IF NOT EXISTS public.market_notify_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  phone TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.market_notify_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "market_notify_insert_own" ON public.market_notify_requests;
CREATE POLICY "market_notify_insert_own"
  ON public.market_notify_requests FOR INSERT TO authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

-- RLS on market_orders:
--  1. Buyers can see their own orders, BUT column `accepted_business_id` is REVOKED from anon/authenticated!
--  2. Accepted sellers can see orders accepted by their own business.
ALTER TABLE public.market_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_dispatch_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "market_orders_buyer_select" ON public.market_orders;
CREATE POLICY "market_orders_buyer_select"
  ON public.market_orders FOR SELECT TO authenticated
  USING (
    auth.uid() = buyer_id
    OR EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = market_orders.accepted_business_id AND b.owner_id = auth.uid()
    )
  );

-- CRITICAL DATABASE-LEVEL ANONYMITY GUARD:
-- Even if a buyer queries `market_orders` directly with Supabase client, they CANNOT read `accepted_business_id`.
REVOKE SELECT (accepted_business_id) ON public.market_orders FROM anon, authenticated;

-- Buyer-safe view of market orders (zero seller identity fields)
CREATE OR REPLACE VIEW public.buyer_market_orders_view AS
SELECT
  id,
  order_code,
  buyer_id,
  delivery_address,
  delivery_lat,
  delivery_lng,
  total,
  payment_method,
  payment_status,
  status,
  routing_mode,
  eta_minutes,
  fulfillment_label,
  cancel_reason,
  accepted_at,
  created_at,
  updated_at
FROM public.market_orders;

ALTER VIEW public.buyer_market_orders_view SET (security_invoker = true);

DROP POLICY IF EXISTS "market_order_items_select_buyer_or_seller" ON public.market_order_items;
CREATE POLICY "market_order_items_select_buyer_or_seller"
  ON public.market_order_items FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.market_orders o
      WHERE o.id = market_order_items.order_id
        AND (
          o.buyer_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.businesses b
            WHERE b.id = o.accepted_business_id AND b.owner_id = auth.uid()
          )
        )
    )
  );

-- Sellers only see dispatch attempts targeted at their own business; buyers have ZERO access.
DROP POLICY IF EXISTS "dispatch_attempts_seller_select" ON public.order_dispatch_attempts;
CREATE POLICY "dispatch_attempts_seller_select"
  ON public.order_dispatch_attempts FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = order_dispatch_attempts.business_id AND b.owner_id = auth.uid()
    )
  );

-- ============================================================================
-- 11. RPC: get_market_products (Anonymous, PostGIS radius filtered, deduped)
--     NEVER returns business_id, shop_name, owner_id, phone, address, or seller lat/lng
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_market_products(
  buyer_lat DOUBLE PRECISION,
  buyer_lng DOUBLE PRECISION,
  p_category_id UUID DEFAULT NULL,
  p_search TEXT DEFAULT NULL,
  p_page INTEGER DEFAULT 1,
  p_page_size INTEGER DEFAULT 20
)
RETURNS TABLE (
  master_product_id UUID,
  name TEXT,
  category_id UUID,
  category_slug TEXT,
  category_name_en TEXT,
  category_name_mr TEXT,
  unit TEXT,
  price NUMERIC(10, 2),
  image_url TEXT,
  description TEXT,
  in_stock BOOLEAN,
  delivery_eta_mins INTEGER,
  fulfillment_label TEXT,
  total_count BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_radius_m DOUBLE PRECISION;
  v_buyer_point geography;
  v_search TEXT := NULLIF(TRIM(COALESCE(p_search, '')), '');
  v_limit INTEGER := GREATEST(1, LEAST(COALESCE(p_page_size, 20), 50));
  v_offset INTEGER := GREATEST(0, (GREATEST(1, COALESCE(p_page, 1)) - 1) * v_limit);
BEGIN
  IF buyer_lat IS NULL OR buyer_lng IS NULL THEN
    RETURN;
  END IF;

  SELECT COALESCE(delivery_radius_km, 1.00) * 1000.0
    INTO v_radius_m
  FROM public.app_settings
  WHERE key = 'default'
  LIMIT 1;

  v_radius_m := COALESCE(v_radius_m, 1000.0);
  v_buyer_point := ST_SetSRID(ST_MakePoint(buyer_lng, buyer_lat), 4326)::geography;

  RETURN QUERY
  WITH nearby_offers AS (
    SELECT
      mp.master_product_id,
      COALESCE(NULLIF(mp.name, ''), mprod.name) AS prod_name,
      mprod.category_id,
      c.slug AS cat_slug,
      c.name_en AS cat_name_en,
      c.name_mr AS cat_name_mr,
      COALESCE(NULLIF(mp.unit, ''), mprod.unit) AS prod_unit,
      mp.price,
      COALESCE(NULLIF(mp.images[1], ''), mprod.image_url, '') AS prod_image,
      COALESCE(NULLIF(mp.description, ''), mprod.description, '') AS prod_desc,
      ST_Distance(b.location, v_buyer_point) AS dist_m,
      ROW_NUMBER() OVER (
        PARTITION BY mp.master_product_id
        ORDER BY mp.price ASC, ST_Distance(b.location, v_buyer_point) ASC
      ) AS rn
    FROM public.market_products mp
    INNER JOIN public.businesses b ON b.id = mp.business_id
    INNER JOIN public.master_products mprod ON mprod.id = mp.master_product_id
    INNER JOIN public.categories c ON c.id = mprod.category_id
    WHERE b.is_active = TRUE
      AND b.is_online = TRUE
      AND mp.is_active = TRUE
      AND mp.stock > 0
      AND c.is_active = TRUE
      AND ST_DWithin(b.location, v_buyer_point, v_radius_m)
      AND (p_category_id IS NULL OR mprod.category_id = p_category_id)
      AND (
        v_search IS NULL
        OR mprod.name ILIKE '%' || v_search || '%'
        OR mp.name ILIKE '%' || v_search || '%'
        OR c.name_en ILIKE '%' || v_search || '%'
        OR c.name_mr ILIKE '%' || v_search || '%'
      )
  ),
  deduped AS (
    SELECT
      no.master_product_id,
      no.prod_name AS name,
      no.category_id,
      no.cat_slug AS category_slug,
      no.cat_name_en AS category_name_en,
      no.cat_name_mr AS category_name_mr,
      no.prod_unit AS unit,
      no.price,
      no.prod_image AS image_url,
      no.prod_desc AS description,
      TRUE AS in_stock,
      GREATEST(10, LEAST(25, 10 + FLOOR(no.dist_m / 200.0)::INTEGER)) AS delivery_eta_mins,
      'Sold & fulfilled by Kisan OS Partner'::TEXT AS fulfillment_label
    FROM nearby_offers no
    WHERE no.rn = 1
  )
  SELECT
    d.master_product_id,
    d.name,
    d.category_id,
    d.category_slug,
    d.category_name_en,
    d.category_name_mr,
    d.unit,
    d.price,
    d.image_url,
    d.description,
    d.in_stock,
    d.delivery_eta_mins,
    d.fulfillment_label,
    COUNT(*) OVER () AS total_count
  FROM deduped d
  ORDER BY d.delivery_eta_mins ASC, d.price ASC, d.name ASC
  LIMIT v_limit
  OFFSET v_offset;
END;
$$;

REVOKE ALL ON FUNCTION public.get_market_products(DOUBLE PRECISION, DOUBLE PRECISION, UUID, TEXT, INTEGER, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_market_products(DOUBLE PRECISION, DOUBLE PRECISION, UUID, TEXT, INTEGER, INTEGER) TO anon, authenticated, service_role;

-- ============================================================================
-- 12. RPC: has_nearby_market_sellers (checks if ANY active online seller is within radius)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.has_nearby_market_sellers(
  buyer_lat DOUBLE PRECISION,
  buyer_lng DOUBLE PRECISION
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_radius_m DOUBLE PRECISION;
  v_buyer_point geography;
  v_exists BOOLEAN;
BEGIN
  IF buyer_lat IS NULL OR buyer_lng IS NULL THEN
    RETURN FALSE;
  END IF;
  SELECT COALESCE(delivery_radius_km, 1.00) * 1000.0
    INTO v_radius_m
  FROM public.app_settings
  WHERE key = 'default'
  LIMIT 1;

  v_radius_m := COALESCE(v_radius_m, 1000.0);
  v_buyer_point := ST_SetSRID(ST_MakePoint(buyer_lng, buyer_lat), 4326)::geography;

  SELECT EXISTS (
    SELECT 1
    FROM public.businesses b
    WHERE b.is_active = TRUE
      AND b.is_online = TRUE
      AND ST_DWithin(b.location, v_buyer_point, v_radius_m)
  ) INTO v_exists;

  RETURN COALESCE(v_exists, FALSE);
END;
$$;

GRANT EXECUTE ON FUNCTION public.has_nearby_market_sellers(DOUBLE PRECISION, DOUBLE PRECISION) TO anon, authenticated, service_role;

-- ============================================================================
-- 13. RPC: route_market_order (sequential nearest-first OR broadcast_top_n)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.route_market_order(
  p_order_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_order public.market_orders%ROWTYPE;
  v_radius_m DOUBLE PRECISION;
  v_routing_mode TEXT;
  v_window_sec INTEGER;
  v_top_n INTEGER;
  v_item_count INTEGER;
  v_dispatched INTEGER := 0;
  v_candidate RECORD;
BEGIN
  SELECT * INTO v_order FROM public.market_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'ORDER_NOT_FOUND');
  END IF;

  IF v_order.accepted_business_id IS NOT NULL OR v_order.status NOT IN ('placed', 'routing') THEN
    RETURN jsonb_build_object('ok', TRUE, 'status', v_order.status, 'dispatched', 0);
  END IF;

  SELECT
    COALESCE(delivery_radius_km, 1.00) * 1000.0,
    COALESCE(routing_mode, 'sequential'),
    COALESCE(accept_window_seconds, 60),
    COALESCE(broadcast_top_n, 3)
  INTO v_radius_m, v_routing_mode, v_window_sec, v_top_n
  FROM public.app_settings
  WHERE key = 'default'
  LIMIT 1;

  v_radius_m := COALESCE(v_radius_m, 1000.0);
  v_routing_mode := COALESCE(v_order.routing_mode, v_routing_mode, 'sequential');
  v_window_sec := COALESCE(v_window_sec, 60);
  v_top_n := COALESCE(v_top_n, 3);

  SELECT COUNT(*) INTO v_item_count FROM public.market_order_items WHERE order_id = p_order_id;
  IF v_item_count = 0 THEN
    UPDATE public.market_orders SET status = 'unfulfilled', updated_at = NOW() WHERE id = p_order_id;
    RETURN jsonb_build_object('ok', FALSE, 'status', 'unfulfilled', 'reason', 'EMPTY_ITEMS');
  END IF;

  -- If there are already pending attempts not yet expired, do not double-dispatch
  IF EXISTS (
    SELECT 1 FROM public.order_dispatch_attempts
    WHERE order_id = p_order_id AND response = 'pending' AND expires_at > NOW()
  ) THEN
    RETURN jsonb_build_object('ok', TRUE, 'status', 'routing', 'dispatched', 0, 'already_pending', TRUE);
  END IF;

  -- Find eligible active & online sellers within radius who have ALL ordered items in stock
  -- and have NOT already been attempted for this order.
  FOR v_candidate IN
    SELECT
      b.id AS business_id,
      ST_Distance(b.location, v_order.delivery_location) AS distance_m,
      b.rating,
      b.acceptance_rate
    FROM public.businesses b
    WHERE b.is_active = TRUE
      AND b.is_online = TRUE
      AND b.owner_id <> v_order.buyer_id
      AND ST_DWithin(b.location, v_order.delivery_location, v_radius_m)
      AND NOT EXISTS (
        SELECT 1 FROM public.order_dispatch_attempts oda
        WHERE oda.order_id = p_order_id AND oda.business_id = b.id
      )
      AND (
        SELECT COUNT(*)
        FROM public.market_order_items oi
        INNER JOIN public.market_products mp
          ON mp.business_id = b.id
         AND mp.master_product_id = oi.master_product_id
         AND mp.is_active = TRUE
         AND mp.stock >= oi.quantity
        WHERE oi.order_id = p_order_id
      ) = v_item_count
    ORDER BY
      ST_Distance(b.location, v_order.delivery_location) ASC,
      b.rating DESC,
      b.acceptance_rate DESC
    LIMIT CASE WHEN v_routing_mode = 'broadcast_top_n' THEN v_top_n ELSE 1 END
  LOOP
    INSERT INTO public.order_dispatch_attempts (
      order_id,
      business_id,
      attempt_rank,
      distance_m,
      response,
      attempted_at,
      expires_at
    )
    VALUES (
      p_order_id,
      v_candidate.business_id,
      (SELECT COALESCE(MAX(attempt_rank), 0) + 1 FROM public.order_dispatch_attempts WHERE order_id = p_order_id),
      v_candidate.distance_m,
      'pending',
      NOW(),
      NOW() + make_interval(secs => v_window_sec)
    )
    ON CONFLICT (order_id, business_id) DO NOTHING;

    v_dispatched := v_dispatched + 1;
  END LOOP;

  IF v_dispatched > 0 THEN
    UPDATE public.market_orders
       SET status = 'routing',
           routing_mode = v_routing_mode,
           updated_at = NOW()
     WHERE id = p_order_id;
    RETURN jsonb_build_object('ok', TRUE, 'status', 'routing', 'dispatched', v_dispatched, 'routing_mode', v_routing_mode);
  ELSE
    -- Exhausted all eligible sellers within radius
    UPDATE public.market_orders
       SET status = 'unfulfilled',
           payment_status = CASE WHEN payment_status = 'paid' THEN 'refunded' ELSE payment_status END,
           updated_at = NOW()
     WHERE id = p_order_id;
    RETURN jsonb_build_object('ok', FALSE, 'status', 'unfulfilled', 'dispatched', 0);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.route_market_order(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.route_market_order(UUID) TO service_role;

-- ============================================================================
-- 14. RPC: place_market_order (Server-validated price & radius, no client trust)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.place_market_order(
  p_buyer_id UUID,
  p_buyer_name TEXT,
  p_buyer_phone TEXT,
  p_delivery_lat DOUBLE PRECISION,
  p_delivery_lng DOUBLE PRECISION,
  p_delivery_address TEXT,
  p_items JSONB,
  p_payment_method TEXT DEFAULT 'cod',
  p_payment_reference TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_radius_m DOUBLE PRECISION;
  v_routing_mode TEXT;
  v_buyer_point geography;
  v_order_id UUID;
  v_order_code TEXT;
  v_item JSONB;
  v_master_id UUID;
  v_qty INTEGER;
  v_best RECORD;
  v_total NUMERIC(10, 2) := 0;
  v_payment_status TEXT;
  v_route_res JSONB;
BEGIN
  IF p_buyer_id IS NULL OR p_delivery_lat IS NULL OR p_delivery_lng IS NULL OR COALESCE(TRIM(p_delivery_address), '') = '' THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'VALID_DELIVERY_LOCATION_REQUIRED');
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'CART_ITEMS_REQUIRED');
  END IF;

  SELECT
    COALESCE(delivery_radius_km, 1.00) * 1000.0,
    COALESCE(routing_mode, 'sequential')
  INTO v_radius_m, v_routing_mode
  FROM public.app_settings
  WHERE key = 'default'
  LIMIT 1;

  v_radius_m := COALESCE(v_radius_m, 1000.0);
  v_routing_mode := COALESCE(v_routing_mode, 'sequential');
  v_buyer_point := ST_SetSRID(ST_MakePoint(p_delivery_lng, p_delivery_lat), 4326)::geography;
  v_order_code := 'MKT-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', '') FROM 1 FOR 6));
  v_payment_status := CASE
    WHEN p_payment_method IN ('wallet', 'razorpay', 'upi_qr') THEN 'paid'
    ELSE 'pending'
  END;

  INSERT INTO public.market_orders (
    order_code,
    buyer_id,
    buyer_name,
    buyer_phone,
    delivery_lat,
    delivery_lng,
    delivery_location,
    delivery_address,
    total,
    payment_method,
    payment_status,
    payment_reference,
    status,
    routing_mode,
    eta_minutes
  ) VALUES (
    v_order_code,
    p_buyer_id,
    COALESCE(NULLIF(TRIM(p_buyer_name), ''), 'Kisan Buyer'),
    COALESCE(TRIM(p_buyer_phone), ''),
    p_delivery_lat,
    p_delivery_lng,
    v_buyer_point,
    TRIM(p_delivery_address),
    0,
    CASE WHEN p_payment_method IN ('cod', 'wallet', 'razorpay', 'upi_qr') THEN p_payment_method ELSE 'cod' END,
    v_payment_status,
    p_payment_reference,
    'placed',
    v_routing_mode,
    12
  )
  RETURNING id INTO v_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_master_id := (v_item->>'master_product_id')::UUID;
    v_qty := GREATEST(1, COALESCE((v_item->>'quantity')::INTEGER, 1));

    -- Server-side authoritative best price within delivery radius
    SELECT
      mprod.id,
      mprod.name,
      mprod.unit,
      COALESCE(NULLIF(mp.images[1], ''), mprod.image_url, '') AS image_url,
      mp.price
    INTO v_best
    FROM public.market_products mp
    INNER JOIN public.businesses b ON b.id = mp.business_id
    INNER JOIN public.master_products mprod ON mprod.id = mp.master_product_id
    WHERE mp.master_product_id = v_master_id
      AND b.is_active = TRUE
      AND b.is_online = TRUE
      AND b.owner_id <> p_buyer_id
      AND mp.is_active = TRUE
      AND mp.stock >= v_qty
      AND ST_DWithin(b.location, v_buyer_point, v_radius_m)
    ORDER BY mp.price ASC, ST_Distance(b.location, v_buyer_point) ASC
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'ITEM_OUT_OF_STOCK_OR_OUT_OF_RADIUS:%', v_master_id;
    END IF;

    INSERT INTO public.market_order_items (
      order_id, master_product_id, product_name, unit, image_url, quantity, unit_price, line_total
    ) VALUES (
      v_order_id, v_best.id, v_best.name, v_best.unit, v_best.image_url, v_qty, v_best.price, (v_best.price * v_qty)
    );

    v_total := v_total + (v_best.price * v_qty);
  END LOOP;

  UPDATE public.market_orders SET total = v_total WHERE id = v_order_id;

  -- Clear buyer cart on order placement
  DELETE FROM public.cart_items
  WHERE cart_id IN (SELECT id FROM public.carts WHERE buyer_id = p_buyer_id);

  -- Kick off order routing immediately
  v_route_res := public.route_market_order(v_order_id);

  RETURN jsonb_build_object(
    'ok', TRUE,
    'order_id', v_order_id,
    'order_code', v_order_code,
    'total', v_total,
    'routing', v_route_res
  );
END;
$$;

REVOKE ALL ON FUNCTION public.place_market_order(UUID, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, JSONB, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_market_order(UUID, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, JSONB, TEXT, TEXT) TO service_role;

-- ============================================================================
-- 15. RPC: respond_market_dispatch (ATOMIC first-to-accept-wins + escalation)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.respond_market_dispatch(
  p_order_id UUID,
  p_business_id UUID,
  p_response TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_attempt public.order_dispatch_attempts%ROWTYPE;
  v_order public.market_orders%ROWTYPE;
  v_item RECORD;
  v_route_res JSONB;
BEGIN
  IF p_response NOT IN ('accepted', 'rejected', 'timeout') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'INVALID_RESPONSE');
  END IF;

  SELECT * INTO v_attempt
  FROM public.order_dispatch_attempts
  WHERE order_id = p_order_id AND business_id = p_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'DISPATCH_ATTEMPT_NOT_FOUND');
  END IF;

  IF v_attempt.response <> 'pending' THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'ALREADY_RESPONDED', 'current_response', v_attempt.response);
  END IF;

  IF p_response = 'accepted' THEN
    -- ATOMIC LOCK: Only one business can transition status from placed/routing -> accepted
    UPDATE public.market_orders
       SET status = 'accepted',
           accepted_business_id = p_business_id,
           accepted_at = NOW(),
           updated_at = NOW()
     WHERE id = p_order_id
       AND status IN ('placed', 'routing')
       AND accepted_business_id IS NULL
     RETURNING * INTO v_order;

    IF NOT FOUND THEN
      UPDATE public.order_dispatch_attempts
         SET response = 'timeout', responded_at = NOW()
       WHERE id = v_attempt.id;
      RETURN jsonb_build_object('ok', FALSE, 'error', 'ORDER_ALREADY_CLAIMED_OR_CLOSED');
    END IF;

    -- Decrement inventory atomically for accepted business
    FOR v_item IN SELECT * FROM public.market_order_items WHERE order_id = p_order_id
    LOOP
      UPDATE public.market_products
         SET stock = stock - v_item.quantity,
             updated_at = NOW()
       WHERE business_id = p_business_id
         AND master_product_id = v_item.master_product_id
         AND stock >= v_item.quantity;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'INSUFFICIENT_STOCK_ON_ACCEPT';
      END IF;
    END LOOP;

    UPDATE public.order_dispatch_attempts
       SET response = 'accepted', responded_at = NOW()
     WHERE id = v_attempt.id;

    -- Close any remaining broadcast pending attempts for this order
    UPDATE public.order_dispatch_attempts
       SET response = 'timeout', responded_at = NOW()
     WHERE order_id = p_order_id
       AND id <> v_attempt.id
       AND response = 'pending';

    RETURN jsonb_build_object(
      'ok', TRUE,
      'status', 'accepted',
      'order_id', p_order_id,
      'order_code', v_order.order_code
    );
  ELSE
    -- Rejected or timeout
    UPDATE public.order_dispatch_attempts
       SET response = p_response, responded_at = NOW()
     WHERE id = v_attempt.id;

    SELECT * INTO v_order FROM public.market_orders WHERE id = p_order_id;
    IF v_order.accepted_business_id IS NOT NULL OR v_order.status NOT IN ('placed', 'routing') THEN
      RETURN jsonb_build_object('ok', TRUE, 'status', v_order.status);
    END IF;

    -- If no other pending attempts remain (e.g. sequential or last broadcast seller), escalate!
    IF NOT EXISTS (
      SELECT 1 FROM public.order_dispatch_attempts
      WHERE order_id = p_order_id AND response = 'pending' AND expires_at > NOW()
    ) THEN
      v_route_res := public.route_market_order(p_order_id);
      RETURN jsonb_build_object('ok', TRUE, 'escalated', TRUE, 'routing', v_route_res);
    END IF;

    RETURN jsonb_build_object('ok', TRUE, 'status', 'routing');
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.respond_market_dispatch(UUID, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.respond_market_dispatch(UUID, UUID, TEXT) TO service_role;

-- ============================================================================
-- 16. RPC: advance_market_order_timeouts (sweep expired 60s dispatch attempts)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.advance_market_order_timeouts()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_row RECORD;
  v_processed INTEGER := 0;
  v_unfulfilled_orders UUID[] := ARRAY[]::UUID[];
  v_res JSONB;
BEGIN
  FOR v_row IN
    SELECT oda.order_id, oda.business_id
    FROM public.order_dispatch_attempts oda
    INNER JOIN public.market_orders mo ON mo.id = oda.order_id
    WHERE oda.response = 'pending'
      AND oda.expires_at <= NOW()
      AND mo.status IN ('placed', 'routing')
    ORDER BY oda.expires_at ASC
    LIMIT 50
  LOOP
    v_res := public.respond_market_dispatch(v_row.order_id, v_row.business_id, 'timeout');
    v_processed := v_processed + 1;
    IF (v_res->'routing'->>'status') = 'unfulfilled' THEN
      v_unfulfilled_orders := array_append(v_unfulfilled_orders, v_row.order_id);
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'timed_out_processed', v_processed,
    'unfulfilled_order_ids', v_unfulfilled_orders
  );
END;
$$;

REVOKE ALL ON FUNCTION public.advance_market_order_timeouts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.advance_market_order_timeouts() TO service_role;

-- ============================================================================
-- 17. Enable Realtime on market_orders & order_dispatch_attempts
-- ============================================================================
ALTER TABLE public.market_orders REPLICA IDENTITY FULL;
ALTER TABLE public.order_dispatch_attempts REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.market_orders;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.order_dispatch_attempts;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
