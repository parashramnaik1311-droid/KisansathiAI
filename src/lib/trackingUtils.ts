export interface LatLngPoint {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_KM = 6371;

export function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

/** Haversine distance in kilometres rounded to 2 decimal places. */
export function calculateDistanceKm(
  a: LatLngPoint | null | undefined,
  b: LatLngPoint | null | undefined
): number | null {
  if (
    !a ||
    !b ||
    typeof a.lat !== "number" ||
    typeof a.lng !== "number" ||
    typeof b.lat !== "number" ||
    typeof b.lng !== "number" ||
    Number.isNaN(a.lat) ||
    Number.isNaN(a.lng) ||
    Number.isNaN(b.lat) ||
    Number.isNaN(b.lng)
  ) {
    return null;
  }
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * sinLng * sinLng;
  const km = 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(km * 100) / 100;
}

/** Forward azimuth bearing angle (0..360 degrees clockwise from North). */
export function calculateBearing(from: LatLngPoint, to: LatLngPoint): number {
  if (from.lat === to.lat && from.lng === to.lng) return 0;
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);
  const dLng = toRadians(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const deg = toDegrees(Math.atan2(y, x));
  return (deg + 360) % 360;
}

/** Linear interpolation between two scalars. */
export function lerp(start: number, end: number, t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return start + (end - start) * clamped;
}

/** Shortest-arc angular interpolation (handles 355deg -> 5deg smoothly). */
export function lerpAngle(fromDeg: number, toDeg: number, t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  let diff = ((toDeg - fromDeg + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return (fromDeg + diff * clamped + 360) % 360;
}

/** Estimate ETA minutes for rural agricultural deliveries (~24 km/h avg). */
export function estimateEtaMinutes(
  distanceKm: number | null,
  speedMps?: number | null
): number | null {
  if (distanceKm === null || !Number.isFinite(distanceKm)) return null;
  if (distanceKm <= 0.12) return 2;
  const speedKmh =
    typeof speedMps === "number" && Number.isFinite(speedMps) && speedMps > 2.2
      ? Math.min(48, Math.max(14, speedMps * 3.6))
      : 24;
  const mins = Math.round((distanceKm / speedKmh) * 60) + 3;
  return Math.max(2, mins);
}

/** Fetch road-snapped polyline via public OSRM API with straight-line fallback. */
export async function fetchRoadRoutePolyline(
  waypoints: LatLngPoint[]
): Promise<LatLngPoint[]> {
  const valid = waypoints.filter(
    (p) =>
      typeof p?.lat === "number" &&
      typeof p?.lng === "number" &&
      Number.isFinite(p.lat) &&
      Number.isFinite(p.lng)
  );
  if (valid.length < 2) return valid;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3800);
  try {
    const coordStr = valid.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(";");
    const res = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`,
      { signal: controller.signal }
    );
    if (!res.ok) return valid;
    const json = (await res.json()) as {
      routes?: Array<{ geometry?: { coordinates?: [number, number][] } }>;
    };
    const coords = json?.routes?.[0]?.geometry?.coordinates;
    if (Array.isArray(coords) && coords.length >= 2) {
      return coords.map(([lng, lat]) => ({ lat, lng }));
    }
  } catch {
    // Offline or blocked — smoothly fall back to waypoint segments
  } finally {
    clearTimeout(timeout);
  }
  return valid;
}
