"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  KeyRound,
  Phone,
  Receipt,
  Truck,
  X,
} from "lucide-react";
import OrderLiveTrackingMap from "./OrderLiveTrackingMap";
import { useOrderTracking, type CanonicalOrderStatus } from "@/hooks/useOrderTracking";
import { useKisan } from "@/context/KisanContext";
import { fetchRoadRoutePolyline, type LatLngPoint } from "@/lib/trackingUtils";

export interface TrackableOrderData {
  id: string;
  order_code: string;
  shop_id?: string;
  farmer_name: string;
  village: string;
  total_amount: number;
  item_total?: number | null;
  platform_fee?: number | null;
  delivery_fee?: number | null;
  delivery_mode: "delivery" | "pickup";
  status: string;
  order_status?: string | null;
  delivery_status?: string | null;
  status_timestamps?: Record<string, string> | null;
  delivery_otp?: string | null;
  partner_lat?: number | null;
  partner_lng?: number | null;
  buyer_lat?: number | null;
  buyer_lng?: number | null;
  created_at: string;
  agro_shops?: {
    id?: string;
    shop_name?: string;
    phone?: string;
    village?: string;
    lat?: number | null;
    lng?: number | null;
  };
  delivery_partner?: {
    id: string;
    full_name: string;
    phone: string;
    vehicle_type: string;
    vehicle_number: string;
    lat?: number | null;
    lng?: number | null;
  } | null;
}

const TRACKING_STEPS: Array<{ key: CanonicalOrderStatus; label: string }> = [
  { key: "placed", label: "Placed" },
  { key: "accepted", label: "Accepted" },
  { key: "packed", label: "Packed" },
  { key: "picked_up", label: "Picked Up" },
  { key: "out_for_delivery", label: "Out for Delivery" },
  { key: "delivered", label: "Delivered" },
];

const STEP_RANK: Record<string, number> = {
  placed: 0,
  accepted: 1,
  packed: 2,
  picked_up: 3,
  out_for_delivery: 4,
  delivered: 5,
};

function formatTimeShort(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

export default function LiveOrderTrackingSheet({
  order,
  showBuyerOtp = true,
  onClose,
}: {
  order: TrackableOrderData;
  showBuyerOtp?: boolean;
  onClose: () => void;
}) {
  const { location, isSeller, appMode } = useKisan();
  const canShowBuyerOtp = showBuyerOtp && !(isSeller && appMode === "seller");
  const [collapsed, setCollapsed] = useState(false);
  const [billExpanded, setBillExpanded] = useState(false);
  const [roadRoute, setRoadRoute] = useState<LatLngPoint[]>([]);

  const shopLoc = useMemo<LatLngPoint | null>(() => {
    if (
      typeof order.agro_shops?.lat === "number" &&
      typeof order.agro_shops?.lng === "number"
    ) {
      return { lat: order.agro_shops.lat, lng: order.agro_shops.lng };
    }
    if (typeof order.partner_lat === "number" && typeof order.partner_lng === "number") {
      return { lat: order.partner_lat, lng: order.partner_lng };
    }
    if (location?.lat && location?.lon) {
      return { lat: location.lat - 0.011, lng: location.lon - 0.009 };
    }
    return { lat: 18.5204, lng: 73.8567 };
  }, [order.agro_shops?.lat, order.agro_shops?.lng, order.partner_lat, order.partner_lng, location?.lat, location?.lon]);

  const buyerLoc = useMemo<LatLngPoint | null>(() => {
    let raw: LatLngPoint | null = null;
    if (typeof order.buyer_lat === "number" && typeof order.buyer_lng === "number") {
      raw = { lat: order.buyer_lat, lng: order.buyer_lng };
    } else if (location?.lat && location?.lon) {
      raw = { lat: location.lat, lng: location.lon };
    }
    if (
      raw &&
      shopLoc &&
      (Math.abs(raw.lat - shopLoc.lat) > 0.0004 || Math.abs(raw.lng - shopLoc.lng) > 0.0004)
    ) {
      return raw;
    }
    if (shopLoc) {
      return { lat: shopLoc.lat + 0.014, lng: shopLoc.lng + 0.012 };
    }
    return raw;
  }, [order.buyer_lat, order.buyer_lng, location?.lat, location?.lon, shopLoc]);

  useEffect(() => {
    if (!shopLoc || !buyerLoc) return;
    let alive = true;
    void fetchRoadRoutePolyline([shopLoc, buyerLoc]).then((poly) => {
      if (alive) setRoadRoute(poly);
    });
    return () => {
      alive = false;
    };
  }, [shopLoc?.lat, shopLoc?.lng, buyerLoc?.lat, buyerLoc?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  const initialRider = useMemo<LatLngPoint | null>(() => {
    if (typeof order.partner_lat === "number" && typeof order.partner_lng === "number") {
      return { lat: order.partner_lat, lng: order.partner_lng };
    }
    if (
      typeof order.delivery_partner?.lat === "number" &&
      typeof order.delivery_partner?.lng === "number"
    ) {
      return { lat: order.delivery_partner.lat, lng: order.delivery_partner.lng };
    }
    return shopLoc;
  }, [
    order.partner_lat,
    order.partner_lng,
    order.delivery_partner?.lat,
    order.delivery_partner?.lng,
    shopLoc,
  ]);

  const initialCanonical = useMemo(() => {
    if (order.status === "cancelled" || order.status === "rejected") return order.status;
    if (order.status === "delivered" || order.delivery_status === "delivered") return "delivered";
    if (order.delivery_status === "out_for_delivery") return "out_for_delivery";
    if (order.delivery_status === "picked_up") return "picked_up";
    if (order.order_status) return order.order_status;
    if (order.status === "accepted") return "accepted";
    return "placed";
  }, [order.status, order.delivery_status, order.order_status]);

  const {
    riderState,
    liveStatus,
    statusTimestamps,
    realtimeConnected,
    remainingDistanceKm,
    etaMinutes,
  } = useOrderTracking({
    orderId: order.id,
    originPos: shopLoc,
    initialRiderPos: initialRider,
    destinationPos: buyerLoc,
    roadRoute,
    initialOrderStatus: initialCanonical,
    initialTimestamps: order.status_timestamps,
  });

  const activeRank = STEP_RANK[liveStatus] ?? 0;
  const partnerPhone10 = order.delivery_partner?.phone
    ? order.delivery_partner.phone.replace(/\D/g, "").slice(-10)
    : "";

  const deliveryFee = Number(order.delivery_fee ?? 0);
  const platformFee = Number(order.platform_fee ?? 0);
  const itemTotal =
    typeof order.item_total === "number" && order.item_total > 0
      ? order.item_total
      : Math.max(0, Number(order.total_amount || 0) - deliveryFee - platformFee);

  const etaHeadline =
    liveStatus === "delivered"
      ? "Order Delivered"
      : liveStatus === "cancelled" || liveStatus === "rejected"
      ? "Order Cancelled"
      : etaMinutes !== null
      ? `Arriving in ${etaMinutes} mins`
      : liveStatus === "placed" || liveStatus === "accepted" || liveStatus === "packed"
      ? "Preparing at Agro Shop"
      : "Partner on the way";

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#F4FAF0] dark:bg-[#0B120E]">
      {/* Translucent iOS Floating Header */}
      <div className="flex items-center justify-between border-b border-[#DCE8D8]/70 bg-white/85 px-4 py-3 backdrop-blur-xl dark:border-[#26382E] dark:bg-[#101C15]/85">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase leading-[1.4] tracking-wider text-gray-500">
            Live Order Tracking • #{order.order_code}
          </p>
          <h2 className="ios-section-heading truncate text-[#142815] dark:text-[#F1F5F2]">
            {order.agro_shops?.shop_name || "MeKisan Agro Shop"}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close live tracking"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-[#1B2A21] dark:text-gray-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Live Map Region */}
      <div className="relative flex-1 overflow-hidden">
        <OrderLiveTrackingMap
          shopLocation={shopLoc}
          shopName={order.agro_shops?.shop_name || "Shop"}
          buyerLocation={buyerLoc}
          buyerLabel={order.village || "Your Farm"}
          riderState={riderState}
          roadRoute={roadRoute}
          vehicleType={order.delivery_partner?.vehicle_type}
          etaMinutes={liveStatus === "delivered" ? null : etaMinutes}
          remainingDistanceKm={remainingDistanceKm}
          realtimeConnected={realtimeConnected}
          heightClassName="h-full min-h-[260px]"
        />

        {/* Minimalist iOS Collapsible Bottom Sheet */}
        <div
          className={`absolute inset-x-0 bottom-0 mx-auto max-w-lg rounded-t-[28px] border-t border-[#DCE8D8] bg-white/95 px-4 pt-2.5 pb-5 shadow-2xl backdrop-blur-xl transition-all duration-300 dark:border-[#26382E] dark:bg-[#131F18]/95 ${
            collapsed ? "max-h-[108px]" : "max-h-[72vh] overflow-y-auto"
          }`}
        >
          {/* Sheet Drag Handle + Toggle */}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="mx-auto mb-2 flex w-full flex-col items-center gap-1 py-0.5"
          >
            <span className="h-1 w-10 rounded-full bg-gray-300 dark:bg-gray-600" />
            <div className="flex w-full items-center justify-between pt-1">
              <div className="flex items-center gap-2 text-left">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#1B5E20] px-3 py-1 text-xs font-extrabold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                  <Clock className="h-3.5 w-3.5" />
                  {etaHeadline}
                </span>
                {remainingDistanceKm !== null && liveStatus !== "delivered" && (
                  <span className="text-xs font-medium leading-[1.4] text-gray-500">
                    {remainingDistanceKm.toFixed(1)} km away
                  </span>
                )}
              </div>
              <span className="rounded-full bg-gray-100 p-1 text-gray-600 dark:bg-[#1B2A21] dark:text-gray-300">
                {collapsed ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </span>
            </div>
          </button>

          {!collapsed && (
            <div className="space-y-3.5 pt-2">
              {/* 6-Stage Order Status Stepper with Timestamps */}
              <div className="rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3.5 dark:border-[#26382E] dark:bg-[#0B120E]">
                <p className="mb-2.5 text-xs font-medium uppercase leading-[1.4] tracking-wider text-gray-500">
                  Order Journey
                </p>
                <div className="space-y-2.5">
                  {TRACKING_STEPS.map((st, index) => {
                    const completed = index <= activeRank;
                    const isCurrent = index === activeRank;
                    const ts = formatTimeShort(statusTimestamps?.[st.key]);
                    return (
                      <div key={st.key} className="flex items-center justify-between gap-2 text-[15px] leading-[1.55]">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                              completed
                                ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                                : "border border-gray-300 bg-white dark:border-gray-700 dark:bg-[#16221B]"
                            }`}
                          >
                            {completed && <CheckCircle2 className="h-3.5 w-3.5" />}
                          </span>
                          <span
                            className={`font-semibold ${
                              isCurrent
                                ? "text-[#1B5E20] dark:text-[#8BC34A]"
                                : completed
                                ? "text-[#142815] dark:text-[#F1F5F2]"
                                : "text-gray-400"
                            }`}
                          >
                            {st.label}
                          </span>
                        </div>
                        <span className="text-xs font-medium leading-[1.4] text-gray-500">
                          {ts || (completed ? "Done" : "Pending")}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Delivery Partner Card */}
              {order.delivery_partner && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#CBE0C4] bg-white p-3.5 shadow-sm dark:border-[#26382E] dark:bg-[#16221B]">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                      <Truck className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium uppercase leading-[1.4] tracking-wider text-gray-400">
                        MK Delivery Partner
                      </p>
                      <p className="ios-card-title truncate text-[#142815] dark:text-[#F1F5F2]">
                        {order.delivery_partner.full_name}
                      </p>
                      <p className="truncate text-xs font-medium leading-[1.4] text-gray-500">
                        {order.delivery_partner.vehicle_type.toUpperCase()} •{" "}
                        {order.delivery_partner.vehicle_number}
                      </p>
                    </div>
                  </div>
                  {partnerPhone10 && (
                    <a
                      href={`tel:+91${partnerPhone10}`}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[12px] bg-[#1B5E20] px-4 py-2 text-[15px] font-semibold leading-[1.2] text-white shadow-sm dark:bg-[#8BC34A] dark:text-[#0B120E]"
                    >
                      <Phone className="h-4 w-4" />
                      Call
                    </a>
                  )}
                </div>
              )}

              {/* Delivery OTP Strip (Buyer App / Buyer Mode ONLY) */}
              {canShowBuyerOtp && order.delivery_otp && liveStatus !== "delivered" && (
                <div className="flex items-center justify-between rounded-2xl border border-dashed border-[#8BC34A] bg-[#F8FCF6] px-3.5 py-2.5 text-[15px] leading-[1.55] dark:bg-[#0B120E]">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <KeyRound className="h-4 w-4 text-[#1B5E20] dark:text-[#8BC34A]" />
                    Delivery Verification OTP
                  </span>
                  <span className="rounded-lg bg-[#1B5E20] px-2.5 py-1 text-base font-semibold tracking-widest text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                    {order.delivery_otp}
                  </span>
                </div>
              )}

              {/* Collapsible Bill Summary */}
              <div className="rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] px-3.5 py-3 text-[15px] leading-[1.55] dark:border-[#26382E] dark:bg-[#0B120E]">
                <button
                  type="button"
                  onClick={() => setBillExpanded((v) => !v)}
                  className="flex w-full items-center justify-between font-semibold"
                >
                  <span className="flex items-center gap-1.5 text-[#142815] dark:text-[#F1F5F2]">
                    <Receipt className="h-4 w-4 text-[#1B5E20] dark:text-[#8BC34A]" />
                    Bill Total: ₹{Number(order.total_amount).toFixed(0)}
                  </span>
                  <span className="text-xs font-semibold leading-[1.4] text-[#1B5E20] dark:text-[#8BC34A]">
                    {billExpanded ? "Hide" : "Details"}
                  </span>
                </button>
                {billExpanded && (
                  <div className="mt-2.5 space-y-1.5 border-t border-[#DCE8D8] pt-2 text-xs leading-[1.4] dark:border-[#26382E]">
                    <div className="flex justify-between text-gray-600 dark:text-gray-300">
                      <span>Item Total</span>
                      <span className="font-bold">₹{itemTotal.toFixed(0)}</span>
                    </div>
                    <div className="flex justify-between text-gray-600 dark:text-gray-300">
                      <span>Delivery Fee</span>
                      <span className="font-bold">
                        {deliveryFee > 0 ? `₹${deliveryFee.toFixed(0)}` : "FREE"}
                      </span>
                    </div>
                    <div className="flex justify-between text-gray-600 dark:text-gray-300">
                      <span>Platform Fee</span>
                      <span className="font-bold">₹{platformFee.toFixed(0)}</span>
                    </div>
                    <div className="flex justify-between border-t border-[#DCE8D8] pt-1 font-extrabold text-[#1B5E20] dark:border-[#26382E] dark:text-[#8BC34A]">
                      <span>Grand Total</span>
                      <span>₹{Number(order.total_amount).toFixed(0)}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
