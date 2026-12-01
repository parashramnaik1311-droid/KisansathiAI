"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  Navigation,
  Package,
  Phone,
  Radio,
  RefreshCw,
  ShoppingBag,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { useKisan } from "@/context/KisanContext";

interface OrderItemRow {
  name?: string;
  quantity?: number;
  price?: number;
  pack_size?: string;
}

interface BuyerOrderRow {
  id: string;
  order_code: string;
  farmer_name: string;
  mobile?: string;
  village: string;
  items?: OrderItemRow[];
  total_amount: number;
  delivery_mode: "delivery" | "pickup";
  status: string;
  delivery_partner_id?: string | null;
  delivery_status?: string | null;
  delivery_fee?: number | null;
  delivery_otp?: string | null;
  partner_lat?: number | null;
  partner_lng?: number | null;
  payment_collected?: boolean;
  payment_method?: string | null;
  cancel_reason?: string | null;
  cancelled_by?: string | null;
  created_at: string;
  agro_shops?: { shop_name: string; phone?: string; village?: string };
  delivery_partner?: {
    id: string;
    full_name: string;
    phone: string;
    vehicle_type: string;
    vehicle_number: string;
  } | null;
}

type FilterTab = "all" | "active" | "delivered" | "cancelled";

export default function MyOrdersPage() {
  const { accessToken, triggerNotificationSync, t } = useKisan();
  const buyerCancelReasons: string[] = Array.isArray(t.buyerCancelReasons)
    ? t.buyerCancelReasons
    : [];
  const [orders, setOrders] = useState<BuyerOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<FilterTab>("all");

  // Buyer mandatory-reason cancel modal state
  const [cancelTarget, setCancelTarget] = useState<BuyerOrderRow | null>(null);
  const [selectedReason, setSelectedReason] = useState<string>(buyerCancelReasons[0]);
  const [customReason, setCustomReason] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelErr, setCancelErr] = useState<string | null>(null);

  const loadOrders = useCallback(
    async (silent = false) => {
      if (!accessToken) {
        try {
          const cached = localStorage.getItem("kisan_orders_cache_v2");
          if (cached) setOrders(JSON.parse(cached));
        } catch {}
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const res = await fetch("/api/orders", {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && Array.isArray(json.orders)) {
          setOrders(json.orders);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [accessToken]
  );

  useEffect(() => {
    void loadOrders(false);
  }, [loadOrders]);

  useEffect(() => {
    const onLive = () => void loadOrders(true);
    window.addEventListener("kisan-live-sync", onLive);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadOrders(true);
      }
    }, 4000);
    return () => {
      window.removeEventListener("kisan-live-sync", onLive);
      window.clearInterval(timer);
    };
  }, [loadOrders]);

  const handleConfirmBuyerCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    const isOther = selectedReason === buyerCancelReasons[buyerCancelReasons.length - 1];
    const finalReason = isOther ? customReason.trim() : selectedReason;
    if (!finalReason || finalReason.length < 3) {
      setCancelErr(t.reasonValidationErr);
      return;
    }
    setCancelBusy(true);
    setCancelErr(null);
    try {
      const res = await fetch("/api/orders", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          id: cancelTarget.id,
          status: "cancelled",
          cancel_reason: finalReason,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Failed to cancel order");
      }
      setCancelTarget(null);
      setCustomReason("");
      await loadOrders(true);
      void triggerNotificationSync();
    } catch (err) {
      setCancelErr(err instanceof Error ? err.message : "Failed to cancel order");
    } finally {
      setCancelBusy(false);
    }
  };

  const filtered = orders.filter((o) => {
    if (tab === "active") return !["delivered", "cancelled", "rejected"].includes(o.status);
    if (tab === "delivered") return o.status === "delivered" || o.delivery_status === "delivered";
    if (tab === "cancelled") return o.status === "cancelled" || o.status === "rejected";
    return true;
  });

  const zomatoSteps = [
    t.stepOrderSent,
    t.stepShopAccepted,
    t.stepPartnerAssigned,
    t.stepOnTheWay,
    t.stepDelivered,
  ];

  return (
    <div className="bg-transparent text-[#142815] dark:text-[#F1F5F2]">
      <PageHeader
        title={t.myOrdersLabel}
        subtitle={t.medOrdersHeading}
        backHref="/"
      />

      <div className="space-y-4 px-4 pt-4 lg:px-0">
        {/* Filter Tabs + Refresh */}
        <div className="flex items-center justify-between gap-2">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {(
              [
                { id: "all", label: `${t.allOrdersTab} (${orders.length})` },
                { id: "active", label: t.activeOrdersTab },
                { id: "delivered", label: t.deliveredOrdersTab },
                { id: "cancelled", label: t.cancelledOrdersTab },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                  tab === item.id
                    ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                    : "border border-[#DCE8D8] bg-white text-[#142815] dark:border-[#26382E] dark:bg-[#16221B] dark:text-gray-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadOrders(false)}
            aria-label="Refresh Orders"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#DCE8D8] bg-white text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {loading && orders.length === 0 ? (
          <div className="flex items-center justify-center rounded-[24px] border border-[#DCE8D8] bg-white p-8 dark:border-[#26382E] dark:bg-[#16221B]">
            <Loader2 className="h-6 w-6 animate-spin text-[#1B5E20] dark:text-[#8BC34A]" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="space-y-3 rounded-[24px] border border-dashed border-[#CBE0C4] bg-white p-6 text-center dark:border-[#26382E] dark:bg-[#16221B]">
            <ShoppingBag className="mx-auto h-8 w-8 text-[#1B5E20] dark:text-[#8BC34A]" />
            <p className="text-sm font-extrabold">{t.noOrdersInTabTitle}</p>
            <p className="text-xs text-gray-500">{t.noOrdersInTabDesc}</p>
            <Link
              href="/bookings"
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-4 py-2 text-xs font-extrabold text-white"
            >
              {t.orderFromAgroShopBtn}
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((ord) => {
              const isDelivery = ord.delivery_mode === "delivery";
              const isTerminalFail = ord.status === "rejected" || ord.status === "cancelled";
              const ds = ord.delivery_status;
              const stepIdx =
                ord.status === "delivered" || ds === "delivered"
                  ? 4
                  : ds === "picked_up" || ds === "out_for_delivery"
                  ? 3
                  : ds === "assigned"
                  ? 2
                  : ord.status === "accepted"
                  ? 1
                  : 0;
              const canBuyerCancel =
                !isTerminalFail &&
                ord.status !== "delivered" &&
                ds !== "out_for_delivery" &&
                ds !== "delivered";
              const partnerPhone10 = ord.delivery_partner?.phone
                ? ord.delivery_partner.phone.replace(/\D/g, "").slice(-10)
                : "";
              const hasLiveCoords =
                typeof ord.partner_lat === "number" && typeof ord.partner_lng === "number";

              return (
                <div
                  key={ord.id}
                  className="rounded-[24px] border border-[#DCE8D8] bg-white p-4 text-xs shadow-sm dark:border-[#26382E] dark:bg-[#16221B]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-[#142815] dark:text-[#F1F5F2]">
                        {ord.order_code} • {ord.agro_shops?.shop_name || "Krushi Seva Kendra"}
                      </p>
                      <p className="mt-0.5 text-[11px] text-gray-500">
                        ₹{ord.total_amount} • {ord.delivery_mode.toUpperCase()} •{" "}
                        {ord.payment_collected ? t.paidOnlineUpiLabel : t.codLabel}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                        isTerminalFail
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                          : stepIdx === 4
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]"
                      }`}
                    >
                      {isTerminalFail
                        ? ord.status === "rejected"
                          ? t.statusRejectedLabel
                          : t.statusCancelledLabel
                        : isDelivery
                        ? zomatoSteps[stepIdx]
                        : ord.status}
                    </span>
                  </div>

                  {/* Items list */}
                  {Array.isArray(ord.items) && ord.items.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {ord.items.map((it, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#F5F7F5] px-2 py-1 text-[10.5px] font-bold dark:bg-[#0B120E]"
                        >
                          <Package className="h-3 w-3 text-[#1B5E20] dark:text-[#8BC34A]" />
                          {it.name} × {it.quantity || 1}
                          {it.price ? ` (₹${it.price})` : ""}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Cancellation Reason Banner */}
                  {isTerminalFail && (
                    <div className="mt-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
                      {t.cancelReasonPrefix} (
                      {ord.cancelled_by === "partner"
                        ? t.cancelledByPartner
                        : ord.cancelled_by === "seller"
                        ? t.cancelledBySeller
                        : t.cancelledByBuyer}
                      ): {ord.cancel_reason || t.noCancelReasonProvided}
                    </div>
                  )}

                  {/* Delivered Clean Strip (No old tracking bars after delivery) */}
                  {!isTerminalFail && stepIdx === 4 && (
                    <div className="mt-2.5 flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-[11px] font-extrabold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <span>{t.orderDeliveredSafeMsg}</span>
                      {ord.delivery_partner && (
                        <span className="text-[10px] font-bold">{ord.delivery_partner.full_name}</span>
                      )}
                    </div>
                  )}

                  {/* Zomato 5-step Live Stepper ONLY while active (not delivered / cancelled) */}
                  {isDelivery && !isTerminalFail && stepIdx < 4 && (
                    <div className="mt-3 space-y-2.5">
                      <div className="grid grid-cols-5 gap-1">
                        {zomatoSteps.map((label, i) => (
                          <div key={label} className="text-center">
                            <div
                              className={`h-1.5 rounded-full ${
                                i <= stepIdx
                                  ? "bg-[#1B5E20] dark:bg-[#8BC34A]"
                                  : "bg-gray-200 dark:bg-[#26382E]"
                              }`}
                            />
                            <p
                              className={`mt-1 truncate text-[8.5px] font-bold ${
                                i <= stepIdx
                                  ? "text-[#1B5E20] dark:text-[#8BC34A]"
                                  : "text-gray-400"
                              }`}
                            >
                              {label}
                            </p>
                          </div>
                        ))}
                      </div>

                      {ord.status === "accepted" && !ord.delivery_partner && (
                        <p className="flex items-center gap-1.5 rounded-xl bg-[#F8FCF6] px-2.5 py-1.5 text-[10.5px] font-bold text-[#1B5E20] dark:bg-[#0B120E] dark:text-[#A5D6A7]">
                          <Radio className="h-3.5 w-3.5 shrink-0 animate-pulse" />
                          {t.findingPartnerMsg}
                        </p>
                      )}

                      {ord.delivery_partner && (
                        <div className="rounded-xl border border-[#CBE0C4] bg-[#F1F8E9]/80 p-2.5 dark:border-[#2E7D32]/50 dark:bg-[#102016]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="flex items-center gap-1 font-extrabold text-[#14532D] dark:text-[#A5D6A7]">
                                <Truck className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">
                                  {ord.delivery_partner.full_name} •{" "}
                                  {ord.delivery_partner.vehicle_type.toUpperCase()} (
                                  {ord.delivery_partner.vehicle_number})
                                </span>
                              </p>
                              <p className="text-[10px] font-bold text-gray-600 dark:text-gray-300">
                                {ds === "assigned"
                                  ? t.partnerOnWayToShopMsg
                                  : ds === "picked_up"
                                  ? t.partnerPickedUpMsg
                                  : ds === "out_for_delivery"
                                  ? t.partnerOutForDelMsg
                                  : t.partnerActiveMsg}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {partnerPhone10 && (
                                <a
                                  href={`tel:+91${partnerPhone10}`}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#1B5E20] px-2.5 py-1 text-[10px] font-extrabold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                                >
                                  <Phone className="h-3 w-3" />
                                  {t.callNowBtn}
                                </a>
                              )}
                              {hasLiveCoords && (
                                <a
                                  href={`https://www.google.com/maps?q=${ord.partner_lat},${ord.partner_lng}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#1B5E20] bg-white px-2.5 py-1 text-[10px] font-extrabold text-[#1B5E20] dark:bg-[#0B120E] dark:text-[#8BC34A]"
                                >
                                  <Navigation className="h-3 w-3" />
                                  {t.liveMapBtn}
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {ord.delivery_otp && (
                        <div className="flex items-center justify-between rounded-xl border border-dashed border-[#8BC34A] bg-[#F8FCF6] px-2.5 py-1.5 text-[10.5px] dark:bg-[#0B120E]">
                          <span className="flex items-center gap-1 font-bold text-[#142815] dark:text-gray-200">
                            <KeyRound className="h-3.5 w-3.5 text-[#1B5E20] dark:text-[#8BC34A]" />
                            {t.shareOtpBuyerLabel}
                          </span>
                          <span className="rounded-lg bg-[#1B5E20] px-2 py-0.5 text-xs font-extrabold tracking-widest text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                            {ord.delivery_otp}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Footer Actions: Buyer Cancel strictly before Out for Delivery */}
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-gray-100 pt-2.5 dark:border-[#26382E]">
                    <span className="text-[10px] text-gray-500">
                      {new Date(ord.created_at).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    {canBuyerCancel ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedReason(buyerCancelReasons[0]);
                          setCustomReason("");
                          setCancelErr(null);
                          setCancelTarget(ord);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-[10.5px] font-extrabold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        {t.cancelOrderBtn}
                      </button>
                    ) : !isTerminalFail && ds === "out_for_delivery" ? (
                      <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                        {t.outForDeliveryCancelLocked}
                      </span>
                    ) : stepIdx === 4 ? (
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t.stepDelivered}
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Buyer Mandatory Cancel Reason Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center">
          <form
            onSubmit={handleConfirmBuyerCancel}
            className="w-full max-w-md rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">
                {t.cancelOrderModalTitle} ({cancelTarget.order_code})
              </h3>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="rounded-full bg-gray-100 p-1.5 text-gray-600 dark:bg-[#0B120E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-gray-500">{t.cancelReasonMandatoryHint}</p>

            <div className="mt-3 space-y-2">
              {buyerCancelReasons.map((r) => (
                <label
                  key={r}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-xs font-bold ${
                    selectedReason === r
                      ? "border-[#1B5E20] bg-[#E8F5E9] text-[#1B5E20] dark:border-[#8BC34A] dark:bg-[#0B120E] dark:text-[#8BC34A]"
                      : "border-[#DCE8D8] bg-[#F8FCF6] dark:border-[#26382E] dark:bg-[#0B120E]"
                  }`}
                >
                  <input
                    type="radio"
                    name="buyerCancelReason"
                    checked={selectedReason === r}
                    onChange={() => setSelectedReason(r)}
                  />
                  <span>{r}</span>
                </label>
              ))}

              {selectedReason === buyerCancelReasons[buyerCancelReasons.length - 1] && (
                <textarea
                  rows={2}
                  required
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  placeholder={t.writeCancelReasonPlaceholder}
                  className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
              )}
            </div>

            {cancelErr && (
              <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                {cancelErr}
              </p>
            )}

            <button
              type="submit"
              disabled={cancelBusy}
              className="mt-4 w-full rounded-2xl bg-rose-600 py-3 text-xs font-extrabold text-white shadow disabled:opacity-60"
            >
              {cancelBusy ? t.cancellingLabel : t.confirmCancelBtn}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
