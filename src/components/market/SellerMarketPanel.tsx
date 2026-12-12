"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BellRing,
  Camera,
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  MapPin,
  Navigation,
  Package,
  Phone,
  Plus,
  Power,
  RefreshCw,
  Store,
  Trash2,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import { useKisan } from "@/context/KisanContext";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { getMarketTranslations } from "@/lib/marketTranslations";
import SafePhoto from "@/components/SafePhoto";
import { compressImageFile } from "@/lib/compressImage";
import {
  getLocalizedCategoryName,
  getLocalizedOrderStatus,
  type MarketCategory,
  type SellerActiveOrder,
  type SellerBusinessProfile,
  type SellerIncomingDispatch,
  type SellerMarketProduct,
} from "@/lib/marketTypes";

type SellerSubTab = "incoming" | "products" | "shop";

export default function SellerMarketPanel() {
  const {
    t: baseT,
    language,
    accessToken,
    location,
    farmerName,
    farmerPhone,
    refreshSellerStatus,
  } = useKisan();

  const t = React.useMemo(
    () => ({ ...baseT, ...getMarketTranslations(language) }),
    [baseT, language]
  );

  const [tab, setTab] = useState<SellerSubTab>("incoming");
  const [business, setBusiness] = useState<SellerBusinessProfile | null>(null);
  const [categories, setCategories] = useState<MarketCategory[]>([]);
  const [products, setProducts] = useState<SellerMarketProduct[]>([]);
  const [incoming, setIncoming] = useState<SellerIncomingDispatch[]>([]);
  const [activeOrders, setActiveOrders] = useState<SellerActiveOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Shop form state
  const [shopName, setShopName] = useState("");
  const [ownerName, setOwnerName] = useState(farmerName || "");
  const [shopPhone, setShopPhone] = useState(farmerPhone || "");
  const [shopAddress, setShopAddress] = useState(location?.name || "");
  const [shopGst, setShopGst] = useState("");
  const [shopLat, setShopLat] = useState<string>(
    location?.lat ? String(location.lat) : ""
  );
  const [shopLng, setShopLng] = useState<string>(
    location?.lon ? String(location.lon) : ""
  );
  const [shopPhoto, setShopPhoto] = useState("");
  const [savingShop, setSavingShop] = useState(false);

  // Add/Edit Product modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodName, setProdName] = useState("");
  const [prodCategoryId, setProdCategoryId] = useState("");
  const [prodUnit, setProdUnit] = useState("1 kg");
  const [prodPrice, setProdPrice] = useState("");
  const [prodStock, setProdStock] = useState("10");
  const [prodDesc, setProdDesc] = useState("");
  const [prodImage, setProdImage] = useState("");
  const [savingProduct, setSavingProduct] = useState(false);

  // 1-second live countdown tick for incoming orders
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const loadSellerData = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setErrorMsg(null);
    try {
      const headers = { Authorization: `Bearer ${accessToken}` };
      const [bizRes, prodRes, ordRes] = await Promise.all([
        fetch("/api/market/seller/business", { headers, cache: "no-store" }),
        fetch("/api/market/seller/products", { headers, cache: "no-store" }),
        fetch("/api/market/seller/orders", { headers, cache: "no-store" }),
      ]);

      const [bizJson, prodJson, ordJson] = await Promise.all([
        bizRes.json().catch(() => ({})),
        prodRes.json().catch(() => ({})),
        ordRes.json().catch(() => ({})),
      ]);

      if (bizJson?.business) {
        const b = bizJson.business as SellerBusinessProfile;
        setBusiness(b);
        setShopName(b.name);
        setOwnerName(b.owner_name || farmerName || "");
        setShopPhone(b.phone || farmerPhone || "");
        setShopAddress(b.address || "");
        setShopGst(b.gst_no || "");
        setShopLat(String(b.lat));
        setShopLng(String(b.lng));
        setShopPhoto(b.shop_photo_url || "");
      } else {
        setBusiness(null);
        setTab("shop");
      }

      if (Array.isArray(prodJson?.categories)) {
        setCategories(prodJson.categories);
        if (!prodCategoryId && prodJson.categories[0]) {
          setProdCategoryId(prodJson.categories[0].id);
        }
      }
      if (Array.isArray(prodJson?.products)) setProducts(prodJson.products);
      if (Array.isArray(ordJson?.incoming)) setIncoming(ordJson.incoming);
      if (Array.isArray(ordJson?.active)) setActiveOrders(ordJson.active);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load seller data");
    } finally {
      setLoading(false);
    }
  }, [accessToken, farmerName, farmerPhone, prodCategoryId]);

  useEffect(() => {
    void loadSellerData();
  }, [loadSellerData]);

  // Supabase Realtime listener for incoming dispatch attempts
  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    if (!sb || !business?.id) return;

    const channel = sb
      .channel(`seller-dispatch-${business.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "order_dispatch_attempts",
          filter: `business_id=eq.${business.id}`,
        },
        () => {
          void loadSellerData();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "market_orders",
          filter: `accepted_business_id=eq.${business.id}`,
        },
        () => {
          void loadSellerData();
        }
      )
      .subscribe();

    const poll = window.setInterval(() => void loadSellerData(), 15000);
    return () => {
      void sb.removeChannel(channel);
      window.clearInterval(poll);
    };
  }, [business?.id, loadSellerData]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 3500);
  };

  const handleToggleOnline = async () => {
    if (!accessToken || !business) return;
    setBusyId("toggle-online");
    try {
      const res = await fetch("/api/market/seller/business", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ is_online: !business.is_online }),
      });
      const json = await res.json();
      if (res.ok && json.business) {
        setBusiness(json.business);
        showToast(
          json.business.is_online ? t.marketOnlineStatus : t.marketOfflineStatus
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCaptureGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setShopLat(pos.coords.latitude.toFixed(6));
        setShopLng(pos.coords.longitude.toFixed(6));
        showToast("Shop GPS coordinates captured");
      },
      () => setErrorMsg("Unable to read GPS location. Allow location permission.")
    );
  };

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setSavingShop(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/market/seller/business", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          name: shopName,
          owner_name: ownerName,
          phone: shopPhone,
          address: shopAddress,
          gst_no: shopGst,
          lat: Number(shopLat),
          lng: Number(shopLng),
          shop_photo_url: shopPhoto,
          is_online: business?.is_online ?? true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to save shop profile");
      setBusiness(json.business);
      await refreshSellerStatus(true);
      showToast("Shop profile saved");
      setTab("products");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save shop");
    } finally {
      setSavingShop(false);
    }
  };

  const openAddProduct = () => {
    setEditingProductId(null);
    setProdName("");
    setProdCategoryId(categories[0]?.id || "");
    setProdUnit("1 kg");
    setProdPrice("");
    setProdStock("20");
    setProdDesc("");
    setProdImage("");
    setProductModalOpen(true);
  };

  const openEditProduct = (p: SellerMarketProduct) => {
    setEditingProductId(p.id);
    setProdName(p.name);
    setProdCategoryId(p.category_id);
    setProdUnit(p.unit);
    setProdPrice(String(p.price));
    setProdStock(String(p.stock));
    setProdDesc(p.description || "");
    setProdImage(p.images?.[0] || "");
    setProductModalOpen(true);
  };

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 800, "product");
      setter(dataUrl);
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") setter(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setSavingProduct(true);
    setErrorMsg(null);
    try {
      const method = editingProductId ? "PATCH" : "POST";
      const payload = {
        ...(editingProductId ? { id: editingProductId } : {}),
        name: prodName,
        category_id: prodCategoryId,
        unit: prodUnit,
        price: Number(prodPrice),
        stock: Number(prodStock),
        description: prodDesc,
        images: prodImage ? [prodImage] : [],
      };
      const res = await fetch("/api/market/seller/products", {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to save product");
      setProductModalOpen(false);
      await loadSellerData();
      showToast(editingProductId ? "Product updated" : "Product added");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save product");
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!accessToken) return;
    setBusyId(id);
    try {
      await fetch(`/api/market/seller/products?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      await loadSellerData();
    } finally {
      setBusyId(null);
    }
  };

  const handleRespondDispatch = async (
    orderId: string,
    response: "accepted" | "rejected"
  ) => {
    if (!accessToken) return;
    setBusyId(orderId);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/market/seller/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ orderId, response }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Could not process order response");
      }
      showToast(
        response === "accepted"
          ? "Order accepted! Buyer delivery details unlocked."
          : "Order rejected and escalated."
      );
      await loadSellerData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Dispatch response failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvanceStatus = async (
    orderId: string,
    status: "packed" | "out_for_delivery" | "delivered"
  ) => {
    if (!accessToken) return;
    setBusyId(orderId);
    try {
      const res = await fetch("/api/market/seller/orders", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ orderId, status }),
      });
      if (res.ok) {
        await loadSellerData();
        showToast(`Order marked ${status.replace(/_/g, " ")}`);
      }
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-[20px] bg-white dark:bg-[#16221B]" />
        <div className="h-48 animate-pulse rounded-[20px] bg-white dark:bg-[#16221B]" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {toastMsg && (
        <div className="rounded-2xl border border-[#A5D6A7] bg-[#E8F5E9] px-4 py-2.5 text-xs font-bold text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]">
          {toastMsg}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Top Online/Offline Status Card */}
      {business && (
        <div className="flex items-center justify-between gap-3 rounded-[20px] border border-[#DCE8D8] bg-white p-4 shadow-card dark:border-[#26382E] dark:bg-[#16221B]">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
              <Store className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold">{business.name}</h2>
              <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                {business.address}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busyId === "toggle-online"}
            onClick={handleToggleOnline}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition active:scale-95 ${
              business.is_online
                ? "bg-[#2E7D32] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                : "bg-gray-200 text-gray-700 dark:bg-[#0B120E] dark:text-gray-300"
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            <span>
              {business.is_online ? t.marketOnlineStatus : t.marketOfflineStatus}
            </span>
          </button>
        </div>
      )}

      {/* Sub-navigation Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {[
          {
            id: "incoming" as const,
            label: `${t.marketIncomingOrders} (${incoming.length})`,
          },
          {
            id: "products" as const,
            label: `${t.marketMyProducts} (${products.length})`,
          },
          { id: "shop" as const, label: t.marketShopProfile },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
              tab === item.id
                ? "bg-[#2E7D32] text-white shadow-sm dark:bg-[#8BC34A] dark:text-[#0B120E]"
                : "border border-[#DCE8D8] bg-white text-[#142815] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2]"
            }`}
          >
            {item.label}
          </button>
        ))}

        <button
          type="button"
          onClick={() => void loadSellerData()}
          aria-label="Refresh"
          className="ml-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#DCE8D8] bg-white text-[#2E7D32] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {/* TAB 1: Incoming Orders + Active Fulfillment */}
      {tab === "incoming" && (
        <div className="space-y-4">
          {!business ? (
            <div className="rounded-[20px] border border-[#DCE8D8] bg-white p-6 text-center shadow-card dark:border-[#26382E] dark:bg-[#16221B]">
              <Store className="mx-auto h-10 w-10 text-[#2E7D32] dark:text-[#8BC34A]" />
              <p className="mt-2 text-sm font-bold">{t.marketSetupShopPrompt}</p>
              <button
                type="button"
                onClick={() => setTab("shop")}
                className="mt-3 rounded-full bg-[#2E7D32] px-5 py-2 text-xs font-bold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
              >
                {t.marketShopProfile}
              </button>
            </div>
          ) : (
            <>
              {/* Live Incoming Alerts */}
              {incoming.length === 0 ? (
                <div className="rounded-[20px] border border-[#DCE8D8] bg-white p-6 text-center shadow-card dark:border-[#26382E] dark:bg-[#16221B]">
                  <BellRing className="mx-auto h-9 w-9 text-[#2E7D32]/50 dark:text-[#8BC34A]/50" />
                  <p className="mt-2 text-sm font-bold">{t.marketNoIncomingOrders}</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {incoming.map((inc) => {
                    const secLeft = Math.max(
                      0,
                      Math.ceil((new Date(inc.expires_at).getTime() - nowTick) / 1000)
                    );
                    return (
                      <div
                        key={inc.attempt_id}
                        className="rounded-[20px] border-2 border-[#2E7D32] bg-white p-4 shadow-card dark:border-[#8BC34A] dark:bg-[#16221B]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              <Clock className="h-3 w-3" />
                              {t.marketAcceptWindow}: {secLeft}s
                            </span>
                            <h3 className="mt-1.5 text-base font-extrabold">
                              {t.marketOrderPrefix}{inc.order_code}
                            </h3>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                              {inc.distance_m}m {t.marketDistanceAway} •{" "}
                              {inc.delivery_area_hint}
                            </p>
                          </div>
                          <span className="text-lg font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                            ₹{inc.total.toFixed(0)}
                          </span>
                        </div>

                        <div className="mt-3 space-y-1 rounded-xl bg-[#F5FAF3] p-3 text-xs dark:bg-[#0B120E]">
                          {inc.items.map((it, idx) => (
                            <div key={idx} className="flex justify-between">
                              <span>
                                {it.quantity}× {it.product_name} ({it.unit})
                              </span>
                              <span className="font-bold">
                                ₹{(it.quantity * it.unit_price).toFixed(0)}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            disabled={busyId === inc.order_id}
                            onClick={() => handleRespondDispatch(inc.order_id, "rejected")}
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 py-2.5 text-xs font-bold text-rose-700 transition hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-300"
                          >
                            <XCircle className="h-4 w-4" />
                            <span>{t.marketRejectBtn}</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === inc.order_id || secLeft === 0}
                            onClick={() => handleRespondDispatch(inc.order_id, "accepted")}
                            className="flex items-center justify-center gap-1.5 rounded-xl bg-[#2E7D32] py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#1B5E20] disabled:opacity-60 dark:bg-[#8BC34A] dark:text-[#0B120E]"
                          >
                            {busyId === inc.order_id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-4 w-4" />
                            )}
                            <span>{t.marketAcceptBtn}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Accepted / Active Orders */}
              {activeOrders.length > 0 && (
                <div className="space-y-3 pt-2">
                  <h3 className="text-sm font-extrabold">{t.marketActiveFulfillment}</h3>
                  {activeOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="rounded-[20px] border border-[#DCE8D8] bg-white p-4 shadow-card space-y-2.5 dark:border-[#26382E] dark:bg-[#16221B]"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-extrabold">#{ord.order_code}</p>
                          <p className="text-xs font-semibold text-[#1B5E20] dark:text-[#8BC34A]">
                            {ord.buyer_name}
                          </p>
                        </div>
                        <span className="rounded-full bg-[#E8F5E9] px-2.5 py-1 text-[11px] font-bold uppercase text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                          {getLocalizedOrderStatus(ord.status, t)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600 dark:text-gray-300">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-[#2E7D32] dark:text-[#8BC34A]" />
                          {ord.delivery_address}
                        </span>
                        {ord.buyer_phone && (
                          <a
                            href={`tel:${ord.buyer_phone}`}
                            className="inline-flex items-center gap-1 font-bold text-[#2E7D32] dark:text-[#8BC34A]"
                          >
                            <Phone className="h-3.5 w-3.5" />
                            {ord.buyer_phone}
                          </a>
                        )}
                      </div>

                      <div className="space-y-1 rounded-xl bg-[#F5FAF3] p-2.5 text-xs dark:bg-[#0B120E]">
                        {ord.items.map((it) => (
                          <div key={it.id} className="flex justify-between">
                            <span>
                              {it.quantity}× {it.product_name} ({it.unit})
                            </span>
                            <span className="font-bold">₹{Number(it.line_total).toFixed(0)}</span>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        {ord.status === "accepted" && (
                          <button
                            type="button"
                            disabled={busyId === ord.id}
                            onClick={() => handleAdvanceStatus(ord.id, "packed")}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E7D32] px-3.5 py-2 text-xs font-bold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                          >
                            <Package className="h-3.5 w-3.5" />
                            <span>{t.marketMarkPackedBtn}</span>
                          </button>
                        )}
                        {ord.status === "packed" && (
                          <button
                            type="button"
                            disabled={busyId === ord.id}
                            onClick={() => handleAdvanceStatus(ord.id, "out_for_delivery")}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E7D32] px-3.5 py-2 text-xs font-bold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                          >
                            <Truck className="h-3.5 w-3.5" />
                            <span>{t.marketOutForDeliveryBtn}</span>
                          </button>
                        )}
                        {ord.status === "out_for_delivery" && (
                          <button
                            type="button"
                            disabled={busyId === ord.id}
                            onClick={() => handleAdvanceStatus(ord.id, "delivered")}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{t.marketMarkDeliveredBtn}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 2: My Products */}
      {tab === "products" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold">{t.marketMyProducts}</h3>
            {business && (
              <button
                type="button"
                onClick={openAddProduct}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white shadow-sm dark:bg-[#8BC34A] dark:text-[#0B120E]"
              >
                <Plus className="h-4 w-4" />
                <span>{t.marketAddProduct}</span>
              </button>
            )}
          </div>

          {products.length === 0 ? (
            <div className="rounded-[20px] border border-[#DCE8D8] bg-white p-6 text-center shadow-card dark:border-[#26382E] dark:bg-[#16221B]">
              <Package className="mx-auto h-9 w-9 text-[#2E7D32]/50 dark:text-[#8BC34A]/50" />
              <p className="mt-2 text-sm font-bold">{t.marketNoProductsAdded}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {products.map((prod) => (
                <div
                  key={prod.id}
                  className="flex items-center justify-between gap-3 rounded-[18px] border border-[#DCE8D8] bg-white p-3.5 shadow-card dark:border-[#26382E] dark:bg-[#16221B]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <SafePhoto
                      src={prod.images?.[0] || "/images/carousel/seed.jpg"}
                      alt={prod.name}
                      className="h-14 w-14 shrink-0 rounded-xl bg-[#F5FAF3] object-contain p-1 dark:bg-[#0B120E]"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">{prod.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {prod.unit} • {t.marketStockLabel}: {prod.stock}
                      </p>
                      <p className="text-sm font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                        ₹{Number(prod.price).toFixed(0)}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditProduct(prod)}
                      aria-label="Edit product"
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5FAF3] text-[#1B5E20] dark:bg-[#0B120E] dark:text-[#8BC34A]"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busyId === prod.id}
                      onClick={() => handleDeleteProduct(prod.id)}
                      aria-label="Delete product"
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Shop Profile */}
      {tab === "shop" && (
        <form
          onSubmit={handleSaveBusiness}
          className="space-y-3.5 rounded-[20px] border border-[#DCE8D8] bg-white p-4 shadow-card dark:border-[#26382E] dark:bg-[#16221B]"
        >
          <h3 className="text-base font-bold">{t.marketShopProfile}</h3>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-gray-600 dark:text-gray-300">
                {t.marketShopNameLabel}
              </label>
              <input
                type="text"
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder={t.marketShopNamePlaceholder}
                className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-sm dark:border-[#26382E] dark:bg-[#0B120E]"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-gray-600 dark:text-gray-300">
                {t.marketOwnerNameLabel}
              </label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-sm dark:border-[#26382E] dark:bg-[#0B120E]"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-gray-600 dark:text-gray-300">
                {t.marketPhoneLabel}
              </label>
              <input
                type="tel"
                required
                value={shopPhone}
                onChange={(e) => setShopPhone(e.target.value)}
                placeholder={t.marketPhonePlaceholder}
                className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-sm dark:border-[#26382E] dark:bg-[#0B120E]"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-gray-600 dark:text-gray-300">
                {t.marketGstLabel}
              </label>
              <input
                type="text"
                value={shopGst}
                onChange={(e) => setShopGst(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-sm dark:border-[#26382E] dark:bg-[#0B120E]"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-gray-600 dark:text-gray-300">
              {t.marketShopAddressLabel}
            </label>
            <input
              type="text"
              required
              value={shopAddress}
              onChange={(e) => setShopAddress(e.target.value)}
              placeholder={t.marketShopAddressPlaceholder}
              className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-sm dark:border-[#26382E] dark:bg-[#0B120E]"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-gray-600 dark:text-gray-300">
                {t.marketShopGpsLabel}
              </label>
              <button
                type="button"
                onClick={handleCaptureGps}
                className="inline-flex items-center gap-1 rounded-full bg-[#E8F5E9] px-3 py-1 text-xs font-bold text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]"
              >
                <Navigation className="h-3 w-3" />
                <span>{t.marketCaptureGpsBtn}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="any"
                required
                value={shopLat}
                onChange={(e) => setShopLat(e.target.value)}
                placeholder="Latitude"
                className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 text-sm dark:border-[#26382E] dark:bg-[#0B120E]"
              />
              <input
                type="number"
                step="any"
                required
                value={shopLng}
                onChange={(e) => setShopLng(e.target.value)}
                placeholder="Longitude"
                className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 text-sm dark:border-[#26382E] dark:bg-[#0B120E]"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DCE8D8] bg-[#F5FAF3] px-3.5 py-2 text-xs font-bold text-[#1B5E20] dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#8BC34A]">
              <Camera className="h-4 w-4" />
              <span>{t.marketUploadShopPhotoBtn}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleUploadImage(e, setShopPhoto)}
              />
            </label>
            {shopPhoto && (
              <SafePhoto
                src={shopPhoto}
                alt="Shop preview"
                className="h-10 w-10 rounded-xl object-cover"
              />
            )}
          </div>

          <button
            type="submit"
            disabled={savingShop}
            className="ios-btn-primary w-full bg-[#2E7D32] px-5 text-white shadow-sm dark:bg-[#8BC34A] dark:text-[#0B120E]"
          >
            {savingShop ? t.marketSavingBtn : t.marketSaveShopBtn}
          </button>
        </form>
      )}

      {/* Add/Edit Product Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4">
          <form
            onSubmit={handleSaveProduct}
            className="max-h-[90vh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingProductId ? t.marketEditProduct : t.marketAddProduct}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5F7F5] dark:bg-[#0B120E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="text-xs font-bold text-gray-600 dark:text-gray-300">
                {t.marketProductNameLabel}
              </label>
              <input
                type="text"
                required
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder={t.marketProductNamePlaceholder}
                className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-sm dark:border-[#26382E] dark:bg-[#0B120E]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-bold text-gray-600 dark:text-gray-300">
                  {t.marketCategoryLabel}
                </label>
                <select
                  required
                  value={prodCategoryId}
                  onChange={(e) => setProdCategoryId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-sm dark:border-[#26382E] dark:bg-[#0B120E]"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {getLocalizedCategoryName(c.slug, t, c, language)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-gray-600 dark:text-gray-300">
                  {t.marketUnitLabel}
                </label>
                <input
                  type="text"
                  required
                  value={prodUnit}
                  onChange={(e) => setProdUnit(e.target.value)}
                  placeholder={t.marketUnitPlaceholder}
                  className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-sm dark:border-[#26382E] dark:bg-[#0B120E]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-bold text-gray-600 dark:text-gray-300">
                  {t.marketPriceFieldLabel}
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={prodPrice}
                  onChange={(e) => setProdPrice(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-sm dark:border-[#26382E] dark:bg-[#0B120E]"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-600 dark:text-gray-300">
                  {t.marketStockQtyLabel}
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  value={prodStock}
                  onChange={(e) => setProdStock(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-sm dark:border-[#26382E] dark:bg-[#0B120E]"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-gray-600 dark:text-gray-300">
                {t.marketDescFieldLabel}
              </label>
              <textarea
                rows={2}
                value={prodDesc}
                onChange={(e) => setProdDesc(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 text-sm dark:border-[#26382E] dark:bg-[#0B120E]"
              />
            </div>

            <div className="flex items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DCE8D8] bg-[#F5FAF3] px-3.5 py-2 text-xs font-bold text-[#1B5E20] dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#8BC34A]">
                <Camera className="h-4 w-4" />
                <span>{t.marketProductImgBtn}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadImage(e, setProdImage)}
                />
              </label>
              {prodImage && (
                <SafePhoto
                  src={prodImage}
                  alt="Product preview"
                  className="h-10 w-10 rounded-xl object-contain"
                />
              )}
            </div>

            <button
              type="submit"
              disabled={savingProduct}
              className="ios-btn-primary w-full bg-[#2E7D32] px-5 text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
            >
              {savingProduct ? t.marketSavingBtn : t.marketSaveProductBtn}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
