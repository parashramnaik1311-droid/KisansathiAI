const PHOTO_BUCKET = "kisan-photos";
const INDEX_PATH = "meta/listing-photos.json";

let bucketEnsured = false;

export async function ensurePhotoBucket(supabase) {
  if (!supabase || bucketEnsured) return true;
  try {
    const { data: buckets } = await supabase.storage.listBuckets();
    const exists = Array.isArray(buckets) && buckets.some((b) => b.name === PHOTO_BUCKET);
    if (!exists) {
      await supabase.storage.createBucket(PHOTO_BUCKET, {
        public: true,
        fileSizeLimit: 3 * 1024 * 1024,
      });
    }
    bucketEnsured = true;
    return true;
  } catch {
    return false;
  }
}

export async function loadAllEntityPhotos(supabase) {
  if (!supabase) return {};
  try {
    const { data, error } = await supabase.storage.from(PHOTO_BUCKET).download(INDEX_PATH);
    if (error || !data) return {};
    const text = await data.text();
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function savePhotoMap(supabase, map) {
  if (!supabase) return;
  try {
    await ensurePhotoBucket(supabase);
    const body = Buffer.from(JSON.stringify(map), "utf8");
    await supabase.storage.from(PHOTO_BUCKET).upload(INDEX_PATH, body, {
      contentType: "application/json",
      upsert: true,
    });
  } catch {}
}

export async function uploadAndSaveEntityPhotos(supabase, entityKey, rawPhotos) {
  if (!supabase || !Array.isArray(rawPhotos)) return [];
  const trimmed = rawPhotos.slice(0, 4).filter((v) => typeof v === "string" && v.trim());
  const ready = await ensurePhotoBucket(supabase);
  if (!ready) {
    return trimmed.filter((v) => v.startsWith("https://"));
  }

  const urls = [];
  for (let i = 0; i < trimmed.length; i++) {
    const item = trimmed[i].trim();
    if (item.startsWith("https://") || item.startsWith("http://")) {
      urls.push(item);
      continue;
    }
    const match = item.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    if (!match) continue;
    const ext = match[1].toLowerCase() === "png" ? "png" : match[1].toLowerCase() === "webp" ? "webp" : "jpg";
    const mime = `image/${ext === "jpg" ? "jpeg" : ext}`;
    try {
      const buf = Buffer.from(match[2], "base64");
      if (buf.length > 2.5 * 1024 * 1024) continue;
      const safeKey = entityKey.replace(/[^a-zA-Z0-9_-]/g, "_");
      const filePath = `${safeKey}/${Date.now()}-${i}.${ext}`;
      const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(filePath, buf, {
        contentType: mime,
        cacheControl: "31536000",
        upsert: true,
      });
      if (!error) {
        const { data: pub } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(filePath);
        if (pub?.publicUrl) urls.push(pub.publicUrl);
      }
    } catch {}
  }

  const currentMap = await loadAllEntityPhotos(supabase);
  currentMap[entityKey] = urls;
  await savePhotoMap(supabase, currentMap);
  return urls;
}

const SELLER_KYC_DOC_KEYS = [
  "aadhaar_doc_url",
  "license_doc_url",
  "gst_doc_url",
  "shop_front_photo_url",
];

/**
 * Upload Seller KYC verification images to `kisan-photos` storage bucket and
 * persist a backup map entry under `shop-kyc-docs:<shopId>` so docs remain
 * visible even if migration 020 hasn't added URL columns yet.
 */
export async function uploadSellerKycDocuments(supabase, shopId, rawDocs = {}, existingDocs = {}) {
  const result = {
    aadhaar_doc_url: existingDocs.aadhaar_doc_url || null,
    license_doc_url: existingDocs.license_doc_url || null,
    gst_doc_url: existingDocs.gst_doc_url || null,
    shop_front_photo_url: existingDocs.shop_front_photo_url || null,
  };
  if (!supabase || !shopId || !rawDocs || typeof rawDocs !== "object") {
    return result;
  }

  const ready = await ensurePhotoBucket(supabase);
  for (const key of SELLER_KYC_DOC_KEYS) {
    const val = typeof rawDocs[key] === "string" ? rawDocs[key].trim() : "";
    if (!val) continue;
    if (val.startsWith("https://") || val.startsWith("http://")) {
      result[key] = val;
      continue;
    }
    const match = val.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    if (!match || !ready) continue;
    const ext =
      match[1].toLowerCase() === "png"
        ? "png"
        : match[1].toLowerCase() === "webp"
        ? "webp"
        : "jpg";
    const mime = `image/${ext === "jpg" ? "jpeg" : ext}`;
    try {
      const buf = Buffer.from(match[2], "base64");
      if (buf.length > 2.5 * 1024 * 1024) continue;
      const safeShop = String(shopId).replace(/[^a-zA-Z0-9_-]/g, "_");
      const filePath = `shop-kyc/${safeShop}/${key}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(filePath, buf, {
        contentType: mime,
        cacheControl: "31536000",
        upsert: true,
      });
      if (!error) {
        const { data: pub } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(filePath);
        if (pub?.publicUrl) result[key] = pub.publicUrl;
      }
    } catch {
      // Ignore single upload failure
    }
  }

  const currentMap = await loadAllEntityPhotos(supabase);
  const existingStored = Array.isArray(currentMap[`shop-kyc-docs:${shopId}`])
    ? currentMap[`shop-kyc-docs:${shopId}`]
    : [];
  const merged = SELLER_KYC_DOC_KEYS.map((k, idx) => result[k] || existingStored[idx] || "");
  currentMap[`shop-kyc-docs:${shopId}`] = merged;
  await savePhotoMap(supabase, currentMap);

  return {
    aadhaar_doc_url: merged[0] || null,
    license_doc_url: merged[1] || null,
    gst_doc_url: merged[2] || null,
    shop_front_photo_url: merged[3] || null,
  };
}

export async function checkSellerListingQuota(supabase, userId, maxAllowed = 2) {
  if (!supabase || !userId) return { allowed: true, count: 0 };
  try {
    const [{ count: provCount }, { count: shopCount }] = await Promise.all([
      supabase
        .from("providers")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId),
      supabase
        .from("agro_shops")
        .select("id", { count: "exact", head: true })
        .eq("owner_user_id", userId),
    ]);
    const total = Number(provCount || 0) + Number(shopCount || 0);
    return { allowed: total < maxAllowed, count: total, maxAllowed };
  } catch {
    return { allowed: true, count: 0 };
  }
}
