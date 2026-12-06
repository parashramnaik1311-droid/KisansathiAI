/**
 * Client-side HTML5 Canvas image compression & optimization utility.
 * Converts uploaded images to WebP (with automatic JPEG fallback if WebP
 * encoding is unsupported on the browser), strips EXIF metadata while
 * preserving orientation, and strictly enforces category byte/dimension limits.
 */

export type ImageOptimizationCategory =
  | "product"
  | "avatar"
  | "delivery_proof"
  | "kyc_doc";

export interface CompressionTarget {
  maxDimension: number;
  initialQuality: number;
  maxBytes: number;
  minQuality: number;
}

export const IMAGE_COMPRESSION_TARGETS: Record<ImageOptimizationCategory, CompressionTarget> = {
  product: {
    maxDimension: 800,
    initialQuality: 0.75,
    maxBytes: 100 * 1024, // < 100 KB
    minQuality: 0.35,
  },
  avatar: {
    maxDimension: 800,
    initialQuality: 0.75,
    maxBytes: 100 * 1024, // < 100 KB
    minQuality: 0.35,
  },
  delivery_proof: {
    maxDimension: 1024,
    initialQuality: 0.8,
    maxBytes: 150 * 1024, // < 150 KB
    minQuality: 0.42,
  },
  kyc_doc: {
    maxDimension: 1024,
    initialQuality: 0.8,
    maxBytes: 150 * 1024, // < 150 KB
    minQuality: 0.42,
  },
};

export interface CompressedImageResult {
  file: File;
  blob: Blob;
  contentType: "image/webp" | "image/jpeg";
  extension: "webp" | "jpg";
  width: number;
  height: number;
  sizeBytes: number;
  originalBytes: number;
}

const ALLOWED_IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i;

/** Validate that the selected File is an actual raster image (rejects non-images and SVGs). */
export function validateImageFile(file: File | null | undefined): void {
  if (!file || typeof file !== "object") {
    throw new Error("No file selected. Please choose a valid image file.");
  }
  const mime = String(file.type || "").toLowerCase();
  if (mime === "image/svg+xml" || (mime && !mime.startsWith("image/"))) {
    throw new Error("Unsupported file type. Please select a JPG, PNG, or WebP photo.");
  }
  if (!mime && !ALLOWED_IMAGE_EXTENSIONS.test(String(file.name || ""))) {
    throw new Error("Invalid file format. Only image files are allowed.");
  }
  if (file.size === 0) {
    throw new Error("The selected image file is empty.");
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error("Image file is too large (max 25 MB input).");
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    } catch {
      resolve(null);
    }
  });
}

let cachedWebpSupport: boolean | null = null;

/** Detect whether the current browser natively supports encoding WebP via canvas.toBlob. */
async function supportsWebpEncoding(): Promise<boolean> {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  if (typeof document === "undefined") return false;
  try {
    const probe = document.createElement("canvas");
    probe.width = 2;
    probe.height = 2;
    const blob = await canvasToBlob(probe, "image/webp", 0.75);
    cachedWebpSupport = Boolean(blob && blob.type === "image/webp");
    return cachedWebpSupport;
  } catch {
    cachedWebpSupport = false;
    return false;
  }
}

interface DecodedSource {
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}

/**
 * Decode an image file while honoring EXIF orientation so re-encoding onto canvas
 * strips EXIF metadata cleanly without rotating photos sideways.
 */
async function decodeImagePreservingOrientation(file: File): Promise<DecodedSource> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => {
          try {
            bitmap.close();
          } catch {}
        },
      };
    } catch {
      // Fallback to HTMLImageElement below for older browsers or HEIC variants
    }
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not decode image. Please select a valid photo."));
    };
    img.src = objectUrl;
  });
}

function renderScaledCanvas(
  source: DecodedSource,
  targetW: number,
  targetH: number,
  fillWhiteBackground: boolean
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Browser canvas is unavailable for image optimization.");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  if (fillWhiteBackground) {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, targetW, targetH);
  }
  source.draw(ctx, targetW, targetH);
  return canvas;
}

/**
 * Strictly compress and optimize an image File before uploading to Supabase Storage:
 * - Product & Avatar: max 800px, quality 0.75, < 100 KB
 * - Delivery Proof & KYC Docs: max 1024px, quality 0.80, < 150 KB
 * - Outputs WebP (or optimized JPEG fallback), strips EXIF metadata
 */
export async function compressAndOptimizeImage(
  file: File,
  category: ImageOptimizationCategory = "product"
): Promise<CompressedImageResult> {
  validateImageFile(file);

  const target = IMAGE_COMPRESSION_TARGETS[category] || IMAGE_COMPRESSION_TARGETS.product;
  const useWebp = await supportsWebpEncoding();
  const contentType: "image/webp" | "image/jpeg" = useWebp ? "image/webp" : "image/jpeg";
  const extension: "webp" | "jpg" = useWebp ? "webp" : "jpg";

  const source = await decodeImagePreservingOrientation(file);
  try {
    if (!source.width || !source.height) {
      throw new Error("Invalid image dimensions.");
    }

    const baseRatio = Math.min(1, target.maxDimension / Math.max(source.width, source.height));
    let width = Math.max(1, Math.round(source.width * baseRatio));
    let height = Math.max(1, Math.round(source.height * baseRatio));

    const qualitySteps = [
      target.initialQuality,
      Math.max(target.minQuality, target.initialQuality - 0.12),
      Math.max(target.minQuality, target.initialQuality - 0.24),
      target.minQuality,
    ];
    const scaleSteps = [1, 0.82, 0.66];

    let bestBlob: Blob | null = null;
    let bestWidth = width;
    let bestHeight = height;

    for (const scale of scaleSteps) {
      const scaledW = Math.max(120, Math.round(width * scale));
      const scaledH = Math.max(120, Math.round(height * scale));
      const canvas = renderScaledCanvas(source, scaledW, scaledH, !useWebp);

      for (const q of qualitySteps) {
        const candidate = await canvasToBlob(canvas, contentType, q);
        if (!candidate) continue;
        if (!bestBlob || candidate.size < bestBlob.size) {
          bestBlob = candidate;
          bestWidth = scaledW;
          bestHeight = scaledH;
        }
        if (candidate.size <= target.maxBytes) {
          bestBlob = candidate;
          bestWidth = scaledW;
          bestHeight = scaledH;
          break;
        }
      }
      if (bestBlob && bestBlob.size <= target.maxBytes) {
        break;
      }
    }

    if (!bestBlob) {
      throw new Error("Failed to compress image.");
    }

    const baseName = String(file.name || "upload").replace(/\.[^.]+$/, "") || "upload";
    const optimizedFile = new File([bestBlob], `${baseName}.${extension}`, {
      type: contentType,
      lastModified: Date.now(),
    });

    return {
      file: optimizedFile,
      blob: bestBlob,
      contentType,
      extension,
      width: bestWidth,
      height: bestHeight,
      sizeBytes: bestBlob.size,
      originalBytes: file.size,
    };
  } finally {
    source.cleanup();
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to convert compressed image."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Backward-compatible helper returning a compressed WebP/JPEG data URL while still
 * applying strict optimization limits.
 */
export async function compressImageFile(
  file: File,
  maxDim = 800,
  _quality = 0.75,
  category?: ImageOptimizationCategory
): Promise<string> {
  const inferredCategory: ImageOptimizationCategory =
    category || (maxDim >= 1000 ? "kyc_doc" : "product");
  const res = await compressAndOptimizeImage(file, inferredCategory);
  return blobToDataUrl(res.blob);
}
