import {
  compressAndOptimizeImage,
  type ImageOptimizationCategory,
} from "./compressImage";
import { getSupabaseBrowserClient } from "./supabase";

export type UploadStage = "validating" | "compressing" | "uploading" | "cleaning" | "done";

export interface UploadProgressEvent {
  stage: UploadStage;
  progress: number;
  message: string;
}

export interface UploadOptimizedImageParams {
  file: File;
  bucketName?: string;
  folderPath: string;
  category: ImageOptimizationCategory;
  oldImageUrl?: string | null;
  accessToken?: string | null;
  timeoutMs?: number;
  onProgress?: (event: UploadProgressEvent) => void;
}

export interface UploadOptimizedImageResult {
  publicUrl: string;
  filePath: string;
  bucketName: string;
  contentType: "image/webp" | "image/jpeg";
  sizeBytes: number;
  originalBytes: number;
  width: number;
  height: number;
}

export const DEFAULT_MEDIA_BUCKET = "kisan-photos";

/** Extract the relative object path inside a Supabase Storage bucket from a public URL. */
export function extractStoragePathFromPublicUrl(
  publicUrl: string | null | undefined,
  bucketName: string = DEFAULT_MEDIA_BUCKET
): string | null {
  if (!publicUrl || typeof publicUrl !== "string") return null;
  const trimmed = publicUrl.trim();
  if (!trimmed.startsWith("http")) return null;
  try {
    const url = new URL(trimmed);
    const marker = `/storage/v1/object/public/${bucketName}/`;
    const idx = url.pathname.indexOf(marker);
    if (idx === -1) return null;
    return decodeURIComponent(url.pathname.slice(idx + marker.length));
  } catch {
    return null;
  }
}

function generateRandomId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  }
  return `${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, timeoutMessage: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/** Delete an old Supabase Storage object when a user replaces an avatar or product photo. */
export async function deleteOldStorageImage(
  oldImageUrl: string | null | undefined,
  bucketName: string = DEFAULT_MEDIA_BUCKET,
  accessToken?: string | null
): Promise<void> {
  const objectPath = extractStoragePathFromPublicUrl(oldImageUrl, bucketName);
  if (!objectPath) return;

  const supabase = getSupabaseBrowserClient();
  if (supabase) {
    try {
      const { error } = await supabase.storage.from(bucketName).remove([objectPath]);
      if (!error) return;
    } catch {
      // Fallback to server route cleanup if client RLS restricts delete
    }
  }

  try {
    await fetch("/api/storage/upload", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify({ bucketName, publicUrl: oldImageUrl }),
    });
  } catch {
    // Non-blocking cleanup failure must not block the primary upload flow
  }
}

/**
 * Reusable client-side compression + Supabase Storage upload pipeline:
 * 1. Validates image file and rejects non-images
 * 2. Compresses to WebP (or optimized JPEG) under category size & resolution limits
 * 3. Uploads with 1-year `cacheControl: "31536000"` and collision-free filename
 * 4. Returns public URL and deletes replaced `oldImageUrl` to prevent orphan storage growth
 */
export async function uploadOptimizedImage({
  file,
  bucketName = DEFAULT_MEDIA_BUCKET,
  folderPath,
  category,
  oldImageUrl,
  accessToken,
  timeoutMs = 20000,
  onProgress,
}: UploadOptimizedImageParams): Promise<UploadOptimizedImageResult> {
  onProgress?.({ stage: "validating", progress: 10, message: "Validating image..." });

  onProgress?.({ stage: "compressing", progress: 35, message: "Optimizing photo..." });
  const compressed = await compressAndOptimizeImage(file, category);

  const cleanFolder = String(folderPath || "uploads")
    .replace(/^\/+|\/+$/g, "")
    .replace(/[^a-zA-Z0-9/_-]/g, "_");
  const randomId = generateRandomId();
  const filePath = `${cleanFolder}/${Date.now()}_${randomId}.${compressed.extension}`;

  onProgress?.({ stage: "uploading", progress: 70, message: "Uploading to cloud..." });

  let publicUrl = "";
  const supabase = getSupabaseBrowserClient();

  if (supabase) {
    try {
      const uploadRes = await withTimeout<{ error?: { message?: string } | null }>(
        supabase.storage.from(bucketName).upload(filePath, compressed.file, {
          contentType: compressed.contentType,
          cacheControl: "31536000",
          upsert: false,
        }),
        timeoutMs,
        "Upload timed out. Please check your internet connection and retry."
      );

      if (!uploadRes.error) {
        const { data: pubData } = supabase.storage.from(bucketName).getPublicUrl(filePath);
        if (pubData?.publicUrl) {
          publicUrl = pubData.publicUrl;
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes("timed out")) {
        throw err;
      }
      // Fall through to server-assisted upload fallback (e.g. if bucket/RLS migration is pending)
    }
  }

  if (!publicUrl) {
    const controller = new AbortController();
    const abortTimer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const formData = new FormData();
      formData.append("file", compressed.file);
      formData.append("bucketName", bucketName);
      formData.append("folderPath", cleanFolder);
      formData.append("filePath", filePath);
      if (oldImageUrl) formData.append("oldImageUrl", oldImageUrl);

      const res = await fetch("/api/storage/upload", {
        method: "POST",
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        body: formData,
        signal: controller.signal,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.publicUrl) {
        throw new Error(json?.error || `Upload failed (${res.status}). Please retry.`);
      }
      publicUrl = json.publicUrl;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw new Error("Upload timed out. Please check your connection and retry.");
      }
      throw err instanceof Error ? err : new Error("Upload failed. Please retry.");
    } finally {
      window.clearTimeout(abortTimer);
    }
  }

  if (oldImageUrl) {
    onProgress?.({ stage: "cleaning", progress: 92, message: "Cleaning up old image..." });
    await deleteOldStorageImage(oldImageUrl, bucketName, accessToken);
  }

  onProgress?.({ stage: "done", progress: 100, message: "Uploaded ✓" });

  return {
    publicUrl,
    filePath,
    bucketName,
    contentType: compressed.contentType,
    sizeBytes: compressed.sizeBytes,
    originalBytes: compressed.originalBytes,
    width: compressed.width,
    height: compressed.height,
  };
}
