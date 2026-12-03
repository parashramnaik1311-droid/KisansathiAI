-- ============================================================================
-- Migration 013: Encrypted Seller Bank Accounts, Seller Payout Withdrawals,
-- and Non-Withdrawable Buyer Wallet Ledger (Refund Credits + Order Debits)
-- ============================================================================

-- 1. Seller Encrypted Bank Details (AES-256-GCM ciphertext stored only)
CREATE TABLE IF NOT EXISTS public.seller_bank_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  account_holder_enc TEXT NOT NULL,
  account_number_enc TEXT NOT NULL,
  ifsc_enc TEXT NOT NULL,
  bank_name_enc TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.seller_bank_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "seller_bank_accounts_select_own" ON public.seller_bank_accounts;
CREATE POLICY "seller_bank_accounts_select_own"
  ON public.seller_bank_accounts FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- 2. Seller Payout Withdrawals Ledger
CREATE TABLE IF NOT EXISTS public.seller_withdrawals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  bank_account_holder TEXT NOT NULL,
  bank_account_number_masked TEXT NOT NULL,
  bank_ifsc_masked TEXT NOT NULL,
  bank_name TEXT,
  reference_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  transferred_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_seller_withdrawals_user
  ON public.seller_withdrawals (user_id, created_at DESC);

ALTER TABLE public.seller_withdrawals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "seller_withdrawals_select_own" ON public.seller_withdrawals;
CREATE POLICY "seller_withdrawals_select_own"
  ON public.seller_withdrawals FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- 3. Buyer Wallet Transactions (Refund Credits from cancelled prepaid orders & Order Payments ONLY — no withdrawals)
CREATE TABLE IF NOT EXISTS public.buyer_wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('refund_credit', 'order_debit')),
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_buyer_wallet_unique_order_tx
  ON public.buyer_wallet_transactions (order_id, tx_type)
  WHERE order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_buyer_wallet_user
  ON public.buyer_wallet_transactions (user_id, created_at DESC);

ALTER TABLE public.buyer_wallet_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "buyer_wallet_select_own" ON public.buyer_wallet_transactions;
CREATE POLICY "buyer_wallet_select_own"
  ON public.buyer_wallet_transactions FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
