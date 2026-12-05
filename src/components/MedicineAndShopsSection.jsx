"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  ShoppingBag,
  Store,
  Phone,
  MessageCircle,
  MapPin,
  Star,
  CheckCircle2,
  X,
  Plus,
  Truck,
  BadgeCheck,
  Loader2,
  AlertTriangle,
  Navigation,
  PackageCheck,
  Trash2,
} from "lucide-react";
import { useKisan } from "@/context/KisanContext";
import SupabaseAuthBox from "@/components/SupabaseAuthBox";
import { inferProductCategory, PRODUCT_CATEGORY_META } from "@/lib/productCategories";

function formatDaysAgo(isoDate, t) {
  if (!isoDate) return "";
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const days = Math.max(0, Math.floor(diffMs / 86400000));
  if (days === 0) return t.updatedToday;
  return `${t.updatedDaysAgoPrefix}${days}${t.updatedDaysAgoSuffix}`.trim();
}

export default function MedicineAndShopsSection({ diagnosisResult, t }) {
  const {
    location,
    detectGpsLocation,
    gpsLoading,
    accessToken,
    supabaseUser,
    farmerName: ctxFarmerName,
  } = useKisan();

  const hasVerifiedGps = Boolean(
    location &&
      location.source === "gps" &&
      typeof location.lat === "number" &&
      typeof location.lon === "number" &&
      Number.isFinite(location.lat) &&
      Number.isFinite(location.lon) &&
      !(location.lat === 0 && location.lon === 0)
  );

  const report = diagnosisResult?.report || diagnosisResult || {};
  const organicMedName = report.organicMedicine || "";
  const chemicalMedName = report.chemicalMedicine || "";
  const allRemedyTerms = Array.isArray(report.allRemedyTerms) ? report.allRemedyTerms : [];
  const remedyTermsKey = Array.from(
    new Set([organicMedName, chemicalMedName, ...allRemedyTerms].filter(Boolean))
  ).join(",");
  const cropName = report.cropName || "Crop";
  const diseaseName = report.diseaseName || "";

  const [shops, setShops] = useState([]);
  const [shopsLoading, setShopsLoading] = useState(false);
  const [shopsError, setShopsError] = useState(null);
  const [shopsSource, setShopsSource] = useState("");
  const [shopsUpdated, setShopsUpdated] = useState("");

  // Checkout Modal for real Supabase shop + product
  const [checkoutTarget, setCheckoutTarget] = useState(null); // { shop, product }
  const [packs, setPacks] = useState(1);
  const [farmerName, setFarmerName] = useState(ctxFarmerName || "");
  const [village, setVillage] = useState(location?.name || "");
  const [mobile, setMobile] = useState("");
  const [deliveryMode, setDeliveryMode] = useState("delivery");
  const [orderBusy, setOrderBusy] = useState(false);
  const [orderError, setOrderError] = useState(null);
  const [orderToast, setOrderToast] = useState(null);

  // Shop registration modal (Supabase agro_shops)
  const [registerOpen, setRegisterOpen] = useState(false);
  const [regBusy, setRegBusy] = useState(false);
  const [regError, setRegError] = useState(null);
  const [newShopName, setNewShopName] = useState("");
  const [newOwnerName, setNewOwnerName] = useState("");
  const [newShopPhone, setNewShopPhone] = useState("");
  const [newShopAddress, setNewShopAddress] = useState("");
  const [newShopVillage, setNewShopVillage] = useState("");
  const [newShopDistrict, setNewShopDistrict] = useState("");
  const [newShopLicense, setNewShopLicense] = useState("");
  const [newShopLat, setNewShopLat] = useState(
    location?.source === "gps" && location?.lat ? String(location.lat) : ""
  );
  const [newShopLng, setNewShopLng] = useState(
    location?.source === "gps" && location?.lon ? String(location.lon) : ""
  );
  const [regGpsCaptured, setRegGpsCaptured] = useState(
    Boolean(
      location?.source === "gps" &&
        location?.lat &&
        location?.lon &&
        !(location.lat === 0 && location.lon === 0)
    )
  );
  const [newShopTaluka, setNewShopTaluka] = useState("");
  const [regProducts, setRegProducts] = useState([
    {
      isCustom: false,
      product_id: "",
      name: "",
      technical_name: "",
      type: "chemical",
      pack_size: "500 g",
      price: "",
      in_stock: true,
    },
  ]);
  const [shopToast, setShopToast] = useState(false);

  // Shopkeeper Dashboard state
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [catalog, setCatalog] = useState([]);
  const [ownedShops, setOwnedShops] = useState([]);
  const [activeShopId, setActiveShopId] = useState("");
  const [selectedProdId, setSelectedProdId] = useState("");
  const [prodPrice, setProdPrice] = useState("");
  const [prodStock, setProdStock] = useState(true);
  const [dashMsg, setDashMsg] = useState(null);
  const [dashErr, setDashErr] = useState(null);
  const [shopOrders, setShopOrders] = useState([]);

  const loadShops = useCallback(async () => {
    setShopsLoading(true);
    setShopsError(null);
    try {
      const params = new URLSearchParams();
      params.set("radiusKm", "150");
      if (location?.lat && location?.lon) {
        params.set("lat", String(location.lat));
        params.set("lng", String(location.lon));
      }
      if (remedyTermsKey) params.set("technicalNames", remedyTermsKey);

      const res = await fetch(`/api/shops?${params.toString()}`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `Shops API error (${res.status})`);
      setShops(Array.isArray(json.shops) ? json.shops : []);
      setShopsSource(json.source || "Supabase + OpenStreetMap Overpass");
      setShopsUpdated(json.updated_at || "");
    } catch (err) {
      setShopsError(err instanceof Error ? err.message : "Failed to load nearby shops");
      setShops([]);
    } finally {
      setShopsLoading(false);
    }
  }, [location, remedyTermsKey, accessToken]);

  useEffect(() => {
    loadShops();
  }, [loadShops]);

  const loadShopkeeperData = useCallback(async () => {
    if (!dashboardOpen && !registerOpen) return;
    try {
      const [prodRes, shopsRes] = await Promise.all([
        fetch("/api/shop-products"),
        dashboardOpen
          ? fetch("/api/shops?includeOsm=false", {
              headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
            })
          : Promise.resolve(null),
      ]);
      const prodJson = await prodRes.json();
      if (prodRes.ok && Array.isArray(prodJson.catalog)) {
        setCatalog(prodJson.catalog);
        if (prodJson.catalog[0]) {
          setSelectedProdId((prev) => prev || prodJson.catalog[0].id);
        }
      }
      if (shopsRes) {
        const shopsJson = await shopsRes.json();
        if (shopsRes.ok && Array.isArray(shopsJson.shops)) {
          const mine = supabaseUser
            ? shopsJson.shops.filter((s) => s.owner_user_id === supabaseUser.id)
            : shopsJson.shops;
          setOwnedShops(mine);
          if (mine[0]) setActiveShopId((prev) => prev || mine[0].id);
        }
      }
    } catch {}
  }, [dashboardOpen, registerOpen, accessToken, supabaseUser]);

  useEffect(() => {
    loadShopkeeperData();
  }, [loadShopkeeperData]);

  useEffect(() => {
    if (!dashboardOpen || !activeShopId) return;
    fetch(`/api/orders?shopId=${activeShopId}`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.orders)) setShopOrders(d.orders);
      })
      .catch(() => {});
  }, [dashboardOpen, activeShopId, accessToken]);

  // Strictly sort shops nearest-first by buyer distance (range-wise)
  const sortedShops = [...shops].sort((a, b) => {
    const da = a.distanceKm !== null && a.distanceKm !== undefined ? Number(a.distanceKm) : 999999;
    const db = b.distanceKm !== null && b.distanceKm !== undefined ? Number(b.distanceKm) : 999999;
    return da - db;
  });

  // Extract real matched or stocked products across nearby registered shops (strictly nearest-first)
  const matchedOffers = [];
  for (const shop of sortedShops) {
    if (!Array.isArray(shop.products)) continue;
    for (const prod of shop.products) {
      if (prod.matchesScan || !remedyTermsKey) {
        matchedOffers.push({ shop, product: prod });
      }
    }
  }
  matchedOffers.sort((a, b) => {
    const da =
      a.shop.distanceKm !== null && a.shop.distanceKm !== undefined
        ? Number(a.shop.distanceKm)
        : 999999;
    const db =
      b.shop.distanceKm !== null && b.shop.distanceKm !== undefined
        ? Number(b.shop.distanceKm)
        : 999999;
    if (da !== db) return da - db;
    if (a.product.in_stock !== b.product.in_stock) return a.product.in_stock ? -1 : 1;
    return Number(a.product.price || 0) - Number(b.product.price || 0);
  });

  const handleConfirmOrder = async (e) => {
    e.preventDefault();
    if (!checkoutTarget) return;
    if (!hasVerifiedGps || !location) {
      setOrderError("Compulsory Live GPS Location required before placing an order.");
      return;
    }
    setOrderBusy(true);
    setOrderError(null);

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          farmer_name: farmerName.trim() || ctxFarmerName,
          mobile: mobile.trim(),
          village: village.trim() || location?.name || "",
          shop_id: checkoutTarget.shop.id,
          delivery_mode: deliveryMode,
          buyer_lat: location.lat,
          buyer_lng: location.lon,
          buyer_gps_source: location.source,
          items: [
            {
              product_id: checkoutTarget.product.product_id,
              name: checkoutTarget.product.name,
              technical_name: checkoutTarget.product.technical_name,
              pack_size: checkoutTarget.product.pack_size,
              quantity: packs,
              price: checkoutTarget.product.price,
            },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `Order failed (${res.status})`);

      // Offline cache backup of placed order
      try {
        const cachedRaw = localStorage.getItem("kisan_orders_cache_v2");
        const cached = cachedRaw ? JSON.parse(cachedRaw) : [];
        localStorage.setItem(
          "kisan_orders_cache_v2",
          JSON.stringify([json.order, ...(Array.isArray(cached) ? cached : [])].slice(0, 25))
        );
      } catch {}

      setCheckoutTarget(null);
      setMobile("");
      setOrderToast(json.order.order_code);
      setTimeout(() => setOrderToast(null), 6000);
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : "Order failed");
    } finally {
      setOrderBusy(false);
    }
  };

  const handleRegisterShop = async (e) => {
    e.preventDefault();
    setRegBusy(true);
    setRegError(null);
    try {
      const latNum = Number(newShopLat);
      const lngNum = Number(newShopLng);
      if (
        !regGpsCaptured ||
        !Number.isFinite(latNum) ||
        !Number.isFinite(lngNum) ||
        (latNum === 0 && lngNum === 0)
      ) {
        throw new Error("Compulsory Live GPS Location required before registering your shop.");
      }
      const preparedProducts = regProducts
        .filter((item) => Number(item.price) > 0 && (item.product_id || (item.name && item.technical_name)))
        .map((item) => ({
          product_id: item.isCustom ? "" : item.product_id,
          name: item.name.trim(),
          technical_name: item.technical_name.trim(),
          category: item.type === "vet" ? "vet" : undefined,
          type: item.type === "vet" ? "organic" : item.type,
          pack_size: item.pack_size.trim() || "1 Pack",
          price: Number(item.price),
          in_stock: item.in_stock,
        }));

      const res = await fetch("/api/shops", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          shop_name: newShopName.trim(),
          owner_name: newOwnerName.trim(),
          phone: newShopPhone.trim(),
          address: newShopAddress.trim() || newShopVillage.trim(),
          village: newShopVillage.trim(),
          taluka: newShopTaluka.trim(),
          district: newShopDistrict.trim() || location?.district || newShopVillage.trim(),
          lat: latNum,
          lng: lngNum,
          gps_captured: regGpsCaptured,
          license_no: newShopLicense.trim(),
          products: preparedProducts,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `Registration failed (${res.status})`);

      setNewShopName("");
      setNewOwnerName("");
      setNewShopPhone("");
      setNewShopAddress("");
      setNewShopVillage("");
      setNewShopTaluka("");
      setNewShopDistrict("");
      setNewShopLicense("");
      setRegProducts([
        {
          isCustom: false,
          product_id: "",
          name: "",
          technical_name: "",
          type: "chemical",
          pack_size: "500 g",
          price: "",
          in_stock: true,
        },
      ]);
      setRegisterOpen(false);
      setShopToast(true);
      await loadShops();
      setTimeout(() => setShopToast(false), 5000);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : "Failed to register shop");
    } finally {
      setRegBusy(false);
    }
  };

  const handleUpsertShopProduct = async (e) => {
    e.preventDefault();
    setDashMsg(null);
    setDashErr(null);
    try {
      const res = await fetch("/api/shop-products", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          shop_id: activeShopId,
          product_id: selectedProdId,
          price: Number(prodPrice),
          in_stock: prodStock,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to update inventory");
      setDashMsg("Medicine price & stock updated in Supabase.");
      setProdPrice("");
      loadShops();
    } catch (err) {
      setDashErr(err instanceof Error ? err.message : "Failed to update inventory");
    }
  };

  const updateOrderStatus = async (orderId, status) => {
    try {
      const res = await fetch("/api/orders", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ id: orderId, status }),
      });
      const json = await res.json();
      if (res.ok && json.order) {
        setShopOrders((prev) => prev.map((o) => (o.id === orderId ? json.order : o)));
      }
    } catch {}
  };

  const fillPinFromBrowserGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setNewShopLat(pos.coords.latitude.toFixed(6));
      setNewShopLng(pos.coords.longitude.toFixed(6));
      setRegGpsCaptured(true);
    });
  };

  const getWhatsAppUrl = (shop) => {
    const cleanPhone = String(shop.whatsapp || shop.phone || "").replace(/\D/g, "").slice(-10);
    const msg = [
      `*${t.waMedicineMsgTitle}*`,
      `🏪 ${shop.shop_name}`,
      `🌱 ${t.cropDetectedLabel}: ${cropName}`,
      `🔬 ${t.diseaseDetectedLabel}: ${diseaseName}`,
      organicMedName ? `🌿 ${organicMedName}` : "",
      chemicalMedName ? `⚗️ ${chemicalMedName}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    return `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(msg)}`;
  };

  return (
    <div className="space-y-4">
      {/* 1. PER-SHOP RECOMMENDED MEDICINE AVAILABILITY (ZERO FAKE PRICES) */}
      {!report.isHealthy && (
      <div className="rounded-[22px] border border-[#A5D6A7] bg-white p-4 shadow-card dark:border-[#26382E] dark:bg-[#16221B]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
              <ShoppingBag className="h-4 w-4" />
            </div>
            <div>
              <h3 className="ios-card-title text-[#1B5E20] dark:text-[#8BC34A]">
                {diseaseName ? t.diseaseMatchedMedicinesHeading || t.orderMedicinesTitle : t.orderMedicinesTitle}
              </h3>
              <p className="text-xs leading-[1.4] text-gray-500 dark:text-gray-400">
                {organicMedName || chemicalMedName
                  ? `${organicMedName}${chemicalMedName ? ` • ${chemicalMedName}` : ""}`
                  : t.orderMedicinesSub}
              </p>
            </div>
          </div>
        </div>

        {orderToast && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#8BC34A] bg-[#E8F5E9] p-2.5 text-xs font-extrabold text-[#1B5E20] dark:border-[#2E7D32] dark:bg-[#0B120E] dark:text-[#8BC34A]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              {t.medOrderConfirmed}: {orderToast}
            </span>
          </div>
        )}

        {matchedOffers.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-dashed border-[#A5D6A7] bg-[#F5F7F5] p-3.5 text-center text-xs font-bold text-gray-600 dark:border-[#26382E] dark:bg-[#0B120E] dark:text-gray-300">
            <p>{t.noNearbyStockCall}</p>
            <p className="mt-1.5 text-xs leading-[1.4] font-semibold text-gray-500">
              ⚠️ {t.pesticideDisclaimer}
            </p>
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            {matchedOffers.map(({ shop, product }, idx) => (
              <div
                key={`${shop.id}-${product.id}`}
                className="rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-3 dark:border-[#26382E] dark:bg-[#0B120E]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-block rounded-full bg-[#E8F5E9] px-2 py-0.5 text-[11px] font-medium leading-[1.2] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                        {product.type} • {product.pack_size}
                      </span>
                      {idx === 0 && shop.distanceKm !== null && (
                        <span className="inline-block rounded-full bg-[#1B5E20] px-2 py-0.5 text-[11px] font-medium leading-[1.2] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                          📍 {t.nearestBadgeLabel} ({shop.distanceKm} km)
                        </span>
                      )}
                    </div>
                    <h4 className="mt-1 text-xs font-extrabold">{product.name}</h4>
                    <p className="text-xs leading-[1.4] text-gray-500">
                      {product.technical_name} • 🏪 {shop.shop_name}
                      {shop.distanceKm !== null ? ` • ${shop.distanceKm} km` : ""}
                    </p>
                    <p className="mt-0.5 text-xs leading-[1.4] text-gray-400">
                      {formatDaysAgo(product.updated_at, t)} •{" "}
                      {product.in_stock ? t.inStockBadge : t.outOfStockLabel}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                      ₹{product.price}
                    </p>
                    <button
                      type="button"
                      disabled={!product.in_stock}
                      onClick={() => {
                        setPacks(1);
                        setCheckoutTarget({ shop, product });
                      }}
                      className="mt-1.5 rounded-full bg-[#1B5E20] px-3 py-1.5 text-[11px] font-medium leading-[1.2] text-white disabled:opacity-50 dark:bg-[#8BC34A] dark:text-[#0B120E]"
                    >
                      {t.orderNowBtn}
                    </button>
                  </div>
                </div>
              </div>
            ))}
            <p className="text-xs leading-[1.4] text-gray-500">⚠️ {t.pesticideDisclaimer}</p>
          </div>
        )}
      </div>
      )}

      {/* SHOPKEEPER DASHBOARD (REAL SUPABASE INVENTORY + ORDERS) */}
      {dashboardOpen && (
        <div className="space-y-3 rounded-[22px] border border-[#2E7D32] bg-[#F1F8E9] p-4 dark:border-[#26382E] dark:bg-[#16221B]">
          <h4 className="text-xs font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
            {t.shopDashboardTab}
          </h4>
          <SupabaseAuthBox compact />

          {ownedShops.length === 0 ? (
            <p className="text-xs font-semibold text-gray-600 dark:text-gray-300">
              {t.noDataYet} — register your shop below first to manage products and incoming orders.
            </p>
          ) : (
            <>
              <select
                value={activeShopId}
                onChange={(e) => setActiveShopId(e.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold dark:border-[#26382E] dark:bg-[#0B120E]"
              >
                {ownedShops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.shop_name} ({s.village})
                  </option>
                ))}
              </select>

              <form onSubmit={handleUpsertShopProduct} className="space-y-2">
                <select
                  value={selectedProdId}
                  onChange={(e) => setSelectedProdId(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold dark:border-[#26382E] dark:bg-[#0B120E]"
                >
                  {catalog.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.technical_name} - {p.pack_size})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="1"
                    required
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    placeholder="Price (₹)"
                    className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                  />
                  <label className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold dark:border-[#26382E] dark:bg-[#0B120E]">
                    <input
                      type="checkbox"
                      checked={prodStock}
                      onChange={(e) => setProdStock(e.target.checked)}
                    />
                    {t.inStockLabel}
                  </label>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-[12px] bg-[#1B5E20] py-3 text-[15px] sm:text-base font-semibold text-white dark:bg-[#8BC34A] dark:text-[#0B120E] min-h-[48px] leading-[1.2]"
                >
                  {t.addProductBtn}
                </button>
              </form>

              {dashMsg && <p className="text-xs font-bold text-emerald-700">{dashMsg}</p>}
              {dashErr && <p className="text-xs font-bold text-rose-600">{dashErr}</p>}

              {shopOrders.length > 0 && (
                <div className="space-y-2 pt-2">
                  <p className="text-xs font-extrabold">{t.incomingOrdersLabel}</p>
                  {shopOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="rounded-xl bg-white p-2.5 text-xs dark:bg-[#0B120E]"
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>
                          {ord.order_code} • {ord.farmer_name} ({ord.mobile})
                        </span>
                        <span className="uppercase text-[#1B5E20] dark:text-[#8BC34A]">
                          {ord.status}
                        </span>
                      </div>
                      <p className="text-xs leading-[1.4] text-gray-500">
                        {ord.village} • ₹{ord.total_amount} • {ord.delivery_mode}
                      </p>
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() => updateOrderStatus(ord.id, "accepted")}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs leading-[1.4] font-bold text-white"
                        >
                          {t.acceptBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateOrderStatus(ord.id, "delivered")}
                          className="rounded-lg bg-[#1B5E20] px-2.5 py-1 text-xs leading-[1.4] font-bold text-white"
                        >
                          {t.markDeliveredBtn}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 2. REAL NEARBY KRUSHI SEVA KENDRA LIST */}
      <div className="rounded-[22px] border border-[#DCE8D8] bg-white p-4 shadow-card dark:border-[#26382E] dark:bg-[#16221B]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
              <Store className="h-4 w-4" />
            </div>
            <div>
              <h3 className="ios-card-title text-[#142815] dark:text-[#F1F5F2]">
                {t.allNearbyShopsRangeHeading || t.nearbyKendrasTitle}
              </h3>
              <p className="text-xs leading-[1.4] text-gray-500">
                {t.rangeWiseOrderNote}
              </p>
            </div>
          </div>
        </div>

        {shopToast && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#8BC34A] bg-[#E8F5E9] p-2.5 text-xs font-extrabold text-[#1B5E20] dark:border-[#2E7D32] dark:bg-[#0B120E] dark:text-[#8BC34A]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{t.shopAddedMsg}</span>
          </div>
        )}

        {shopsError && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-rose-50 p-2.5 text-xs font-bold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{shopsError}</span>
          </div>
        )}

        {shopsLoading ? (
          <div className="mt-4 flex items-center justify-center gap-2 p-4 text-xs font-bold">
            <Loader2 className="h-4 w-4 animate-spin text-[#1B5E20]" />
            <span>{t.loadingShopsLabel}</span>
          </div>
        ) : shops.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-dashed border-gray-200 bg-[#F5F7F5] p-5 text-center text-xs font-bold text-gray-500 dark:border-[#26382E] dark:bg-[#0B120E]">
            {t.noDataYet}
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {sortedShops.map((shop, shopIdx) => {
              const mapUrl = `https://www.google.com/maps/search/?api=1&query=${shop.lat},${shop.lng}`;
              return (
                <div
                  key={shop.id}
                  className="rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-3 dark:border-[#26382E] dark:bg-[#0B120E]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="truncate text-xs font-extrabold">{shop.shop_name}</h4>
                        {shopIdx === 0 && shop.distanceKm !== null && (
                          <span className="rounded-full bg-[#1B5E20] px-2 py-0.5 text-[11px] font-medium leading-[1.2] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                            {t.nearestBadgeLabel}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs leading-[1.4] text-gray-500 dark:text-gray-400">
                        {shop.owner_name ? `${shop.owner_name} • ` : ""}
                        {shop.village}
                        {shop.district ? `, ${shop.district}` : ""}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium leading-[1.2] text-[#1B5E20] shadow-sm dark:bg-[#16221B] dark:text-[#8BC34A]">
                      <Star className="h-3 w-3 fill-[#FDD835] text-[#FDD835]" />
                      {shop.avgRating !== null
                        ? `${shop.avgRating} (${shop.reviewCount})`
                        : t.newShopRating}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs leading-[1.4]">
                    {shop.distanceKm !== null && (
                      <span className="inline-flex items-center gap-1 font-bold text-gray-600 dark:text-gray-300">
                        <MapPin className="h-3 w-3 text-[#2E7D32] dark:text-[#8BC34A]" />
                        {shop.distanceKm} km
                      </span>
                    )}
                    {shop.verified ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F5E9] px-2 py-0.5 font-extrabold text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                        <BadgeCheck className="h-3 w-3" />
                        {t.verifiedBadge}
                      </span>
                    ) : shop.isOsmUnverified ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                        {t.unverifiedOsmBadge}
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {shop.phone && (
                      <a
                        href={`tel:+91${shop.phone}`}
                        className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-[#2E7D32] bg-white py-2 text-xs leading-[1.4] font-extrabold text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        {t.callNowBtn}
                      </a>
                    )}
                    {shop.whatsapp && (
                      <a
                        href={getWhatsAppUrl(shop)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#25D366] py-2 text-xs leading-[1.4] font-extrabold text-white"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        {t.orderWhatsAppBtn}
                      </a>
                    )}
                    <a
                      href={mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1 rounded-xl bg-white px-3 py-2 text-xs leading-[1.4] font-extrabold text-gray-700 dark:bg-[#16221B] dark:text-gray-200"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      {t.directionsBtn}
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CHECKOUT MODAL */}
      {checkoutTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center">
          <form
            onSubmit={handleConfirmOrder}
            className="w-full max-w-md rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-extrabold">{t.quickOrderTitle}</h3>
                <p className="text-xs font-semibold text-[#1B5E20] dark:text-[#8BC34A]">
                  {checkoutTarget.product.name} — {checkoutTarget.shop.shop_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutTarget(null)}
                className="rounded-full bg-gray-100 p-2 dark:bg-[#0B120E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2.5">
              <div className="flex items-center justify-between rounded-xl bg-[#F5F7F5] p-3 text-xs dark:bg-[#0B120E]">
                <span className="font-bold">
                  {t.quantityLabel} ({checkoutTarget.product.pack_size}):
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPacks((p) => Math.max(1, p - 1))}
                    className="h-6 w-6 rounded-full bg-white font-extrabold dark:bg-[#16221B]"
                  >
                    -
                  </button>
                  <span className="font-extrabold">{packs}</span>
                  <button
                    type="button"
                    onClick={() => setPacks((p) => p + 1)}
                    className="h-6 w-6 rounded-full bg-[#1B5E20] font-extrabold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDeliveryMode("delivery")}
                  className={`flex items-center justify-center gap-1 rounded-xl border py-2 text-xs font-bold ${
                    deliveryMode === "delivery"
                      ? "border-[#1B5E20] bg-[#E8F5E9] text-[#1B5E20] dark:border-[#8BC34A] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]"
                      : "border-gray-200 dark:border-[#26382E]"
                  }`}
                >
                  <Truck className="h-3.5 w-3.5" />
                  {t.deliveryOption}
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryMode("pickup")}
                  className={`flex items-center justify-center gap-1 rounded-xl border py-2 text-xs font-bold ${
                    deliveryMode === "pickup"
                      ? "border-[#1B5E20] bg-[#E8F5E9] text-[#1B5E20] dark:border-[#8BC34A] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]"
                      : "border-gray-200 dark:border-[#26382E]"
                  }`}
                >
                  <PackageCheck className="h-3.5 w-3.5" />
                  {t.pickupOption}
                </button>
              </div>

              <input
                type="text"
                required
                value={farmerName}
                onChange={(e) => setFarmerName(e.target.value)}
                placeholder={t.farmerLabel}
                className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
              />
              <input
                type="tel"
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder={`${t.mobileLabel} (10 digits)`}
                className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
              />
              <input
                type="text"
                required
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                placeholder={t.cityVillageLabel}
                className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
              />

              {!hasVerifiedGps && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-bold text-amber-900 space-y-1.5">
                  <p>📍 ऑर्डर देण्यापूर्वी Live GPS लोकेशन अनिवार्य आहे.</p>
                  <button
                    type="button"
                    onClick={detectGpsLocation}
                    disabled={gpsLoading}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1B5E20] px-2.5 py-1.5 text-xs font-extrabold text-white"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    <span>{gpsLoading ? t.detectingGps : t.useGps}</span>
                  </button>
                </div>
              )}

              {orderError && <p className="text-xs font-bold text-rose-600">{orderError}</p>}

              <div className="flex items-center justify-between rounded-xl bg-[#E8F5E9] p-3 text-xs font-extrabold text-[#1B5E20] dark:bg-[#0B120E] dark:text-[#8BC34A]">
                <span>{t.totalPayable}</span>
                <span>₹{checkoutTarget.product.price * packs}</span>
              </div>

              <button
                type="submit"
                disabled={orderBusy || !hasVerifiedGps}
                className="w-full rounded-[12px] bg-[#1B5E20] py-3 text-[15px] sm:text-base font-semibold text-white dark:bg-[#8BC34A] dark:text-[#0B120E] min-h-[48px] leading-[1.2]"
              >
                {orderBusy ? t.savingLabel : t.confirmMedOrder}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REGISTER KRUSHI SEVA KENDRA MODAL */}
      {registerOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center">
          <form
            onSubmit={handleRegisterShop}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-extrabold">{t.registerShopTitle}</h3>
                <p className="text-xs leading-[1.4] text-gray-500">{t.savedSupabaseNote}</p>
              </div>
              <button
                type="button"
                onClick={() => setRegisterOpen(false)}
                className="rounded-full bg-gray-100 p-2 dark:bg-[#0B120E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2.5">
              <input
                type="text"
                required
                value={newShopName}
                onChange={(e) => setNewShopName(e.target.value)}
                placeholder={t.shopNameLabel}
                className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
              />
              <input
                type="text"
                required
                value={newOwnerName}
                onChange={(e) => setNewOwnerName(e.target.value)}
                placeholder={t.ownerNameLabel}
                className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
              />
              <input
                type="tel"
                required
                value={newShopPhone}
                onChange={(e) => setNewShopPhone(e.target.value)}
                placeholder={`${t.mobileLabel} (10)`}
                className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
              />
              <input
                type="text"
                required
                value={newShopAddress}
                onChange={(e) => setNewShopAddress(e.target.value)}
                placeholder={t.shopAddressLabel}
                className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={newShopVillage}
                  onChange={(e) => setNewShopVillage(e.target.value)}
                  placeholder={t.cityVillageLabel}
                  className="rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
                <input
                  type="text"
                  value={newShopTaluka}
                  onChange={(e) => setNewShopTaluka(e.target.value)}
                  placeholder={t.talukaLabel}
                  className="rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
                <input
                  type="text"
                  required
                  value={newShopDistrict}
                  onChange={(e) => setNewShopDistrict(e.target.value)}
                  placeholder={t.districtOnlyLabel}
                  className="rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
              </div>
              <input
                type="text"
                required
                value={newShopLicense}
                onChange={(e) => setNewShopLicense(e.target.value)}
                placeholder={t.licenseNoLabel}
                className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
              />

              {/* Stocked Medicines & Prices Right Inside Registration */}
              <div className="rounded-2xl border border-[#A5D6A7] bg-[#F1F8E9] p-3 dark:border-[#26382E] dark:bg-[#0B120E]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                    💊 {t.toolsAndMedsHeading}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setRegProducts((prev) => [
                        ...prev,
                        {
                          isCustom: false,
                          product_id: "",
                          name: "",
                          technical_name: "",
                          type: "chemical",
                          pack_size: "500 g",
                          price: "",
                          in_stock: true,
                        },
                      ])
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#1B5E20] px-2.5 py-1 text-[11px] font-medium leading-[1.2] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  >
                    <Plus className="h-3 w-3" />
                    {t.addRowBtn}
                  </button>
                </div>

                <div className="mt-2 space-y-2">
                  {regProducts.map((row, idx) => (
                    <div
                      key={idx}
                      className="space-y-1.5 rounded-xl border border-[#DCE8D8] bg-white p-2.5 dark:border-[#26382E] dark:bg-[#16221B]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-1.5 text-xs leading-[1.4] font-bold">
                          <input
                            type="checkbox"
                            checked={row.isCustom}
                            onChange={(e) =>
                              setRegProducts((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, isCustom: e.target.checked, product_id: "" } : r
                                )
                              )
                            }
                          />
                          {t.customItemLabel}
                        </label>
                        {regProducts.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setRegProducts((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {!row.isCustom ? (
                        <select
                          value={row.product_id}
                          onChange={(e) =>
                            setRegProducts((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, product_id: e.target.value } : r
                              )
                            )
                          }
                          className="w-full rounded-lg border border-gray-200 bg-[#F5F7F5] px-2.5 py-1.5 text-xs leading-[1.4] font-bold dark:border-[#26382E] dark:bg-[#0B120E]"
                        >
                          <option value="">{t.selectCatalogOpt}</option>
                          {catalog.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.technical_name} • {p.pack_size})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            value={row.name}
                            onChange={(e) =>
                              setRegProducts((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, name: e.target.value } : r
                                )
                              )
                            }
                            placeholder={t.itemNameLabel}
                            className="w-full rounded-lg border border-gray-200 bg-[#F5F7F5] px-2.5 py-1.5 text-xs leading-[1.4] font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                          />
                          <div className="grid grid-cols-3 gap-1.5">
                            <input
                              type="text"
                              value={row.technical_name}
                              onChange={(e) =>
                                setRegProducts((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, technical_name: e.target.value } : r
                                  )
                                )
                              }
                              placeholder={t.technicalOrBrandLabel}
                              className="col-span-2 rounded-lg border border-gray-200 bg-[#F5F7F5] px-2 py-1.5 text-xs leading-[1.4] font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                            />
                            <select
                              value={row.type}
                              onChange={(e) =>
                                setRegProducts((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, type: e.target.value } : r
                                  )
                                )
                              }
                              className="rounded-lg border border-gray-200 bg-[#F5F7F5] px-1.5 py-1.5 text-xs leading-[1.4] font-bold dark:border-[#26382E] dark:bg-[#0B120E]"
                            >
                              <option value="chemical">{t.itemCategoryMedicine}</option>
                              <option value="organic">{t.itemCategoryOrganic}</option>
                              <option value="vet">{t.itemCategoryVet}</option>
                            </select>
                          </div>
                          <input
                            type="text"
                            value={row.pack_size}
                            onChange={(e) =>
                              setRegProducts((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, pack_size: e.target.value } : r
                                )
                              )
                            }
                            placeholder={t.packSizeLabel}
                            className="w-full rounded-lg border border-gray-200 bg-[#F5F7F5] px-2.5 py-1.5 text-xs leading-[1.4] font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          min="1"
                          value={row.price}
                          onChange={(e) =>
                            setRegProducts((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, price: e.target.value } : r
                              )
                            )
                          }
                          placeholder={t.priceInrLabel}
                          className="rounded-lg border border-gray-200 bg-[#F5F7F5] px-2.5 py-1.5 text-xs leading-[1.4] font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                        />
                        <label className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-[#F5F7F5] px-2.5 py-1.5 text-xs leading-[1.4] font-bold dark:border-[#26382E] dark:bg-[#0B120E]">
                          <input
                            type="checkbox"
                            checked={row.in_stock}
                            onChange={(e) =>
                              setRegProducts((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, in_stock: e.target.checked } : r
                                )
                              )
                            }
                          />
                          {t.inStockLabel}
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  step="any"
                  required
                  readOnly
                  value={newShopLat}
                  placeholder="GPS Lat (Auto)"
                  className="rounded-xl border border-gray-200 bg-[#F5F7F5] px-2.5 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
                <input
                  type="number"
                  step="any"
                  required
                  readOnly
                  value={newShopLng}
                  placeholder="GPS Lng (Auto)"
                  className="rounded-xl border border-gray-200 bg-[#F5F7F5] px-2.5 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
                <button
                  type="button"
                  onClick={fillPinFromBrowserGps}
                  className="flex items-center justify-center gap-1 rounded-xl bg-[#E8F5E9] px-2 py-2 text-xs leading-[1.4] font-extrabold text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  {t.gpsPinBtn}
                </button>
              </div>

              {regError && <p className="text-xs font-bold text-rose-600">{regError}</p>}

              <button
                type="submit"
                disabled={regBusy || !regGpsCaptured}
                className="w-full rounded-[12px] bg-[#1B5E20] py-3 text-[15px] sm:text-base font-semibold text-white dark:bg-[#8BC34A] dark:text-[#0B120E] min-h-[48px] leading-[1.2]"
              >
                {regBusy ? t.savingLabel : t.submitShopBtn}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
