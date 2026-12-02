-- ============================================================================
-- Migration 009: Platform Fee, Seller Commission Breakdown,
-- and Zomato-Style Live Order Status & Tracking Timestamps
-- (Safe & Idempotent for Production PostgreSQL / Supabase)
-- ============================================================================

-- 1. Admin-configurable Platform Fee & Commission Configuration Table
CREATE TABLE IF NOT EXISTS public.platform_config (
  config_key TEXT PRIMARY KEY DEFAULT 'default',
  platform_fee NUMERIC(10, 2) NOT NULL DEFAULT 5.00 CHECK (platform_fee >= 0),
  default_commission_percentage NUMERIC(5, 2) NOT NULL DEFAULT 5.00 CHECK (default_commission_percentage >= 0 AND default_commission_percentage <= 50),
  base_delivery_fee NUMERIC(10, 2) NOT NULL DEFAULT 20.00 CHECK (base_delivery_fee >= 0),
  per_km_delivery_fee NUMERIC(10, 2) NOT NULL DEFAULT 20.00 CHECK (per_km_delivery_fee >= 0),
  partner_delivery_share_pct NUMERIC(5, 2) NOT NULL DEFAULT 75.00,
  company_delivery_share_pct NUMERIC(5, 2) NOT NULL DEFAULT 25.00,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.platform_config (
  config_key,
  platform_fee,
  default_commission_percentage,
  base_delivery_fee,
  per_km_delivery_fee,
  partner_delivery_share_pct,
  company_delivery_share_pct
)
VALUES ('default', 5.00, 5.00, 20.00, 20.00, 75.00, 25.00)
ON CONFLICT (config_key) DO NOTHING;

ALTER TABLE public.platform_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "platform_config_public_read" ON public.platform_config;
CREATE POLICY "platform_config_public_read"
  ON public.platform_config FOR SELECT TO anon, authenticated
  USING (TRUE);

-- 2. Extend public.orders with billing, commission & granular live order_status
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS item_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS platform_fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS commission_percentage NUMERIC(5, 2) NOT NULL DEFAULT 5.00,
  ADD COLUMN IF NOT EXISTS commission_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS seller_payout NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS order_status TEXT DEFAULT 'placed',
  ADD COLUMN IF NOT EXISTS status_timestamps JSONB NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_order_status_check'
      AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_order_status_check
      CHECK (
        order_status IS NULL OR
        order_status IN (
          'placed',
          'accepted',
          'packed',
          'picked_up',
          'out_for_delivery',
          'delivered',
          'cancelled',
          'rejected'
        )
      );
  END IF;
END $$;

-- 3. Dedicated normalized Order Billing Breakdown ledger table
CREATE TABLE IF NOT EXISTS public.order_billing_breakdown (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  item_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  platform_fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
  delivery_fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
  commission_percentage NUMERIC(5, 2) NOT NULL DEFAULT 5.00,
  commission_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  seller_net_payout NUMERIC(10, 2) NOT NULL DEFAULT 0,
  partner_earning NUMERIC(10, 2) NOT NULL DEFAULT 0,
  company_delivery_share NUMERIC(10, 2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_billing_breakdown_order_id
  ON public.order_billing_breakdown(order_id);

ALTER TABLE public.order_billing_breakdown ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "order_billing_select_authorized" ON public.order_billing_breakdown;
CREATE POLICY "order_billing_select_authorized"
  ON public.order_billing_breakdown FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      LEFT JOIN public.agro_shops s ON s.id = o.shop_id
      LEFT JOIN public.delivery_partners dp ON dp.id = o.delivery_partner_id
      WHERE o.id = order_billing_breakdown.order_id
        AND (
          o.farmer_user_id = auth.uid()
          OR s.owner_user_id = auth.uid()
          OR dp.user_id = auth.uid()
        )
    )
  );

-- 4. Enable Realtime publication for live order status & billing sync
ALTER TABLE public.orders REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.order_billing_breakdown;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.platform_config;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
