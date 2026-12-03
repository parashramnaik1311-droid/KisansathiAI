"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Camera,
  CheckCircle2,
  KeyRound,
  Loader2,
  MapPin,
  MessageCircle,
  MessageSquare,
  Navigation,
  Package,
  Phone,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShoppingBag,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import LiveOrderTrackingSheet, {
  type TrackableOrderData,
} from "@/components/LiveOrderTrackingSheet";
import { useKisan } from "@/context/KisanContext";
import { compressImageFile } from "@/lib/compressImage";

interface OrderItemRow {
  id?: string;
  name?: string;
  technical_name?: string;
  quantity?: number;
  price?: number;
  pack_size?: string;
}

interface BuyerOrderRow extends TrackableOrderData {
  mobile?: string;
  items?: OrderItemRow[];
  payment_collected?: boolean;
  payment_method?: string | null;
  cancel_reason?: string | null;
  cancelled_by?: string | null;
  buyer_lat?: number | null;
  buyer_lng?: number | null;
  delivery_partner_id?: string | null;
  order_status?: string | null;
  status_timestamps?: Record<string, string> | null;
  item_total?: number | null;
  platform_fee?: number | null;
  cancellation_fee?: number | null;
  fraud_flagged?: boolean | null;
}

interface OrderRefundRow {
  id: string;
  order_id: string;
  reason_code: "DAMAGED_ITEM" | "WRONG_ITEM" | "MISSING_ITEM";
  proof_photo_url: string;
  refund_amount: number;
  status: string;
  created_at: string;
}

interface OrderPageEnquiry {
  id: string;
  enquiry_code: string;
  target_type?: "provider" | "shop";
  target_name: string;
  seller_phone?: string;
  buyer_name: string;
  buyer_phone: string;
  village: string;
  message: string;
  channel?: string;
  status: string;
  created_at: string;
  direction?: "incoming" | "sent";
}

type FilterTab = "all" | "active" | "delivered" | "cancelled" | "enquiries";

function formatEnquiryBadgeCls(status: string): string {
  if (status === "contacted") {
    return "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300";
  }
  if (status === "resolved") {
    return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300";
  }
  if (status === "closed") {
    return "bg-gray-200 text-gray-700 dark:bg-gray-800 dark:text-gray-300";
  }
  return "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300";
}

export default function MyOrdersPage() {
  const router = useRouter();
  const { accessToken, isSeller, appMode, triggerNotificationSync, t } = useKisan();
  const isSellerMode = isSeller && appMode === "seller";
  const buyerCancelReasons: string[] = Array.isArray(t.buyerCancelReasons)
    ? t.buyerCancelReasons
    : [];
  const [orders, setOrders] = useState<BuyerOrderRow[]>([]);
  const [enquiries, setEnquiries] = useState<OrderPageEnquiry[]>([]);
  const [refundsMap, setRefundsMap] = useState<Record<string, OrderRefundRow>>({});
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<FilterTab>("all");
  const [enqBusyId, setEnqBusyId] = useState<string | null>(null);
  const [trackingOrder, setTrackingOrder] = useState<BuyerOrderRow | null>(null);

  // Buyer mandatory-reason cancel modal state
  const [cancelTarget, setCancelTarget] = useState<BuyerOrderRow | null>(null);
  const [selectedReason, setSelectedReason] = useState<string>(buyerCancelReasons[0]);
  const [customReason, setCustomReason] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelErr, setCancelErr] = useState<string | null>(null);

  // Buyer photo-proof return / refund modal state
  const [refundTarget, setRefundTarget] = useState<BuyerOrderRow | null>(null);
  const [refundReasonCode, setRefundReasonCode] = useState<
    "DAMAGED_ITEM" | "WRONG_ITEM" | "MISSING_ITEM"
  >("DAMAGED_ITEM");
  const [refundDesc, setRefundDesc] = useState("");
  const [refundPhoto, setRefundPhoto] = useState("");
  const [refundBusy, setRefundBusy] = useState(false);
  const [refundErr, setRefundErr] = useState<string | null>(null);

  // Support deep link `/orders?tab=enquiries`
  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const qTab = sp.get("tab");
      if (
        qTab === "enquiries" ||
        qTab === "active" ||
        qTab === "delivered" ||
        qTab === "cancelled"
      ) {
        setTab(qTab);
      }
    }
  }, []);

  const loadOrdersAndEnquiries = useCallback(
    async (silent = false) => {
      const ordCacheKey = isSellerMode ? "kisan_seller_orders_cache_v1" : "kisan_orders_cache_v2";
      let hadCache = false;
      try {
        const cached = localStorage.getItem(ordCacheKey);
        if (cached) {
          const parsedOrd = JSON.parse(cached);
          if (Array.isArray(parsedOrd)) {
            setOrders(parsedOrd);
            hadCache = true;
          }
        }
        const cachedEnq = localStorage.getItem("kisan_enquiries_cache_v1");
        if (cachedEnq) {
          const parsedEnq = JSON.parse(cachedEnq);
          if (Array.isArray(parsedEnq)) {
            setEnquiries(parsedEnq);
            hadCache = true;
          }
        }
      } catch {}

      if (hadCache) {
        setLoading(false);
      } else if (!silent) {
        setLoading(true);
      }

      if (!accessToken) {
        setLoading(false);
        return;
      }
      try {
        const headers = { Authorization: `Bearer ${accessToken}` };
        const ordersEndpoint = isSellerMode ? "/api/orders?scope=seller" : "/api/orders";
        const reqs: Promise<Response>[] = [
          fetch(ordersEndpoint, { headers, cache: "no-store" }),
          fetch("/api/enquiries", { headers, cache: "no-store" }),
          fetch("/api/refunds", { headers, cache: "no-store" }),
        ];
        if (isSeller) {
          reqs.push(fetch("/api/enquiries?scope=seller", { headers, cache: "no-store" }));
        }
        const responses = await Promise.all(reqs);
        const jsons = await Promise.all(responses.map((r) => r.json().catch(() => ({}))));

        if (responses[2]?.ok && Array.isArray(jsons[2]?.refunds)) {
          const rMap: Record<string, OrderRefundRow> = {};
          for (const rf of jsons[2].refunds as OrderRefundRow[]) {
            if (rf.order_id && !rMap[rf.order_id]) rMap[rf.order_id] = rf;
          }
          setRefundsMap(rMap);
        }

        if (responses[0]?.ok && Array.isArray(jsons[0]?.orders)) {
          setOrders(jsons[0].orders);
          try {
            localStorage.setItem(ordCacheKey, JSON.stringify(jsons[0].orders.slice(0, 25)));
          } catch {}
          setTrackingOrder((curr) => {
            if (!curr) return null;
            return jsons[0].orders.find((o: BuyerOrderRow) => o.id === curr.id) || curr;
          });
        }

        const mergedEnq = new Map<string, OrderPageEnquiry>();
        if (isSeller && responses[3]?.ok && Array.isArray(jsons[3]?.enquiries)) {
          for (const e of jsons[3].enquiries as OrderPageEnquiry[]) {
            mergedEnq.set(e.id, { ...e, direction: "incoming" });
          }
        }
        if (responses[1]?.ok && Array.isArray(jsons[1]?.enquiries)) {
          for (const e of jsons[1].enquiries as OrderPageEnquiry[]) {
            if (!mergedEnq.has(e.id)) {
              mergedEnq.set(e.id, { ...e, direction: "sent" });
            }
          }
        }
        const combined = Array.from(mergedEnq.values()).sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        setEnquiries(combined);
        try {
          localStorage.setItem("kisan_enquiries_cache_v1", JSON.stringify(combined.slice(0, 30)));
        } catch {}
      } finally {
        setLoading(false);
      }
    },
    [accessToken, isSeller, isSellerMode]
  );

  useEffect(() => {
    void loadOrdersAndEnquiries(false);
  }, [loadOrdersAndEnquiries]);

  useEffect(() => {
    const onLive = () => void loadOrdersAndEnquiries(true);
    window.addEventListener("kisan-live-sync", onLive);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadOrdersAndEnquiries(true);
      }
    }, 4000);
    return () => {
      window.removeEventListener("kisan-live-sync", onLive);
      window.clearInterval(timer);
    };
  }, [loadOrdersAndEnquiries]);

  const handleUpdateEnquiryStatus = async (id: string, status: string) => {
    if (!accessToken) return;
    setEnqBusyId(id);
    try {
      const res = await fetch("/api/enquiries", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ id, status }),
      });
      if (res.ok) {
        setEnquiries((prev) =>
          prev.map((e) => (e.id === id ? { ...e, status } : e))
        );
        void triggerNotificationSync();
      }
    } finally {
      setEnqBusyId(null);
    }
  };

  const handleOrderAgain = (ord: BuyerOrderRow) => {
    const shopId = ord.shop_id || ord.agro_shops?.id;
    if (!shopId || !Array.isArray(ord.items) || ord.items.length === 0) return;
    try {
      localStorage.setItem(
        "kisan_reorder_draft_v1",
        JSON.stringify({
          shopId,
          shopName: ord.agro_shops?.shop_name || "Krushi Seva Kendra",
          phone: ord.agro_shops?.phone || "",
          village: ord.agro_shops?.village || ord.village || "",
          lat: ord.agro_shops?.lat ?? null,
          lng: ord.agro_shops?.lng ?? null,
          deliveryMode: ord.delivery_mode === "pickup" ? "pickup" : "delivery",
          farmerName: ord.farmer_name || "",
          mobile: ord.mobile || "",
          items: ord.items.map((it) => ({
            id: it.id || "",
            name: String(it.name || ""),
            technical_name: String(it.technical_name || ""),
            pack_size: String(it.pack_size || ""),
            quantity: Math.max(1, Number(it.quantity || 1)),
            price: Number(it.price || 0),
          })),
          createdAt: Date.now(),
        })
      );
    } catch {}
    router.push(`/bookings?reorder=1&shopId=${encodeURIComponent(shopId)}`);
  };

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
      await loadOrdersAndEnquiries(true);
      void triggerNotificationSync();
    } catch (err) {
      setCancelErr(err instanceof Error ? err.message : "Failed to cancel order");
    } finally {
      setCancelBusy(false);
    }
  };

  const handleConfirmRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget || !accessToken) return;
    if (!refundPhoto) {
      setRefundErr("Clear photo proof of the damaged, wrong, or missing item is mandatory.");
      return;
    }
    setRefundBusy(true);
    setRefundErr(null);
    try {
      const res = await fetch("/api/refunds", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          order_id: refundTarget.id,
          reason_code: refundReasonCode,
          description: refundDesc.trim(),
          proof_photo_url: refundPhoto,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Failed to submit refund request");
      }
      setRefundTarget(null);
      setRefundPhoto("");
      setRefundDesc("");
      await loadOrdersAndEnquiries(true);
    } catch (err) {
      setRefundErr(err instanceof Error ? err.message : "Failed to submit refund request");
    } finally {
      setRefundBusy(false);
    }
  };

  const filteredOrders = orders
    .filter((o) => {
      if (tab === "enquiries") return false;
      if (tab === "active") return !["delivered", "cancelled", "rejected"].includes(o.status);
      if (tab === "delivered") return o.status === "delivered" || o.delivery_status === "delivered";
      if (tab === "cancelled") return o.status === "cancelled" || o.status === "rejected";
      return true;
    })
    .sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

  const showEnquiries = tab === "all" || tab === "enquiries";

  const zomatoSteps = [
    t.stepOrderSent,
    t.stepShopAccepted,
    "Packed",
    t.stepPartnerAssigned,
    t.stepOnTheWay,
    t.stepDelivered,
  ];

  return (
    <div className="bg-transparent text-[#142815] dark:text-[#F1F5F2]">
      <PageHeader
        title={t.myOrdersLabel}
        subtitle={`${t.medOrdersHeading} & ${t.tabEnquiries}`}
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
                { id: "enquiries", label: `${t.tabEnquiries} (${enquiries.length})` },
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
            onClick={() => void loadOrdersAndEnquiries(false)}
            aria-label="Refresh Orders and Enquiries"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#DCE8D8] bg-white text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {tab !== "enquiries" && loading && orders.length === 0 ? (
          <div className="flex items-center justify-center rounded-[24px] border border-[#DCE8D8] bg-white p-8 dark:border-[#26382E] dark:bg-[#16221B]">
            <Loader2 className="h-6 w-6 animate-spin text-[#1B5E20] dark:text-[#8BC34A]" />
          </div>
        ) : tab !== "enquiries" && filteredOrders.length === 0 ? (
          <div className="space-y-3 rounded-[24px] border border-dashed border-[#CBE0C4] bg-white p-6 text-center dark:border-[#26382E] dark:bg-[#16221B]">
            <ShoppingBag className="mx-auto h-8 w-8 text-[#1B5E20] dark:text-[#8BC34A]" />
            <p className="ios-card-title">{t.noOrdersInTabTitle}</p>
            <p className="ios-body text-gray-500">{t.noOrdersInTabDesc}</p>
            <Link
              href="/bookings"
              className="ios-btn-primary bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-5 text-white"
            >
              {t.orderFromAgroShopBtn}
            </Link>
          </div>
        ) : tab !== "enquiries" ? (
          <div className="space-y-3">
            {filteredOrders.map((ord) => {
              const isDelivery = ord.delivery_mode === "delivery";
              const isTerminalFail = ord.status === "rejected" || ord.status === "cancelled";
              const ds = ord.delivery_status;
              const os = ord.order_status;
              const stepIdx =
                ord.status === "delivered" || ds === "delivered" || os === "delivered"
                  ? 5
                  : ds === "out_for_delivery" || os === "out_for_delivery"
                  ? 4
                  : ds === "picked_up" || os === "picked_up" || ds === "assigned"
                  ? 3
                  : os === "packed"
                  ? 2
                  : ord.status === "accepted" || os === "accepted"
                  ? 1
                  : 0;
              const isDispatched =
                ds === "picked_up" ||
                ds === "out_for_delivery" ||
                os === "picked_up" ||
                os === "out_for_delivery";
              const canBuyerCancel =
                !isSellerMode &&
                !isTerminalFail &&
                ord.status !== "delivered" &&
                ds !== "delivered" &&
                !isDispatched;
              const existingRefund = refundsMap[ord.id];
              const partnerPhone10 = ord.delivery_partner?.phone
                ? ord.delivery_partner.phone.replace(/\D/g, "").slice(-10)
                : "";

              const fee = Number(ord.delivery_fee ?? 0);
              const platformFee = Number(ord.platform_fee ?? 0);
              const itemTotal =
                typeof ord.item_total === "number" && ord.item_total > 0
                  ? ord.item_total
                  : Math.max(0, Number(ord.total_amount || 0) - fee - platformFee);

              return (
                <div
                  key={ord.id}
                  className="rounded-[24px] border border-[#DCE8D8] bg-white p-4 text-[15px] leading-[1.55] shadow-sm dark:border-[#26382E] dark:bg-[#16221B]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="ios-card-title truncate text-[#142815] dark:text-[#F1F5F2]">
                        {ord.order_code} • {ord.agro_shops?.shop_name || "Krushi Seva Kendra"}
                      </p>
                      <p className="mt-0.5 text-xs font-medium leading-[1.4] text-gray-500">
                        {`${t.itemsSubtotalLabel || "Items"} ₹${itemTotal}`} +{" "}
                        {`${t.deliveryFeeLabel || "Delivery"} ₹${fee}`} +{" "}
                        {`Platform Fee ₹${platformFee}`} ={" "}
                        <strong className="text-[#142815] dark:text-[#F1F5F2]">
                          ₹{ord.total_amount}
                        </strong>{" "}
                        •{" "}
                        {ord.payment_method === "wallet"
                          ? t.paidViaWalletLabel
                          : ord.payment_collected
                          ? t.paidOnlineUpiLabel
                          : t.codLabel}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] font-medium uppercase leading-[1.2] ${
                        isTerminalFail
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                          : stepIdx === 5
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
                          className="inline-flex items-center gap-1 rounded-lg bg-[#F5F7F5] px-2.5 py-1 text-xs font-medium leading-[1.4] dark:bg-[#0B120E]"
                        >
                          <Package className="h-3.5 w-3.5 text-[#1B5E20] dark:text-[#8BC34A]" />
                          {it.name} × {it.quantity || 1}
                          {it.price ? ` (₹${it.price})` : ""}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Delivered Clean Strip */}
                  {!isTerminalFail && stepIdx === 5 && (
                    <div className="mt-2.5 flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold leading-[1.4] text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <span>{t.orderDeliveredSafeMsg}</span>
                      {ord.delivery_partner && (
                        <span className="text-xs font-medium">{ord.delivery_partner.full_name}</span>
                      )}
                    </div>
                  )}

                  {/* Zomato 6-Step Live Stepper + Live Map Button */}
                  {isDelivery && !isTerminalFail && stepIdx < 5 && (
                    <div className="mt-3 space-y-2.5">
                      <div className="grid grid-cols-6 gap-1">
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
                              className={`mt-1 truncate text-xs leading-[1.4] font-medium leading-[1.2] ${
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
                        <p className="flex items-center gap-1.5 rounded-xl bg-[#F8FCF6] px-3 py-2 text-xs font-medium leading-[1.4] text-[#1B5E20] dark:bg-[#0B120E] dark:text-[#A5D6A7]">
                          <Radio className="h-3.5 w-3.5 shrink-0 animate-pulse" />
                          {t.findingPartnerMsg}
                        </p>
                      )}

                      {ord.delivery_partner && (
                        <div className="rounded-xl border border-[#CBE0C4] bg-[#F1F8E9]/80 p-3 dark:border-[#2E7D32]/50 dark:bg-[#102016]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="flex items-center gap-1 text-base font-semibold leading-[1.4] text-[#14532D] dark:text-[#A5D6A7]">
                                <Truck className="h-4 w-4 shrink-0" />
                                <span className="truncate">
                                  {ord.delivery_partner.full_name} •{" "}
                                  {ord.delivery_partner.vehicle_type.toUpperCase()} (
                                  {ord.delivery_partner.vehicle_number})
                                </span>
                              </p>
                              <p className="text-xs font-medium leading-[1.4] text-gray-600 dark:text-gray-300">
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
                                  className="inline-flex min-h-[40px] items-center gap-1 rounded-[12px] bg-[#1B5E20] px-3 py-1.5 text-xs font-semibold leading-[1.2] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                                >
                                  <Phone className="h-3.5 w-3.5" />
                                  {t.callNowBtn}
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Live Moving Rider Map Sheet Trigger */}
                      <button
                        type="button"
                        onClick={() => setTrackingOrder(ord)}
                        className="ios-btn-primary w-full bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-4 text-white shadow-sm transition active:scale-[0.99]"
                      >
                        <Navigation className="h-4 w-4" />
                        <span>Live Map &amp; Rider Tracking</span>
                      </button>

                      {!isSellerMode && ord.delivery_otp && (
                        <div className="flex items-center justify-between rounded-xl border border-dashed border-[#8BC34A] bg-[#F8FCF6] px-3 py-2 text-xs leading-[1.4] dark:bg-[#0B120E]">
                          <span className="flex items-center gap-1 font-medium text-[#142815] dark:text-gray-200">
                            <KeyRound className="h-3.5 w-3.5 text-[#1B5E20] dark:text-[#8BC34A]" />
                            {t.shareOtpBuyerLabel}
                          </span>
                          <span className="rounded-lg bg-[#1B5E20] px-2.5 py-1 text-[15px] font-semibold tracking-widest text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                            {ord.delivery_otp}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Footer Actions: Buyer Cancel strictly before Out for Delivery + Order Again */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-2.5 dark:border-[#26382E]">
                    <span className="text-xs font-normal leading-[1.4] text-gray-500">
                      {new Date(ord.created_at).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {canBuyerCancel ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedReason(buyerCancelReasons[0]);
                            setCustomReason("");
                            setCancelErr(null);
                            setCancelTarget(ord);
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-[12px] border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold leading-[1.2] text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          {t.cancelOrderBtn}
                        </button>
                      ) : !isTerminalFail && isDispatched ? (
                        <span className="text-xs font-medium leading-[1.4] text-amber-700 dark:text-amber-300">
                          {t.outForDeliveryCancelLocked}
                        </span>
                      ) : stepIdx === 5 ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold leading-[1.4] text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {t.stepDelivered}
                        </span>
                      ) : null}

                      {!isSellerMode && !isTerminalFail && stepIdx === 5 && (
                        existingRefund ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                            <ShieldAlert className="h-3.5 w-3.5" />
                            Refund ({existingRefund.reason_code.replace("_", " ")}): {existingRefund.status}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundTarget(ord);
                              setRefundReasonCode("DAMAGED_ITEM");
                              setRefundDesc("");
                              setRefundPhoto("");
                              setRefundErr(null);
                            }}
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-[12px] border border-amber-400 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
                          >
                            <Camera className="h-3.5 w-3.5" />
                            <span>Return / Refund</span>
                          </button>
                        )
                      )}

                      {!isSellerMode &&
                        Boolean(ord.shop_id || ord.agro_shops?.id) &&
                        Array.isArray(ord.items) &&
                        ord.items.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleOrderAgain(ord)}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[12px] bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-3.5 py-1.5 text-xs font-bold leading-[1.2] text-white shadow-sm transition hover:opacity-95 active:scale-[0.98]"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>{t.orderAgainBtn}</span>
                          </button>
                        )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        {/* Enquiries Section inside My Orders (ALWAYS below Latest Orders) */}
        {showEnquiries && enquiries.length > 0 && (
          <div className="rounded-[24px] border border-[#CBE0C4] bg-[#F8FCF6] p-4 dark:border-[#26382E] dark:bg-[#16221B]">
            <h2 className="ios-section-heading flex items-center gap-1.5 text-[#1B5E20] dark:text-[#8BC34A]">
              <MessageSquare className="h-5 w-5" />
              {t.tabEnquiries} ({enquiries.length})
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              {enquiries.map((enq) => {
                const phoneRaw =
                  enq.direction === "incoming"
                    ? enq.buyer_phone
                    : enq.seller_phone || enq.buyer_phone;
                const phone10 = String(phoneRaw || "").replace(/\D/g, "").slice(-10);
                const waUrl = phone10
                  ? `https://wa.me/91${phone10}?text=${encodeURIComponent(
                      `MeKisan Enquiry (${enq.enquiry_code}): "${enq.message}"`
                    )}`
                  : "#";
                return (
                  <div
                    key={enq.id}
                    className="rounded-2xl border border-[#DCE8D8] bg-white p-3.5 text-[15px] leading-[1.55] shadow-sm dark:border-[#26382E] dark:bg-[#0B120E]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="ios-card-title truncate text-[#142815] dark:text-[#F1F5F2]">
                            {enq.direction === "incoming"
                              ? enq.buyer_name
                              : enq.target_name}
                          </span>
                          {enq.direction && (
                            <span className="rounded-full bg-[#E8F5E9] px-2 py-0.5 text-[11px] font-medium leading-[1.2] font-medium uppercase leading-[1.2] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                              {enq.direction === "incoming" ? "Incoming" : "Sent"}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs font-medium leading-[1.4] text-gray-500">
                          {enq.enquiry_code} • {enq.target_name}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] font-medium uppercase leading-[1.2] ${formatEnquiryBadgeCls(
                          enq.status
                        )}`}
                      >
                        {enq.status}
                      </span>
                    </div>

                    <p className="mt-1.5 flex items-center gap-1 text-xs font-medium leading-[1.4] text-gray-600 dark:text-gray-300">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
                      <span className="truncate">
                        {enq.village} {phone10 ? `• 📞 ${phone10}` : ""}
                      </span>
                    </p>

                    <p className="mt-2 rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 text-[15px] font-normal leading-[1.55] dark:border-[#26382E] dark:bg-[#16221B]">
                      “{enq.message}”
                    </p>

                    {/* Contact Actions */}
                    {phone10 && (
                      <div className="mt-2.5 flex gap-2">
                        <a
                          href={`tel:+91${phone10}`}
                          onClick={() => {
                            if (enq.status === "pending" && accessToken) {
                              void handleUpdateEnquiryStatus(enq.id, "contacted");
                            }
                          }}
                          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-[12px] border border-[#2E7D32] bg-white py-2 text-xs font-semibold leading-[1.2] text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          {t.callNowBtn}
                        </a>
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            if (enq.status === "pending" && accessToken) {
                              void handleUpdateEnquiryStatus(enq.id, "contacted");
                            }
                          }}
                          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-[12px] bg-[#25D366] py-2 text-xs font-semibold leading-[1.2] text-white"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WhatsApp
                        </a>
                      </div>
                    )}

                    {/* Status Update Controls */}
                    {accessToken && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#DCE8D8] pt-2.5 dark:border-[#26382E]">
                        <span className="text-xs font-medium leading-[1.4] text-gray-500">Status:</span>
                        {(["pending", "contacted", "resolved", "closed"] as const).map(
                          (st) => {
                            const active = enq.status === st;
                            return (
                              <button
                                key={st}
                                type="button"
                                disabled={enqBusyId === enq.id || active}
                                onClick={() => void handleUpdateEnquiryStatus(enq.id, st)}
                                className={`rounded-full px-2.5 py-1 text-[11px] font-medium leading-[1.2] font-medium capitalize leading-[1.2] transition ${
                                  active
                                    ? "bg-[#1B5E20] text-white shadow-sm dark:bg-[#8BC34A] dark:text-[#0B120E]"
                                    : "border border-[#DCE8D8] bg-white text-gray-700 hover:bg-[#E8F5E9] disabled:opacity-50 dark:border-[#26382E] dark:bg-[#16221B] dark:text-gray-200"
                                }`}
                              >
                                {st === "contacted"
                                  ? "Contacted ✓"
                                  : st === "resolved"
                                  ? "Resolved"
                                  : st === "closed"
                                  ? "Closed"
                                  : "Pending"}
                              </button>
                            );
                          }
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === "enquiries" && enquiries.length === 0 && !loading && (
          <div className="space-y-3 rounded-[24px] border border-dashed border-[#CBE0C4] bg-white p-6 text-center dark:border-[#26382E] dark:bg-[#16221B]">
            <MessageSquare className="mx-auto h-8 w-8 text-[#1B5E20] dark:text-[#8BC34A]" />
            <p className="ios-card-title">No enquiries yet</p>
            <Link
              href="/bookings"
              className="ios-btn-primary bg-[#1B5E20] px-5 text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
            >
              Browse Shops &amp; Services
            </Link>
          </div>
        )}
      </div>

      {/* Zomato-Style Live Order Tracking Map & Bottom Sheet */}
      {trackingOrder && (
        <LiveOrderTrackingSheet
          order={trackingOrder}
          showBuyerOtp={!isSellerMode}
          onClose={() => setTrackingOrder(null)}
        />
      )}

      {/* Buyer Mandatory Cancel Reason Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center">
          <form
            onSubmit={handleConfirmBuyerCancel}
            className="w-full max-w-md rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]"
          >
            <div className="flex items-center justify-between">
              <h3 className="ios-card-title">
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
            <p className="mt-1 text-xs font-normal leading-[1.4] text-gray-500">{t.cancelReasonMandatoryHint}</p>

            {(cancelTarget.order_status === "accepted" ||
              cancelTarget.order_status === "packed" ||
              Boolean(cancelTarget.delivery_partner_id)) && (
              <div className="mt-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                ⚠️ Cancellation Lock Fee: Seller has already accepted/packed this order. A ₹30 cancellation fee will apply and be deducted from wallet refund.
              </div>
            )}

            <div className="mt-3 space-y-2">
              {buyerCancelReasons.map((r) => (
                <label
                  key={r}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-[15px] font-medium leading-[1.55] ${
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
                  className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 text-[15px] font-normal leading-[1.45] dark:border-[#26382E] dark:bg-[#0B120E]"
                />
              )}
            </div>

            {cancelErr && (
              <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium leading-[1.4] text-rose-700">
                {cancelErr}
              </p>
            )}

            <button
              type="submit"
              disabled={cancelBusy}
              className="ios-btn-primary mt-4 w-full bg-rose-600 px-4 text-white shadow disabled:opacity-60"
            >
              {cancelBusy ? t.cancellingLabel : t.confirmCancelBtn}
            </button>
          </form>
        </div>
      )}

      {/* Buyer Photo-Proof Return / Refund Request Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center">
          <form
            onSubmit={handleConfirmRefundSubmit}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]"
          >
            <div className="flex items-center justify-between">
              <h3 className="ios-card-title">Return / Refund Request ({refundTarget.order_code})</h3>
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="rounded-full bg-gray-100 p-1.5 text-gray-600 dark:bg-[#0B120E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs font-medium text-gray-500 dark:text-gray-400">
              Refunds are strictly restricted to Damaged Item, Wrong Item, or Missing Item with mandatory photo proof.
            </p>

            <div className="mt-3 space-y-2 text-xs">
              {(
                [
                  { id: "DAMAGED_ITEM", label: "DAMAGED_ITEM — Broken / Leaking / Expired product" },
                  { id: "WRONG_ITEM", label: "WRONG_ITEM — Received different product/brand" },
                  { id: "MISSING_ITEM", label: "MISSING_ITEM — Item missing from delivered parcel" },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 font-bold ${
                    refundReasonCode === opt.id
                      ? "border-[#1B5E20] bg-[#E8F5E9] text-[#1B5E20] dark:border-[#8BC34A] dark:bg-[#0B120E] dark:text-[#8BC34A]"
                      : "border-[#DCE8D8] bg-[#F8FCF6] dark:border-[#26382E] dark:bg-[#0B120E]"
                  }`}
                >
                  <input
                    type="radio"
                    name="refund_reason_code"
                    checked={refundReasonCode === opt.id}
                    onChange={() => setRefundReasonCode(opt.id)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}

              <textarea
                rows={2}
                value={refundDesc}
                onChange={(e) => setRefundDesc(e.target.value)}
                placeholder="Describe the issue clearly (optional)"
                className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-medium dark:border-[#26382E] dark:bg-[#0B120E]"
              />

              <div className="rounded-xl border border-dashed border-[#8BC34A] bg-[#F8FCF6] p-3 dark:border-[#26382E] dark:bg-[#0B120E]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                    Mandatory Photo Proof *
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#1B5E20] px-3 py-1 text-xs font-bold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                    <Camera className="h-3.5 w-3.5" />
                    <span>{refundPhoto ? "Change Photo" : "Upload Photo"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        try {
                          const compressed = await compressImageFile(file, 720, 0.78);
                          setRefundPhoto(compressed);
                          setRefundErr(null);
                        } catch {}
                      }}
                    />
                  </label>
                </div>
                {refundPhoto && (
                  <div className="mt-2 flex items-center gap-2">
                    <img src={refundPhoto} alt="Proof" className="h-16 w-20 rounded-lg object-cover border" />
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      Photo attached ✓
                    </span>
                  </div>
                )}
              </div>
            </div>

            {refundErr && (
              <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                {refundErr}
              </p>
            )}

            <button
              type="submit"
              disabled={refundBusy || !refundPhoto}
              className="ios-btn-primary mt-4 w-full bg-[#1B5E20] px-4 text-white shadow disabled:opacity-50"
            >
              {refundBusy ? "Submitting..." : "Submit Photo-Proof Refund Request"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
