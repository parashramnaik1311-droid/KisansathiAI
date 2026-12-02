"use client";

import {
  CROP_DISEASE_DB,
  CROP_PROFILES,
  localizeDiseaseEntry,
} from "@/data/cropDiseaseDB";

let tfPromise = null;
export async function getTf() {
  if (!tfPromise) {
    tfPromise = import("@tensorflow/tfjs").then(async (tf) => {
      await tf.ready();
      return tf;
    });
  }
  return tfPromise;
}

/**
 * Extracts green/yellow/brown HSV pixel ratios & color uniformity via TensorFlow.js.
 * Used by /grade and ONLY for spot-percentage stats when truly offline.
 * Never outputs a guessed crop or disease name.
 * @param {any} tf
 * @param {HTMLImageElement} imageEl
 */
export function extractLeafMorphologyAndColor(tf, imageEl) {
  return tf.tidy(() => {
    const raw = tf.browser.fromPixels(imageEl);
    const [origH, origW] = raw.shape;
    const resized = tf.image.resizeBilinear(raw, [160, 160]).toFloat().div(255.0);

    const [r, g, b] = tf.split(resized, 3, 2);
    const rCh = r.squeeze([2]);
    const gCh = g.squeeze([2]);
    const bCh = b.squeeze([2]);

    const cMax = tf.maximum(tf.maximum(rCh, gCh), bCh);
    const cMin = tf.minimum(tf.minimum(rCh, gCh), bCh);
    const delta = cMax.sub(cMin);
    const safeDelta = delta.add(1e-6);

    const rMaxMask = tf.equal(cMax, rCh).toFloat();
    const gMaxMask = tf.equal(cMax, gCh).toFloat().mul(tf.sub(1, rMaxMask));
    const bMaxMask = tf.sub(1, tf.add(rMaxMask, gMaxMask));

    const hueR = gCh.sub(bCh).div(safeDelta).mod(6.0).mul(60.0);
    const hueG = bCh.sub(rCh).div(safeDelta).add(2.0).mul(60.0);
    const hueB = rCh.sub(gCh).div(safeDelta).add(4.0).mul(60.0);

    let hue = hueR.mul(rMaxMask).add(hueG.mul(gMaxMask)).add(hueB.mul(bMaxMask));
    hue = tf.where(tf.less(hue, 0), hue.add(360.0), hue);
    hue = tf.where(tf.less(delta, 1e-4), tf.zerosLike(hue), hue);

    const sat = tf.where(tf.greater(cMax, 1e-4), delta.div(cMax.add(1e-6)), tf.zerosLike(cMax));
    const val = cMax;

    const healthyMask = tf.logicalAnd(
      tf.logicalAnd(tf.greaterEqual(hue, 70), tf.lessEqual(hue, 165)),
      tf.logicalAnd(tf.greater(sat, 0.16), tf.greater(val, 0.14))
    );
    const yellowMask = tf.logicalAnd(
      tf.logicalAnd(tf.greaterEqual(hue, 36), tf.less(hue, 70)),
      tf.logicalAnd(tf.greater(sat, 0.2), tf.greater(val, 0.25))
    );
    const brownMask = tf.logicalOr(
      tf.logicalAnd(
        tf.logicalAnd(tf.greaterEqual(hue, 0), tf.lessEqual(hue, 38)),
        tf.logicalAnd(tf.less(val, 0.45), tf.greater(sat, 0.12))
      ),
      tf.logicalAnd(tf.less(val, 0.17), tf.greater(sat, 0.08))
    );
    const whiteMask = tf.logicalAnd(tf.less(sat, 0.19), tf.greater(val, 0.66));

    const { variance } = tf.moments(resized, [0, 1]);
    const meanStd = tf.sqrt(variance).mean();

    return {
      origWidth: origW,
      origHeight: origH,
      healthyGreenRatio: Number(healthyMask.toFloat().mean().dataSync()[0].toFixed(3)),
      yellowChlorosisRatio: Number(yellowMask.toFloat().mean().dataSync()[0].toFixed(3)),
      brownNecroticRatio: Number(brownMask.toFloat().mean().dataSync()[0].toFixed(3)),
      whitePowderyRatio: Number(whiteMask.toFloat().mean().dataSync()[0].toFixed(3)),
      avgBrightness: Number(val.mean().dataSync()[0].toFixed(3)),
      colorUniformity: Math.max(
        42,
        Math.min(99, Math.round(100 - meanStd.dataSync()[0] * 145))
      ),
    };
  });
}

function resizeCanvasToJpeg(imageEl, maxSide = 1024, quality = 0.8) {
  const canvas = document.createElement("canvas");
  const w = imageEl.naturalWidth || imageEl.width || 640;
  const h = imageEl.naturalHeight || imageEl.height || 640;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  canvas.width = Math.max(64, Math.round(w * scale));
  canvas.height = Math.max(64, Math.round(h * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.drawImage(imageEl, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

/**
 * Fuzzy-matches Gemini's detected disease_name against CROP_DISEASE_DB
 * for the locked/detected crop so Medicine Ordering gets verified INR prices.
 */
export function fuzzyMatchDiseaseInDB(cropName, diseaseName, language = "mr") {
  const cropKey = String(cropName || "").toLowerCase().trim();
  const target = String(diseaseName || "").toLowerCase().trim();

  const cropEntries = CROP_DISEASE_DB.filter((entry) => entry.cropId === cropKey);
  const pool = cropEntries.length > 0 ? cropEntries : CROP_DISEASE_DB;

  const stopWords = new Set([
    "the",
    "of",
    "and",
    "or",
    "in",
    "crop",
    "leaf",
    "disease",
    "virus",
  ]);
  const tokens = target
    .replace(/[^a-z0-9\u0900-\u0D7F\s]/gi, " ")
    .split(/\s+/)
    .filter((tok) => tok.length > 2 && !stopWords.has(tok));

  let bestEntry = null;
  let bestScore = 0;

  for (const entry of pool) {
    const haystack = [
      entry.id,
      entry.diseaseName.en,
      entry.diseaseName[language] || "",
      entry.visualPattern,
    ]
      .join(" ")
      .toLowerCase();

    let score = 0;
    for (const tok of tokens) {
      if (haystack.includes(tok)) score += 2;
    }
    if (entry.cropId === cropKey) score += 1;

    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  return bestScore >= 3 ? bestEntry : null;
}

function matchKnownCropProfile(rawName) {
  const key = String(rawName || "").toLowerCase().trim();
  if (!key) return null;
  if (CROP_PROFILES[key]) return key;

  const aliases = {
    "holy basil": "tulsi",
    basil: "tulsi",
    mogra: "jasmine",
    shevanti: "chrysanthemum",
    eggplant: "brinjal",
    bhindi: "okra",
    paddy: "rice",
    corn: "maize",
    peanut: "groundnut",
    chickpea: "gram",
    lemon: "citrus",
    orange: "citrus",
    mosambi: "citrus",
    lime: "citrus",
    cauliflower: "cabbage",
    pudina: "mint",
    guduchi: "giloy",
    sitaphal: "custardapple",
  };
  for (const [alias, targetId] of Object.entries(aliases)) {
    if (key.includes(alias)) return targetId;
  }

  for (const [id, profile] of Object.entries(CROP_PROFILES)) {
    const en = String(profile.names?.en || "").toLowerCase();
    if (key.includes(id) || (en && key.includes(en.split("/")[0].trim()))) {
      return id;
    }
  }
  return null;
}

function normalizeCropId(cropField, detectedCropField, selectedCrop) {
  if (selectedCrop && selectedCrop !== "auto") return selectedCrop;
  const matched =
    matchKnownCropProfile(detectedCropField) || matchKnownCropProfile(cropField);
  if (matched) return matched;
  const fallback = String(detectedCropField || cropField || "unknown")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  return fallback || "unknown";
}

function formatGeminiResult(geminiData, selectedCrop, language, thumbnailUrl) {
  const cropId = normalizeCropId(
    geminiData.crop,
    geminiData.detected_crop,
    selectedCrop
  );
  const cropProfile = CROP_PROFILES[cropId];
  const displayCropName = cropProfile
    ? cropProfile.names[language] || cropProfile.names.en
    : geminiData.crop || geminiData.detected_crop || "Unknown";

  const detectedMatchedId =
    matchKnownCropProfile(geminiData.detected_crop) ||
    matchKnownCropProfile(geminiData.crop);
  const detectedProfile = detectedMatchedId
    ? CROP_PROFILES[detectedMatchedId]
    : null;
  const detectedCropLabel = detectedProfile
    ? detectedProfile.names[language] || detectedProfile.names.en
    : geminiData.detected_crop || geminiData.crop || "Unknown";

  const matchedDbEntry = geminiData.is_plant_leaf
    ? fuzzyMatchDiseaseInDB(cropId, geminiData.disease_name, language)
    : null;
  const dbLocalized = matchedDbEntry
    ? localizeDiseaseEntry(matchedDbEntry, language)
    : null;

  const organicRemedies =
    Array.isArray(geminiData.organic_remedies) && geminiData.organic_remedies.length > 0
      ? geminiData.organic_remedies
      : dbLocalized
      ? [{ name: dbLocalized.organicMedicine, dosage_per_litre: dbLocalized.organicPerLiter }]
      : [];

  const chemicalRemedies =
    Array.isArray(geminiData.chemical_remedies) && geminiData.chemical_remedies.length > 0
      ? geminiData.chemical_remedies
      : dbLocalized
      ? [
          {
            technical_name: dbLocalized.chemicalMedicine,
            dosage_per_litre: dbLocalized.chemicalPerLiter,
            dosage_per_15L_pump: dbLocalized.chemicalPerPump,
            repeat_interval_days: dbLocalized.repeatDays,
          },
        ]
      : [];

  const firstOrg = organicRemedies[0];
  const firstChem = chemicalRemedies[0];

  const allRemedyTerms = [
    ...organicRemedies.map((r) => r?.name).filter(Boolean),
    ...chemicalRemedies.map((c) => c?.technical_name).filter(Boolean),
    dbLocalized?.organicMedicine,
    dbLocalized?.chemicalMedicine,
  ].filter(Boolean);

  const medicineReport = {
    cropName: displayCropName,
    diseaseName: geminiData.disease_name,
    isHealthy: Boolean(geminiData.is_healthy),
    scannedPart: geminiData.scanned_part || "leaf",
    organicMedicine: firstOrg?.name || dbLocalized?.organicMedicine || "Neem Oil 1500 PPM",
    organicPack: {
      composition: firstOrg?.dosage_per_litre || dbLocalized?.organicPerLiter || "5 ml / L",
      packSize: "1 L",
      price: dbLocalized?.organicPack?.price || 320,
    },
    chemicalMedicine:
      firstChem?.technical_name || dbLocalized?.chemicalMedicine || "Broad-Spectrum Fungicide",
    chemicalPack: {
      composition:
        firstChem?.dosage_per_15L_pump ||
        firstChem?.dosage_per_litre ||
        dbLocalized?.chemicalPerPump ||
        "Consult Agro Center",
      packSize: "500 g",
      price: dbLocalized?.chemicalPack?.price || 450,
    },
    allRemedyTerms: Array.from(new Set(allRemedyTerms)),
  };

  return {
    mode: "gemini_vision",
    errorType: null,
    errorReason: null,
    errorDetails: null,
    isPlantLeaf: Boolean(geminiData.is_plant_leaf),
    scannedPart: geminiData.scanned_part || (geminiData.crop_category === "fruit" ? "fruit" : "leaf"),
    imageQuality: geminiData.image_quality || "good",
    cropId,
    cropName: displayCropName,
    cropCategory: geminiData.crop_category || cropProfile?.category || "other",
    scientificName: geminiData.scientific_name || "",
    detectedCropId: detectedMatchedId || cropId,
    detectedCropName: detectedCropLabel,
    cropMismatch: Boolean(geminiData.crop_mismatch),
    cropConfidence: geminiData.crop_confidence || "medium",
    isHealthy: Boolean(geminiData.is_healthy),
    ripenessStatus: geminiData.ripeness_status || "not_applicable",
    ripenessStage: geminiData.ripeness_stage || "",
    isHarvestReady: Boolean(geminiData.is_harvest_ready),
    diseaseName: geminiData.disease_name,
    diseaseConfidence: geminiData.disease_confidence || "medium",
    severity: geminiData.severity || "Moderate",
    growthStage: geminiData.growth_stage || dbLocalized?.cropStage || "-",
    visibleSymptoms: Array.isArray(geminiData.visible_symptoms)
      ? geminiData.visible_symptoms
      : [],
    rootCauses: Array.isArray(geminiData.root_causes)
      ? geminiData.root_causes
      : dbLocalized?.causes || [],
    organicRemedies,
    chemicalRemedies,
    sprayingProtocol: Array.isArray(geminiData.spraying_protocol)
      ? geminiData.spraying_protocol
      : dbLocalized?.spraySteps || [],
    safetyNote: geminiData.safety_note || "Follow product label & consult local agronomist.",
    alternatives: Array.isArray(geminiData.alternatives) ? geminiData.alternatives : [],
    matchedDbId: matchedDbEntry?.id || null,
    medicineReport,
    thumbnailUrl,
  };
}

function mapApiError(status, payload) {
  const code = payload?.code || "";
  if (code === "NO_API_KEY" || status === 503) {
    return {
      errorType: "NO_API_KEY",
      errorReason: "API key missing",
      errorDetails: payload?.details || payload?.error || "GEMINI_API_KEY is not configured.",
    };
  }
  if (code === "BAD_MODEL" || status === 404) {
    return {
      errorType: "BAD_MODEL",
      errorReason: "Model error",
      errorDetails: payload?.details || payload?.error || "Configured Gemini model not found.",
    };
  }
  if (code === "RATE_LIMIT" || status === 429) {
    return {
      errorType: "RATE_LIMIT",
      errorReason: "Rate limit",
      errorDetails: payload?.details || payload?.error || "Too many requests. Please wait.",
    };
  }
  if (code === "IMAGE_TOO_LARGE" || status === 413) {
    return {
      errorType: "IMAGE_TOO_LARGE",
      errorReason: "Image too large",
      errorDetails: payload?.details || payload?.error || "Combined images exceed 4MB limit.",
    };
  }
  return {
    errorType: "GEMINI_ERROR",
    errorReason: "Model error",
    errorDetails: payload?.details || payload?.error || `Server error (${status})`,
  };
}

async function postAnalyzeLeafWithRetry(requestBody) {
  const callOnce = async () => {
    const res = await fetch("/api/analyze-leaf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
    });
    let payload = {};
    try {
      payload = await res.json();
    } catch {}
    return { res, payload };
  };

  let { res, payload } = await callOnce();

  // One automatic retry after 2s on 429 or 5xx (except NO_API_KEY which is deterministic)
  if ((res.status === 429 || res.status >= 500) && payload?.code !== "NO_API_KEY") {
    await new Promise((r) => setTimeout(r, 2000));
    const retry = await callOnce();
    res = retry.res;
    payload = retry.payload;
  }

  return { res, payload };
}

/**
 * Main client-side entry point:
 * Accepts 1 to 3 HTMLImageElements, resizes each to max 1024px JPEG (0.8),
 * calls /api/analyze-leaf with 1 automatic 2s retry on 429/5xx,
 * surfaces REAL error reasons (never fakes crop/disease names offline).
 * @param {HTMLImageElement | HTMLImageElement[]} imageInput
 * @param {string} [selectedCrop]
 * @param {string} [language]
 */
export async function scanLeaf(imageInput, selectedCrop = "auto", language = "mr") {
  const imageElements = (Array.isArray(imageInput) ? imageInput : [imageInput])
    .filter(Boolean)
    .slice(0, 3);

  const primaryImg = imageElements[0];
  if (!primaryImg) {
    return {
      mode: "error",
      errorType: "BAD_REQUEST",
      errorReason: "No image selected",
      errorDetails: "Please upload or capture at least one leaf photo.",
    };
  }

  const thumbnailUrl = resizeCanvasToJpeg(primaryImg, 120, 0.72);

  // Offline mode ONLY when navigator.onLine === false (no crop/disease guessing!)
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    const tf = await getTf();
    const stats = extractLeafMorphologyAndColor(tf, primaryImg);
    return {
      mode: "offline_only",
      errorType: "NETWORK_OFFLINE",
      errorReason: "Network offline",
      errorDetails:
        "Crop & disease cannot be identified offline. Select crop manually and connect to internet.",
      spotStats: {
        greenPct: Math.round(stats.healthyGreenRatio * 100),
        yellowPct: Math.round(stats.yellowChlorosisRatio * 100),
        brownPct: Math.round(stats.brownNecroticRatio * 100),
      },
      thumbnailUrl,
    };
  }

  const imagesPayload = imageElements.map((el) => ({
    imageBase64: resizeCanvasToJpeg(el, 1024, 0.8),
    mimeType: "image/jpeg",
  }));

  try {
    const { res, payload } = await postAnalyzeLeafWithRetry({
      images: imagesPayload,
      selectedCrop,
      language,
    });

    if (!res.ok || !payload?.data) {
      const mappedErr = mapApiError(res.status, payload);
      return {
        mode: "api_error",
        ...mappedErr,
        thumbnailUrl,
      };
    }

    return formatGeminiResult(payload.data, selectedCrop, language, thumbnailUrl);
  } catch (err) {
    return {
      mode: "api_error",
      errorType: "NETWORK_ERROR",
      errorReason: "Network offline",
      errorDetails: err instanceof Error ? err.message : "Failed to reach /api/analyze-leaf",
      thumbnailUrl,
    };
  }
}
