-- ============================================================================
-- Migration 017: Me-Kisan OS Net Banking Orders & Dual Verification Schema
-- Adds selected_bank_code, ensures razorpay_order_id/payment_id/signature,
-- and harmonizes payment_method + case-insensitive payment_status constraints.
-- ============================================================================

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS bank_code TEXT,
  ADD COLUMN IF NOT EXISTS selected_bank_code TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_signature TEXT,
  ADD COLUMN IF NOT EXISTS payment_gateway TEXT,
  ADD COLUMN IF NOT EXISTS payment_method TEXT,
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'pending';

-- Safely replace constraints so both 'netbanking' ('pending'/'paid'/'failed')
-- and Dynamic QR ('COD_UPI_QR', 'PENDING'/'PAID'/'FAILED') coexist cleanly.
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.orders'::regclass
      AND contype = 'c'
      AND (
        pg_get_constraintdef(oid) ILIKE '%payment_status%'
        OR pg_get_constraintdef(oid) ILIKE '%payment_method%'
      )
  LOOP
    EXECUTE format('ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS %I', c.conname);
  END LOOP;

  ALTER TABLE public.orders
    ADD CONSTRAINT orders_payment_status_check
    CHECK (LOWER(payment_status) IN ('pending', 'paid', 'failed'));

  ALTER TABLE public.orders
    ADD CONSTRAINT orders_payment_method_check
    CHECK (
      payment_method IS NULL OR payment_method IN (
        'netbanking',
        'ONLINE_PREPAID',
        'COD_CASH',
        'COD_UPI_QR',
        'cod',
        'cash',
        'upi',
        'upi_qr',
        'wallet',
        'razorpay'
      )
    );
END $$;

CREATE INDEX IF NOT EXISTS idx_orders_razorpay_order_id
  ON public.orders (razorpay_order_id)
  WHERE razorpay_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_bank_code
  ON public.orders (bank_code)
  WHERE bank_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_selected_bank_code
  ON public.orders (selected_bank_code)
  WHERE selected_bank_code IS NOT NULL;
