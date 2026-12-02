import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { haversineKm, isValidCoords } from "@/lib/geo";
import { getSupabaseAdminClient } from "@/lib/supabase";
import { FOCUS_MANDI_STATES } from "@/data/locations";

export const dynamic = "force-dynamic";

async function fetchOsmNearbyMarketplaces(lat, lng, radiusMeters = 30000) {
  if (!isValidCoords(lat, lng)) return [];
  const query = `[out:json][timeout:6];(node["amenity"="marketplace"](around:${radiusMeters},${lat},${lng});way["amenity"="marketplace"](around:${radiusMeters},${lat},${lng});node["name"~"APMC|Bazaar|Bazar|Mandi|Market Yard|Krushi Utpanna",i](around:${radiusMeters},${lat},${lng}););out center 15;`;
  const endpoints = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
          "User-Agent": "MeKisanOS/1.0 (agricultural advisory app)",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) continue;
      const json = await res.json();
      const elements = Array.isArray(json?.elements) ? json.elements : [];
      const seen = new Set();
      const markets = [];

      for (const el of elements) {
        const tags = el.tags || {};
        const name = String(tags.name || tags["name:mr"] || tags["name:en"] || "").trim();
        const elLat = Number(el.lat ?? el.center?.lat);
        const elLng = Number(el.lon ?? el.center?.lon);
        if (!name || !isValidCoords(elLat, elLng)) continue;

        const key = name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);

        markets.push({
          id: `osm-mkt-${el.type}-${el.id}`,
          market: name,
          district: tags["addr:district"] || tags["addr:city"] || "",
          village: tags["addr:village"] || tags["addr:town"] || tags["addr:city"] || "",
          lat: elLat,
          lng: elLng,
          distanceKm: haversineKm(lat, lng, elLat, elLng),
          source: "OpenStreetMap",
        });
      }

      markets.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
      return markets.slice(0, 6);
    } catch {
      continue;
    }
  }
  return [];
}

async function fetchApmcMarketsFromCache({ state, district, commodity }) {
  const supabase = getSupabaseAdminClient();
  if (!supabase) return [];

  const runQuery = async (useCommodity, useDistrict) => {
    let q = supabase
      .from("mandi_prices")
      .select("market, district, state, commodity, variety, min_price, max_price, modal_price, price_date")
      .order("price_date", { ascending: false })
      .limit(80);

    if (state) {
      q = q.ilike("state", `%${state}%`);
    } else {
      q = q.in("state", FOCUS_MANDI_STATES);
    }
    if (useDistrict && district) {
      q = q.ilike("district", `%${district}%`);
    }
    if (useCommodity && commodity) {
      q = q.ilike("commodity", `%${commodity}%`);
    }
    const { data, error } = await q;
    if (error || !Array.isArray(data)) return [];
    return data;
  };

  // Try exact commodity + district -> exact commodity + state -> district any commodity
  let rows = commodity && district ? await runQuery(true, true) : [];
  if (rows.length === 0 && commodity) {
    rows = await runQuery(true, false);
  }
  if (rows.length === 0 && district) {
    rows = await runQuery(false, true);
  }
  if (rows.length === 0) {
    rows = await runQuery(false, false);
  }

  const deduped = [];
  const seen = new Set();
  for (const r of rows) {
    const key = `${String(r.market || "").toLowerCase()}:${String(r.commodity || "").toLowerCase()}`;
    if (!r.market || seen.has(key)) continue;
    seen.add(key);
    deduped.push({
      id: `apmc-${key}`,
      market: r.market,
      district: r.district,
      state: r.state,
      commodity: r.commodity,
      min_price: Number(r.min_price),
      max_price: Number(r.max_price),
      modal_price: Number(r.modal_price),
      price_date: r.price_date,
      source: "Agmarknet Cache",
    });
    if (deduped.length >= 8) break;
  }
  return deduped;
}

export async function GET(request) {
  const limit = checkRateLimit(request, { keyPrefix: "nearby-bazaars", max: 30 });
  if (!limit.allowed) return limit.response;

  const { searchParams } = new URL(request.url);
  const lat = searchParams.get("lat") !== null ? Number(searchParams.get("lat")) : NaN;
  const lng = searchParams.get("lng") !== null ? Number(searchParams.get("lng")) : NaN;
  const district = (searchParams.get("district") || "").trim();
  const state = (searchParams.get("state") || "").trim();
  const commodity = (searchParams.get("commodity") || "").trim();

  const [localMarkets, apmcMarkets] = await Promise.all([
    isValidCoords(lat, lng) ? fetchOsmNearbyMarketplaces(lat, lng) : Promise.resolve([]),
    fetchApmcMarketsFromCache({ state, district, commodity }),
  ]);

  return NextResponse.json({
    localMarkets,
    apmcMarkets,
    updated_at: new Date().toISOString(),
  });
}
