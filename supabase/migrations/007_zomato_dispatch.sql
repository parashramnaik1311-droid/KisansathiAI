-- ============================================================================
-- Migration 007: Complete Zomato-Style Live Dispatch, Concentric Radius,
-- Daily GPS Tracking, Per-KM Delivery Fee, OTP -> QR Payment Gate & Realtime
-- (Safe & Idempotent — also ensures 006 columns & tables exist)
-- ============================================================================

-- A. Ensure 006 Partner KYC & Bank columns exist on public.delivery_partners
ALTER TABLE public.delivery_partners
  ADD COLUMN IF NOT EXISTS aadhaar_front_url TEXT,
  ADD COLUMN IF NOT EXISTS aadhaar_back_url TEXT,
  ADD COLUMN IF NOT EXISTS selfie_url TEXT,
  ADD COLUMN IF NOT EXISTS kyc_status TEXT NOT NULL DEFAULT 'submitted',
  ADD COLUMN IF NOT EXISTS bank_account_holder TEXT,
  ADD COLUMN IF NOT EXISTS bank_account_number TEXT,
  ADD COLUMN IF NOT EXISTS bank_ifsc TEXT,
  ADD COLUMN IF NOT EXISTS bank_name TEXT,
  ADD COLUMN IF NOT EXISTS upi_id TEXT,
  ADD COLUMN IF NOT EXISTS accepted_terms BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS accepted_terms_at TIMESTAMPTZ;

-- B. New 007 Daily GPS + Background Performance Score columns on delivery_partners
ALTER TABLE public.delivery_partners
  ADD COLUMN IF NOT EXISTS gps_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS completed_deliveries INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS declined_offers INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rating_score NUMERIC(3, 2) NOT NULL DEFAULT 5.0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'delivery_partners_kyc_status_check'
      AND conrelid = 'public.delivery_partners'::regclass
  ) THEN
    ALTER TABLE public.delivery_partners
      ADD CONSTRAINT delivery_partners_kyc_status_check
      CHECK (kyc_status IN ('pending', 'submitted', 'verified', 'rejected'));
  END IF;
END $$;

-- C. Ensure 006 + 007 Order Dispatch, OTP Gate & Payment columns exist on public.orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_collected BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS payment_method TEXT,
  ADD COLUMN IF NOT EXISTS payment_collected_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_reference TEXT,
  ADD COLUMN IF NOT EXISTS otp_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS otp_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS offered_partner_id UUID REFERENCES public.delivery_partners(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS offer_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS declined_partner_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS search_radius_m INTEGER NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS buyer_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS buyer_lng DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS distance_km NUMERIC(8, 2);

-- D. Ensure 006 tables exist (partner_withdrawals, order_tracking_events)
CREATE TABLE IF NOT EXISTS public.partner_withdrawals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.delivery_partners(id) ON DELETE CASCADE,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  bank_account_holder TEXT NOT NULL,
  bank_account_number TEXT NOT NULL,
  bank_ifsc TEXT NOT NULL,
  bank_name TEXT,
  upi_id TEXT,
  status TEXT NOT NULL DEFAULT 'transferred' CHECK (status IN ('pending', 'processing', 'transferred', 'failed')),
  reference_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  transferred_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_partner_withdrawals_partner_id
  ON public.partner_withdrawals(partner_id, created_at DESC);

ALTER TABLE public.partner_withdrawals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "partner_withdrawals_select_own" ON public.partner_withdrawals;
CREATE POLICY "partner_withdrawals_select_own"
  ON public.partner_withdrawals FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.delivery_partners dp
      WHERE dp.id = partner_withdrawals.partner_id AND dp.user_id = auth.uid()
    )
  );

CREATE TABLE IF NOT EXISTS public.order_tracking_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  partner_id UUID REFERENCES public.delivery_partners(id) ON DELETE SET NULL,
  status TEXT NOT NULL,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_tracking_events_order_id
  ON public.order_tracking_events(order_id, created_at ASC);

ALTER TABLE public.order_tracking_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "order_tracking_events_select_authenticated" ON public.order_tracking_events;
CREATE POLICY "order_tracking_events_select_authenticated"
  ON public.order_tracking_events FOR SELECT TO authenticated USING (TRUE);

-- E. Critical for Live Zomato Realtime UPDATE broadcasts on public.orders
ALTER TABLE public.orders REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.order_tracking_events;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_partners;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
