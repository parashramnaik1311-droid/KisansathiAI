-- Seller Enquiries table for Machinery, Labor & Krushi Seva Kendra leads
CREATE TABLE IF NOT EXISTS public.seller_enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_code TEXT NOT NULL UNIQUE,
  target_type TEXT NOT NULL CHECK (target_type IN ('provider', 'shop')),
  provider_id UUID REFERENCES public.providers(id) ON DELETE CASCADE,
  shop_id UUID REFERENCES public.agro_shops(id) ON DELETE CASCADE,
  seller_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  buyer_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  buyer_name TEXT NOT NULL,
  buyer_phone TEXT NOT NULL,
  village TEXT NOT NULL,
  target_name TEXT NOT NULL,
  message TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'online' CHECK (channel IN ('online', 'whatsapp', 'call')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'contacted', 'resolved', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_seller_enquiries_seller ON public.seller_enquiries (seller_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_seller_enquiries_buyer ON public.seller_enquiries (buyer_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_seller_enquiries_provider ON public.seller_enquiries (provider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_seller_enquiries_shop ON public.seller_enquiries (shop_id, created_at DESC);

ALTER TABLE public.seller_enquiries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "enquiries_buyer_or_seller_read" ON public.seller_enquiries;
CREATE POLICY "enquiries_buyer_or_seller_read" ON public.seller_enquiries
  FOR SELECT USING (
    buyer_user_id = auth.uid()
    OR seller_user_id = auth.uid()
  );

DROP POLICY IF EXISTS "enquiries_buyer_insert" ON public.seller_enquiries;
CREATE POLICY "enquiries_buyer_insert" ON public.seller_enquiries
  FOR INSERT WITH CHECK (buyer_user_id = auth.uid());

DROP POLICY IF EXISTS "enquiries_buyer_or_seller_update" ON public.seller_enquiries;
CREATE POLICY "enquiries_buyer_or_seller_update" ON public.seller_enquiries
  FOR UPDATE USING (
    buyer_user_id = auth.uid()
    OR seller_user_id = auth.uid()
  );
