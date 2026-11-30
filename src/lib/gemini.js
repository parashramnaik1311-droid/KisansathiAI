import { GoogleGenerativeAI } from "@google/generative-ai";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

export function getGeminiConfig() {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const modelName = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const hasValidKey =
    Boolean(apiKey) &&
    apiKey !== "your_free_google_ai_studio_key" &&
    apiKey.length > 10;
  return { apiKey, modelName, hasValidKey };
}

export function classifyGeminiError(err, modelName) {
  const status = Number(err?.status || err?.statusCode || 502);
  const message = err instanceof Error ? err.message : String(err);
  const bodyText = err?.errorDetails ? JSON.stringify(err.errorDetails) : message;
  const lower = message.toLowerCase();

  const isBadModel =
    status === 404 ||
    lower.includes("not found") ||
    lower.includes("is not supported");
  const isRateLimit =
    status === 429 ||
    lower.includes("quota") ||
    lower.includes("rate limit");
  const isInvalidKey =
    (status === 400 || status === 401 || status === 403) &&
    (lower.includes("api key") || lower.includes("permission"));

  const code = isBadModel
    ? "BAD_MODEL"
    : isRateLimit
    ? "RATE_LIMIT"
    : isInvalidKey
    ? "NO_API_KEY"
    : "GEMINI_ERROR";

  const httpStatus = isBadModel
    ? 404
    : isRateLimit
    ? 429
    : isInvalidKey
    ? 401
    : status >= 400 && status < 600
    ? status
    : 502;

  return {
    error: `Gemini failed (${code}) on ${modelName}`,
    code,
    details: bodyText,
    httpStatus,
  };
}

function isRetryableStatus(err) {
  const s = Number(err?.status || err?.statusCode || 0);
  return s === 429 || s >= 500;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function generateGeminiJson({
  systemInstruction,
  contents,
  responseSchema,
  temperature = 0.1,
  retries = 1,
}) {
  const { apiKey, modelName, hasValidKey } = getGeminiConfig();
  if (!hasValidKey) {
    const err = new Error("GEMINI_API_KEY is missing or placeholder in environment.");
    err.status = 503;
    err.isNoApiKey = true;
    throw err;
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: modelName,
    ...(systemInstruction ? { systemInstruction } : {}),
    generationConfig: {
      responseMimeType: "application/json",
      ...(responseSchema ? { responseSchema } : {}),
      temperature,
    },
  });

  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await model.generateContent(contents);
      const text = response.response.text();
      return {
        model: modelName,
        data: JSON.parse(text),
      };
    } catch (err) {
      lastErr = err;
      if (attempt < retries && isRetryableStatus(err)) {
        await wait(2000);
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export async function generateGeminiText({
  systemInstruction,
  contents,
  temperature = 0.2,
  retries = 1,
}) {
  const { apiKey, modelName, hasValidKey } = getGeminiConfig();
  if (!hasValidKey) {
    const err = new Error("GEMINI_API_KEY is missing or placeholder in environment.");
    err.status = 503;
    err.isNoApiKey = true;
    throw err;
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: modelName,
    ...(systemInstruction ? { systemInstruction } : {}),
    generationConfig: { temperature },
  });

  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await model.generateContent(contents);
      return {
        model: modelName,
        text: response.response.text().trim(),
      };
    } catch (err) {
      lastErr = err;
      if (attempt < retries && isRetryableStatus(err)) {
        await wait(2000);
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}
