-- ============================================================================
-- Migration 028: Market Open Catalog Visibility + 1 km Same-Location Exclusion
-- Safe & Idempotent for Supabase / PostgreSQL
--
-- Updated Business Rules:
--  1. Buyers in ANY location (e.g. Goa) can browse all active Market products
--     (catalog is not hidden when no seller is within 1 km).
--  2. Same-buyer / same-location 1 km exclusion rule:
--     Any seller located WITHIN `delivery_radius_km` (default 1 km) of the
--     buyer's delivery location OR owned by the buyer is EXCLUDED from
--     receiving/fulfilling that buyer's order.
--  3. Eligible sellers (> 1 km from buyer, active, online, in stock) are
--     ranked by distance ascending (nearest eligible seller first).
--  4. Syncs existing `agro_shops` & `shop_products` into `businesses` &
--     `market_products` (ON CONFLICT DO NOTHING) so existing catalog items
--     appear immediately in the Market tab.
-- ============================================================================

-- 1. Backfill existing agro_shops into businesses (safe & idempotent)
INSERT INTO public.businesses (
  owner_id,
  name,
  owner_name,
  phone,
  address,
  gst_no,
  lat,
  lng,
  location,
  is_active,
  is_online
)
SELECT
  s.owner_user_id,
  s.shop_name,
  COALESCE(s.owner_name, ''),
  COALESCE(s.phone, ''),
  TRIM(BOTH ', ' FROM CONCAT_WS(', ', NULLIF(s.address, ''), NULLIF(s.village, ''), NULLIF(s.district, ''))),
  COALESCE(s.gst_number, ''),
  s.lat,
  s.lng,
  ST_SetSRID(ST_MakePoint(s.lng, s.lat), 4326)::geography,
  TRUE,
  COALESCE(s.is_open, TRUE)
FROM public.agro_shops s
WHERE s.owner_user_id IS NOT NULL
  AND s.lat IS NOT NULL
  AND s.lng IS NOT NULL
  AND NOT (s.lat = 0 AND s.lng = 0)
ON CONFLICT (owner_id) DO NOTHING;

-- 2. Backfill existing shop_products into master_products & market_products
DO $$
DECLARE
  v_rec RECORD;
  v_cat_id UUID;
  v_master_id UUID;
  v_norm_name TEXT;
  v_norm_unit TEXT;
  v_target_slug TEXT;
BEGIN
  FOR v_rec IN
    SELECT
      b.id AS business_id,
      p.name,
      COALESCE(NULLIF(p.pack_size, ''), '1 Unit') AS unit,
      COALESCE(p.category, 'pesticides') AS raw_cat,
      sp.price,
      sp.in_stock
    FROM public.shop_products sp
    INNER JOIN public.agro_shops s ON s.id = sp.shop_id
    INNER JOIN public.businesses b ON b.owner_id = s.owner_user_id
    INNER JOIN public.products p ON p.id = sp.product_id
    WHERE COALESCE(p.banned, FALSE) = FALSE
      AND sp.price > 0
  LOOP
    v_target_slug := CASE
      WHEN v_rec.raw_cat IN ('seed', 'seeds') THEN 'seeds'
      WHEN v_rec.raw_cat IN ('fertilizer', 'fertilizers') THEN 'fertilizers'
      WHEN v_rec.raw_cat IN ('tool', 'tools', 'pump') THEN 'tools'
      WHEN v_rec.raw_cat IN ('vet', 'animal-feed') THEN 'animal-feed'
      WHEN v_rec.raw_cat IN ('nursery', 'vegetables') THEN 'vegetables'
      ELSE 'pesticides'
    END;

    SELECT id INTO v_cat_id FROM public.categories WHERE slug = v_target_slug LIMIT 1;
    IF v_cat_id IS NULL THEN
      SELECT id INTO v_cat_id FROM public.categories ORDER BY sort_order ASC LIMIT 1;
    END IF;

    v_norm_name := LOWER(REGEXP_REPLACE(TRIM(v_rec.name), '\s+', ' ', 'g'));
    v_norm_unit := LOWER(REGEXP_REPLACE(TRIM(v_rec.unit), '\s+', '', 'g'));

    INSERT INTO public.master_products (name, normalized_name, category_id, unit, normalized_unit, image_url, description)
    VALUES (TRIM(v_rec.name), v_norm_name, v_cat_id, TRIM(v_rec.unit), v_norm_unit, '', '')
    ON CONFLICT (normalized_name, normalized_unit) DO NOTHING;

    SELECT id INTO v_master_id
    FROM public.master_products
    WHERE normalized_name = v_norm_name AND normalized_unit = v_norm_unit
    LIMIT 1;

    IF v_master_id IS NOT NULL THEN
      INSERT INTO public.market_products (
        business_id, master_product_id, name, category_id, unit, price, stock, images, description, is_active
      ) VALUES (
        v_rec.business_id,
        v_master_id,
        TRIM(v_rec.name),
        v_cat_id,
        TRIM(v_rec.unit),
        v_rec.price,
        CASE WHEN v_rec.in_stock THEN 25 ELSE 0 END,
        ARRAY[]::TEXT[],
        '',
        TRUE
      )
      ON CONFLICT (business_id, master_product_id) DO NOTHING;
    END IF;
  END LOOP;
END $$;

-- 3. Update get_market_products: show all active products across Market,
--    preferring eligible sellers (> 1 km from buyer & not buyer's own shop),
--    and returning `is_serviceable` so buyers in any city (e.g. Goa) see products.
DROP FUNCTION IF EXISTS public.get_market_products(DOUBLE PRECISION, DOUBLE PRECISION, UUID, TEXT, INTEGER, INTEGER);

CREATE OR REPLACE FUNCTION public.get_market_products(
  buyer_lat DOUBLE PRECISION DEFAULT NULL,
  buyer_lng DOUBLE PRECISION DEFAULT NULL,
  p_category_id UUID DEFAULT NULL,
  p_search TEXT DEFAULT NULL,
  p_page INTEGER DEFAULT 1,
  p_page_size INTEGER DEFAULT 20,
  p_viewer_id UUID DEFAULT NULL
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
  is_serviceable BOOLEAN,
  total_count BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_radius_m DOUBLE PRECISION;
  v_buyer_point geography;
  v_has_coords BOOLEAN := (buyer_lat IS NOT NULL AND buyer_lng IS NOT NULL);
  v_search TEXT := NULLIF(TRIM(COALESCE(p_search, '')), '');
  v_limit INTEGER := GREATEST(1, LEAST(COALESCE(p_page_size, 20), 50));
  v_offset INTEGER := GREATEST(0, (GREATEST(1, COALESCE(p_page, 1)) - 1) * v_limit);
BEGIN
  SELECT COALESCE(delivery_radius_km, 1.00) * 1000.0
    INTO v_radius_m
  FROM public.app_settings
  WHERE key = 'default'
  LIMIT 1;

  v_radius_m := COALESCE(v_radius_m, 1000.0);
  IF v_has_coords THEN
    v_buyer_point := ST_SetSRID(ST_MakePoint(buyer_lng, buyer_lat), 4326)::geography;
  END IF;

  RETURN QUERY
  WITH ranked_offers AS (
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
      CASE
        WHEN v_has_coords THEN ST_Distance(b.location, v_buyer_point)
        ELSE 2500.0
      END AS dist_m,
      -- Seller is serviceable for this buyer ONLY when not buyer's own shop AND outside 1 km exclusion zone
      (
        (p_viewer_id IS NULL OR b.owner_id <> p_viewer_id)
        AND (NOT v_has_coords OR NOT ST_DWithin(b.location, v_buyer_point, v_radius_m))
      ) AS can_fulfill,
      ROW_NUMBER() OVER (
        PARTITION BY mp.master_product_id
        ORDER BY
          (
            (p_viewer_id IS NULL OR b.owner_id <> p_viewer_id)
            AND (NOT v_has_coords OR NOT ST_DWithin(b.location, v_buyer_point, v_radius_m))
          ) DESC,
          mp.price ASC,
          CASE WHEN v_has_coords THEN ST_Distance(b.location, v_buyer_point) ELSE 0 END ASC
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
      ro.master_product_id,
      ro.prod_name AS name,
      ro.category_id,
      ro.cat_slug AS category_slug,
      ro.cat_name_en AS category_name_en,
      ro.cat_name_mr AS category_name_mr,
      ro.prod_unit AS unit,
      ro.price,
      ro.prod_image AS image_url,
      ro.prod_desc AS description,
      TRUE AS in_stock,
      GREATEST(15, LEAST(60, 15 + FLOOR(ro.dist_m / 1000.0)::INTEGER)) AS delivery_eta_mins,
      'Sold & fulfilled by Kisan OS Partner'::TEXT AS fulfillment_label,
      ro.can_fulfill AS is_serviceable
    FROM ranked_offers ro
    WHERE ro.rn = 1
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
    d.is_serviceable,
    COUNT(*) OVER () AS total_count
  FROM deduped d
  ORDER BY d.is_serviceable DESC, d.delivery_eta_mins ASC, d.price ASC, d.name ASC
  LIMIT v_limit
  OFFSET v_offset;
END;
$$;

REVOKE ALL ON FUNCTION public.get_market_products(DOUBLE PRECISION, DOUBLE PRECISION, UUID, TEXT, INTEGER, INTEGER, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_market_products(DOUBLE PRECISION, DOUBLE PRECISION, UUID, TEXT, INTEGER, INTEGER, UUID) TO anon, authenticated, service_role;

-- 4. Update has_nearby_market_sellers -> checks if ANY eligible seller exists outside 1 km exclusion zone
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
  SELECT COALESCE(delivery_radius_km, 1.00) * 1000.0
    INTO v_radius_m
  FROM public.app_settings
  WHERE key = 'default'
  LIMIT 1;

  v_radius_m := COALESCE(v_radius_m, 1000.0);
  IF buyer_lat IS NULL OR buyer_lng IS NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.businesses b WHERE b.is_active = TRUE AND b.is_online = TRUE
    ) INTO v_exists;
    RETURN COALESCE(v_exists, FALSE);
  END IF;

  v_buyer_point := ST_SetSRID(ST_MakePoint(buyer_lng, buyer_lat), 4326)::geography;

  SELECT EXISTS (
    SELECT 1
    FROM public.businesses b
    WHERE b.is_active = TRUE
      AND b.is_online = TRUE
      AND NOT ST_DWithin(b.location, v_buyer_point, v_radius_m)
  ) INTO v_exists;

  RETURN COALESCE(v_exists, FALSE);
END;
$$;

-- 5. Update route_market_order: EXCLUDE sellers within 1 km of buyer's delivery location
--    and EXCLUDE same buyer (b.owner_id <> v_order.buyer_id). Rank eligible sellers outside 1 km by distance ascending.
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

  IF EXISTS (
    SELECT 1 FROM public.order_dispatch_attempts
    WHERE order_id = p_order_id AND response = 'pending' AND expires_at > NOW()
  ) THEN
    RETURN jsonb_build_object('ok', TRUE, 'status', 'routing', 'dispatched', 0, 'already_pending', TRUE);
  END IF;

  -- Eligible sellers: active, online, NOT owned by buyer, and OUTSIDE 1 km exclusion zone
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
      AND NOT ST_DWithin(b.location, v_order.delivery_location, v_radius_m)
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
    UPDATE public.market_orders
       SET status = 'unfulfilled',
           payment_status = CASE WHEN payment_status = 'paid' THEN 'refunded' ELSE payment_status END,
           updated_at = NOW()
     WHERE id = p_order_id;
    RETURN jsonb_build_object('ok', FALSE, 'status', 'unfulfilled', 'dispatched', 0);
  END IF;
END;
$$;

-- 6. Update place_market_order: validate item against sellers OUTSIDE 1 km exclusion zone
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
    18
  )
  RETURNING id INTO v_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_master_id := (v_item->>'master_product_id')::UUID;
    v_qty := GREATEST(1, COALESCE((v_item->>'quantity')::INTEGER, 1));

    -- Server-authoritative best price from eligible sellers OUTSIDE 1 km exclusion zone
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
      AND NOT ST_DWithin(b.location, v_buyer_point, v_radius_m)
    ORDER BY mp.price ASC, ST_Distance(b.location, v_buyer_point) ASC
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'SERVICE_NOT_AVAILABLE_OR_OUT_OF_STOCK:%', v_master_id;
    END IF;

    INSERT INTO public.market_order_items (
      order_id, master_product_id, product_name, unit, image_url, quantity, unit_price, line_total
    ) VALUES (
      v_order_id, v_best.id, v_best.name, v_best.unit, v_best.image_url, v_qty, v_best.price, (v_best.price * v_qty)
    );

    v_total := v_total + (v_best.price * v_qty);
  END LOOP;

  UPDATE public.market_orders SET total = v_total WHERE id = v_order_id;

  DELETE FROM public.cart_items
  WHERE cart_id IN (SELECT id FROM public.carts WHERE buyer_id = p_buyer_id);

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

REVOKE ALL ON FUNCTION public.route_market_order(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.route_market_order(UUID) TO service_role;

REVOKE ALL ON FUNCTION public.place_market_order(UUID, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, JSONB, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_market_order(UUID, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, JSONB, TEXT, TEXT) TO service_role;

GRANT EXECUTE ON FUNCTION public.has_nearby_market_sellers(DOUBLE PRECISION, DOUBLE PRECISION) TO anon, authenticated, service_role;
