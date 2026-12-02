"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Compass, Minus, Plus, Store, Home } from "lucide-react";
import { fetchRoadRoutePolyline, type LatLngPoint } from "@/lib/trackingUtils";
import type { AnimatedRiderState } from "@/hooks/useOrderTracking";

interface OrderLiveTrackingMapProps {
  shopLocation?: LatLngPoint | null;
  shopName?: string;
  buyerLocation?: LatLngPoint | null;
  buyerLabel?: string;
  riderState: AnimatedRiderState | null;
  roadRoute?: LatLngPoint[] | null;
  vehicleType?: string | null;
  etaMinutes?: number | null;
  remainingDistanceKm?: number | null;
  realtimeConnected?: boolean;
  heightClassName?: string;
}

const TILE_SIZE = 256;

function buildMapTileUrls(z: number, x: number, y: number) {
  const customTpl = process.env.NEXT_PUBLIC_MAP_TILE_URL;
  const cartoKey =
    process.env.NEXT_PUBLIC_CARTO_API_KEY || "cb1_5jm6_1_fe50b6ca0ceb6c975c4d84d0";
  const carto = `https://basemaps.cartocdn.com/rastertiles/voyager/${z}/${x}/${y}.png?key=${encodeURIComponent(
    cartoKey
  )}`;
  const esri = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${z}/${y}/${x}`;
  if (customTpl) {
    return {
      url: customTpl.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y)),
      fallbackUrl: esri,
    };
  }
  return { url: carto, fallbackUrl: esri };
}

function projectLatLng(lat: number, lng: number, zoom: number) {
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const clampedSin = Math.max(-0.9999, Math.min(0.9999, sinLat));
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const y =
    (0.5 - Math.log((1 + clampedSin) / (1 - clampedSin)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function unprojectPoint(x: number, y: number, zoom: number): LatLngPoint {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng };
}

function VehicleTopIcon({ vehicleType }: { vehicleType?: string | null }) {
  const vt = (vehicleType || "bike").toLowerCase();
  if (vt === "tractor") {
    return (
      <svg viewBox="0 0 36 36" className="h-7 w-7 drop-shadow-md" aria-hidden="true">
        <circle cx="18" cy="18" r="16" fill="#14532D" stroke="#FFFFFF" strokeWidth="2.5" />
        {/* Heading nose */}
        <path d="M18 4 L23 11 H13 Z" fill="#FDD835" />
        <rect x="13" y="13" width="10" height="12" rx="3" fill="#FFFFFF" />
        <rect x="11" y="21" width="3" height="6" rx="1" fill="#A5D6A7" />
        <rect x="22" y="21" width="3" height="6" rx="1" fill="#A5D6A7" />
      </svg>
    );
  }
  if (vt === "pickup" || vt === "tempo") {
    return (
      <svg viewBox="0 0 36 36" className="h-7 w-7 drop-shadow-md" aria-hidden="true">
        <circle cx="18" cy="18" r="16" fill="#1B5E20" stroke="#FFFFFF" strokeWidth="2.5" />
        <path d="M18 4 L23 11 H13 Z" fill="#FDD835" />
        <rect x="13" y="12" width="10" height="15" rx="2.5" fill="#FFFFFF" />
        <rect x="14.5" y="14" width="7" height="4" rx="1" fill="#1B5E20" />
      </svg>
    );
  }
  // Default Bike / Scooter directional capsule
  return (
    <svg viewBox="0 0 36 36" className="h-7 w-7 drop-shadow-md" aria-hidden="true">
      <circle cx="18" cy="18" r="16" fill="#1B5E20" stroke="#FFFFFF" strokeWidth="2.5" />
      <path d="M18 4 L23.5 12 H12.5 Z" fill="#FDD835" />
      <rect x="15.5" y="12" width="5" height="14" rx="2.5" fill="#FFFFFF" />
      <rect x="14" y="19" width="8" height="4.5" rx="1.5" fill="#8BC34A" />
    </svg>
  );
}

export default function OrderLiveTrackingMap({
  shopLocation,
  shopName = "Agro Shop",
  buyerLocation,
  buyerLabel = "Delivery Point",
  riderState,
  roadRoute,
  vehicleType = "bike",
  etaMinutes,
  remainingDistanceKm,
  realtimeConnected,
  heightClassName = "h-[52vh] min-h-[340px]",
}: OrderLiveTrackingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState({ width: 390, height: 380 });
  const [zoom, setZoom] = useState<number>(14);
  const [manualCenter, setManualCenter] = useState<LatLngPoint | null>(null);
  const [routePolyline, setRoutePolyline] = useState<LatLngPoint[]>([]);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originCenter: LatLngPoint;
  } | null>(null);

  // Measure container cleanly for responsive Mercator projection
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ width: rect.width, height: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Derive stable bounds center
  const autoCenter = useMemo<LatLngPoint>(() => {
    const pts = [
      shopLocation,
      riderState ? { lat: riderState.lat, lng: riderState.lng } : null,
      buyerLocation,
    ].filter((p): p is LatLngPoint => Boolean(p && Number.isFinite(p.lat) && Number.isFinite(p.lng)));

    if (pts.length === 0) return { lat: 18.5204, lng: 73.8567 };
    if (pts.length === 1) return pts[0];
    const minLat = Math.min(...pts.map((p) => p.lat));
    const maxLat = Math.max(...pts.map((p) => p.lat));
    const minLng = Math.min(...pts.map((p) => p.lng));
    const maxLng = Math.max(...pts.map((p) => p.lng));
    return {
      lat: (minLat + maxLat) / 2,
      lng: (minLng + maxLng) / 2,
    };
  }, [shopLocation, riderState, buyerLocation]);

  const activeCenter = manualCenter || autoCenter;

  // Use caller-supplied roadRoute when available; otherwise fetch OSRM polyline cleanly
  const routeKey = useMemo(() => {
    const s = shopLocation ? `${shopLocation.lat.toFixed(4)},${shopLocation.lng.toFixed(4)}` : "";
    const b = buyerLocation ? `${buyerLocation.lat.toFixed(4)},${buyerLocation.lng.toFixed(4)}` : "";
    return `${s}|${b}`;
  }, [shopLocation, buyerLocation]);

  useEffect(() => {
    if (roadRoute && roadRoute.length >= 2) {
      setRoutePolyline(roadRoute);
      return;
    }
    const waypoints: LatLngPoint[] = [];
    if (shopLocation) waypoints.push(shopLocation);
    if (buyerLocation) waypoints.push(buyerLocation);
    if (waypoints.length < 2) {
      setRoutePolyline(waypoints);
      return;
    }
    let alive = true;
    void fetchRoadRoutePolyline(waypoints).then((poly) => {
      if (alive) setRoutePolyline(poly);
    });
    return () => {
      alive = false;
    };
  }, [routeKey, roadRoute]); // eslint-disable-line react-hooks/exhaustive-deps

  const centerWorld = useMemo(
    () => projectLatLng(activeCenter.lat, activeCenter.lng, zoom),
    [activeCenter.lat, activeCenter.lng, zoom]
  );

  const toScreen = (pt: LatLngPoint) => {
    const w = projectLatLng(pt.lat, pt.lng, zoom);
    return {
      x: viewport.width / 2 + (w.x - centerWorld.x),
      y: viewport.height / 2 + (w.y - centerWorld.y),
    };
  };

  // Compute visible OSM tiles
  const tiles = useMemo(() => {
    const halfW = viewport.width / 2;
    const halfH = viewport.height / 2;
    const minTileX = Math.floor((centerWorld.x - halfW) / TILE_SIZE);
    const maxTileX = Math.floor((centerWorld.x + halfW) / TILE_SIZE);
    const minTileY = Math.floor((centerWorld.y - halfH) / TILE_SIZE);
    const maxTileY = Math.floor((centerWorld.y + halfH) / TILE_SIZE);
    const maxIndex = Math.pow(2, zoom);

    const list: Array<{
      key: string;
      xIdx: number;
      yIdx: number;
      left: number;
      top: number;
      url: string;
      fallbackUrl: string;
    }> = [];

    for (let tx = minTileX; tx <= maxTileX; tx++) {
      for (let ty = minTileY; ty <= maxTileY; ty++) {
        if (ty < 0 || ty >= maxIndex) continue;
        const wrappedX = ((tx % maxIndex) + maxIndex) % maxIndex;
        const urls = buildMapTileUrls(zoom, wrappedX, ty);
        list.push({
          key: `${zoom}-${tx}-${ty}`,
          xIdx: wrappedX,
          yIdx: ty,
          left: viewport.width / 2 + tx * TILE_SIZE - centerWorld.x,
          top: viewport.height / 2 + ty * TILE_SIZE - centerWorld.y,
          url: urls.url,
          fallbackUrl: urls.fallbackUrl,
        });
      }
    }
    return list;
  }, [centerWorld.x, centerWorld.y, viewport.width, viewport.height, zoom]);

  const svgPolylinePoints = useMemo(() => {
    if (routePolyline.length < 2) return "";
    return routePolyline
      .map((p) => {
        const w = projectLatLng(p.lat, p.lng, zoom);
        const x = viewport.width / 2 + (w.x - centerWorld.x);
        const y = viewport.height / 2 + (w.y - centerWorld.y);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [routePolyline, zoom, viewport.width, viewport.height, centerWorld.x, centerWorld.y]);

  // Rider remaining leg polyline (Rider -> Buyer)
  const riderToBuyerPoints = useMemo(() => {
    if (!riderState || !buyerLocation) return "";
    const w1 = projectLatLng(riderState.lat, riderState.lng, zoom);
    const w2 = projectLatLng(buyerLocation.lat, buyerLocation.lng, zoom);
    const x1 = viewport.width / 2 + (w1.x - centerWorld.x);
    const y1 = viewport.height / 2 + (w1.y - centerWorld.y);
    const x2 = viewport.width / 2 + (w2.x - centerWorld.x);
    const y2 = viewport.height / 2 + (w2.y - centerWorld.y);
    return `${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
  }, [riderState, buyerLocation, zoom, viewport.width, viewport.height, centerWorld.x, centerWorld.y]);

  const shopScreen = shopLocation ? toScreen(shopLocation) : null;
  const buyerScreen = buyerLocation ? toScreen(buyerLocation) : null;
  const riderScreen = riderState
    ? toScreen({ lat: riderState.lat, lng: riderState.lng })
    : null;

  const handlePointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originCenter: activeCenter,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current?.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const originWorld = projectLatLng(
      dragRef.current.originCenter.lat,
      dragRef.current.originCenter.lng,
      zoom
    );
    setManualCenter(unprojectPoint(originWorld.x - dx, originWorld.y - dy, zoom));
  };

  const handlePointerUp = () => {
    if (dragRef.current) dragRef.current.active = false;
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative w-full select-none overflow-hidden bg-[#EAF3E7] touch-none dark:bg-[#0D1A12] ${heightClassName}`}
    >
      {/* Raster Map Tiles */}
      <div className="pointer-events-none absolute inset-0">
        {tiles.map((tile) => (
          <img
            key={tile.key}
            src={tile.url}
            alt=""
            draggable={false}
            onError={(e) => {
              const img = e.currentTarget;
              if (img.dataset.fbDone === "1") return;
              img.dataset.fbDone = "1";
              img.src = tile.fallbackUrl;
            }}
            style={{
              position: "absolute",
              left: tile.left,
              top: tile.top,
              width: TILE_SIZE,
              height: TILE_SIZE,
            }}
            className="opacity-95 dark:brightness-90 dark:contrast-110"
          />
        ))}
      </div>

      {/* Vector Route Polyline Overlay */}
      <svg
        width={viewport.width}
        height={viewport.height}
        className="pointer-events-none absolute inset-0"
      >
        {svgPolylinePoints && (
          <>
            <polyline
              points={svgPolylinePoints}
              fill="none"
              stroke="rgba(255,255,255,0.85)"
              strokeWidth={7}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points={svgPolylinePoints}
              fill="none"
              stroke="#1B5E20"
              strokeWidth={4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
        {riderToBuyerPoints && (
          <polyline
            points={riderToBuyerPoints}
            fill="none"
            stroke="#4F9A36"
            strokeWidth={3}
            strokeDasharray="6 6"
            strokeLinecap="round"
          />
        )}
      </svg>

      {/* Shop Pickup Marker */}
      {shopScreen && (
        <div
          style={{ left: shopScreen.x, top: shopScreen.y }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-full"
        >
          <div className="flex flex-col items-center">
            <div className="rounded-full bg-[#1B5E20] p-2 text-white shadow-lg ring-2 ring-white">
              <Store className="h-3.5 w-3.5" />
            </div>
            <span className="mt-1 max-w-[120px] truncate rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] text-[#14532D] shadow-sm backdrop-blur-md">
              {shopName}
            </span>
          </div>
        </div>
      )}

      {/* Buyer Drop Marker */}
      {buyerScreen && (
        <div
          style={{ left: buyerScreen.x, top: buyerScreen.y }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-full"
        >
          <div className="flex flex-col items-center">
            <div className="rounded-full bg-amber-500 p-2 text-emerald-950 shadow-lg ring-2 ring-white">
              <Home className="h-3.5 w-3.5" />
            </div>
            <span className="mt-1 max-w-[120px] truncate rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] text-amber-900 shadow-sm backdrop-blur-md">
              {buyerLabel}
            </span>
          </div>
        </div>
      )}

      {/* Smoothly Gliding + Rotated Rider Marker (No Teleporting) */}
      {riderScreen && riderState && (
        <div
          style={{ left: riderScreen.x, top: riderScreen.y }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
        >
          <div className="relative flex items-center justify-center">
            <span className="absolute h-11 w-11 animate-ping rounded-full bg-emerald-500/35" />
            <div
              style={{ transform: `rotate(${riderState.heading.toFixed(1)}deg)` }}
              className="relative transition-transform duration-150 will-change-transform"
            >
              <VehicleTopIcon vehicleType={vehicleType} />
            </div>
          </div>
        </div>
      )}

      {/* Top-Left Live Status & Dynamic ETA Pill */}
      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-[11px] font-extrabold text-[#14532D] shadow-md backdrop-blur-md dark:bg-[#102016]/90 dark:text-[#A5D6A7]">
          <span
            className={`h-2 w-2 rounded-full ${
              realtimeConnected ? "animate-pulse bg-emerald-500" : "bg-amber-400"
            }`}
          />
          {realtimeConnected ? "LIVE GPS" : "TRACKING"}
        </span>
        {etaMinutes !== null && etaMinutes !== undefined && (
          <span className="rounded-full bg-[#1B5E20]/95 px-3 py-1.5 text-[11px] font-extrabold text-white shadow-md backdrop-blur-md">
            Arriving in {etaMinutes} mins
            {remainingDistanceKm !== null && remainingDistanceKm !== undefined
              ? ` • ${remainingDistanceKm.toFixed(1)} km`
              : ""}
          </span>
        )}
      </div>

      {/* Right Map Zoom & Recenter Controls (iOS frosted pills) */}
      <div className="absolute right-3 top-3 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(18, z + 1))}
          aria-label="Zoom in"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-[#14532D] shadow-md backdrop-blur-md hover:bg-white dark:bg-[#102016]/90 dark:text-white"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(10, z - 1))}
          aria-label="Zoom out"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-[#14532D] shadow-md backdrop-blur-md hover:bg-white dark:bg-[#102016]/90 dark:text-white"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setManualCenter(null)}
          aria-label="Re-center route"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-[#1B5E20] shadow-md backdrop-blur-md hover:bg-white dark:bg-[#102016]/90 dark:text-[#8BC34A]"
        >
          <Compass className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
