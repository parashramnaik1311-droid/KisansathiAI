import { NextResponse } from "next/server";
import { ensurePhotoBucket } from "@/lib/listingPhotos";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  getAuthUserFromRequest,
  getSupabaseAdminClient,
  missingSupabaseResponse,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";

const DEFAULT_BUCKET = "kisan-photos";
const ALLOWED_BUCKETS = new Set(["kisan-photos", "delivery-proofs", "kyc-documents", "avatars"]);
const ALLOWED_MIME_TYPES = new Set(["image/webp", "image/jpeg", "image/jpg", "image/png"]);

function extractStoragePath(publicUrl, bucketName) {
  if (!publicUrl || typeof publicUrl !== "string") return null;
  try {
    const parsed = new URL(publicUrl.trim());
    const marker = `/storage/v1/object/public/${bucketName}/`;
    const idx = parsed.pathname.indexOf(marker);
    if (idx === -1) return null;
    return decodeURIComponent(parsed.pathname.slice(idx + marker.length));
  } catch {
    return null;
  }
}

async function ensureTargetBucket(supabase, bucketName) {
  if (bucketName === DEFAULT_BUCKET) {
    await ensurePhotoBucket(supabase);
    return;
  }
  try {
    const { data: buckets } = await supabase.storage.listBuckets();
    const exists = Array.isArray(buckets) && buckets.some((b) => b.name === bucketName);
    if (!exists) {
      await supabase.storage.createBucket(bucketName, {
        public: true,
        fileSizeLimit: 2 * 1024 * 1024,
      });
    }
  } catch {}
}

export async function POST(request) {
  const limit = checkRateLimit(request, { keyPrefix: "storage-upload", max: 40 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Image storage");

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const rawBucket = String(formData.get("bucketName") || DEFAULT_BUCKET).trim();
    const bucketName = ALLOWED_BUCKETS.has(rawBucket) ? rawBucket : DEFAULT_BUCKET;
    const rawFolder = String(formData.get("folderPath") || "uploads")
      .replace(/^\/+|\/+$/g, "")
      .replace(/[^a-zA-Z0-9/_-]/g, "_");
    const requestedPath = String(formData.get("filePath") || "").trim();
    const oldImageUrl = String(formData.get("oldImageUrl") || "").trim();

    if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
      return NextResponse.json(
        { error: "Valid image file is required.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const mime = String(file.type || "").toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mime)) {
      return NextResponse.json(
        { error: "Only compressed WebP, JPEG, or PNG images are accepted.", code: "INVALID_MIME" },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > 1024 * 1024) {
      return NextResponse.json(
        { error: "Compressed image must be non-empty and under 1 MB.", code: "FILE_TOO_LARGE" },
        { status: 400 }
      );
    }

    await ensureTargetBucket(supabase, bucketName);

    const ext = mime === "image/webp" ? "webp" : mime === "image/png" ? "png" : "jpg";
    const safeFilePath =
      requestedPath && /^[a-zA-Z0-9/_-]+\.(webp|jpe?g|png)$/i.test(requestedPath)
        ? requestedPath.replace(/^\/+/, "")
        : `${rawFolder}/${Date.now()}_${Math.random().toString(36).slice(2, 10)}.${ext}`;

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const { error: uploadErr } = await supabase.storage
      .from(bucketName)
      .upload(safeFilePath, buffer, {
        contentType: mime === "image/jpg" ? "image/jpeg" : mime,
        cacheControl: "31536000",
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json(
        { error: "Failed to upload image to storage.", code: "STORAGE_ERROR", details: uploadErr.message },
        { status: 500 }
      );
    }

    const { data: pub } = supabase.storage.from(bucketName).getPublicUrl(safeFilePath);

    if (oldImageUrl) {
      const oldPath = extractStoragePath(oldImageUrl, bucketName);
      if (oldPath && oldPath !== safeFilePath) {
        await supabase.storage.from(bucketName).remove([oldPath]).catch(() => {});
      }
    }

    return NextResponse.json({
      ok: true,
      bucketName,
      filePath: safeFilePath,
      publicUrl: pub?.publicUrl || "",
      contentType: mime,
      sizeBytes: buffer.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to process image upload.", code: "SERVER_ERROR", details: String(err) },
      { status: 500 }
    );
  }
}

export async function DELETE(request) {
  const limit = checkRateLimit(request, { keyPrefix: "storage-delete", max: 40 });
  if (!limit.allowed) return limit.response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return missingSupabaseResponse("Image storage");

  const { user } = await getAuthUserFromRequest(request);
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required to delete storage files.", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const rawBucket = String(body?.bucketName || DEFAULT_BUCKET).trim();
    const bucketName = ALLOWED_BUCKETS.has(rawBucket) ? rawBucket : DEFAULT_BUCKET;
    const publicUrl = String(body?.publicUrl || "").trim();
    const objectPath = extractStoragePath(publicUrl, bucketName);
    if (!objectPath) {
      return NextResponse.json({ ok: true, deleted: false });
    }
    await supabase.storage.from(bucketName).remove([objectPath]);
    return NextResponse.json({ ok: true, deleted: true, objectPath });
  } catch {
    return NextResponse.json({ ok: true, deleted: false });
  }
}
