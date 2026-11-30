import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { getSupabaseAdminClient } from "@/lib/supabase";
import {
  AGMARKNET_RESOURCE_ID,
  dedupeMandiRowsForDb,
  mapAgmarknetRecord,
} from "@/lib/mandi";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "mandi-districts", max: 30 });
  if (limit.response) return limit.response;

  const { searchParams } = new URL(request.url);
  const state = (searchParams.get("state") || "").trim();

  const districtSet = new Set();
  const supabase = getSupabaseAdminClient();

  if (supabase) {
    let q = supabase.from("mandi_prices").select("district").limit(1000);
    if (state) q = q.ilike("state", state);
    const { data } = await q;
    if (Array.isArray(data)) {
      for (const row of data) {
        const d = String(row?.district || "").trim();
        if (d && d !== "Unknown") districtSet.add(d);
      }
    }
  }

  const apiKey = process.env.DATA_GOV_API_KEY?.trim() || "";
  const hasValidKey =
    Boolean(apiKey) && !apiKey.includes("your_data_gov") && apiKey.length > 10;

  let source = "Supabase Mandi Cache";
  let lastUpdated = new Date().toISOString().slice(0, 10);

  if (hasValidKey) {
    try {
      const params = new URLSearchParams({
        "api-key": apiKey,
        format: "json",
        limit: "500",
      });
      if (state) params.set("filters[state]", state);
      const url = `https://api.data.gov.in/resource/${AGMARKNET_RESOURCE_ID}?${params.toString()}`;
      const res = await fetch(url, { next: { revalidate: 1800 } });
      if (res.ok) {
        const json = await res.json();
        const records = (Array.isArray(json?.records) ? json.records : []).map(
          mapAgmarknetRecord
        );
        for (const r of records) {
          if (r.district) districtSet.add(r.district);
        }
        if (records[0]?.arrival_date) lastUpdated = records[0].arrival_date;
        source = "Agmarknet (data.gov.in)";

        if (supabase && records.length > 0) {
          const rows = dedupeMandiRowsForDb(
            records
              .filter((r) => r.market && r.commodity && r.modal_price > 0)
              .map((r) => ({
                price_date: r.price_date,
                state: r.state || state || "Unknown",
                district: r.district || "Unknown",
                market: r.market,
                commodity: r.commodity,
                variety: r.variety || "FAQ",
                min_price: r.min_price,
                max_price: r.max_price,
                modal_price: r.modal_price,
                source: "Agmarknet (data.gov.in)",
              }))
          );
          if (rows.length > 0) {
            await supabase.from("mandi_prices").upsert(rows, {
              onConflict: "price_date,state,district,market,commodity,variety",
            });
          }
        }
      }
    } catch {
      // Keep Supabase districts if live call fails
    }
  }

  const districts = Array.from(districtSet).sort((a, b) => a.localeCompare(b));

  return NextResponse.json({
    source,
    last_updated: lastUpdated,
    state: state || "All",
    count: districts.length,
    districts,
  });
}
