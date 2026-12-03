-- ============================================================================
-- Migration 015: Razorpay Payment Gateway & RazorpayX Payout Audit Tables
-- Additive & Safe: Run before enabling live Razorpay keys at launch.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.razorpay_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  app_source TEXT NOT NULL CHECK (
    app_source IN ('buyer_order', 'cod_settlement', 'seller_payout', 'partner_payout')
  ),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  partner_id UUID REFERENCES public.delivery_partners(id) ON DELETE SET NULL,
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT UNIQUE,
  razorpay_signature TEXT,
  razorpay_payout_id TEXT,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'created' CHECK (
    status IN ('created', 'paid', 'verified', 'failed', 'refunded', 'payout_queued', 'payout_processed')
  ),
  method TEXT,
  notes JSONB NOT NULL DEFAULT '{}'::jsonb,
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rzp_tx_order_id ON public.razorpay_transactions (razorpay_order_id);
CREATE INDEX IF NOT EXISTS idx_rzp_tx_user_id ON public.razorpay_transactions (user_id, created_at DESC);

ALTER TABLE public.razorpay_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "razorpay_transactions_select_own" ON public.razorpay_transactions;
CREATE POLICY "razorpay_transactions_select_own"
  ON public.razorpay_transactions FOR SELECT TO authenticated
  USING (user_id = auth.uid());

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_signature TEXT,
  ADD COLUMN IF NOT EXISTS payment_gateway TEXT;

ALTER TABLE public.partner_cod_settlements
  ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_signature TEXT;

ALTER TABLE public.partner_withdrawals
  ADD COLUMN IF NOT EXISTS razorpay_payout_id TEXT,
  ADD COLUMN IF NOT EXISTS payout_mode TEXT;
