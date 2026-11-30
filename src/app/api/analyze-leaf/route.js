import { NextResponse } from "next/server";
import { SchemaType } from "@google/generative-ai";
import { checkRateLimit } from "@/lib/rateLimit";
import { getLanguageLabel } from "@/lib/languages";
import {
  ensureSafetyDisclaimer,
  isBannedPesticide,
} from "@/lib/pesticideSafety";
import {
  classifyGeminiError,
  generateGeminiJson,
  getGeminiConfig,
} from "@/lib/gemini";

const MAX_TOTAL_IMAGE_BYTES = 4 * 1024 * 1024;

const RESPONSE_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    is_plant_leaf: { type: SchemaType.BOOLEAN },
    image_quality: {
      type: SchemaType.STRING,
      enum: ["good", "blurry", "dark", "too_far"],
    },
    crop: {
      type: SchemaType.STRING,
      enum: [
        "Chilli",
        "Tomato",
        "Pomegranate",
        "Onion",
        "Sugarcane",
        "Soybean",
        "Cotton",
        "Grapes",
        "Mango",
        "Turmeric",
        "Other",
        "Unknown",
      ],
    },
    detected_crop: { type: SchemaType.STRING },
    crop_mismatch: { type: SchemaType.BOOLEAN },
    crop_confidence: {
      type: SchemaType.STRING,
      enum: ["high", "medium", "low"],
    },
    is_healthy: { type: SchemaType.BOOLEAN },
    disease_name: { type: SchemaType.STRING },
    disease_confidence: {
      type: SchemaType.STRING,
      enum: ["high", "medium", "low"],
    },
    severity: {
      type: SchemaType.STRING,
      enum: ["Low", "Moderate", "Severe"],
    },
    growth_stage: { type: SchemaType.STRING },
    visible_symptoms: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
    root_causes: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
    organic_remedies: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          name: { type: SchemaType.STRING },
          dosage_per_litre: { type: SchemaType.STRING },
        },
        required: ["name", "dosage_per_litre"],
      },
    },
    chemical_remedies: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          technical_name: { type: SchemaType.STRING },
          dosage_per_litre: { type: SchemaType.STRING },
          dosage_per_15L_pump: { type: SchemaType.STRING },
          repeat_interval_days: { type: SchemaType.INTEGER },
        },
        required: [
          "technical_name",
          "dosage_per_litre",
          "dosage_per_15L_pump",
          "repeat_interval_days",
        ],
      },
    },
    spraying_protocol: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
    safety_note: { type: SchemaType.STRING },
    alternatives: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          disease_name: { type: SchemaType.STRING },
          reason: { type: SchemaType.STRING },
        },
        required: ["disease_name", "reason"],
      },
    },
  },
  required: [
    "is_plant_leaf",
    "image_quality",
    "crop",
    "detected_crop",
    "crop_mismatch",
    "crop_confidence",
    "is_healthy",
    "disease_name",
    "disease_confidence",
    "severity",
    "growth_stage",
    "visible_symptoms",
    "root_causes",
    "organic_remedies",
    "chemical_remedies",
    "spraying_protocol",
    "safety_note",
    "alternatives",
  ],
};

function sanitizeDiagnosisOutput(parsed) {
  const safeChemicals = Array.isArray(parsed.chemical_remedies)
    ? parsed.chemical_remedies.filter(
        (item) => !isBannedPesticide(item?.technical_name)
      )
    : [];

  return {
    ...parsed,
    chemical_remedies: safeChemicals,
    safety_note: ensureSafetyDisclaimer(parsed.safety_note),
  };
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "analyze-leaf", max: 10 });
  if (limit.response) return limit.response;

  const { modelName, hasValidKey } = getGeminiConfig();
  if (!hasValidKey) {
    return NextResponse.json(
      {
        error: "Gemini API key is not configured on the server.",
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
        {
          error: "Image payload too large (max 4MB total).",
          code: "IMAGE_TOO_LARGE",
          details: "Reduce image resolution or number of photos.",
        },
        { status: 413 }
      );
    }

    const body = JSON.parse(rawBody || "{}");
    const {
      imageBase64,
      mimeType = "image/jpeg",
      images,
      selectedCrop = "auto",
      language = "mr",
    } = body;

    const rawImages =
      Array.isArray(images) && images.length > 0
        ? images.slice(0, 3)
        : imageBase64
        ? [{ imageBase64, mimeType }]
        : [];

    if (rawImages.length === 0) {
      return NextResponse.json(
        {
          error: "No leaf image provided.",
          code: "BAD_REQUEST",
          details: "Provide imageBase64 or images[] array.",
        },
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
        {
          error: "Combined image size exceeds 4MB limit.",
          code: "IMAGE_TOO_LARGE",
          details: `${(totalDecodedBytes / (1024 * 1024)).toFixed(2)} MB > 4 MB`,
        },
        { status: 413 }
      );
    }

    const targetLanguage = getLanguageLabel(language);
    const cropInstruction =
      selectedCrop && selectedCrop !== "auto"
        ? `Farmer says this is "${selectedCrop}". Treat "${selectedCrop}" as the locked target crop ("crop": "${selectedCrop}"). Only confirm or deny with reason; if the image clearly shows a DIFFERENT plant/crop species, set "crop_mismatch": true and set "detected_crop" to the actual crop you see (otherwise set "crop_mismatch": false and "detected_crop": "${selectedCrop}").`
        : `selectedCrop="auto". Identify the exact crop strictly from leaf morphology (shape, venation, margin, petiole). Set "detected_crop" to the crop name and "crop_mismatch": false. If unsure, set "crop": "Unknown", "detected_crop": "Unknown", and "crop_confidence": "low". NEVER guess.`;

    const systemInstruction = `You are a senior Indian Plant Pathologist and Agronomist inspecting ${inlineParts.length} photo(s) of the same plant.
Rules:
1. If the photo(s) are NOT a plant leaf or crop foliage (e.g. shoe, person, wall, document, vehicle, tool), set "is_plant_leaf": false, "crop": "Unknown", "detected_crop": "Not a leaf", "crop_mismatch": false, "crop_confidence": "low", "is_healthy": false, "disease_name": "Not a plant leaf", "disease_confidence": "low".
2. Evaluate "image_quality": "good", "blurry", "dark", or "too_far". Lower confidence if blurry/dark/too_far.
3. ${cropInstruction}
4. Always list the top-3 candidate differential diagnoses with concise clinical reasons in "alternatives".
5. Write all descriptive text fields naturally in ${targetLanguage}. Keep technical chemical names readable.
6. NEVER recommend banned pesticides in India (monocrotophos, endosulfan, carbofuran, phorate, methyl parathion, dichlorvos, triazophos).
7. Always include PPE instructions, Pre-Harvest Interval (PHI), and "Follow product label & consult local agronomist" in "safety_note".`;

    const result = await generateGeminiJson({
      systemInstruction,
      contents: [
        `Inspect ${inlineParts.length} uploaded leaf image(s) carefully and return structured JSON in ${targetLanguage}.`,
        ...inlineParts,
      ],
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.1,
    });

    return NextResponse.json({
      mode: "gemini_vision",
      model: result.model,
      source: "Gemini Vision",
      updated_at: new Date().toISOString(),
      data: sanitizeDiagnosisOutput(result.data),
    });
  } catch (err) {
    console.error("[/api/analyze-leaf] Gemini API Error:", err);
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
