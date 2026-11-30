export const AGMARKNET_RESOURCE_ID =
  process.env.DATA_GOV_MANDI_RESOURCE_ID?.trim() ||
  "9ef84268-d588-465a-a308-a864a43d0070";

export function normalizeAgmarknetDate(raw) {
  const str = String(raw || "").trim();
  const ddmmyyyy = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (ddmmyyyy) {
    return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;
  }
  const iso = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  return new Date().toISOString().slice(0, 10);
}

export function mapAgmarknetRecord(rec) {
  const minPrice = Number(rec.min_price ?? rec.min ?? 0);
  const maxPrice = Number(rec.max_price ?? rec.max ?? 0);
  const modalPrice = Number(rec.modal_price ?? rec.modal ?? 0);
  return {
    state: String(rec.state || "").trim(),
    district: String(rec.district || "").trim(),
    market: String(rec.market || "").trim(),
    commodity: String(rec.commodity || "").trim(),
    variety: String(rec.variety || "FAQ").trim() || "FAQ",
    min_price: Number.isFinite(minPrice) ? minPrice : 0,
    max_price: Number.isFinite(maxPrice) ? maxPrice : 0,
    modal_price: Number.isFinite(modalPrice) ? modalPrice : 0,
    arrival_date: String(rec.arrival_date || "").trim(),
    price_date: normalizeAgmarknetDate(rec.arrival_date || rec.price_date),
  };
}

export function dedupeMandiRowsForDb(rows) {
  const byKey = new Map();
  for (const r of rows) {
    const key = [
      r.price_date,
      r.state,
      r.district,
      r.market,
      r.commodity,
      r.variety,
    ]
      .map((v) => String(v || "").toLowerCase())
      .join("|");
    byKey.set(key, r);
  }
  return Array.from(byKey.values());
}
