import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { getSupabaseAdminClient } from "@/lib/supabase";
import { FOCUS_MANDI_STATES, FOCUS_STATE_DISTRICTS } from "@/data/locations";
import {
  AGMARKNET_RESOURCE_ID,
  dedupeMandiRowsForDb,
  fetchAgmarknetJson,
  mapAgmarknetRecord,
} from "@/lib/mandi";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "mandi-districts", max: 30 });
  if (limit.response) return limit.response;

  const { searchParams } = new URL(request.url);
  const state = (searchParams.get("state") || "").trim();
  const targetStates = state ? [state] : FOCUS_MANDI_STATES;

  const districtSet = new Set();
  for (const st of targetStates) {
    for (const d of FOCUS_STATE_DISTRICTS[st] || []) {
      districtSet.add(d);
    }
  }

  const supabase = getSupabaseAdminClient();
  if (supabase) {
    let q = supabase.from("mandi_prices").select("district").limit(2000);
    if (state) {
      q = q.ilike("state", state);
    } else {
      q = q.in("state", FOCUS_MANDI_STATES);
    }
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
      const results = await Promise.all(
        targetStates.map(async (st) => {
          const params = new URLSearchParams({
            "api-key": apiKey,
            format: "json",
            limit: st === "Goa" ? "100" : "1500",
            "filters[state]": st,
          });
          const url = `https://api.data.gov.in/resource/${AGMARKNET_RESOURCE_ID}?${params.toString()}`;
          const json = await fetchAgmarknetJson(url, 1).catch(() => null);
          return Array.isArray(json?.records) ? json.records.map(mapAgmarknetRecord) : [];
        })
      );

      const records = results.flat();
      for (const r of records) {
        if (r.district) districtSet.add(r.district);
      }
      if (records[0]?.arrival_date) lastUpdated = records[0].arrival_date;
      if (records.length > 0) source = "Agmarknet (data.gov.in)";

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
    } catch {
      // Keep Supabase + baseline districts if live call fails
    }
  }

  const districts = Array.from(districtSet).sort((a, b) => a.localeCompare(b));

  return NextResponse.json({
    source,
    last_updated: lastUpdated,
    state: state || "MH • Goa • Karnataka",
    count: districts.length,
    districts,
  });
}
