import { NextResponse } from "next/server";
import { getSupabaseAdminClient, missingSupabaseResponse } from "@/lib/supabase";
import {
  AGMARKNET_RESOURCE_ID,
  dedupeMandiRowsForDb,
  fetchAgmarknetJson,
  mapAgmarknetRecord,
} from "@/lib/mandi";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const TARGET_STATES = ["Maharashtra", "Karnataka", "Madhya Pradesh", "Gujarat", "Telangana"];

export async function GET(request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) {
    const auth = request.headers.get("authorization") || "";
    if (auth !== `Bearer ${cronSecret}`) {
      return NextResponse.json(
        { error: "Unauthorized cron invocation", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }
  }

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Mandi cron sync");

  const apiKey = process.env.DATA_GOV_API_KEY?.trim() || "";
  if (!apiKey || apiKey.includes("your_data_gov")) {
    return NextResponse.json(
      {
        error: "DATA_GOV_API_KEY missing for mandi cron sync.",
        code: "NO_API_KEY",
      },
      { status: 503 }
    );
  }

  try {
    let allRows = [];
    for (const state of TARGET_STATES) {
      const params = new URLSearchParams({
        "api-key": apiKey,
        format: "json",
        limit: "200",
        "filters[state]": state,
      });
      const url = `https://api.data.gov.in/resource/${AGMARKNET_RESOURCE_ID}?${params.toString()}`;
      let json = null;
      try {
        json = await fetchAgmarknetJson(url, 1);
      } catch {
        continue;
      }
      const mapped = (Array.isArray(json?.records) ? json.records : [])
        .map(mapAgmarknetRecord)
        .filter((r) => r.market && r.commodity && r.modal_price > 0)
        .map((r) => ({
          price_date: r.price_date,
          state: r.state || state,
          district: r.district || "Unknown",
          market: r.market,
          commodity: r.commodity,
          variety: r.variety || "FAQ",
          min_price: r.min_price,
          max_price: r.max_price,
          modal_price: r.modal_price,
          source: "Agmarknet (data.gov.in)",
        }));
      allRows = allRows.concat(mapped);
    }

    const dedupedRows = dedupeMandiRowsForDb(allRows);
    if (dedupedRows.length > 0) {
      const { error } = await supabase
        .from("mandi_prices")
        .upsert(dedupedRows, {
          onConflict: "price_date,state,district,market,commodity,variety",
        });
      if (error) {
        return NextResponse.json(
          { error: "Supabase upsert failed", code: "DB_ERROR", details: error.message },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      ok: true,
      syncedCount: allRows.length,
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[/api/cron/sync-mandi] Error:", err);
    return NextResponse.json(
      {
        error: "Mandi cron sync failed",
        code: "SYNC_ERROR",
        details: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
