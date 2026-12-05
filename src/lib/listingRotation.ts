export const MARKET_ROTATION_INTERVAL_MS = 30 * 60 * 1000;

export function getCurrentRotationSlot(nowMs = Date.now()): number {
  return Math.floor(nowMs / MARKET_ROTATION_INTERVAL_MS);
}

export function getMinutesUntilNextRotation(nowMs = Date.now()): number {
  const remainder = nowMs % MARKET_ROTATION_INTERVAL_MS;
  const remainingMs = MARKET_ROTATION_INTERVAL_MS - remainder;
  return Math.max(1, Math.ceil(remainingMs / 60000));
}

/**
 * Cyclically rotates listings once every 30 minutes:
 * Slot 0: [1st, 2nd, 3rd, 4th]
 * Slot 1: [2nd, 3rd, 4th, 1st]
 * Slot 2: [3rd, 4th, 1st, 2nd]
 */
export function rotateListCyclically<T>(
  items: readonly T[],
  slot = getCurrentRotationSlot()
): T[] {
  if (!Array.isArray(items) || items.length <= 1) return Array.isArray(items) ? [...items] : [];
  const safeSlot = Number.isFinite(slot) ? slot : 0;
  const offset = ((safeSlot % items.length) + items.length) % items.length;
  if (offset === 0) return [...items];
  return [...items.slice(offset), ...items.slice(0, offset)];
}
