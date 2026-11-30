"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Store,
  Tractor,
  Phone,
  MessageCircle,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Loader2,
  Plus,
  IndianRupee,
  ShoppingBag,
  CalendarCheck,
  MessageSquare,
  ChevronRight,
  Package,
  MapPin,
} from "lucide-react";
import { useKisan } from "@/context/KisanContext";

interface SellerBooking {
  id: string;
  booking_code: string;
  farmer_name: string;
  farmer_phone: string;
  village: string;
  booking_date: string;
  acres: number;
  estimated_amount: number;
  status: string;
  created_at: string;
  providers?: {
    id: string;
    name: string;
    type: string;
    rate: number;
    rate_unit: string;
  };
}

interface SellerOrderItem {
  name?: string;
  quantity?: number;
  price?: number;
  pack_size?: string;
}

interface SellerOrder {
  id: string;
  order_code: string;
  farmer_name: string;
  mobile: string;
  village: string;
  items: SellerOrderItem[];
  total_amount: number;
  delivery_mode: string;
  status: string;
  created_at: string;
  agro_shops?: {
    id: string;
    shop_name: string;
  };
}

interface SellerEnquiry {
  id: string;
  enquiry_code: string;
  target_type: "provider" | "shop";
  target_name: string;
  buyer_name: string;
  buyer_phone: string;
  village: string;
  message: string;
  channel: "online" | "whatsapp" | "call";
  status: string;
  created_at: string;
}

interface OwnedProvider {
  id: string;
  type: string;
  name: string;
  village: string;
  rate: number;
  rate_unit: string;
  available: boolean;
  verified: boolean;
}

interface OwnedShopProduct {
  id: string;
  product_id: string;
  name: string;
  pack_size: string;
  price: number;
  in_stock: boolean;
}

interface OwnedShop {
  id: string;
  shop_name: string;
  village: string;
  phone: string;
  verified: boolean;
  products: OwnedShopProduct[];
}

type SellerTab = "all" | "enquiries" | "bookings" | "orders" | "listings";

function statusPillClasses(status: string) {
  if (
    status === "accepted" ||
    status === "done" ||
    status === "delivered" ||
    status === "contacted" ||
    status === "resolved"
  ) {
    return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300";
  }
  if (status === "cancelled" || status === "rejected" || status === "closed") {
    return "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300";
  }
  return "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300";
}

function cleanTenDigits(phone?: string | null) {
  return String(phone || "").replace(/\D/g, "").slice(-10);
}

export default function SellerHubPanel({ compact = false }: { compact?: boolean }) {
  const { accessToken, supabaseUser, t } = useKisan();

  const [tab, setTab] = useState<SellerTab>("all");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bookings, setBookings] = useState<SellerBooking[]>([]);
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [enquiries, setEnquiries] = useState<SellerEnquiry[]>([]);
  const [providers, setProviders] = useState<OwnedProvider[]>([]);
  const [shops, setShops] = useState<OwnedShop[]>([]);
  const [statusError, setStatusError] = useState<string | null>(null);

  const loadSellerData = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setStatusError(null);
    const headers = { Authorization: `Bearer ${accessToken}` };
    try {
      const [bkRes, ordRes, enqRes, provRes, shopRes] = await Promise.all([
        fetch("/api/bookings?scope=seller", { headers }),
        fetch("/api/orders?scope=seller", { headers }),
        fetch("/api/enquiries?scope=seller", { headers }),
        fetch("/api/providers?ownerOnly=true", { headers }),
        fetch("/api/shops?ownerOnly=true&includeOsm=false", { headers }),
      ]);

      const [bkJ, ordJ, enqJ, provJ, shopJ] = await Promise.all([
        bkRes.json().catch(() => ({})),
        ordRes.json().catch(() => ({})),
        enqRes.json().catch(() => ({})),
        provRes.json().catch(() => ({})),
        shopRes.json().catch(() => ({})),
      ]);

      if (bkRes.ok && Array.isArray(bkJ.bookings)) setBookings(bkJ.bookings);
      if (ordRes.ok && Array.isArray(ordJ.orders)) setOrders(ordJ.orders);
      if (enqRes.ok && Array.isArray(enqJ.enquiries)) setEnquiries(enqJ.enquiries);
      if (provRes.ok && Array.isArray(provJ.providers)) setProviders(provJ.providers);
      if (shopRes.ok && Array.isArray(shopJ.shops)) setShops(shopJ.shops);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : "Failed to load Seller Hub");
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    loadSellerData();
  }, [loadSellerData]);

  const updateBookingStatus = async (id: string, status: string) => {
    if (!accessToken) return;
    setBusyId(id);
    try {
      const res = await fetch("/api/bookings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ id, status }),
      });
      if (res.ok) await loadSellerData();
    } finally {
      setBusyId(null);
    }
  };

  const updateOrderStatus = async (id: string, status: string) => {
    if (!accessToken) return;
    setBusyId(id);
    try {
      const res = await fetch("/api/orders", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ id, status }),
      });
      if (res.ok) await loadSellerData();
    } finally {
      setBusyId(null);
    }
  };

  const updateEnquiryStatus = async (id: string, status: string) => {
    if (!accessToken) return;
    setBusyId(id);
    try {
      const res = await fetch("/api/enquiries", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ id, status }),
      });
      if (res.ok) await loadSellerData();
    } finally {
      setBusyId(null);
    }
  };

  const toggleProviderAvailable = async (prov: OwnedProvider) => {
    if (!accessToken) return;
    setBusyId(prov.id);
    try {
      const res = await fetch("/api/providers", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ id: prov.id, available: !prov.available }),
      });
      if (res.ok) await loadSellerData();
    } finally {
      setBusyId(null);
    }
  };

  const toggleShopProductStock = async (shopId: string, item: OwnedShopProduct) => {
    if (!accessToken) return;
    setBusyId(item.id);
    try {
      const res = await fetch("/api/shop-products", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          shop_id: shopId,
          product_id: item.product_id,
          price: item.price,
          in_stock: !item.in_stock,
        }),
      });
      if (res.ok) await loadSellerData();
    } finally {
      setBusyId(null);
    }
  };

  const pendingBookings = bookings.filter((b) => b.status === "pending").length;
  const pendingOrders = orders.filter((o) => o.status === "pending").length;
  const pendingEnquiries = enquiries.filter((e) => e.status === "pending").length;
  const totalPending = pendingBookings + pendingOrders + pendingEnquiries;
  const totalListings = providers.length + shops.length;

  const estRevenue =
    bookings
      .filter((b) => b.status === "accepted" || b.status === "done")
      .reduce((s, b) => s + Number(b.estimated_amount || 0), 0) +
    orders
      .filter((o) => o.status === "accepted" || o.status === "delivered")
      .reduce((s, o) => s + Number(o.total_amount || 0), 0);

  const visibleBookings = tab === "all" || tab === "bookings" ? bookings : [];
  const visibleOrders = tab === "all" || tab === "orders" ? orders : [];
  const visibleEnquiries = tab === "all" || tab === "enquiries" ? enquiries : [];

  return (
    <section className="overflow-hidden rounded-[26px] border border-[#CBE0C4] bg-white shadow-card dark:border-[#26382E] dark:bg-[#14221A]">
      {/* Flipkart Seller Hub style top banner */}
      <div className="bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] p-4 text-white dark:from-[#0E2819] dark:via-[#163D27] dark:to-[#1F5638]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FDD835] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#142815]">
                <Store className="h-3 w-3" />
                SELLER HUB
              </span>
              {totalPending > 0 && (
                <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                  {totalPending} New
                </span>
              )}
            </div>
            <h2 className="mt-1.5 text-base font-extrabold tracking-tight sm:text-lg">
              {t.sellerHubTitle}
            </h2>
            <p className="text-[11px] text-[#E8F5E9]">{t.sellerHubSubtitle}</p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={loadSellerData}
              disabled={loading}
              aria-label="Refresh Seller Hub"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
            <Link
              href="/bookings?add=1"
              className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11px] font-extrabold text-[#114C22] shadow-sm transition hover:bg-[#E8F5E9]"
            >
              <Plus className="h-3.5 w-3.5" />
              {t.addBtn}
            </Link>
            {compact && (
              <Link
                href="/seller"
                className="inline-flex items-center gap-0.5 rounded-full bg-[#8BC34A] px-3 py-1.5 text-[11px] font-extrabold text-[#0B120E]"
              >
                {t.openFullSellerHubBtn}
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>

        {/* 4 Flipkart-Seller KPI Scorecards */}
        <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-2xl bg-white/15 p-2.5 backdrop-blur-sm">
            <p className="flex items-center gap-1 text-[10px] font-bold text-[#DCEDC8]">
              <Clock className="h-3 w-3" />
              {t.sellerPendingLabel}
            </p>
            <p className="mt-0.5 text-lg font-extrabold text-white">{totalPending}</p>
          </div>
          <div className="rounded-2xl bg-white/15 p-2.5 backdrop-blur-sm">
            <p className="flex items-center gap-1 text-[10px] font-bold text-[#DCEDC8]">
              <MessageSquare className="h-3 w-3" />
              {t.sellerEnquiriesLabel}
            </p>
            <p className="mt-0.5 text-lg font-extrabold text-white">{enquiries.length}</p>
          </div>
          <div className="rounded-2xl bg-white/15 p-2.5 backdrop-blur-sm">
            <p className="flex items-center gap-1 text-[10px] font-bold text-[#DCEDC8]">
              <ShoppingBag className="h-3 w-3" />
              {t.sellerBookingsLabel} + {t.sellerOrdersLabel}
            </p>
            <p className="mt-0.5 text-lg font-extrabold text-white">
              {bookings.length + orders.length}
            </p>
          </div>
          <div className="rounded-2xl bg-white/15 p-2.5 backdrop-blur-sm">
            <p className="flex items-center gap-1 text-[10px] font-bold text-[#DCEDC8]">
              <IndianRupee className="h-3 w-3" />
              {t.sellerRevenueLabel}
            </p>
            <p className="mt-0.5 text-lg font-extrabold text-[#FDD835]">
              ₹{Math.round(estRevenue).toLocaleString("en-IN")}
            </p>
          </div>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-[#DCE8D8] bg-[#F5F9F3] px-3 py-2.5 dark:border-[#26382E] dark:bg-[#0D1812]">
        {[
          {
            id: "all" as SellerTab,
            label: `${t.tabAllIncoming} (${bookings.length + orders.length + enquiries.length})`,
          },
          { id: "enquiries" as SellerTab, label: `${t.tabEnquiries} (${enquiries.length})` },
          { id: "bookings" as SellerTab, label: `${t.tabBookings} (${bookings.length})` },
          { id: "orders" as SellerTab, label: `${t.tabOrders} (${orders.length})` },
          { id: "listings" as SellerTab, label: `${t.tabListings} (${totalListings})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-extrabold transition ${
              tab === item.id
                ? "bg-[#1B5E20] text-white shadow-sm dark:bg-[#8BC34A] dark:text-[#0B120E]"
                : "bg-white text-[#142815] border border-[#DCE8D8] dark:border-[#26382E] dark:bg-[#16221B] dark:text-gray-200"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="space-y-3 p-3.5 sm:p-4">
        {!supabaseUser && (
          <p className="rounded-xl bg-amber-50 p-3 text-xs font-bold text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            {t.supabaseNotConfiguredDesc}
          </p>
        )}

        {statusError && (
          <p className="rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
            {statusError}
          </p>
        )}

        {loading && bookings.length === 0 && orders.length === 0 && enquiries.length === 0 && (
          <div className="flex items-center justify-center gap-2 py-6 text-xs font-bold text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#1B5E20]" />
            <span>{t.loadingProvidersLabel}</span>
          </div>
        )}

        {/* INCOMING ENQUIRIES */}
        {visibleEnquiries.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[#1B5E20] dark:text-[#8BC34A]">
              <MessageSquare className="h-3.5 w-3.5" />
              {t.sellerEnquiriesLabel} ({visibleEnquiries.length})
            </p>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {visibleEnquiries.map((enq) => {
                const phone10 = cleanTenDigits(enq.buyer_phone);
                const waUrl = phone10
                  ? `https://wa.me/91${phone10}?text=${encodeURIComponent(
                      `नमस्कार ${enq.buyer_name}, Kisan OS वरील तुमच्या "${enq.target_name}" च्या चौकशी (${enq.enquiry_code}) संदर्भात संपर्क करत आहोत.`
                    )}`
                  : "#";
                return (
                  <div
                    key={enq.id}
                    className="rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3 text-xs shadow-sm dark:border-[#26382E] dark:bg-[#0D1711]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-extrabold text-[#142815] dark:text-[#F1F5F2]">
                          {enq.target_name}
                        </p>
                        <p className="text-[10.5px] font-semibold text-gray-500">
                          #{enq.enquiry_code} •{" "}
                          {enq.channel === "whatsapp"
                            ? "WhatsApp"
                            : enq.channel === "call"
                            ? "Call"
                            : "Online"}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${statusPillClasses(
                          enq.status
                        )}`}
                      >
                        {enq.status}
                      </span>
                    </div>

                    <div className="mt-2 rounded-xl border border-[#DCE8D8] bg-white p-2.5 dark:border-[#26382E] dark:bg-[#16221B]">
                      <p className="font-bold text-[#142815] dark:text-[#F1F5F2]">
                        {t.buyerLabel}: {enq.buyer_name} ({phone10 || enq.buyer_phone})
                      </p>
                      <p className="text-[11px] text-gray-600 dark:text-gray-300">
                        📍 {enq.village}
                      </p>
                      <p className="mt-1 rounded-lg bg-[#F5F7F5] px-2 py-1.5 text-[11px] font-semibold text-[#1B5E20] dark:bg-[#0B120E] dark:text-[#A5D6A7]">
                        “{enq.message}”
                      </p>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {phone10 && (
                        <a
                          href={`tel:+91${phone10}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#2E7D32] bg-white px-2.5 py-1.5 text-[10.5px] font-extrabold text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
                        >
                          <Phone className="h-3 w-3" />
                          {t.callNowBtn}
                        </a>
                      )}
                      {phone10 && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl bg-[#25D366] px-2.5 py-1.5 text-[10.5px] font-extrabold text-white"
                        >
                          <MessageCircle className="h-3 w-3" />
                          WhatsApp
                        </a>
                      )}
                      {enq.status === "pending" && (
                        <button
                          type="button"
                          disabled={busyId === enq.id}
                          onClick={() => updateEnquiryStatus(enq.id, "contacted")}
                          className="rounded-xl bg-[#1B5E20] px-2.5 py-1.5 text-[10.5px] font-extrabold text-white disabled:opacity-50"
                        >
                          {t.markContactedBtn}
                        </button>
                      )}
                      {(enq.status === "pending" || enq.status === "contacted") && (
                        <button
                          type="button"
                          disabled={busyId === enq.id}
                          onClick={() => updateEnquiryStatus(enq.id, "resolved")}
                          className="rounded-xl bg-emerald-600 px-2.5 py-1.5 text-[10.5px] font-extrabold text-white disabled:opacity-50"
                        >
                          {t.markResolvedBtn}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* INCOMING MACHINERY / LABOR BOOKINGS */}
        {visibleBookings.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[#1B5E20] dark:text-[#8BC34A]">
              <CalendarCheck className="h-3.5 w-3.5" />
              {t.sellerBookingsLabel} ({visibleBookings.length})
            </p>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {visibleBookings.map((bk) => {
                const phone10 = cleanTenDigits(bk.farmer_phone);
                const waUrl = phone10
                  ? `https://wa.me/91${phone10}?text=${encodeURIComponent(
                      `नमस्कार ${bk.farmer_name}, तुमचे Kisan OS बुकिंग #${bk.booking_code} (${bk.providers?.name || ""}) तारीख ${bk.booking_date} साठी स्थिती: ${bk.status.toUpperCase()}. एकूण: ₹${bk.estimated_amount}.`
                    )}`
                  : "#";
                return (
                  <div
                    key={bk.id}
                    className="rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3 text-xs shadow-sm dark:border-[#26382E] dark:bg-[#0D1711]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-extrabold text-[#142815] dark:text-[#F1F5F2]">
                          {bk.providers?.name || bk.booking_code}
                        </p>
                        <p className="text-[10.5px] text-gray-500">
                          #{bk.booking_code} • 📅 {bk.booking_date}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${statusPillClasses(
                          bk.status
                        )}`}
                      >
                        {bk.status}
                      </span>
                    </div>

                    <div className="mt-2 rounded-xl border border-[#DCE8D8] bg-white p-2.5 dark:border-[#26382E] dark:bg-[#16221B]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">
                          {t.buyerLabel}: {bk.farmer_name}
                        </span>
                        <span className="font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                          ₹{bk.estimated_amount}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-gray-600 dark:text-gray-300">
                        📍 {bk.village} • Qty: {bk.acres} • 📞 {phone10}
                      </p>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {phone10 && (
                        <a
                          href={`tel:+91${phone10}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#2E7D32] bg-white px-2.5 py-1.5 text-[10.5px] font-extrabold text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
                        >
                          <Phone className="h-3 w-3" />
                          {t.callNowBtn}
                        </a>
                      )}
                      {phone10 && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl bg-[#25D366] px-2.5 py-1.5 text-[10.5px] font-extrabold text-white"
                        >
                          <MessageCircle className="h-3 w-3" />
                          WhatsApp
                        </a>
                      )}
                      {bk.status === "pending" && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === bk.id}
                            onClick={() => updateBookingStatus(bk.id, "accepted")}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-[10.5px] font-extrabold text-white disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            {t.acceptBtn}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === bk.id}
                            onClick={() => updateBookingStatus(bk.id, "rejected")}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-2.5 py-1.5 text-[10.5px] font-extrabold text-white disabled:opacity-50"
                          >
                            <XCircle className="h-3 w-3" />
                            {t.rejectBtn}
                          </button>
                        </>
                      )}
                      {bk.status === "accepted" && (
                        <button
                          type="button"
                          disabled={busyId === bk.id}
                          onClick={() => updateBookingStatus(bk.id, "done")}
                          className="rounded-xl bg-[#1B5E20] px-3 py-1.5 text-[10.5px] font-extrabold text-white disabled:opacity-50"
                        >
                          {t.markDeliveredBtn}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* INCOMING AGRO SHOP ORDERS */}
        {visibleOrders.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[#1B5E20] dark:text-[#8BC34A]">
              <ShoppingBag className="h-3.5 w-3.5" />
              {t.sellerOrdersLabel} ({visibleOrders.length})
            </p>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {visibleOrders.map((ord) => {
                const phone10 = cleanTenDigits(ord.mobile);
                const waUrl = phone10
                  ? `https://wa.me/91${phone10}?text=${encodeURIComponent(
                      `नमस्कार ${ord.farmer_name}, तुमची ऑर्डर #${ord.order_code} (${ord.agro_shops?.shop_name || "Krushi Kendra"}) स्थिती: ${ord.status.toUpperCase()}. एकूण: ₹${ord.total_amount}.`
                    )}`
                  : "#";
                return (
                  <div
                    key={ord.id}
                    className="rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3 text-xs shadow-sm dark:border-[#26382E] dark:bg-[#0D1711]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-extrabold text-[#142815] dark:text-[#F1F5F2]">
                          {ord.agro_shops?.shop_name || ord.order_code}
                        </p>
                        <p className="text-[10.5px] text-gray-500">
                          #{ord.order_code} • {ord.delivery_mode}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${statusPillClasses(
                          ord.status
                        )}`}
                      >
                        {ord.status}
                      </span>
                    </div>

                    <div className="mt-2 rounded-xl border border-[#DCE8D8] bg-white p-2.5 dark:border-[#26382E] dark:bg-[#16221B]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">
                          {t.buyerLabel}: {ord.farmer_name}
                        </span>
                        <span className="font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                          ₹{ord.total_amount}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-gray-600 dark:text-gray-300">
                        📍 {ord.village} • 📞 {phone10}
                      </p>
                      {Array.isArray(ord.items) && ord.items.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {ord.items.map((it, idx) => (
                            <span
                              key={idx}
                              className="rounded-md bg-[#F1F8E9] px-2 py-0.5 text-[10px] font-bold text-[#1B5E20] dark:bg-[#0B120E] dark:text-[#A5D6A7]"
                            >
                              {it.name} × {it.quantity || 1}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {phone10 && (
                        <a
                          href={`tel:+91${phone10}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#2E7D32] bg-white px-2.5 py-1.5 text-[10.5px] font-extrabold text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
                        >
                          <Phone className="h-3 w-3" />
                          {t.callNowBtn}
                        </a>
                      )}
                      {phone10 && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl bg-[#25D366] px-2.5 py-1.5 text-[10.5px] font-extrabold text-white"
                        >
                          <MessageCircle className="h-3 w-3" />
                          WhatsApp
                        </a>
                      )}
                      {ord.status === "pending" && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === ord.id}
                            onClick={() => updateOrderStatus(ord.id, "accepted")}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-[10.5px] font-extrabold text-white disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            {t.acceptBtn}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === ord.id}
                            onClick={() => updateOrderStatus(ord.id, "rejected")}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-2.5 py-1.5 text-[10.5px] font-extrabold text-white disabled:opacity-50"
                          >
                            <XCircle className="h-3 w-3" />
                            {t.rejectBtn}
                          </button>
                        </>
                      )}
                      {ord.status === "accepted" && (
                        <button
                          type="button"
                          disabled={busyId === ord.id}
                          onClick={() => updateOrderStatus(ord.id, "delivered")}
                          className="rounded-xl bg-[#1B5E20] px-3 py-1.5 text-[10.5px] font-extrabold text-white disabled:opacity-50"
                        >
                          {t.markDeliveredBtn}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* EMPTY INCOMING STATE */}
        {tab !== "listings" &&
          !loading &&
          visibleBookings.length === 0 &&
          visibleOrders.length === 0 &&
          visibleEnquiries.length === 0 && (
            <div className="rounded-2xl border border-dashed border-[#CBE0C4] bg-[#F8FCF6] p-5 text-center dark:border-[#26382E] dark:bg-[#0D1711]">
              <p className="text-xs font-bold text-gray-600 dark:text-gray-300">
                {totalListings === 0 ? t.noSellerListingsYet : t.noSellerLeadsYet}
              </p>
              <Link
                href="/bookings?add=1"
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-4 py-2 text-xs font-extrabold text-white shadow-sm"
              >
                <Plus className="h-3.5 w-3.5" />
                {t.addSellerListingBtn}
              </Link>
            </div>
          )}

        {/* SELLER CATALOG / MY LISTINGS (Flipkart Inventory Style) */}
        {tab === "listings" && (
          <div className="space-y-3">
            {totalListings === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#CBE0C4] bg-[#F8FCF6] p-5 text-center dark:border-[#26382E] dark:bg-[#0D1711]">
                <p className="text-xs font-bold text-gray-600 dark:text-gray-300">
                  {t.noSellerListingsYet}
                </p>
                <Link
                  href="/bookings?add=1"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#1B5E20] px-4 py-2 text-xs font-extrabold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t.addSellerListingBtn}
                </Link>
              </div>
            ) : (
              <>
                {providers.length > 0 && (
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {providers.map((prov) => (
                      <div
                        key={prov.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3 text-xs dark:border-[#26382E] dark:bg-[#0D1711]"
                      >
                        <div className="min-w-0">
                          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase text-[#1B5E20] dark:text-[#8BC34A]">
                            <Tractor className="h-3 w-3" />
                            {prov.type}
                          </span>
                          <p className="truncate font-extrabold">{prov.name}</p>
                          <p className="text-[11px] text-gray-500">
                            <MapPin className="mr-0.5 inline h-3 w-3" />
                            {prov.village} • ₹{prov.rate}/{prov.rate_unit.replace("per_", "")}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === prov.id}
                          onClick={() => toggleProviderAvailable(prov)}
                          className={`shrink-0 rounded-full px-3 py-1.5 text-[10.5px] font-extrabold transition ${
                            prov.available
                              ? "bg-emerald-600 text-white"
                              : "bg-gray-200 text-gray-700 dark:bg-[#26382E] dark:text-gray-300"
                          }`}
                        >
                          {prov.available ? t.availableOn : t.availableOff}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {shops.length > 0 && (
                  <div className="space-y-2.5">
                    {shops.map((shop) => (
                      <div
                        key={shop.id}
                        className="rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3 text-xs dark:border-[#26382E] dark:bg-[#0D1711]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase text-[#1B5E20] dark:text-[#8BC34A]">
                              <Store className="h-3 w-3" />
                              {t.agroShopOption}
                            </span>
                            <h4 className="text-sm font-extrabold">{shop.shop_name}</h4>
                            <p className="text-[11px] text-gray-500">
                              {shop.village} • 📞 {shop.phone}
                            </p>
                          </div>
                          <Link
                            href="/bookings?add=1"
                            className="rounded-full border border-[#DCE8D8] bg-white px-2.5 py-1 text-[10.5px] font-extrabold text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
                          >
                            + Add
                          </Link>
                        </div>

                        {Array.isArray(shop.products) && shop.products.length > 0 && (
                          <div className="mt-2.5 space-y-1.5">
                            {shop.products.map((prod) => (
                              <div
                                key={prod.id}
                                className="flex items-center justify-between gap-2 rounded-xl border border-[#DCE8D8] bg-white px-2.5 py-2 dark:border-[#26382E] dark:bg-[#16221B]"
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-bold">
                                    <Package className="mr-1 inline h-3 w-3 text-[#1B5E20] dark:text-[#8BC34A]" />
                                    {prod.name}
                                  </p>
                                  <p className="text-[10.5px] text-gray-500">
                                    ₹{prod.price} / {prod.pack_size}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={busyId === prod.id}
                                  onClick={() => toggleShopProductStock(shop.id, prod)}
                                  className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
                                    prod.in_stock
                                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                      : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                  }`}
                                >
                                  {prod.in_stock ? t.inStockBadge : "Out of Stock"}
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
