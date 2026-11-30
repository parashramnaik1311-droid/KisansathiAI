import { NextResponse } from "next/server";
import {
  classifyGeminiError,
  generateGeminiText,
  getGeminiConfig,
} from "@/lib/gemini";

export const dynamic = "force-dynamic";

export async function GET() {
  const { modelName, hasValidKey } = getGeminiConfig();

  if (!hasValidKey) {
    console.error("[/api/analyze-leaf/health] NO_API_KEY: GEMINI_API_KEY is missing.");
    return NextResponse.json(
      {
        ok: false,
        code: "NO_API_KEY",
        model: modelName,
        error: "GEMINI_API_KEY is missing or placeholder in environment.",
      },
      { status: 503 }
    );
  }

  try {
    const result = await generateGeminiText({
      contents: ['Reply with the single word "OK".'],
      temperature: 0,
      retries: 0,
    });

    return NextResponse.json({
      ok: true,
      model: result.model,
      reply: result.text || "OK",
    });
  } catch (err) {
    const classified = classifyGeminiError(err, modelName);
    console.error("[/api/analyze-leaf/health] Error:", classified);

    return NextResponse.json(
      {
        ok: false,
        code: classified.code,
        model: modelName,
        status: classified.httpStatus,
        error: classified.details,
      },
      { status: classified.httpStatus }
    );
  }
}
