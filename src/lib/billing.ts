export interface PlatformBillingConfig {
  platform_fee: number;
  default_commission_percentage: number;
  base_delivery_fee: number;
  per_km_delivery_fee: number;
  partner_delivery_share_pct: number;
  company_delivery_share_pct: number;
}

export const DEFAULT_PLATFORM_CONFIG: PlatformBillingConfig = {
  platform_fee: 5,
  default_commission_percentage: 5,
  base_delivery_fee: 25,
  per_km_delivery_fee: 25,
  partner_delivery_share_pct: 75,
  company_delivery_share_pct: 25,
};

export interface OrderBillingSummary {
  item_total: number;
  delivery_fee: number;
  platform_fee: number;
  referral_discount_amount: number;
  commission_percentage: number;
  commission_amount: number;
  seller_net_payout: number;
  partner_earning: number;
  company_delivery_share: number;
  grand_total: number;
}

/** Compute distance-based delivery fee (FREE for self pickup). */
export function calculateDeliveryFee(
  distanceKm: number | null | undefined,
  deliveryMode: "delivery" | "pickup",
  config: PlatformBillingConfig = DEFAULT_PLATFORM_CONFIG
): number {
  if (deliveryMode !== "delivery") return 0;
  const km =
    typeof distanceKm === "number" && Number.isFinite(distanceKm) && distanceKm > 0
      ? distanceKm
      : 1;
  if (km <= 1) return Math.round(config.base_delivery_fee);
  return Math.max(
    Math.round(config.base_delivery_fee),
    Math.round(km * config.per_km_delivery_fee)
  );
}

/** Calculate full Zomato-style breakdown: Item Total, Delivery Fee, Platform Fee & Seller Commission. */
export function computeOrderBilling(params: {
  itemTotal: number;
  distanceKm?: number | null;
  deliveryMode: "delivery" | "pickup";
  config?: Partial<PlatformBillingConfig>;
  referralDiscountAmount?: number;
}): OrderBillingSummary {
  const cfg: PlatformBillingConfig = {
    ...DEFAULT_PLATFORM_CONFIG,
    ...(params.config || {}),
  };

  const item_total = Math.max(0, Math.round(Number(params.itemTotal || 0) * 100) / 100);
  const delivery_fee = calculateDeliveryFee(params.distanceKm, params.deliveryMode, cfg);
  const platform_fee = item_total > 0 ? Math.max(0, Number(cfg.platform_fee)) : 0;
  const referral_discount_amount = Math.max(
    0,
    Math.min(
      item_total,
      Math.round(Number(params.referralDiscountAmount || 0) * 100) / 100
    )
  );

  const commission_percentage = Math.max(
    0,
    Math.min(50, Number(cfg.default_commission_percentage))
  );
  const commission_amount =
    Math.round(((item_total * commission_percentage) / 100) * 100) / 100;
  const seller_net_payout = Math.max(
    0,
    Math.round((item_total - commission_amount) * 100) / 100
  );

  const company_delivery_share = Math.round(
    delivery_fee * (cfg.company_delivery_share_pct / 100)
  );
  const partner_earning = Math.max(0, delivery_fee - company_delivery_share);
  const grand_total = Math.max(
    0,
    Math.round(
      (item_total - referral_discount_amount + delivery_fee + platform_fee) * 100
    ) / 100
  );

  return {
    item_total,
    delivery_fee,
    platform_fee,
    referral_discount_amount,
    commission_percentage,
    commission_amount,
    seller_net_payout,
    partner_earning,
    company_delivery_share,
    grand_total,
  };
}
