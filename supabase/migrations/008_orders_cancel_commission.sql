-- ============================================================================
-- Migration 008: Order Cancellation Reasons (Buyer / Seller / Partner),
-- 75/25 Delivery Commission Split (Partner Earning vs Company Fee),
-- and Safe Schema Alignment for Pre-paid QR & COD Payments
-- ============================================================================

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS cancel_reason TEXT,
  ADD COLUMN IF NOT EXISTS cancelled_by TEXT,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS partner_earning NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS company_fee NUMERIC(10, 2);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_cancelled_by_check'
      AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_cancelled_by_check
      CHECK (cancelled_by IS NULL OR cancelled_by IN ('buyer', 'seller', 'partner'));
  END IF;
END $$;
