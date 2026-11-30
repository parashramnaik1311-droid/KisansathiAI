import { NextResponse } from "next/server";
import { SchemaType } from "@google/generative-ai";
import { checkRateLimit } from "@/lib/rateLimit";
import { getSupabaseAdminClient, missingSupabaseResponse } from "@/lib/supabase";
import { classifyGeminiError, generateGeminiJson, getGeminiConfig } from "@/lib/gemini";
import { getLanguageLabel } from "@/lib/languages";

const PREDICT_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    action: {
      type: SchemaType.STRING,
      enum: ["sell_now", "wait", "sell_in_phases"],
    },
    expected_min: { type: SchemaType.NUMBER },
    expected_max: { type: SchemaType.NUMBER },
    summary: { type: SchemaType.STRING },
    reasoning: {
      type: SchemaType.ARRAY,
      items: { type: SchemaType.STRING },
    },
  },
  required: ["action", "expected_min", "expected_max", "summary", "reasoning"],
};

function computeRealStats(rows) {
  // Aggregate daily modal averages cleanly by date ascending
  const byDate = new Map();
  for (const r of rows) {
    const date = String(r.price_date);
    const val = Number(r.modal_price);
    if (!Number.isFinite(val) || val <= 0) continue;
    const arr = byDate.get(date) || [];
    arr.push(val);
    byDate.set(date, arr);
  }

  const dailySeries = Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, vals]) => ({
      date,
      modal_price: Math.round(vals.reduce((s, x) => s + x, 0) / vals.length),
    }));

  const daysCount = dailySeries.length;
  if (daysCount === 0) return { daysCount: 0, dailySeries: [] };

  const prices = dailySeries.map((d) => d.modal_price);
  const latestPrice = prices[prices.length - 1];
  const slice7 = prices.slice(-7);
  const slice30 = prices.slice(-30);
  const ma7 = Math.round(slice7.reduce((s, x) => s + x, 0) / slice7.length);
  const ma30 = Math.round(slice30.reduce((s, x) => s + x, 0) / slice30.length);
  const minPeriod = Math.min(...prices);
  const maxPeriod = Math.max(...prices);
  const base14 = prices[Math.max(0, prices.length - 14)];
  const pctChange14d = base14
    ? Number((((latestPrice - base14) / base14) * 100).toFixed(2))
    : 0;

  return {
    daysCount,
    latestDate: dailySeries[dailySeries.length - 1].date,
    earliestDate: dailySeries[0].date,
    latestPrice,
    ma7,
    ma30,
    minPeriod,
    maxPeriod,
    pctChange14d,
    dailySeries,
  };
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "mandi-predict", max: 15 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Mandi price history");

  const { modelName } = getGeminiConfig();

  try {
    const body = await request.json();
    const commodity = String(body?.commodity || "").trim();
    const state = String(body?.state || "").trim();
    const district = String(body?.district || "").trim();
    const market = String(body?.market || "").trim();
    const language = String(body?.language || "mr").trim();

    if (!commodity) {
      return NextResponse.json(
        { error: "Commodity is required", code: "BAD_REQUEST" },
        { status: 400 }
      );
    }

    const sinceDate = new Date(Date.now() - 90 * 86400000)
      .toISOString()
      .slice(0, 10);

    let q = supabase
      .from("mandi_prices")
      .select("price_date, state, district, market, commodity, modal_price, min_price, max_price")
      .ilike("commodity", `%${commodity}%`)
      .gte("price_date", sinceDate)
      .order("price_date", { ascending: true });

    if (state) q = q.ilike("state", `%${state}%`);
    if (district) q = q.ilike("district", `%${district}%`);
    if (market) q = q.ilike("market", `%${market}%`);

    const { data: rows, error } = await q;
    if (error) {
      return NextResponse.json(
        { error: "Failed to query mandi history", code: "DB_ERROR", details: error.message },
        { status: 500 }
      );
    }

    const stats = computeRealStats(rows || []);
    const disclaimer = "Estimate based on past data, not guaranteed";

    if (stats.daysCount < 14) {
      return NextResponse.json({
        sufficient_data: false,
        days_available: stats.daysCount,
        required_days: 14,
        message: "Not enough data yet",
        disclaimer,
        source: "Supabase mandi_prices",
        stats,
      });
    }

    const targetLang = getLanguageLabel(language);
    const systemInstruction = `You are an Indian agricultural market economist advising a farmer in ${targetLang}.
STRICT RULES:
1. Analyze ONLY the real historical price numbers and computed moving averages (ma7, ma30, pctChange14d, minPeriod, maxPeriod) provided below.
2. NEVER invent fake market statistics or prices outside realistic range derived from the given history.
3. Recommend "sell_now", "wait", or "sell_in_phases" based cleanly on whether latestPrice vs ma7 vs ma30 shows rising/falling momentum.
4. Set expected_min and expected_max in ₹/quintal strictly anchored to the historical min/max and moving average bounds.
5. Write summary and reasoning in ${targetLang}.`;

    const result = await generateGeminiJson({
      systemInstruction,
      contents: [
        `Commodity: ${commodity}, State: ${state || "Any"}, District: ${
          district || "Any"
        }, Market: ${market || "All matching"}\nComputed Statistics (last ${
          stats.daysCount
        } recorded days):\n${JSON.stringify({
          latestPrice: stats.latestPrice,
          ma7: stats.ma7,
          ma30: stats.ma30,
          minPeriod: stats.minPeriod,
          maxPeriod: stats.maxPeriod,
          pctChange14d: stats.pctChange14d,
          recent14Days: stats.dailySeries.slice(-14),
        })}`,
      ],
      responseSchema: PREDICT_SCHEMA,
      temperature: 0.1,
    });

    return NextResponse.json({
      sufficient_data: true,
      days_available: stats.daysCount,
      source: "Agmarknet History (Supabase) + Gemini",
      updated_at: stats.latestDate,
      disclaimer,
      stats,
      prediction: result.data,
    });
  } catch (err) {
    console.error("[/api/mandi-predict] Error:", err);
    if (err?.isNoApiKey) {
      return NextResponse.json(
        { error: "Gemini API key missing on server.", code: "NO_API_KEY" },
        { status: 503 }
      );
    }
    const classified = classifyGeminiError(err, modelName);
    return NextResponse.json(
      { error: classified.error, code: classified.code, details: classified.details },
      { status: classified.httpStatus }
    );
  }
}
