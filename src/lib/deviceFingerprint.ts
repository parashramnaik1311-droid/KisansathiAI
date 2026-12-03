"use client";

const STORAGE_KEY = "mekisan_device_fingerprint_id";

/**
 * Generates and caches a persistent browser/device fingerprint ID for
 * cross-role anti-fraud, session integrity, and collusion detection.
 */
export function getDeviceFingerprintId(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.localStorage.getItem(STORAGE_KEY);
    if (existing && existing.length >= 12) return existing;

    const ua = navigator.userAgent || "";
    const lang = navigator.language || "";
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    const scr = `${window.screen?.width || 0}x${window.screen?.height || 0}x${window.screen?.colorDepth || 0}`;
    const hw = `${navigator.hardwareConcurrency || 0}`;
    const raw = `${ua}|${lang}|${tz}|${scr}|${hw}`;

    let h = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const rand = Math.random().toString(36).slice(2, 10);
    const id = `mkd-${(h >>> 0).toString(36)}-${rand}`;
    window.localStorage.setItem(STORAGE_KEY, id);
    return id;
  } catch {
    return "";
  }
}
