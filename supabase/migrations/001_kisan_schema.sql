-- Kisan AI Production Schema + Row Level Security (RLS)
-- Run this file inside Supabase SQL Editor (https://supabase.com/dashboard -> SQL Editor)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. MANDI PRICES (Cached history from Agmarknet via data.gov.in + daily cron)
CREATE TABLE IF NOT EXISTS public.mandi_prices (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  price_date DATE NOT NULL,
  state TEXT NOT NULL,
  district TEXT NOT NULL,
  market TEXT NOT NULL,
  commodity TEXT NOT NULL,
  variety TEXT NOT NULL DEFAULT 'FAQ',
  min_price NUMERIC(10, 2) NOT NULL,
  max_price NUMERIC(10, 2) NOT NULL,
  modal_price NUMERIC(10, 2) NOT NULL,
  source TEXT NOT NULL DEFAULT 'Agmarknet (data.gov.in)',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_mandi_prices_unique
  ON public.mandi_prices (price_date, state, district, market, commodity, variety);

CREATE INDEX IF NOT EXISTS idx_mandi_prices_lookup
  ON public.mandi_prices (commodity, state, district, price_date DESC);

-- 2. KRUSHI SEVA KENDRA SHOPS
CREATE TABLE IF NOT EXISTS public.agro_shops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  shop_name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  whatsapp TEXT,
  address TEXT NOT NULL,
  village TEXT NOT NULL,
  taluka TEXT NOT NULL DEFAULT '',
  district TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  license_no TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agro_shops_coords ON public.agro_shops (lat, lng);
CREATE INDEX IF NOT EXISTS idx_agro_shops_owner ON public.agro_shops (owner_user_id);

-- Prevent non-service-role callers from self-verifying agro_shops
CREATE OR REPLACE FUNCTION public.guard_verified_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.role() <> 'service_role' THEN
    IF TG_OP = 'INSERT' THEN
      NEW.verified := FALSE;
    ELSIF TG_OP = 'UPDATE' THEN
      NEW.verified := OLD.verified;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_agro_shops_verified ON public.agro_shops;
CREATE TRIGGER trg_guard_agro_shops_verified
  BEFORE INSERT OR UPDATE ON public.agro_shops
  FOR EACH ROW EXECUTE FUNCTION public.guard_verified_column();

-- 3. MASTER PRODUCTS CATALOG (No prices here — prices are strictly per-shop in shop_products)
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  technical_name TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('organic', 'chemical')),
  pack_size TEXT NOT NULL,
  banned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed non-banned reference technical products (prices come strictly from shops)
INSERT INTO public.products (name, technical_name, type, pack_size, banned) VALUES
  ('Azadirachtin 1500 PPM Neem Oil', 'Neem Oil 1500 PPM', 'organic', '1 L', FALSE),
  ('Trichoderma Viride Bio-Fungicide', 'Trichoderma viride 1% WP', 'organic', '1 kg', FALSE),
  ('Pseudomonas Fluorescens Bio-Control', 'Pseudomonas fluorescens 1.5% LF', 'organic', '1 L', FALSE),
  ('Verticillium Lecanii Bio-Insecticide', 'Lecanicillium lecanii', 'organic', '1 kg', FALSE),
  ('Mancozeb Broad-Spectrum Fungicide', 'Mancozeb 75% WP', 'chemical', '500 g', FALSE),
  ('Metalaxyl + Mancozeb Systemic Mix', 'Metalaxyl 8% + Mancozeb 64% WP', 'chemical', '500 g', FALSE),
  ('Copper Oxychloride Bactericide', 'Copper Oxychloride 50% WP', 'chemical', '500 g', FALSE),
  ('Azoxystrobin Strobilurin Fungicide', 'Azoxystrobin 23% SC', 'chemical', '250 ml', FALSE),
  ('Imidacloprid Sucking Pest Control', 'Imidacloprid 17.8% SL', 'chemical', '250 ml', FALSE),
  ('Sulphur Wettable Miticide/Fungicide', 'Sulphur 80% WDG', 'chemical', '1 kg', FALSE),
  ('Propiconazole Systemic Fungicide', 'Propiconazole 25% EC', 'chemical', '250 ml', FALSE),
  ('Carbendazim + Mancozeb Blend', 'Carbendazim 12% + Mancozeb 63% WP', 'chemical', '500 g', FALSE)
ON CONFLICT (technical_name) DO NOTHING;

-- 4. SHOP PRODUCTS (Per-shop inventory & pricing)
CREATE TABLE IF NOT EXISTS public.shop_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.agro_shops(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  price NUMERIC(10, 2) NOT NULL CHECK (price > 0),
  in_stock BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shop_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_shop_products_shop ON public.shop_products (shop_id);

-- 5. MEDICINE ORDERS
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code TEXT NOT NULL UNIQUE,
  farmer_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  farmer_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  village TEXT NOT NULL,
  shop_id UUID NOT NULL REFERENCES public.agro_shops(id) ON DELETE CASCADE,
  items JSONB NOT NULL,
  total_amount NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
  delivery_mode TEXT NOT NULL CHECK (delivery_mode IN ('delivery', 'pickup')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'delivered', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_farmer ON public.orders (farmer_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_shop ON public.orders (shop_id, created_at DESC);

-- 6. FARMER SHOP REVIEWS (Allowed only after a real order or logged shop contact)
CREATE TABLE IF NOT EXISTS public.shop_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.agro_shops(id) ON DELETE CASCADE,
  farmer_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  contact_logged BOOLEAN NOT NULL DEFAULT FALSE,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_review_proof CHECK (order_id IS NOT NULL OR contact_logged = TRUE)
);

CREATE INDEX IF NOT EXISTS idx_shop_reviews_shop ON public.shop_reviews (shop_id);

-- 7. MACHINERY & LABOR PROVIDERS
CREATE TABLE IF NOT EXISTS public.providers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('tractor', 'drone', 'harvester', 'labor_team')),
  name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  village TEXT NOT NULL,
  district TEXT NOT NULL DEFAULT '',
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  rate NUMERIC(10, 2) NOT NULL CHECK (rate > 0),
  rate_unit TEXT NOT NULL CHECK (rate_unit IN ('per_day', 'per_acre', 'per_hour', 'per_person')),
  available BOOLEAN NOT NULL DEFAULT TRUE,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_providers_coords ON public.providers (lat, lng);

DROP TRIGGER IF EXISTS trg_guard_providers_verified ON public.providers;
CREATE TRIGGER trg_guard_providers_verified
  BEFORE INSERT OR UPDATE ON public.providers
  FOR EACH ROW EXECUTE FUNCTION public.guard_verified_column();

-- 8. MACHINERY & LABOR BOOKINGS
CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code TEXT NOT NULL UNIQUE,
  provider_id UUID NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
  farmer_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  farmer_name TEXT NOT NULL,
  farmer_phone TEXT NOT NULL,
  village TEXT NOT NULL,
  booking_date DATE NOT NULL,
  acres NUMERIC(8, 2) NOT NULL CHECK (acres > 0),
  estimated_amount NUMERIC(10, 2) NOT NULL CHECK (estimated_amount >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'done', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bookings_provider ON public.bookings (provider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_farmer ON public.bookings (farmer_user_id, created_at DESC);

-- 9. PRODUCE QUALITY CERTIFICATES
CREATE TABLE IF NOT EXISTS public.grade_certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_code TEXT NOT NULL UNIQUE,
  farmer_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  crop TEXT NOT NULL,
  grade TEXT NOT NULL CHECK (grade IN ('A', 'B', 'C')),
  size_uniformity TEXT NOT NULL,
  color_uniformity TEXT NOT NULL,
  defects JSONB NOT NULL DEFAULT '[]'::jsonb,
  reason TEXT NOT NULL,
  confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
  disclaimer TEXT NOT NULL DEFAULT 'AI-assisted estimate, not an official Agmark certificate',
  village TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================

ALTER TABLE public.mandi_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agro_shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grade_certificates ENABLE ROW LEVEL SECURITY;

-- Mandi prices: public read
DROP POLICY IF EXISTS "mandi_public_read" ON public.mandi_prices;
CREATE POLICY "mandi_public_read" ON public.mandi_prices
  FOR SELECT USING (TRUE);

-- Products: public read non-banned
DROP POLICY IF EXISTS "products_public_read" ON public.products;
CREATE POLICY "products_public_read" ON public.products
  FOR SELECT USING (banned = FALSE);

-- Agro shops: public read verified, owner reads/edits own
DROP POLICY IF EXISTS "shops_read_verified_or_owner" ON public.agro_shops;
CREATE POLICY "shops_read_verified_or_owner" ON public.agro_shops
  FOR SELECT USING (verified = TRUE OR auth.uid() = owner_user_id);

DROP POLICY IF EXISTS "shops_owner_insert" ON public.agro_shops;
CREATE POLICY "shops_owner_insert" ON public.agro_shops
  FOR INSERT WITH CHECK (auth.uid() = owner_user_id);

DROP POLICY IF EXISTS "shops_owner_update" ON public.agro_shops;
CREATE POLICY "shops_owner_update" ON public.agro_shops
  FOR UPDATE USING (auth.uid() = owner_user_id) WITH CHECK (auth.uid() = owner_user_id);

DROP POLICY IF EXISTS "shops_owner_delete" ON public.agro_shops;
CREATE POLICY "shops_owner_delete" ON public.agro_shops
  FOR DELETE USING (auth.uid() = owner_user_id);

-- Shop products: readable if shop is verified or owned; editable only by shop owner
DROP POLICY IF EXISTS "shop_products_read" ON public.shop_products;
CREATE POLICY "shop_products_read" ON public.shop_products
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.agro_shops s
      WHERE s.id = shop_id AND (s.verified = TRUE OR s.owner_user_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "shop_products_owner_manage" ON public.shop_products;
CREATE POLICY "shop_products_owner_manage" ON public.shop_products
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.agro_shops s
      WHERE s.id = shop_id AND s.owner_user_id = auth.uid()
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.agro_shops s
      WHERE s.id = shop_id AND s.owner_user_id = auth.uid()
    )
  );

-- Shop reviews: public read; farmer creates own after order/contact
DROP POLICY IF EXISTS "reviews_public_read" ON public.shop_reviews;
CREATE POLICY "reviews_public_read" ON public.shop_reviews
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "reviews_farmer_insert" ON public.shop_reviews;
CREATE POLICY "reviews_farmer_insert" ON public.shop_reviews
  FOR INSERT WITH CHECK (
    auth.uid() = farmer_user_id
    AND (
      contact_logged = TRUE
      OR EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.id = order_id AND o.farmer_user_id = auth.uid() AND o.shop_id = shop_id
      )
    )
  );

-- Orders: visible ONLY to farmer and shop owner
DROP POLICY IF EXISTS "orders_farmer_or_shop_read" ON public.orders;
CREATE POLICY "orders_farmer_or_shop_read" ON public.orders
  FOR SELECT USING (
    farmer_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.agro_shops s
      WHERE s.id = shop_id AND s.owner_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "orders_farmer_insert" ON public.orders;
CREATE POLICY "orders_farmer_insert" ON public.orders
  FOR INSERT WITH CHECK (farmer_user_id = auth.uid());

DROP POLICY IF EXISTS "orders_farmer_or_shop_update" ON public.orders;
CREATE POLICY "orders_farmer_or_shop_update" ON public.orders
  FOR UPDATE USING (
    farmer_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.agro_shops s
      WHERE s.id = shop_id AND s.owner_user_id = auth.uid()
    )
  );

-- Providers: public read verified, owner reads/edits own
DROP POLICY IF EXISTS "providers_read_verified_or_owner" ON public.providers;
CREATE POLICY "providers_read_verified_or_owner" ON public.providers
  FOR SELECT USING (verified = TRUE OR auth.uid() = user_id);

DROP POLICY IF EXISTS "providers_owner_insert" ON public.providers;
CREATE POLICY "providers_owner_insert" ON public.providers
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "providers_owner_update" ON public.providers;
CREATE POLICY "providers_owner_update" ON public.providers
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "providers_owner_delete" ON public.providers;
CREATE POLICY "providers_owner_delete" ON public.providers
  FOR DELETE USING (auth.uid() = user_id);

-- Bookings: visible ONLY to farmer and provider owner
DROP POLICY IF EXISTS "bookings_farmer_or_provider_read" ON public.bookings;
CREATE POLICY "bookings_farmer_or_provider_read" ON public.bookings
  FOR SELECT USING (
    farmer_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.providers p
      WHERE p.id = provider_id AND p.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "bookings_farmer_insert" ON public.bookings;
CREATE POLICY "bookings_farmer_insert" ON public.bookings
  FOR INSERT WITH CHECK (farmer_user_id = auth.uid());

DROP POLICY IF EXISTS "bookings_farmer_or_provider_update" ON public.bookings;
CREATE POLICY "bookings_farmer_or_provider_update" ON public.bookings
  FOR UPDATE USING (
    farmer_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.providers p
      WHERE p.id = provider_id AND p.user_id = auth.uid()
    )
  );

-- Grade certificates: owner reads/writes own
DROP POLICY IF EXISTS "certs_owner_read" ON public.grade_certificates;
CREATE POLICY "certs_owner_read" ON public.grade_certificates
  FOR SELECT USING (farmer_user_id = auth.uid());

DROP POLICY IF EXISTS "certs_owner_insert" ON public.grade_certificates;
CREATE POLICY "certs_owner_insert" ON public.grade_certificates
  FOR INSERT WITH CHECK (farmer_user_id = auth.uid());
