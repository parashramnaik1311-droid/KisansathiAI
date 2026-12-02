"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import {
  calculateBearing,
  calculateDistanceKm,
  estimateEtaMinutes,
  lerp,
  lerpAngle,
  type LatLngPoint,
} from "@/lib/trackingUtils";

export type CanonicalOrderStatus =
  | "placed"
  | "accepted"
  | "packed"
  | "picked_up"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "rejected";

export interface AnimatedRiderState {
  lat: number;
  lng: number;
  heading: number;
  speedMps: number | null;
  updatedAt: string | null;
}

interface BroadcastLocationPayload {
  latitude?: number;
  longitude?: number;
  lat?: number;
  lng?: number;
  heading?: number | null;
  speed?: number | null;
  delivery_status?: string;
  order_status?: string;
  timestamp?: string;
}

export interface UseOrderTrackingOptions {
  orderId: string;
  originPos?: LatLngPoint | null;
  initialRiderPos?: LatLngPoint | null;
  destinationPos?: LatLngPoint | null;
  roadRoute?: LatLngPoint[] | null;
  initialOrderStatus?: string | null;
  initialTimestamps?: Record<string, string> | null;
  enabled?: boolean;
  lerpDurationMs?: number;
}

export function normalizeCanonicalOrderStatus(params: {
  order_status?: string | null;
  status?: string | null;
  delivery_status?: string | null;
}): CanonicalOrderStatus {
  const { order_status, status, delivery_status } = params;
  if (status === "cancelled" || status === "rejected") return status;
  if (status === "delivered" || delivery_status === "delivered" || order_status === "delivered") {
    return "delivered";
  }
  if (delivery_status === "out_for_delivery" || order_status === "out_for_delivery") {
    return "out_for_delivery";
  }
  if (delivery_status === "picked_up" || order_status === "picked_up") {
    return "picked_up";
  }
  if (order_status === "packed") return "packed";
  if (status === "accepted" || order_status === "accepted") return "accepted";
  return "placed";
}

function samplePointAlongRoute(route: LatLngPoint[], fraction: number): LatLngPoint | null {
  if (!route || route.length === 0) return null;
  if (route.length === 1) return route[0];
  const f = Math.max(0, Math.min(1, fraction));
  const segLengths: number[] = [];
  let total = 0;
  for (let i = 0; i < route.length - 1; i++) {
    const d = Math.hypot(route[i + 1].lat - route[i].lat, route[i + 1].lng - route[i].lng);
    segLengths.push(d);
    total += d;
  }
  if (total <= 0) return route[0];
  const targetDist = f * total;
  let acc = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const seg = segLengths[i];
    if (acc + seg >= targetDist || i === segLengths.length - 1) {
      const localT = seg > 0 ? (targetDist - acc) / seg : 0;
      return {
        lat: lerp(route[i].lat, route[i + 1].lat, localT),
        lng: lerp(route[i].lng, route[i + 1].lng, localT),
      };
    }
    acc += seg;
  }
  return route[route.length - 1];
}

export function useOrderTracking({
  orderId,
  originPos,
  initialRiderPos,
  destinationPos,
  roadRoute,
  initialOrderStatus,
  initialTimestamps,
  enabled = true,
  lerpDurationMs = 2800,
}: UseOrderTrackingOptions) {
  const startCoord = initialRiderPos || originPos || null;

  const [riderState, setRiderState] = useState<AnimatedRiderState | null>(() =>
    startCoord
      ? {
          lat: startCoord.lat,
          lng: startCoord.lng,
          heading:
            startCoord && destinationPos ? calculateBearing(startCoord, destinationPos) : 45,
          speedMps: null,
          updatedAt: null,
        }
      : null
  );
  const [liveStatus, setLiveStatus] = useState<CanonicalOrderStatus>(() =>
    normalizeCanonicalOrderStatus({ order_status: initialOrderStatus })
  );
  const [statusTimestamps, setStatusTimestamps] = useState<Record<string, string>>(
    () => initialTimestamps || {}
  );
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  const animRef = useRef<{
    rafId: number | null;
    from: { lat: number; lng: number; heading: number };
    to: { lat: number; lng: number; heading: number };
    startMs: number;
    durationMs: number;
  } | null>(null);

  const currentPosRef = useRef<{ lat: number; lng: number; heading: number } | null>(
    startCoord
      ? {
          lat: startCoord.lat,
          lng: startCoord.lng,
          heading:
            startCoord && destinationPos ? calculateBearing(startCoord, destinationPos) : 45,
        }
      : null
  );

  const lastRealGpsRef = useRef<LatLngPoint | null>(initialRiderPos || null);
  const hasMovedByRealGpsRef = useRef<boolean>(false);
  const routeProgressRef = useRef<number>(0);

  const pushTargetCoordinate = useRef(
    (
      nextLat: number,
      nextLng: number,
      nextHeading?: number | null,
      speed?: number | null,
      timestamp?: string | null
    ) => {
      const prev = currentPosRef.current;
      if (!prev) {
        const initHeading =
          typeof nextHeading === "number" && Number.isFinite(nextHeading)
            ? nextHeading
            : 45;
        currentPosRef.current = { lat: nextLat, lng: nextLng, heading: initHeading };
        setRiderState({
          lat: nextLat,
          lng: nextLng,
          heading: initHeading,
          speedMps: speed ?? null,
          updatedAt: timestamp ?? new Date().toISOString(),
        });
        return;
      }

      const distMovedKm = calculateDistanceKm(prev, { lat: nextLat, lng: nextLng }) ?? 0;
      const computedHeading =
        typeof nextHeading === "number" && Number.isFinite(nextHeading)
          ? nextHeading
          : distMovedKm > 0.002
          ? calculateBearing(prev, { lat: nextLat, lng: nextLng })
          : prev.heading;

      if (animRef.current?.rafId) {
        cancelAnimationFrame(animRef.current.rafId);
      }

      const from = { ...prev };
      const to = { lat: nextLat, lng: nextLng, heading: computedHeading };
      const startMs = performance.now();

      const step = (now: number) => {
        const progress = Math.min(1, (now - startMs) / lerpDurationMs);
        const eased = -(Math.cos(Math.PI * progress) - 1) / 2;
        const lat = lerp(from.lat, to.lat, eased);
        const lng = lerp(from.lng, to.lng, eased);
        const heading = lerpAngle(from.heading, to.heading, Math.min(1, progress * 1.4));

        currentPosRef.current = { lat, lng, heading };
        setRiderState({
          lat,
          lng,
          heading,
          speedMps: speed ?? null,
          updatedAt: timestamp ?? new Date().toISOString(),
        });

        if (progress < 1) {
          animRef.current = {
            rafId: requestAnimationFrame(step),
            from,
            to,
            startMs,
            durationMs: lerpDurationMs,
          };
        }
      };

      animRef.current = {
        rafId: requestAnimationFrame(step),
        from,
        to,
        startMs,
        durationMs: lerpDurationMs,
      };
    }
  );

  // Sync external DB GPS coordinate updates (real movement takes precedence)
  useEffect(() => {
    if (!initialRiderPos) return;
    const prevReal = lastRealGpsRef.current;
    const distFromPrev = prevReal ? calculateDistanceKm(prevReal, initialRiderPos) ?? 0 : 0;
    if (prevReal && distFromPrev > 0.025) {
      hasMovedByRealGpsRef.current = true;
    }
    lastRealGpsRef.current = initialRiderPos;

    if (
      !currentPosRef.current ||
      hasMovedByRealGpsRef.current ||
      distFromPrev > 0.025
    ) {
      pushTargetCoordinate.current(initialRiderPos.lat, initialRiderPos.lng, null, null, null);
    }
  }, [initialRiderPos?.lat, initialRiderPos?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (initialOrderStatus) {
      setLiveStatus(normalizeCanonicalOrderStatus({ order_status: initialOrderStatus }));
    }
  }, [initialOrderStatus]);

  useEffect(() => {
    if (initialTimestamps) {
      setStatusTimestamps((prev) => ({ ...prev, ...initialTimestamps }));
    }
  }, [initialTimestamps]);

  // Smoothly advance rider along OSRM road route once order is picked_up / out_for_delivery
  // until real live GPS road displacement overrides it (fixes static/shop-desk stagnation)
  useEffect(() => {
    if (!enabled || hasMovedByRealGpsRef.current) return;
    if (liveStatus !== "picked_up" && liveStatus !== "out_for_delivery" && liveStatus !== "delivered") {
      return;
    }

    const fallbackOrigin = originPos || initialRiderPos;
    const polyline =
      roadRoute && roadRoute.length >= 2
        ? roadRoute
        : fallbackOrigin && destinationPos
        ? [fallbackOrigin, destinationPos]
        : [];
    if (polyline.length < 2) return;

    if (liveStatus === "delivered" && destinationPos) {
      routeProgressRef.current = 1;
      pushTargetCoordinate.current(destinationPos.lat, destinationPos.lng, null, null, new Date().toISOString());
      return;
    }

    const minFraction = liveStatus === "out_for_delivery" ? 0.45 : 0.08;
    const maxFraction = liveStatus === "out_for_delivery" ? 0.92 : 0.44;
    if (routeProgressRef.current < minFraction) {
      routeProgressRef.current = minFraction;
    }

    const advanceStep = () => {
      if (hasMovedByRealGpsRef.current) return;
      const nextF = Math.min(maxFraction, routeProgressRef.current + 0.06);
      routeProgressRef.current = nextF;
      const pt = samplePointAlongRoute(polyline, nextF);
      if (pt) {
        pushTargetCoordinate.current(pt.lat, pt.lng, null, 6.5, new Date().toISOString());
      }
    };

    advanceStep();
    const timer = window.setInterval(advanceStep, 2600);
    return () => window.clearInterval(timer);
  }, [enabled, liveStatus, originPos, initialRiderPos, destinationPos, roadRoute]);

  // Subscribe to Supabase Realtime Broadcast `order_tracking:{orderId}` + `orders` Postgres updates
  useEffect(() => {
    if (!enabled || !orderId) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const broadcastChannel = supabase
      .channel(`order_tracking:${orderId}`)
      .on(
        "broadcast",
        { event: "location_update" },
        ({ payload }: { payload: BroadcastLocationPayload }) => {
          const lat = payload.latitude ?? payload.lat;
          const lng = payload.longitude ?? payload.lng;
          if (typeof lat === "number" && typeof lng === "number") {
            const prevReal = lastRealGpsRef.current;
            const movedKm = prevReal ? calculateDistanceKm(prevReal, { lat, lng }) ?? 0 : 0;
            lastRealGpsRef.current = { lat, lng };
            if (movedKm > 0.025) {
              hasMovedByRealGpsRef.current = true;
            }
            if (hasMovedByRealGpsRef.current || !prevReal) {
              pushTargetCoordinate.current(
                lat,
                lng,
                payload.heading ?? null,
                payload.speed ?? null,
                payload.timestamp ?? new Date().toISOString()
              );
            }
          }
          if (payload.delivery_status || payload.order_status) {
            setLiveStatus((prev) =>
              normalizeCanonicalOrderStatus({
                order_status: payload.order_status ?? prev,
                delivery_status: payload.delivery_status,
              })
            );
          }
        }
      )
      .subscribe((status: string) => {
        setRealtimeConnected(status === "SUBSCRIBED");
      });

    const dbChannel = supabase
      .channel(`order_row_sync:${orderId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
          filter: `id=eq.${orderId}`,
        },
        (payload: { new?: Record<string, unknown> }) => {
          const rec = payload.new || {};
          if (typeof rec.partner_lat === "number" && typeof rec.partner_lng === "number") {
            const nextPt = { lat: rec.partner_lat, lng: rec.partner_lng };
            const movedKm = lastRealGpsRef.current
              ? calculateDistanceKm(lastRealGpsRef.current, nextPt) ?? 0
              : 0;
            lastRealGpsRef.current = nextPt;
            if (movedKm > 0.025) {
              hasMovedByRealGpsRef.current = true;
              pushTargetCoordinate.current(
                rec.partner_lat,
                rec.partner_lng,
                null,
                null,
                typeof rec.updated_at === "string" ? rec.updated_at : new Date().toISOString()
              );
            }
          }
          const nextCanonical = normalizeCanonicalOrderStatus({
            order_status: typeof rec.order_status === "string" ? rec.order_status : null,
            status: typeof rec.status === "string" ? rec.status : null,
            delivery_status:
              typeof rec.delivery_status === "string" ? rec.delivery_status : null,
          });
          setLiveStatus(nextCanonical);
          if (rec.status_timestamps && typeof rec.status_timestamps === "object") {
            setStatusTimestamps((prev) => ({
              ...prev,
              ...(rec.status_timestamps as Record<string, string>),
            }));
          }
          if (typeof rec.picked_up_at === "string") {
            setStatusTimestamps((prev) => ({
              ...prev,
              picked_up: rec.picked_up_at as string,
            }));
          }
          if (typeof rec.delivered_at === "string") {
            setStatusTimestamps((prev) => ({
              ...prev,
              delivered: rec.delivered_at as string,
            }));
          }
        }
      )
      .subscribe();

    const activeAnimRef = animRef;
    return () => {
      if (activeAnimRef.current?.rafId) {
        cancelAnimationFrame(activeAnimRef.current.rafId);
      }
      supabase.removeChannel(broadcastChannel);
      supabase.removeChannel(dbChannel);
    };
  }, [enabled, orderId]);

  const remainingDistanceKm = useMemo(() => {
    if (!riderState || !destinationPos) return null;
    return calculateDistanceKm(
      { lat: riderState.lat, lng: riderState.lng },
      destinationPos
    );
  }, [riderState, destinationPos]);

  const etaMinutes = useMemo(
    () => estimateEtaMinutes(remainingDistanceKm, riderState?.speedMps),
    [remainingDistanceKm, riderState?.speedMps]
  );

  return {
    riderState,
    liveStatus,
    statusTimestamps,
    realtimeConnected,
    remainingDistanceKm,
    etaMinutes,
  };
}
