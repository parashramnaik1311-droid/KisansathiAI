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
