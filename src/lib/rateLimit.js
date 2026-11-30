import { NextResponse } from "next/server";

const rateStore = new Map();

export function getClientIp(request) {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  return (
    forwardedFor ? forwardedFor.split(",")[0] : realIp || "127.0.0.1"
  ).trim();
}

/**
 * @param {Request} request
 * @param {{ keyPrefix?: string, max?: number, windowMs?: number }} [opts]
 * @returns {{ allowed: true, retryAfterSec: number, response: null } | { allowed: false, retryAfterSec: number, response: NextResponse }}
 */
export function checkRateLimit(
  request,
  { keyPrefix = "api", max = 20, windowMs = 60 * 1000 } = {}
) {
  const ip = getClientIp(request);
  const storeKey = `${keyPrefix}:${ip}`;
  const now = Date.now();
  const timestamps = (rateStore.get(storeKey) || []).filter(
    (ts) => now - ts < windowMs
  );

  if (timestamps.length >= max) {
    const oldest = timestamps[0];
    const retryAfterSec = Math.max(
      1,
      Math.ceil((windowMs - (now - oldest)) / 1000)
    );
    rateStore.set(storeKey, timestamps);
    return {
      allowed: false,
      retryAfterSec,
      response: NextResponse.json(
        {
          error: `Rate limit exceeded (${max} requests/min). Please wait ${retryAfterSec}s and retry.`,
          code: "RATE_LIMIT",
          details: `Retry after ${retryAfterSec}s`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSec) },
        }
      ),
    };
  }

  timestamps.push(now);
  rateStore.set(storeKey, timestamps);
  return { allowed: true, retryAfterSec: 0, response: null };
}
