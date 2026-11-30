import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { getLanguageLabel } from "@/lib/languages";
import { BANNED_PESTICIDES_INDIA } from "@/lib/pesticideSafety";
import {
  classifyGeminiError,
  generateGeminiText,
  getGeminiConfig,
} from "@/lib/gemini";

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "ask-ai", max: 20 });
  if (!limit.allowed) return limit.response;

  const { modelName, hasValidKey } = getGeminiConfig();
  if (!hasValidKey) {
    return NextResponse.json(
      {
        error: "Gemini API key missing on server.",
        code: "NO_API_KEY",
        details: "Set GEMINI_API_KEY in .env.local or Vercel Environment Variables.",
      },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const message = String(body?.message || "").trim();
    const history = Array.isArray(body?.history) ? body.history.slice(-8) : [];
    const context = body?.context || {};
    const language = String(body?.language || "mr").trim();

    if (!message) {
      return NextResponse.json(
        { error: "Question message is required.", code: "BAD_REQUEST" },
        { status: 400 }
      );
    }

    const targetLang = getLanguageLabel(language);
    const contextJson = JSON.stringify(
      {
        location: context.location || null,
        selected_crop: context.crop || null,
        latest_weather: context.weather || null,
        latest_scan: context.latestScan || null,
        latest_mandi: context.latestMandi || null,
      },
      null,
      2
    );

    const systemInstruction = `You are Kisan AI, an expert Indian Agricultural Agronomist assisting farmers cleanly in ${targetLang}.
STRICT RULES:
1. Answer naturally and concisely in ${targetLang} with practical bullet points suitable for farmers on mobile.
2. Use the injected real-time farm context below (location, weather, crop, latest disease scan, latest mandi rates) whenever relevant. If a context field is null, say it is not recorded yet rather than inventing values.
3. NEVER invent or guess off-label chemical pesticide dosages! Refuse to prescribe unverified chemical doses and state clearly to follow the official product label directions.
4. NEVER recommend banned Indian pesticides (${BANNED_PESTICIDES_INDIA.slice(0, 7).join(", ")}, etc.).
5. For severe plant disease spread, soil/water issues, or chemical spraying decisions, ALWAYS recommend consulting the nearest Krushi Seva Kendra or Krishi Vigyan Kendra (KVK).

FARMER LIVE CONTEXT:
${contextJson}`;

    const formattedHistory = history
      .map(
        (m) =>
          `${m.role === "assistant" ? "Agronomist" : "Farmer"}: ${String(
            m.content || ""
          ).slice(0, 800)}`
      )
      .join("\n");

    const promptText = formattedHistory
      ? `Previous conversation:\n${formattedHistory}\n\nFarmer: ${message}`
      : `Farmer: ${message}`;

    const result = await generateGeminiText({
      systemInstruction,
      contents: [promptText],
      temperature: 0.2,
    });

    return NextResponse.json({
      source: "Gemini Agronomist",
      model: result.model,
      updated_at: new Date().toISOString(),
      reply: result.text,
    });
  } catch (err) {
    console.error("[/api/ask-ai] Error:", err);
    const classified = classifyGeminiError(err, modelName);
    return NextResponse.json(
      { error: classified.error, code: classified.code, details: classified.details },
      { status: classified.httpStatus }
    );
  }
}
