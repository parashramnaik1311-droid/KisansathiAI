import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { DEFAULT_PLATFORM_CONFIG } from "@/lib/billing";
import { getSupabaseAdminClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "platform-config-get", max: 120 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({
      source: "Default Config",
      config: DEFAULT_PLATFORM_CONFIG,
    });
  }

  try {
    const { data, error } = await supabase
      .from("platform_config")
      .select(
        "platform_fee, default_commission_percentage, base_delivery_fee, per_km_delivery_fee, partner_delivery_share_pct, company_delivery_share_pct"
      )
      .eq("config_key", "default")
      .maybeSingle();

    if (!error && data) {
      return NextResponse.json({
        source: "Supabase Platform Config",
        config: {
          platform_fee: Number(data.platform_fee ?? DEFAULT_PLATFORM_CONFIG.platform_fee),
          default_commission_percentage: Number(
            data.default_commission_percentage ??
              DEFAULT_PLATFORM_CONFIG.default_commission_percentage
          ),
          base_delivery_fee: Number(
            data.base_delivery_fee ?? DEFAULT_PLATFORM_CONFIG.base_delivery_fee
          ),
          per_km_delivery_fee: Number(
            data.per_km_delivery_fee ?? DEFAULT_PLATFORM_CONFIG.per_km_delivery_fee
          ),
          partner_delivery_share_pct: Number(
            data.partner_delivery_share_pct ??
              DEFAULT_PLATFORM_CONFIG.partner_delivery_share_pct
          ),
          company_delivery_share_pct: Number(
            data.company_delivery_share_pct ??
              DEFAULT_PLATFORM_CONFIG.company_delivery_share_pct
          ),
        },
      });
    }
  } catch {
    // Graceful fallback if migration 009 has not been applied yet
  }

  return NextResponse.json({
    source: "Default Config",
    config: DEFAULT_PLATFORM_CONFIG,
  });
}
