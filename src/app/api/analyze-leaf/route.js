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
    scanned_part: {
      type: SchemaType.STRING,
      enum: ["leaf", "fruit", "vegetable", "flower", "stem", "seedling", "other", "not_plant"],
    },
    image_quality: {
      type: SchemaType.STRING,
      enum: ["good", "blurry", "dark", "too_far"],
    },
    crop: {
      type: SchemaType.STRING,
      description:
        "Exact common crop or plant name (e.g., Rose, Marigold, Jasmine, Banana, Mango, Pomegranate, Tulsi, Aloe Vera, Ashwagandha, Chilli, Tomato, Sugarcane, Wheat, Rice, or any A-Z plant species). Do not default to Other unless truly unidentifiable.",
    },
    crop_category: {
      type: SchemaType.STRING,
      enum: [
        "floriculture",
        "fruit",
        "medicinal",
        "vegetable",
        "spice",
        "field_crop",
        "other",
        "unknown",
      ],
    },
    scientific_name: {
      type: SchemaType.STRING,
      description: "Botanical / Latin species name if identifiable (e.g., Rosa indica, Ocimum tenuiflorum)",
    },
    detected_crop: { type: SchemaType.STRING },
    crop_mismatch: { type: SchemaType.BOOLEAN },
    crop_confidence: {
      type: SchemaType.STRING,
      enum: ["high", "medium", "low"],
    },
    is_healthy: { type: SchemaType.BOOLEAN },
    ripeness_status: {
      type: SchemaType.STRING,
      enum: ["unripe", "ripening", "well_ripened", "overripe", "not_applicable"],
    },
    ripeness_stage: { type: SchemaType.STRING },
    is_harvest_ready: { type: SchemaType.BOOLEAN },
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
    "scanned_part",
    "image_quality",
    "crop",
    "crop_category",
    "scientific_name",
    "detected_crop",
    "crop_mismatch",
    "crop_confidence",
    "is_healthy",
    "ripeness_status",
    "ripeness_stage",
    "is_harvest_ready",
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
        ? `Farmer pre-selected "${selectedCrop}". Treat "${selectedCrop}" as the target crop ("crop": "${selectedCrop}"). Verify whether the leaf/plant morphology actually matches "${selectedCrop}"; if the photo clearly shows a DIFFERENT plant species, set "crop_mismatch": true and set "detected_crop" to the real species you observe (otherwise set "crop_mismatch": false and "detected_crop": "${selectedCrop}").`
        : `selectedCrop="auto". Identify ANY plant/crop from A to Z strictly by visual botanical morphology: leaf shape, margin (serrated/entire/lobed), venation (parallel/reticulate), simple vs compound leaflets, succulent gel/thorns/petiole, or flowers/fruits visible. Cover ALL Floriculture (Rose, Marigold, Jasmine/Mogra, Chrysanthemum/Shevanti, Gerbera, Tuberose, Hibiscus, Gladiolus, Carnation, Lotus), Fruits (Banana, Pomegranate, Grapes, Mango, Papaya, Guava, Citrus/Lemon/Orange, Custard Apple, Watermelon, Strawberry, Dragon Fruit, Apple, Sapota, Fig), Medicinal & Aromatic plants (Tulsi/Holy Basil, Aloe Vera, Ashwagandha, Turmeric, Ginger, Curry Leaf, Mint/Pudina, Lemongrass, Shatavari, Giloy, Neem, Brahmi, Stevia, Moringa), Vegetables (Tomato, Chilli, Onion, Brinjal, Okra, Potato, Cabbage, Cauliflower, Spinach, Gourds), and Field/Spice crops (Sugarcane, Soybean, Cotton, Wheat, Rice, Maize, Groundnut, Gram). Set "crop" cleanly, "detected_crop" in English (e.g. "Rose", "Tulsi", "Banana"), "scientific_name" in Latin, "crop_category" accurately, and "crop_mismatch": false. Only say "Unknown" with "crop_confidence": "low" if genuinely impossible to identify.`;

    const systemInstruction = `You are a senior Indian Plant Pathologist, Horticulturist, and Botanist inspecting ${inlineParts.length} photo(s) of a plant leaf, fruit, vegetable, stem, flower, or crop produce.
Rules for High Accuracy:
1. Identify "scanned_part" FIRST: "leaf", "fruit" (e.g. Banana, Mango, Pomegranate, Grapes, Apple, Papaya, Guava, Citrus, Strawberry, Dragon Fruit), "vegetable" (e.g. Tomato, Onion, Brinjal, Chilli, Okra, Potato, Gourds), "flower", "stem", "seedling", "other", or "not_plant". Set "is_plant_leaf": true for ANY real plant, leaf, fruit, vegetable, or flower. ONLY if the photo(s) are clearly NOT any plant/leaf/flower/fruit/produce (e.g. person, wall, shoe, document, vehicle, tool), set "is_plant_leaf": false, "scanned_part": "not_plant", "crop": "Unknown", "crop_category": "unknown", "scientific_name": "", "detected_crop": "Not a plant", "crop_mismatch": false, "crop_confidence": "low", "is_healthy": false, "ripeness_status": "not_applicable", "ripeness_stage": "", "is_harvest_ready": false, "disease_name": "Not a plant or produce", "disease_confidence": "low".
2. Evaluate "image_quality": "good", "blurry", "dark", or "too_far". Lower confidence if blurry/dark/too_far.
3. ${cropInstruction}
4. If "scanned_part" is "fruit" or "vegetable" (or "crop_category" is "fruit" and fruit/produce is visible), assess ripeness carefully:
   - Set "ripeness_status" to:
     - "well_ripened" when fully ripe/mature with optimal market color (e.g., bright golden yellow Banana with clean/light sugar freckles, mature ripe Mango, deep red Tomato, ripe Pomegranate) and set "is_harvest_ready": true.
     - "ripening" when turning color / half-ripe; "is_harvest_ready": false (or true if harvestable mature green banana).
     - "unripe" when green/raw/immature; "is_harvest_ready": false.
     - "overripe" when excessively darkened, bruised, soft, or past prime; "is_harvest_ready": true.
   - If "scanned_part" is a leaf/stem/non-produce, set "ripeness_status": "not_applicable", "ripeness_stage": "", "is_harvest_ready": false.
   - Write "ripeness_stage" concisely in ${targetLanguage}.
5. Inspect disease/pest symptoms carefully on BOTH leaves and fruits/produce: differentiate fungal/bacterial/viral lesions (concentric Alternaria target spots, Anthracnose fruit spots, Banana Cigar End Rot / Freckle / Crown Rot, bacterial blight, powdery mildew, downy mildew, rust pustules, citrus canker, thrips/mite/fruit borer damage, Sigatoka streaks, Rose black spot) from abiotic disorders (chlorosis, sunscald, mechanical bruising) or natural healthy sugar speckles on well-ripened banana! Do NOT confuse healthy golden banana sugar freckles with severe disease.
6. If healthy with no significant lesions/pests (e.g. a healthy ripe banana or healthy green leaf), set "is_healthy": true, "severity": "Low", and name the healthy status cleanly in ${targetLanguage} (e.g., healthy well-ripened produce or healthy crop).
7. For edible/medicinal herbs or ripe harvest-ready fruits near harvest, prioritize safe biological/post-harvest or organic remedies (Neem Oil 1500 PPM, Trichoderma, Pseudomonas) alongside approved safe technical names where needed for disease control.
8. Always list up to 3 candidate differential diagnoses/observations with concise reasons in "alternatives".
9. Write descriptive text fields (disease_name, ripeness_stage, growth_stage, visible_symptoms, root_causes, organic_remedies.name, spraying_protocol, safety_note, alternatives.reason) naturally in ${targetLanguage}. Keep technical chemical names readable.
10. NEVER recommend banned pesticides in India (monocrotophos, endosulfan, carbofuran, phorate, methyl parathion, dichlorvos, triazophos).
11. Always include PPE instructions, Pre-Harvest Interval (PHI), and "Follow product label & consult local agronomist" in "safety_note".`;

    const result = await generateGeminiJson({
      systemInstruction,
      contents: [
        `Inspect ${inlineParts.length} uploaded plant/leaf/fruit/produce image(s) carefully and return structured JSON in ${targetLanguage}.`,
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
