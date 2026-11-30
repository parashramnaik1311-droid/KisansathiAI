import { NextResponse } from "next/server";
import { SchemaType } from "@google/generative-ai";
import { checkRateLimit } from "@/lib/rateLimit";
import { isValidCoords } from "@/lib/geo";
import { classifyGeminiError, generateGeminiJson, getGeminiConfig } from "@/lib/gemini";
import { getLanguageLabel } from "@/lib/languages";

const ADVICE_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    spray_ok: { type: SchemaType.BOOLEAN },
    spray_best_window: { type: SchemaType.STRING },
    irrigation_advice: { type: SchemaType.STRING },
    disease_risk: {
      type: SchemaType.ARRAY,
      items: { type: SchemaType.STRING },
    },
    warnings: {
      type: SchemaType.ARRAY,
      items: { type: SchemaType.STRING },
    },
  },
  required: [
    "spray_ok",
    "spray_best_window",
    "irrigation_advice",
    "disease_risk",
    "warnings",
  ],
};

async function fetchOpenMeteoWeather(lat, lng) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
    `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,weather_code` +
    `&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,wind_speed_10m,soil_moisture_0_to_1cm,et0_fao_evapotranspiration` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,et0_fao_evapotranspiration,weather_code` +
    `&timezone=Asia%2FKolkata&forecast_days=7`;

  const res = await fetch(url, { next: { revalidate: 1800 } });
  if (!res.ok) {
    throw new Error(`Open-Meteo HTTP ${res.status}`);
  }
  const raw = await res.json();

  const current = raw.current || {};
  const hourlyRaw = raw.hourly || {};
  const dailyRaw = raw.daily || {};

  const next24Hourly = (hourlyRaw.time || []).slice(0, 24).map((time, i) => ({
    time,
    temperature_2m: hourlyRaw.temperature_2m?.[i] ?? null,
    relative_humidity_2m: hourlyRaw.relative_humidity_2m?.[i] ?? null,
    precipitation_probability: hourlyRaw.precipitation_probability?.[i] ?? null,
    precipitation: hourlyRaw.precipitation?.[i] ?? null,
    wind_speed_10m: hourlyRaw.wind_speed_10m?.[i] ?? null,
    soil_moisture_0_to_1cm: hourlyRaw.soil_moisture_0_to_1cm?.[i] ?? null,
    et0_fao_evapotranspiration:
      hourlyRaw.et0_fao_evapotranspiration?.[i] ?? null,
  }));

  const daily7 = (dailyRaw.time || []).map((date, i) => ({
    date,
    temp_max: dailyRaw.temperature_2m_max?.[i] ?? null,
    temp_min: dailyRaw.temperature_2m_min?.[i] ?? null,
    rain_prob: dailyRaw.precipitation_probability_max?.[i] ?? null,
    rain_sum_mm: dailyRaw.precipitation_sum?.[i] ?? null,
    et0_mm: dailyRaw.et0_fao_evapotranspiration?.[i] ?? null,
    weather_code: dailyRaw.weather_code?.[i] ?? null,
  }));

  return {
    source: "Open-Meteo",
    updated_at: new Date().toISOString(),
    latitude: raw.latitude ?? lat,
    longitude: raw.longitude ?? lng,
    current: {
      temperature_2m: current.temperature_2m ?? null,
      relative_humidity_2m: current.relative_humidity_2m ?? null,
      wind_speed_10m: current.wind_speed_10m ?? null,
      precipitation: current.precipitation ?? null,
      weather_code: current.weather_code ?? null,
    },
    hourly_next_24h: next24Hourly,
    daily_7_days: daily7,
  };
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "weather-advice", max: 20 });
  if (!limit.allowed) return limit.response;

  const { modelName } = getGeminiConfig();

  try {
    const body = await request.json();
    const lat = Number(body?.lat);
    const lng = Number(body?.lng);
    const crop = String(body?.crop || "").trim();
    const growthStage = String(body?.growthStage || "").trim();
    const language = String(body?.language || "mr").trim();

    if (!isValidCoords(lat, lng)) {
      return NextResponse.json(
        {
          error: "Valid GPS latitude and longitude are required.",
          code: "INVALID_COORDS",
          details: "Provide numeric lat and lng from GPS or village search.",
        },
        { status: 400 }
      );
    }

    if (!crop) {
      return NextResponse.json(
        {
          error: "Crop selection is required for weather advisory.",
          code: "BAD_REQUEST",
          details: "Provide crop name.",
        },
        { status: 400 }
      );
    }

    const realWeather = await fetchOpenMeteoWeather(lat, lng);
    const targetLang = getLanguageLabel(language);

    const systemInstruction = `You are an Indian Agricultural Meteorologist advising a farmer in ${targetLang}.
STRICT RULES:
1. Base EVERY statement STRICTLY on the real Open-Meteo weather JSON numbers provided below (temperature_2m, relative_humidity_2m, precipitation_probability, precipitation, wind_speed_10m, soil_moisture_0_to_1cm, et0_fao_evapotranspiration, daily_7_days).
2. NEVER invent any weather numbers not present in the input JSON.
3. Evaluate spraying safety based on actual wind speed (>15 km/h unsafe), rain probability (>=40% unsafe), precipitation (>0 unsafe), and heat (>35 C unsafe). Give exact safe hour window from hourly_next_24h if safe.
4. Evaluate irrigation using soil_moisture_0_to_1cm, et0_fao_evapotranspiration, and upcoming precipitation.
5. List concrete fungal/pest risks triggered by the observed humidity, leaf wetness/rain, and temperature range.
6. Write all string values naturally in ${targetLang}.`;

    const result = await generateGeminiJson({
      systemInstruction,
      contents: [
        `Crop: ${crop}\nGrowth Stage: ${growthStage || "Not specified"}\nReal Open-Meteo Weather JSON:\n${JSON.stringify(
          realWeather
        )}`,
      ],
      responseSchema: ADVICE_SCHEMA,
      temperature: 0.1,
    });

    return NextResponse.json({
      source: "Open-Meteo + Gemini Agronomist",
      model: result.model,
      updated_at: realWeather.updated_at,
      weather: realWeather,
      advice: result.data,
    });
  } catch (err) {
    console.error("[/api/weather-advice] Error:", err);
    if (err?.isNoApiKey) {
      return NextResponse.json(
        {
          error: "Gemini API key missing on server.",
          code: "NO_API_KEY",
          details: "Set GEMINI_API_KEY in .env.local or Vercel Environment Variables.",
        },
        { status: 503 }
      );
    }
    const classified = classifyGeminiError(err, modelName);
    return NextResponse.json(
      {
        error: classified.error,
        code: classified.code,
        details: classified.details,
      },
      { status: classified.httpStatus }
    );
  }
}
