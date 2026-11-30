import https from "node:https";

export const AGMARKNET_RESOURCE_ID =
  process.env.DATA_GOV_MANDI_RESOURCE_ID?.trim() ||
  "9ef84268-d588-465a-a308-a864a43d0070";

/**
 * Fetches JSON over IPv4-only Node HTTPS with browser-compatible headers.
 * Indian government APIs (api.data.gov.in) frequently drop or stall bare
 * Node undici IPv6 / HTTP2 fetch connections from cloud serverless regions.
 */
export function fetchJsonOverIpv4(url, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        family: 4,
        timeout: timeoutMs,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; MeKisanOS/1.0)",
          Accept: "application/json, text/plain, */*",
          Connection: "close",
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const body = Buffer.concat(chunks).toString("utf8");
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
            try {
              resolve(JSON.parse(body));
            } catch (parseErr) {
              reject(new Error(`Invalid JSON from data.gov.in: ${parseErr.message}`));
            }
          } else {
            reject(
              new Error(`data.gov.in HTTP ${res.statusCode}: ${body.slice(0, 200)}`)
            );
          }
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error(`data.gov.in request timed out after ${timeoutMs}ms`));
    });
    req.on("error", (err) => reject(err));
  });
}

export async function fetchAgmarknetJson(url, retries = 1) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fetchJsonOverIpv4(url, 14000);
    } catch (err) {
      lastErr = err;
      if (i < retries) {
        await new Promise((r) => setTimeout(r, 800));
      }
    }
  }
  throw lastErr;
}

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
