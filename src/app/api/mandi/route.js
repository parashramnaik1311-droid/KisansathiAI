import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { getSupabaseAdminClient } from "@/lib/supabase";
import { FOCUS_MANDI_STATES } from "@/data/locations";
import {
  AGMARKNET_RESOURCE_ID,
  dedupeMandiRowsForDb,
  fetchAgmarknetJson,
  mapAgmarknetRecord,
} from "@/lib/mandi";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function querySupabaseMandiCache({ state, district, commodity, limit }) {
  const supabase = getSupabaseAdminClient();
  if (!supabase) return [];

  let q = supabase
    .from("mandi_prices")
    .select("*")
    .order("price_date", { ascending: false })
    .limit(limit);

  if (state) {
    q = q.ilike("state", `%${state}%`);
  } else {
    q = q.in("state", FOCUS_MANDI_STATES);
  }
  if (district) q = q.ilike("district", `%${district}%`);
  if (commodity) q = q.ilike("commodity", `%${commodity}%`);

  const { data, error } = await q;
  if (error || !Array.isArray(data)) return [];
  return data.map((row) => ({
    state: row.state,
    district: row.district,
    market: row.market,
    commodity: row.commodity,
    variety: row.variety,
    min_price: Number(row.min_price),
    max_price: Number(row.max_price),
    modal_price: Number(row.modal_price),
    arrival_date: row.price_date,
    price_date: row.price_date,
  }));
}

async function cacheMandiRows(records) {
  const supabase = getSupabaseAdminClient();
  if (!supabase || !records.length) return;
  const rows = dedupeMandiRowsForDb(
    records
      .filter((r) => r.market && r.commodity && r.modal_price > 0)
      .map((r) => ({
        price_date: r.price_date,
        state: r.state || "Unknown",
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
  if (!rows.length) return;
  try {
    await supabase
      .from("mandi_prices")
      .upsert(rows, {
        onConflict: "price_date,state,district,market,commodity,variety",
      });
  } catch (err) {
    console.warn("[/api/mandi] Supabase cache upsert skipped:", err?.message);
  }
}

export async function GET(request) {
  const limitCheck = checkRateLimit(request, { keyPrefix: "mandi", max: 30 });
  if (!limitCheck.allowed) return limitCheck.response;

  const { searchParams } = new URL(request.url);
  const state = (searchParams.get("state") || "").trim();
  const district = (searchParams.get("district") || "").trim();
  const commodity = (searchParams.get("commodity") || "").trim();
  const limit = Math.min(800, Math.max(1, Number(searchParams.get("limit") || 250)));

  const apiKey = process.env.DATA_GOV_API_KEY?.trim() || "";
  const hasValidKey =
    Boolean(apiKey) &&
    !apiKey.includes("your_data_gov") &&
    apiKey.length > 10;

  if (!hasValidKey) {
    const cached = await querySupabaseMandiCache({ state, district, commodity, limit });
    if (cached.length > 0) {
      return NextResponse.json({
        mode: "supabase_cache",
        cached: true,
        source: "Agmarknet (Cached in Supabase)",
        last_updated: cached[0].price_date,
        count: cached.length,
        records: cached,
      });
    }
    return NextResponse.json(
      {
        error: "Agmarknet DATA_GOV_API_KEY is missing on server.",
        code: "NO_API_KEY",
        details:
          "Set DATA_GOV_API_KEY in .env.local or Vercel Environment Variables (get free key at data.gov.in).",
      },
      { status: 503 }
    );
  }

  try {
    const targetStates = state ? [state] : FOCUS_MANDI_STATES;
    const perStateLimit = state ? limit : Math.min(300, Math.ceil(limit / targetStates.length));

    const fetched = await Promise.all(
      targetStates.map(async (st) => {
        const params = new URLSearchParams({
          "api-key": apiKey,
          format: "json",
          limit: String(perStateLimit),
          "filters[state]": st,
        });
        if (district) params.set("filters[district]", district);
        if (commodity) params.set("filters[commodity]", commodity);
        const url = `https://api.data.gov.in/resource/${AGMARKNET_RESOURCE_ID}?${params.toString()}`;
        const json = await fetchAgmarknetJson(url, 1);
        return Array.isArray(json?.records) ? json.records.map(mapAgmarknetRecord) : [];
      })
    );

    const records = fetched.flat();

    if (records.length > 0) {
      await cacheMandiRows(records);
    }

    // If live query with exact district/commodity returned 0, check Supabase cache for matching district/commodity
    if (records.length === 0) {
      const cached = await querySupabaseMandiCache({ state, district, commodity, limit });
      if (cached.length > 0) {
        return NextResponse.json({
          mode: "supabase_cache",
          cached: true,
          source: "Agmarknet (Cached in Supabase)",
          last_updated: cached[0].price_date,
          count: cached.length,
          records: cached,
        });
      }
    }

    const latestDate = records[0]?.arrival_date || records[0]?.price_date || new Date().toISOString().slice(0, 10);

    return NextResponse.json({
      mode: "agmarknet_live",
      cached: false,
      source: "Agmarknet (data.gov.in)",
      resource_id: AGMARKNET_RESOURCE_ID,
      last_updated: latestDate,
      count: records.length,
      records,
    });
  } catch (err) {
    console.error("[/api/mandi] Live Agmarknet fetch failed:", err);
    const cached = await querySupabaseMandiCache({ state, district, commodity, limit });
    if (cached.length > 0) {
      return NextResponse.json({
        mode: "supabase_cache",
        cached: true,
        source: "Agmarknet (Last Cached Fallback)",
        last_updated: cached[0].price_date,
        count: cached.length,
        records: cached,
        warning: err instanceof Error ? err.message : String(err),
      });
    }

    return NextResponse.json(
      {
        error: "Failed to fetch live mandi prices from Agmarknet.",
        code: "AGMARKNET_ERROR",
        details: err instanceof Error ? err.message : String(err),
      },
      { status: 502 }
    );
  }
}
