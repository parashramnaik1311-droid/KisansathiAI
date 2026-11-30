"use client";

export interface QualityGradingResult {
  source: string;
  model?: string;
  updated_at: string;
  disclaimer: string;
  savedToSupabase?: boolean;
  grading: {
    is_produce: boolean;
    image_clear: boolean;
    crop: string;
    size_uniformity: string;
    color_uniformity: string;
    defects: string[];
    grade: "A" | "B" | "C";
    reason: string;
    confidence: "high" | "medium" | "low";
  };
  certificate: {
    certificate_code: string;
    crop: string;
    grade: "A" | "B" | "C";
    size_uniformity: string;
    color_uniformity: string;
    defects: string[];
    reason: string;
    confidence: "high" | "medium" | "low";
    disclaimer: string;
    village: string;
    created_at: string;
  } | null;
}

export async function fileToResizedBase64(
  file: File,
  maxDim = 1024
): Promise<{ imageBase64: string; mimeType: string; previewUrl: string }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read photo"));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Failed to load image"));
    el.src = dataUrl;
  });

  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const scale = maxDim / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.drawImage(img, 0, 0, width, height);
  const resized = canvas.toDataURL("image/jpeg", 0.82);

  return {
    imageBase64: resized,
    mimeType: "image/jpeg",
    previewUrl: resized,
  };
}

export async function gradeProduceWithGemini({
  images,
  crop,
  village,
  language,
  accessToken,
}: {
  images: Array<{ imageBase64: string; mimeType: string }>;
  crop: string;
  village: string;
  language: string;
  accessToken?: string;
}): Promise<QualityGradingResult> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new Error("Network offline. Connect to internet to run AI quality grading.");
  }

  const res = await fetch("/api/grade-produce", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify({ images, crop, village, language }),
  });

  const payload = await res.json();
  if (!res.ok) {
    throw new Error(payload?.error || `Grading failed (${res.status})`);
  }

  return payload;
}
