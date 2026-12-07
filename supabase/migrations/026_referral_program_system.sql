-- ============================================================================
-- Migration 026: Complete Multi-App Referral System (Buyer, Seller & Partner)
-- Safe & Idempotent for Production PostgreSQL / Supabase
--
-- Features:
--  1. Admin-controlled settings on public.app_system_settings (ON/OFF toggles,
--     Buyer next-order % discount, Seller % bonus, Partner flat ₹ bonus,
--     safety caps, min order, and optional referrer reward).
--  2. public.referral_codes: persistent unique codes per user & role.
--  3. public.referral_claims: claim + reward lifecycle ledger per role.
--  4. Extend public.orders & public.order_billing_breakdown with referral
--     discount/bonus tracking columns.
--  5. Extend public.buyer_wallet_transactions tx_type to allow referral_credit.
-- ============================================================================

-- 1. Extend public.app_system_settings with granular per-app referral controls
ALTER TABLE public.app_system_settings
  ADD COLUMN IF NOT EXISTS referral_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS referral_bonus_referrer NUMERIC(10, 2) NOT NULL DEFAULT 50.00,
  ADD COLUMN IF NOT EXISTS referral_bonus_referee NUMERIC(10, 2) NOT NULL DEFAULT 25.00,
  ADD COLUMN IF NOT EXISTS buyer_referral_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS buyer_referral_discount_pct NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
  ADD COLUMN IF NOT EXISTS buyer_referral_max_discount NUMERIC(10, 2) NOT NULL DEFAULT 500.00,
  ADD COLUMN IF NOT EXISTS buyer_referral_min_order NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS seller_referral_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS seller_referral_bonus_pct NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
  ADD COLUMN IF NOT EXISTS seller_referral_max_bonus NUMERIC(10, 2) NOT NULL DEFAULT 1000.00,
  ADD COLUMN IF NOT EXISTS partner_referral_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS partner_referral_bonus_amount NUMERIC(10, 2) NOT NULL DEFAULT 25.00,
  ADD COLUMN IF NOT EXISTS referrer_bonus_enabled BOOLEAN NOT NULL DEFAULT FALSE;

INSERT INTO public.app_system_settings (setting_key)
VALUES ('default')
ON CONFLICT (setting_key) DO NOTHING;

-- 2. Referral Codes Registry (Buyer, Seller & Partner)
CREATE TABLE IF NOT EXISTS public.referral_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('buyer', 'seller', 'partner')),
  code TEXT NOT NULL UNIQUE,
  shop_id UUID REFERENCES public.agro_shops(id) ON DELETE SET NULL,
  partner_id UUID REFERENCES public.delivery_partners(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, role)
);

CREATE INDEX IF NOT EXISTS idx_referral_codes_code
  ON public.referral_codes (code);

ALTER TABLE public.referral_codes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "referral_codes_select_own" ON public.referral_codes;
CREATE POLICY "referral_codes_select_own"
  ON public.referral_codes FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- 3. Referral Claims & Reward Ledger
CREATE TABLE IF NOT EXISTS public.referral_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_code TEXT NOT NULL,
  referrer_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  referrer_role TEXT CHECK (referrer_role IN ('buyer', 'seller', 'partner')),
  referee_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referee_role TEXT NOT NULL CHECK (referee_role IN ('buyer', 'seller', 'partner')),
  shop_id UUID REFERENCES public.agro_shops(id) ON DELETE SET NULL,
  partner_id UUID REFERENCES public.delivery_partners(id) ON DELETE SET NULL,
  reward_type TEXT NOT NULL CHECK (
    reward_type IN ('buyer_next_order_pct', 'seller_bonus_pct', 'partner_bonus_flat')
  ),
  configured_value NUMERIC(10, 2) NOT NULL DEFAULT 0,
  max_cap_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'applied', 'rewarded', 'cancelled')
  ),
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  reward_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  referrer_reward_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  referrer_rewarded BOOLEAN NOT NULL DEFAULT FALSE,
  note TEXT,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  rewarded_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (referee_user_id, referee_role)
);

CREATE INDEX IF NOT EXISTS idx_referral_claims_referee
  ON public.referral_claims (referee_user_id, referee_role, status);

CREATE INDEX IF NOT EXISTS idx_referral_claims_referrer
  ON public.referral_claims (referrer_user_id, referrer_role, status);

CREATE INDEX IF NOT EXISTS idx_referral_claims_claimed_at
  ON public.referral_claims (claimed_at DESC);

ALTER TABLE public.referral_claims ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "referral_claims_select_own" ON public.referral_claims;
CREATE POLICY "referral_claims_select_own"
  ON public.referral_claims FOR SELECT TO authenticated
  USING (auth.uid() = referee_user_id OR auth.uid() = referrer_user_id);

-- 4. Extend public.orders & public.order_billing_breakdown for referral tracking
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS referral_claim_id UUID REFERENCES public.referral_claims(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS referral_code_used TEXT,
  ADD COLUMN IF NOT EXISTS referral_discount_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS referral_discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS seller_referral_bonus NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS partner_referral_bonus NUMERIC(10, 2) NOT NULL DEFAULT 0;

ALTER TABLE public.order_billing_breakdown
  ADD COLUMN IF NOT EXISTS referral_discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0;

-- 5. Allow referral_credit in buyer_wallet_transactions if table exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'buyer_wallet_transactions'
  ) THEN
    ALTER TABLE public.buyer_wallet_transactions
      DROP CONSTRAINT IF EXISTS buyer_wallet_transactions_tx_type_check;
    ALTER TABLE public.buyer_wallet_transactions
      ADD CONSTRAINT buyer_wallet_transactions_tx_type_check
      CHECK (tx_type IN ('refund_credit', 'order_debit', 'referral_credit'));
  END IF;
END $$;

-- 6. Enable Realtime on referral_claims & referral_codes if publication exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.referral_claims;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
