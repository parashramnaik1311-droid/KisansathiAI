import { NextResponse } from "next/server";
import { SchemaType } from "@google/generative-ai";
import { checkRateLimit } from "@/lib/rateLimit";
import { getLanguageLabel } from "@/lib/languages";
import {
  classifyGeminiError,
  generateGeminiJson,
  getGeminiConfig,
} from "@/lib/gemini";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
} from "@/lib/supabase";

const MAX_TOTAL_IMAGE_BYTES = 4 * 1024 * 1024;
const GRADE_DISCLAIMER =
  "AI-assisted estimate, not an official Agmark certificate";

const GRADE_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    is_produce: { type: SchemaType.BOOLEAN },
    image_clear: { type: SchemaType.BOOLEAN },
    crop: { type: SchemaType.STRING },
    size_uniformity: { type: SchemaType.STRING },
    color_uniformity: { type: SchemaType.STRING },
    defects: {
      type: SchemaType.ARRAY,
      items: { type: SchemaType.STRING },
    },
    grade: {
      type: SchemaType.STRING,
      enum: ["A", "B", "C"],
    },
    reason: { type: SchemaType.STRING },
    confidence: {
      type: SchemaType.STRING,
      enum: ["high", "medium", "low"],
    },
  },
  required: [
    "is_produce",
    "image_clear",
    "crop",
    "size_uniformity",
    "color_uniformity",
    "defects",
    "grade",
    "reason",
    "confidence",
  ],
};

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "grade-produce", max: 10 });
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
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_TOTAL_IMAGE_BYTES + 524288) {
      return NextResponse.json(
        { error: "Image payload too large (max 4MB total).", code: "IMAGE_TOO_LARGE" },
        { status: 413 }
      );
    }

    const body = JSON.parse(rawBody || "{}");
    const cropHint = String(body?.crop || "auto").trim();
    const village = String(body?.village || "").trim();
    const language = String(body?.language || "mr").trim();

    const rawImages =
      Array.isArray(body?.images) && body.images.length > 0
        ? body.images.slice(0, 3)
        : body?.imageBase64
        ? [{ imageBase64: body.imageBase64, mimeType: body.mimeType || "image/jpeg" }]
        : [];

    if (rawImages.length === 0) {
      return NextResponse.json(
        { error: "Upload 1 to 3 photos of the produce lot.", code: "BAD_REQUEST" },
        { status: 400 }
      );
    }

    let totalDecodedBytes = 0;
    const inlineParts = rawImages.map((img) => {
      const b64 = String(img.imageBase64 || "");
      const clean = b64.includes(",") ? b64.split(",")[1] : b64;
      totalDecodedBytes += Buffer.byteLength(clean, "base64");
      return {
        inlineData: {
          data: clean,
          mimeType: img.mimeType || "image/jpeg",
        },
      };
    });

    if (totalDecodedBytes > MAX_TOTAL_IMAGE_BYTES) {
      return NextResponse.json(
        { error: "Combined image size exceeds 4MB limit.", code: "IMAGE_TOO_LARGE" },
        { status: 413 }
      );
    }

    const targetLang = getLanguageLabel(language);
    const systemInstruction = `You are a strict Agricultural Produce Quality Grader inspecting ${inlineParts.length} photo(s) of harvested produce in ${targetLang}.
RULES:
1. Check first if the photo genuinely shows agricultural produce (fruits, vegetables, bulbs, grains, spices). If NOT produce (person, wall, vehicle, random object), set "is_produce": false, "image_clear": true, "grade": "C", "confidence": "low", and explain in "reason".
2. If the image is too blurry, dark, or distant to inspect defects and uniformity reliably, set "image_clear": false, "confidence": "low", and ask the farmer to retake a clear well-lit photo in "reason".
3. Do NOT invent numeric percentage scores. Describe size_uniformity and color_uniformity qualitatively (e.g. "Uniform medium-large size", "Bright uniform deep red").
4. Grade honestly:
   - "A": uniform size & color, clean skin, negligible surface defects.
   - "B": minor size variation or mild surface blemishes/scars, marketable standard grade.
   - "C": severe bruising, rot, pest holes, splitting, or high non-uniformity.
5. Write all text fields in ${targetLang}.`;

    const result = await generateGeminiJson({
      systemInstruction,
      contents: [
        `Inspect these ${inlineParts.length} produce lot image(s). Crop selected/hint: ${cropHint}. Return JSON in ${targetLang}.`,
        ...inlineParts,
      ],
      responseSchema: GRADE_SCHEMA,
      temperature: 0.1,
    });

    const gradeData = result.data;
    const nowIso = new Date().toISOString();

    if (!gradeData.is_produce || !gradeData.image_clear) {
      return NextResponse.json({
        source: "Gemini Vision",
        model: result.model,
        updated_at: nowIso,
        certificate: null,
        grading: gradeData,
        disclaimer: GRADE_DISCLAIMER,
      });
    }

    const certificateCode = `KISAN-GR-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    let savedToDb = false;

    const supabase = getSupabaseAdminClient();
    const { user } = await getAuthUserFromRequest(request);
    if (supabase) {
      try {
        const { error } = await supabase.from("grade_certificates").insert({
          certificate_code: certificateCode,
          farmer_user_id: user?.id || null,
          crop: gradeData.crop || cropHint,
          grade: gradeData.grade,
          size_uniformity: gradeData.size_uniformity,
          color_uniformity: gradeData.color_uniformity,
          defects: gradeData.defects || [],
          reason: gradeData.reason,
          confidence: gradeData.confidence,
          disclaimer: GRADE_DISCLAIMER,
          village,
        });
        if (!error) savedToDb = true;
      } catch {}
    }

    return NextResponse.json({
      source: "Gemini Vision",
      model: result.model,
      updated_at: nowIso,
      savedToSupabase: savedToDb,
      disclaimer: GRADE_DISCLAIMER,
      grading: gradeData,
      certificate: {
        certificate_code: certificateCode,
        crop: gradeData.crop || cropHint,
        grade: gradeData.grade,
        size_uniformity: gradeData.size_uniformity,
        color_uniformity: gradeData.color_uniformity,
        defects: gradeData.defects || [],
        reason: gradeData.reason,
        confidence: gradeData.confidence,
        disclaimer: GRADE_DISCLAIMER,
        village,
        created_at: nowIso,
      },
    });
  } catch (err) {
    console.error("[/api/grade-produce] Error:", err);
    const classified = classifyGeminiError(err, modelName);
    return NextResponse.json(
      { error: classified.error, code: classified.code, details: classified.details },
      { status: classified.httpStatus }
    );
  }
}
