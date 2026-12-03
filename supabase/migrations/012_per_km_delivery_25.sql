-- ============================================================================
-- Migration 012: Update Per-KM Delivery Charge to ₹25/km & Base Fee ₹25,
-- keeping separate Platform Fee (₹5) per order
-- ============================================================================

UPDATE public.platform_config
SET
  base_delivery_fee = 25.00,
  per_km_delivery_fee = 25.00,
  platform_fee = COALESCE(platform_fee, 5.00),
  updated_at = NOW()
WHERE config_key = 'default';

INSERT INTO public.platform_config (
  config_key,
  platform_fee,
  default_commission_percentage,
  base_delivery_fee,
  per_km_delivery_fee,
  partner_delivery_share_pct,
  company_delivery_share_pct
)
VALUES ('default', 5.00, 5.00, 25.00, 25.00, 75.00, 25.00)
ON CONFLICT (config_key) DO NOTHING;
