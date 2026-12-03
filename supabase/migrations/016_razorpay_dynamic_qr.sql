-- ============================================================================
-- Migration 016: Razorpay Dynamic UPI QR Code Support for Pay-on-Delivery
-- Enables branded "Me-Kisan OS" single-use fixed-amount UPI QR payments
-- settled directly into the company Razorpay account + Supabase Realtime.
-- ============================================================================

-- 1. Add Dynamic QR tracking & payment status columns to public.orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS razorpay_qr_id TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_qr_image_url TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_qr_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS razorpay_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS payment_method TEXT,
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'PENDING';

-- 2. Normalize payment_method and payment_status constraints safely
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
    CHECK (payment_status IN ('PENDING', 'PAID', 'FAILED'));

  ALTER TABLE public.orders
    ADD CONSTRAINT orders_payment_method_check
    CHECK (
      payment_method IS NULL OR payment_method IN (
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

-- 3. Backfill payment_status = 'PAID' for previously collected/prepaid orders
UPDATE public.orders
SET payment_status = 'PAID'
WHERE payment_collected = TRUE
  AND (payment_status IS NULL OR payment_status <> 'PAID');

-- 4. Expand razorpay_transactions app_source if table exists
DO $$
DECLARE
  c RECORD;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'razorpay_transactions'
  ) THEN
    FOR c IN
      SELECT conname
      FROM pg_constraint
      WHERE conrelid = 'public.razorpay_transactions'::regclass
        AND contype = 'c'
        AND pg_get_constraintdef(oid) ILIKE '%app_source%'
    LOOP
      EXECUTE format('ALTER TABLE public.razorpay_transactions DROP CONSTRAINT IF EXISTS %I', c.conname);
    END LOOP;

    ALTER TABLE public.razorpay_transactions
      ADD CONSTRAINT razorpay_transactions_app_source_check
      CHECK (app_source IN ('buyer_order', 'cod_settlement', 'cod_upi_qr', 'seller_payout', 'partner_payout'));
  END IF;
END $$;

-- 5. Fast lookup indexes for QR webhooks and active QR checks
CREATE INDEX IF NOT EXISTS idx_orders_razorpay_qr_id
  ON public.orders (razorpay_qr_id)
  WHERE razorpay_qr_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_payment_status
  ON public.orders (payment_status, delivery_partner_id);

-- 6. Ensure Supabase Realtime broadcasts UPDATE events on public.orders
ALTER TABLE public.orders REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'orders'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
    END IF;
  END IF;
END $$;
