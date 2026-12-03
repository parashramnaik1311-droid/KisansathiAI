-- ============================================================================
-- Migration 011: Delivery Partner COD Floating Cash Wallet, Settlements,
-- Cash Limit Enforcement, and Zomato/Swiggy-Style Rate Card Breakdown
-- (Safe & Idempotent for PostgreSQL / Supabase)
-- ============================================================================

-- 1. Add per-partner configurable COD floating cash limit (₹1,500 default; ₹2,000+ for seniors)
ALTER TABLE public.delivery_partners
  ADD COLUMN IF NOT EXISTS cod_cash_limit NUMERIC(10, 2) NOT NULL DEFAULT 1500.00;

-- 2. Partner COD Cash Settlements Ledger (UPI / NetBanking / DebitCard / BillDesk / Weekly Auto-Deduct)
CREATE TABLE IF NOT EXISTS public.partner_cod_settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.delivery_partners(id) ON DELETE CASCADE,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL CHECK (
    payment_method IN ('upi', 'net_banking', 'debit_card', 'billdesk', 'weekly_payout_deduction')
  ),
  payment_gateway TEXT,
  reference_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'settled' CHECK (status IN ('pending', 'settled', 'failed')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_partner_cod_settlements_partner_id
  ON public.partner_cod_settlements(partner_id, created_at DESC);

ALTER TABLE public.partner_cod_settlements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "partner_cod_settlements_select_own" ON public.partner_cod_settlements;
CREATE POLICY "partner_cod_settlements_select_own"
  ON public.partner_cod_settlements FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.delivery_partners dp
      WHERE dp.id = partner_cod_settlements.partner_id AND dp.user_id = auth.uid()
    )
  );

-- 3. Extend orders with transparent Rate Card breakdown fields
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS partner_base_pay NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS partner_distance_pay NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS partner_surge_pay NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS partner_first_mile_km NUMERIC(8, 2),
  ADD COLUMN IF NOT EXISTS partner_last_mile_km NUMERIC(8, 2),
  ADD COLUMN IF NOT EXISTS partner_total_payout NUMERIC(10, 2);

-- 4. Enable Realtime publication on partner_cod_settlements
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.partner_cod_settlements;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
