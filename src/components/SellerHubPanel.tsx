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
  Edit3,
  Camera,
  X,
  Navigation,
  Truck,
  KeyRound,
  Radio,
  Trash2,
  Share2,
  Wallet,
  Lock,
  ShieldCheck,
  FileCheck2,
  Upload,
  Gift,
} from "lucide-react";
import { useKisan } from "@/context/KisanContext";
import { deleteOldStorageImage } from "@/lib/supabaseStorage";
import { useOptimizedImageUpload } from "@/lib/useOptimizedImageUpload";
import ImageUploadStatus from "./ImageUploadStatus";
import { getDeviceFingerprintId } from "@/lib/deviceFingerprint";
import PolicyTermsModal from "./PolicyTermsModal";
import {
  getCategoryLabel,
  inferProductCategory,
  PRODUCT_CATEGORY_META,
  type ProductCategoryId,
  type ShopTypeId,
} from "@/lib/productCategories";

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
  order_status?: string | null;
  delivery_partner_id?: string | null;
  delivery_status?: string | null;
  delivery_fee?: number | null;
  commission_amount?: number | null;
  seller_payout?: number | null;
  pickup_otp?: string | null;
  delivery_otp?: string | null;
  partner_lat?: number | null;
  partner_lng?: number | null;
  cancel_reason?: string | null;
  cancelled_by?: string | null;
  payment_method?: string | null;
  payment_collected?: boolean | null;
  delivery_partner?: {
    id: string;
    full_name: string;
    phone: string;
    vehicle_type: string;
    vehicle_number: string;
    lat?: number | null;
    lng?: number | null;
  } | null;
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
  type: "tractor" | "drone" | "harvester" | "labor_team";
  name: string;
  owner_name: string;
  phone: string;
  village: string;
  district?: string;
  lat: number;
  lng: number;
  rate: number;
  rate_unit: "per_day" | "per_acre" | "per_hour" | "per_person";
  available: boolean;
  verified: boolean;
  photos?: string[];
}

interface OwnedShopProduct {
  id: string;
  product_id: string;
  name: string;
  technical_name?: string;
  category?: ProductCategoryId;
  pack_size: string;
  price: number;
  in_stock: boolean;
  photo?: string;
}

interface OwnedShop {
  id: string;
  shop_type?: ShopTypeId;
  shop_name: string;
  owner_name: string;
  phone: string;
  whatsapp?: string;
  address?: string;
  village: string;
  taluka?: string;
  district?: string;
  license_no?: string;
  gst_number?: string;
  allow_self_delivery?: boolean;
  seller_rejection_count?: number;
  accepted_merchant_terms?: boolean;
  kyc_status?: string | null;
  kyc_rejection_reason?: string | null;
  aadhaar_doc_url?: string | null;
  license_doc_url?: string | null;
  gst_doc_url?: string | null;
  shop_front_photo_url?: string | null;
  kyc_submitted_at?: string | null;
  kyc_consent_accepted?: boolean;
  kyc_doc_errors?: Record<string, string>;
  kyc_auto_check?: {
    passed?: boolean;
    score?: number;
    summary?: string;
    checks?: Array<{ key: string; label: string; ok: boolean; message: string }>;
  };
  lat: number;
  lng: number;
  verified: boolean;
  products: OwnedShopProduct[];
  photos?: string[];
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

export default function SellerHubPanel({
  compact = false,
  listingsOnly = false,
  enquiriesOnly = false,
}: {
  compact?: boolean;
  listingsOnly?: boolean;
  enquiriesOnly?: boolean;
}) {
  const { accessToken, supabaseUser, triggerNotificationSync, t, language } = useKisan();
  const sellerCancelReasons: string[] = Array.isArray(t.sellerCancelReasons)
    ? t.sellerCancelReasons
    : [];

  const [tab, setTab] = useState<SellerTab>(
    listingsOnly ? "listings" : enquiriesOnly ? "enquiries" : "all"
  );
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bookings, setBookings] = useState<SellerBooking[]>([]);
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [enquiries, setEnquiries] = useState<SellerEnquiry[]>([]);
  const [providers, setProviders] = useState<OwnedProvider[]>([]);
  const [shops, setShops] = useState<OwnedShop[]>([]);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [catalogNotice, setCatalogNotice] = useState<string | null>(null);
  const [sellerRefState, setSellerRefState] = useState<{
    enabled: boolean;
    bonusPct: number;
    ownCode: string;
    claim: { referral_code: string; status: string; reward_amount: number; note?: string | null } | null;
  } | null>(null);
  const [sellerRefInput, setSellerRefInput] = useState("");
  const [sellerRefBusy, setSellerRefBusy] = useState(false);
  const [sellerRefMsg, setSellerRefMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Edit Shop modal state
  const [editingShop, setEditingShop] = useState<OwnedShop | null>(null);
  const [shopForm, setShopForm] = useState({
    shop_type: "agro_shop" as ShopTypeId,
    shop_name: "",
    owner_name: "",
    phone: "",
    whatsapp: "",
    address: "",
    village: "",
    taluka: "",
    district: "",
    license_no: "",
    gst_number: "",
    allow_self_delivery: false,
    accepted_merchant_terms: false,
    lat: "",
    lng: "",
    photos: [] as string[],
  });
  const [showSellerPolicyModal, setShowSellerPolicyModal] = useState(false);

  // Edit Provider modal state
  const [editingProv, setEditingProv] = useState<OwnedProvider | null>(null);
  const [provForm, setProvForm] = useState({
    type: "tractor" as OwnedProvider["type"],
    name: "",
    owner_name: "",
    phone: "",
    village: "",
    district: "",
    rate: "",
    rate_unit: "per_acre" as OwnedProvider["rate_unit"],
    lat: "",
    lng: "",
    photos: [] as string[],
  });
  const [editBusy, setEditBusy] = useState(false);
  const [editErr, setEditErr] = useState<string | null>(null);

  // Seller order cancellation modal state
  const [cancelOrderTarget, setCancelOrderTarget] = useState<{
    id: string;
    orderCode: string;
    nextStatus: "rejected" | "cancelled";
  } | null>(null);
  const [sellerCancelChoice, setSellerCancelChoice] = useState<string>(sellerCancelReasons[0]);
  const [sellerCancelCustom, setSellerCancelCustom] = useState("");
  const [sellerCancelErr, setSellerCancelErr] = useState<string | null>(null);

  // Seller add/edit product modal state
  const [addProdShop, setAddProdShop] = useState<OwnedShop | null>(null);
  const [editingProdProductId, setEditingProdProductId] = useState<string | null>(null);
  const [prodCatalog, setProdCatalog] = useState<
    Array<{
      id: string;
      name: string;
      technical_name: string;
      type: string;
      category?: ProductCategoryId;
      pack_size: string;
    }>
  >([]);
  const [catalogCatFilter, setCatalogCatFilter] = useState<ProductCategoryId | "all">("all");
  const [prodMode, setProdMode] = useState<"custom" | "catalog">("catalog");
  const [selectedCatalogId, setSelectedCatalogId] = useState("");
  const [prodForm, setProdForm] = useState({
    name: "",
    technical_name: "",
    category: "fertilizer" as ProductCategoryId,
    type: "chemical" as "chemical" | "organic",
    pack_size: "",
    price: "",
    in_stock: true,
    photo: "",
  });
  const [prodBusy, setProdBusy] = useState(false);
  const [prodErr, setProdErr] = useState<string | null>(null);

  // Seller KYC document upload state per shop
  const [kycDraftByShop, setKycDraftByShop] = useState<
    Record<
      string,
      {
        aadhaar_doc_url: string;
        license_doc_url: string;
        gst_doc_url: string;
        shop_front_photo_url: string;
      }
    >
  >({});
  const [kycBusyShopId, setKycBusyShopId] = useState<string | null>(null);
  const [kycStatusNotice, setKycStatusNotice] = useState<string | null>(null);
  const [kycConsentByShop, setKycConsentByShop] = useState<Record<string, boolean>>({});
  const [kycDocErrorsByShop, setKycDocErrorsByShop] = useState<
    Record<string, Record<string, string>>
  >({});
  const kycImgUpload = useOptimizedImageUpload(accessToken);
  const shopPhotoUpload = useOptimizedImageUpload(accessToken);
  const provPhotoUpload = useOptimizedImageUpload(accessToken);
  const prodPhotoUpload = useOptimizedImageUpload(accessToken);

  const loadSellerData = useCallback(async (silent = false) => {
    const cacheKey = "kisan_seller_hub_cache_v1";
    let hasCache = false;
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.bookings)) setBookings(parsed.bookings);
        if (Array.isArray(parsed?.orders)) setOrders(parsed.orders);
        if (Array.isArray(parsed?.enquiries)) setEnquiries(parsed.enquiries);
        if (Array.isArray(parsed?.providers)) setProviders(parsed.providers);
        if (Array.isArray(parsed?.shops)) setShops(parsed.shops);
        hasCache = true;
      }
    } catch {}

    if (!accessToken) {
      setLoading(false);
      return;
    }
    if (hasCache) setLoading(false);
    else if (!silent) setLoading(true);
    setStatusError(null);
    const headers = { Authorization: `Bearer ${accessToken}` };
    try {
      const [bkRes, ordRes, enqRes, provRes, shopRes, refRes] = await Promise.all([
        fetch("/api/bookings?scope=seller", { headers }),
        fetch("/api/orders?scope=seller", { headers }),
        fetch("/api/enquiries?scope=seller", { headers }),
        fetch("/api/providers?ownerOnly=true", { headers }),
        fetch("/api/shops?ownerOnly=true&includeOsm=false", { headers }),
        fetch("/api/referrals?role=seller", { headers }),
      ]);

      const [bkJ, ordJ, enqJ, provJ, shopJ, refJ] = await Promise.all([
        bkRes.json().catch(() => ({})),
        ordRes.json().catch(() => ({})),
        enqRes.json().catch(() => ({})),
        provRes.json().catch(() => ({})),
        shopRes.json().catch(() => ({})),
        refRes.json().catch(() => ({})),
      ]);

      if (refRes.ok && refJ) {
        const s = refJ.settings || {};
        setSellerRefState({
          enabled: Boolean(s.referral_enabled ?? true) && Boolean(s.seller_referral_enabled ?? true),
          bonusPct: Number(s.seller_referral_bonus_pct ?? 10),
          ownCode: String(refJ.seller?.ownCode || ""),
          claim: refJ.seller?.claim || null,
        });
      }

      const sortNewest = <T extends { created_at?: string }>(arr: T[]) =>
        [...arr].sort(
          (a, b) =>
            new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
        );
      const nextBookings =
        bkRes.ok && Array.isArray(bkJ.bookings)
          ? sortNewest(bkJ.bookings as SellerBooking[])
          : null;
      const nextOrders =
        ordRes.ok && Array.isArray(ordJ.orders)
          ? sortNewest(ordJ.orders as SellerOrder[])
          : null;
      const nextEnquiries =
        enqRes.ok && Array.isArray(enqJ.enquiries)
          ? sortNewest(enqJ.enquiries as SellerEnquiry[])
          : null;
      const nextProviders =
        provRes.ok && Array.isArray(provJ.providers) ? provJ.providers : null;
      const nextShops = shopRes.ok && Array.isArray(shopJ.shops) ? shopJ.shops : null;

      if (nextBookings) setBookings(nextBookings);
      if (nextOrders) setOrders(nextOrders);
      if (nextEnquiries) setEnquiries(nextEnquiries);
      if (nextProviders) setProviders(nextProviders);
      if (nextShops) setShops(nextShops);

      try {
        localStorage.setItem(
          cacheKey,
          JSON.stringify({
            bookings: (nextBookings || []).slice(0, 20),
            orders: (nextOrders || []).slice(0, 20),
            enquiries: (nextEnquiries || []).slice(0, 20),
            providers: (nextProviders || []).slice(0, 5),
            shops: (nextShops || []).slice(0, 5).map((s: OwnedShop) => ({
              ...s,
              photos: undefined,
            })),
          })
        );
      } catch {}
    } catch (err) {
      if (!silent && !hasCache) {
        setStatusError(err instanceof Error ? err.message : "Failed to load Seller Hub");
      }
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    loadSellerData(false);
  }, [loadSellerData]);

  useEffect(() => {
    const onLiveSync = () => {
      void loadSellerData(true);
    };
    window.addEventListener("kisan-live-sync", onLiveSync);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadSellerData(true);
      }
    }, 6000);
    return () => {
      window.removeEventListener("kisan-live-sync", onLiveSync);
      window.clearInterval(timer);
    };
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
      if (res.ok) {
        await loadSellerData();
        void triggerNotificationSync();
      }
    } finally {
      setBusyId(null);
    }
  };

  const updateOrderStatus = async (
    id: string,
    status: string,
    cancelReason?: string
  ): Promise<boolean> => {
    if (!accessToken) return false;
    setBusyId(id);
    setStatusError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          id,
          status,
          ...(cancelReason ? { cancel_reason: cancelReason, cancelled_by: "seller" } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusError(json?.error || "Failed to update order status");
        return false;
      }
      await loadSellerData();
      void triggerNotificationSync();
      return true;
    } finally {
      setBusyId(null);
    }
  };

  const openSellerCancelModal = (ord: SellerOrder, nextStatus: "rejected" | "cancelled") => {
    setCancelOrderTarget({ id: ord.id, orderCode: ord.order_code, nextStatus });
    setSellerCancelChoice(sellerCancelReasons[0]);
    setSellerCancelCustom("");
    setSellerCancelErr(null);
  };

  const switchOrderToSelfDelivery = async (orderId: string) => {
    if (!accessToken) return;
    setBusyId(orderId);
    setStatusError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          id: orderId,
          delivery_mode: "SELLER_SELF_DELIVERY",
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusError(json?.error || "Failed to enable Shop Self-Delivery");
        return;
      }
      await loadSellerData();
      void triggerNotificationSync();
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmSellerCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelOrderTarget) return;
    const isOther = sellerCancelChoice === sellerCancelReasons[sellerCancelReasons.length - 1];
    const isOutOfStock = sellerCancelChoice === sellerCancelReasons[0];
    const reason = (isOther ? sellerCancelCustom : sellerCancelChoice).trim();
    if (reason.length < 3) {
      setSellerCancelErr(t.reasonValidationErr);
      return;
    }
    if (!accessToken) return;
    setBusyId(cancelOrderTarget.id);
    setStatusError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          id: cancelOrderTarget.id,
          status: cancelOrderTarget.nextStatus,
          cancel_reason: reason,
          cancel_reason_code: isOutOfStock ? "OUT_OF_STOCK" : "OTHER",
          cancelled_by: "seller",
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSellerCancelErr(json?.error || "Failed to cancel order");
        return;
      }
      setCancelOrderTarget(null);
      await loadSellerData();
      void triggerNotificationSync();
    } finally {
      setBusyId(null);
    }
  };

  const openAddProductModal = async (shop: OwnedShop, existingProd?: OwnedShopProduct) => {
    setAddProdShop(shop);
    setEditingProdProductId(existingProd ? existingProd.product_id : null);
    setProdMode("catalog");
    setSelectedCatalogId(existingProd ? existingProd.product_id : "");
    const defaultCat: ProductCategoryId =
      shop.shop_type === "nursery" ? "nursery" : "fertilizer";
    setCatalogCatFilter(shop.shop_type === "nursery" ? "nursery" : "all");
    setProdForm({
      name: existingProd?.name || "",
      technical_name: existingProd?.technical_name || "",
      category: existingProd ? inferProductCategory(existingProd) : defaultCat,
      type:
        existingProd && inferProductCategory(existingProd) === "organic"
          ? "organic"
          : "chemical",
      pack_size: existingProd?.pack_size || "",
      price: existingProd ? String(existingProd.price) : "",
      in_stock: existingProd ? existingProd.in_stock : true,
      photo: existingProd?.photo || "",
    });
    setProdErr(null);
    if (!existingProd && prodCatalog.length === 0) {
      try {
        const res = await fetch("/api/shop-products");
        const json = await res.json().catch(() => ({}));
        if (res.ok && Array.isArray(json.catalog)) {
          setProdCatalog(json.catalog);
        }
      } catch {
        // non-fatal; custom add always works
      }
    }
  };

  const buildCatalogText = (targetShop?: OwnedShop) => {
    const shopList = targetShop ? [targetShop] : shops;
    if (shopList.length === 0) return "";
    const sections = shopList.map((s) => {
      const inStockProds = (s.products || []).filter((p) => p.in_stock && Number(p.price) > 0);
      const lines = inStockProds.map(
        (p, i) => `${i + 1}. ${p.name} (${p.pack_size}) - ₹${p.price}`
      );
      return `*${s.shop_name}* (${s.village})\n📞 +91 ${cleanTenDigits(s.phone)}\n${
        lines.length > 0 ? lines.join("\n") : "• Contact us for latest stock & rates."
      }`;
    });
    return `📦 *MeKisan ${t.sellerCatalogTitle}*\n\n${sections.join("\n\n")}`;
  };

  const handleShareCatalog = async (shop: OwnedShop) => {
    const text = buildCatalogText(shop);
    if (!text) return;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: `${shop.shop_name} — ${t.sellerCatalogTitle}`, text });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(text);
      setCatalogNotice(t.catalogCopiedMsg);
      window.setTimeout(() => setCatalogNotice(null), 4000);
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    }
  };

  const handleSendCatalogToEnquirer = (enq: SellerEnquiry) => {
    const phone10 = cleanTenDigits(enq.buyer_phone);
    const catalogBody = buildCatalogText();
    const fullMsg = catalogBody
      ? `${enq.buyer_name},\n\n${catalogBody}`
      : `${enq.buyer_name}, we received your enquiry: "${enq.message}".`;
    if (phone10) {
      window.open(
        `https://wa.me/91${phone10}?text=${encodeURIComponent(fullMsg)}`,
        "_blank",
        "noopener,noreferrer"
      );
    } else {
      try {
        void navigator.clipboard.writeText(fullMsg);
        setCatalogNotice(t.catalogCopiedMsg);
        window.setTimeout(() => setCatalogNotice(null), 4000);
      } catch {}
    }
    if (enq.status === "pending") {
      void updateEnquiryStatus(enq.id, "contacted");
    }
  };

  const handleSaveNewProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !addProdShop) return;
    const priceNum = Number(prodForm.price);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setProdErr(t.priceRequiredListingErr);
      return;
    }
    if (!editingProdProductId && prodMode === "catalog" && !selectedCatalogId) {
      setProdErr(t.selectCatalogPlaceholder);
      return;
    }
    if (!editingProdProductId && prodMode === "custom" && !prodForm.name.trim()) {
      setProdErr(t.productNamePlaceholder);
      return;
    }
    setProdBusy(true);
    setProdErr(null);
    try {
      const resolvedPackSize = prodForm.pack_size.trim() || "1 Unit";
      const catLabel = PRODUCT_CATEGORY_META[prodForm.category]?.labels?.en || prodForm.category;
      const resolvedTechName =
        prodForm.technical_name.trim() || `${prodForm.name.trim()} - ${catLabel}`;
      const payload =
        editingProdProductId
          ? {
              shop_id: addProdShop.id,
              product_id: editingProdProductId,
              price: priceNum,
              in_stock: prodForm.in_stock,
              photo: prodForm.photo || undefined,
            }
          : prodMode === "catalog"
          ? {
              shop_id: addProdShop.id,
              product_id: selectedCatalogId,
              price: priceNum,
              in_stock: prodForm.in_stock,
              photo: prodForm.photo || undefined,
            }
          : {
              shop_id: addProdShop.id,
              name: prodForm.name.trim(),
              technical_name: resolvedTechName,
              category: prodForm.category,
              type: PRODUCT_CATEGORY_META[prodForm.category]?.dbType || prodForm.type,
              pack_size: resolvedPackSize,
              price: priceNum,
              in_stock: prodForm.in_stock,
              photo: prodForm.photo || undefined,
            };
      const res = await fetch("/api/shop-products", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Failed to save product");
      }
      setAddProdShop(null);
      setEditingProdProductId(null);
      await loadSellerData();
    } catch (err) {
      setProdErr(err instanceof Error ? err.message : "Failed to save product");
    } finally {
      setProdBusy(false);
    }
  };

  const deleteShopProduct = async (prod: OwnedShopProduct) => {
    if (!accessToken) return;
    setBusyId(prod.id);
    setStatusError(null);
    try {
      const res = await fetch(`/api/shop-products?id=${encodeURIComponent(prod.id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusError(json?.error || "Failed to delete product");
        return;
      }
      await loadSellerData();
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
      if (res.ok) {
        await loadSellerData();
        void triggerNotificationSync();
      }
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

  const openEditShop = (shop: OwnedShop) => {
    setEditErr(null);
    setShopForm({
      shop_type: shop.shop_type === "nursery" ? "nursery" : "agro_shop",
      shop_name: shop.shop_name || "",
      owner_name: shop.owner_name || "",
      phone: shop.phone || "",
      whatsapp: shop.whatsapp || shop.phone || "",
      address: shop.address || "",
      village: shop.village || "",
      taluka: shop.taluka || "",
      district: shop.district || "",
      license_no: shop.license_no || "",
      gst_number: shop.gst_number || "",
      allow_self_delivery: Boolean(shop.allow_self_delivery),
      accepted_merchant_terms: Boolean(shop.accepted_merchant_terms),
      lat: shop.lat ? String(shop.lat) : "",
      lng: shop.lng ? String(shop.lng) : "",
      photos: Array.isArray(shop.photos) ? shop.photos : [],
    });
    setEditingShop(shop);
  };

  const handleSaveShopEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingShop || !accessToken) return;
    setEditBusy(true);
    setEditErr(null);
    try {
      const deviceId = getDeviceFingerprintId();
      const res = await fetch("/api/shops", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-device-id": deviceId,
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          id: editingShop.id,
          shop_type: shopForm.shop_type,
          shop_name: shopForm.shop_name,
          owner_name: shopForm.owner_name,
          phone: shopForm.phone,
          whatsapp: shopForm.whatsapp,
          address: shopForm.address,
          village: shopForm.village,
          taluka: shopForm.taluka,
          district: shopForm.district,
          license_no: shopForm.license_no,
          gst_number: shopForm.gst_number.trim().toUpperCase(),
          allow_self_delivery: shopForm.allow_self_delivery,
          accepted_merchant_terms: shopForm.accepted_merchant_terms,
          device_fingerprint_id: deviceId,
          lat: Number(shopForm.lat),
          lng: Number(shopForm.lng),
          photos: shopForm.photos,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to save shop details");
      setEditingShop(null);
      await loadSellerData();
    } catch (err) {
      setEditErr(err instanceof Error ? err.message : "Failed to save shop");
    } finally {
      setEditBusy(false);
    }
  };

  const openEditProvider = (prov: OwnedProvider) => {
    setEditErr(null);
    setProvForm({
      type: prov.type || "tractor",
      name: prov.name || "",
      owner_name: prov.owner_name || "",
      phone: prov.phone || "",
      village: prov.village || "",
      district: prov.district || "",
      rate: String(prov.rate || ""),
      rate_unit: prov.rate_unit || "per_acre",
      lat: prov.lat ? String(prov.lat) : "",
      lng: prov.lng ? String(prov.lng) : "",
      photos: Array.isArray(prov.photos) ? prov.photos : [],
    });
    setEditingProv(prov);
  };

  const handleSaveProviderEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProv || !accessToken) return;
    setEditBusy(true);
    setEditErr(null);
    try {
      const res = await fetch("/api/providers", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          id: editingProv.id,
          type: provForm.type,
          name: provForm.name,
          owner_name: provForm.owner_name,
          phone: provForm.phone,
          village: provForm.village,
          district: provForm.district,
          rate: Number(provForm.rate),
          rate_unit: provForm.rate_unit,
          lat: Number(provForm.lat),
          lng: Number(provForm.lng),
          photos: provForm.photos,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to update listing");
      setEditingProv(null);
      await loadSellerData();
    } catch (err) {
      setEditErr(err instanceof Error ? err.message : "Failed to save listing");
    } finally {
      setEditBusy(false);
    }
  };

  const unverifiedShops = shops.filter((s) => !s.verified);
  const sellerGlobalKycLocked = shops.length > 0 && !shops.some((s) => Boolean(s.verified));
  const isShopVerified = (shopId?: string | null) => {
    if (!shopId) return !sellerGlobalKycLocked;
    const found = shops.find((s) => s.id === shopId);
    return found ? Boolean(found.verified) : !sellerGlobalKycLocked;
  };

  const getKycDraft = (shop: OwnedShop) => {
    const draft = kycDraftByShop[shop.id];
    return {
      aadhaar_doc_url: draft?.aadhaar_doc_url || shop.aadhaar_doc_url || "",
      license_doc_url: draft?.license_doc_url || shop.license_doc_url || "",
      gst_doc_url: draft?.gst_doc_url || shop.gst_doc_url || "",
      shop_front_photo_url: draft?.shop_front_photo_url || shop.shop_front_photo_url || "",
    };
  };

  const updateKycDraftField = (
    shop: OwnedShop,
    field: "aadhaar_doc_url" | "license_doc_url" | "gst_doc_url" | "shop_front_photo_url",
    value: string
  ) => {
    setKycDraftByShop((prev) => {
      const base = prev[shop.id] || {
        aadhaar_doc_url: shop.aadhaar_doc_url || "",
        license_doc_url: shop.license_doc_url || "",
        gst_doc_url: shop.gst_doc_url || "",
        shop_front_photo_url: shop.shop_front_photo_url || "",
      };
      return {
        ...prev,
        [shop.id]: {
          ...base,
          [field]: value,
        },
      };
    });
  };

  const handleSubmitKycDocs = async (shop: OwnedShop) => {
    if (!accessToken) return;
    const docs = getKycDraft(shop);
    const consentOk = Boolean(kycConsentByShop[shop.id]);
    if (!docs.aadhaar_doc_url || !docs.license_doc_url) {
      setKycDocErrorsByShop((prev) => ({
        ...prev,
        [shop.id]: {
          ...(!docs.aadhaar_doc_url
            ? { aadhaar_doc_url: "Owner Aadhaar / ID Card photo is required." }
            : {}),
          ...(!docs.license_doc_url
            ? { license_doc_url: "Krushi / Shop License photo is required." }
            : {}),
        },
      }));
      setStatusError(
        "Please upload both Owner Aadhaar / ID Card Photo and Shop / Krushi License Photo."
      );
      return;
    }
    if (!consentOk) {
      setStatusError(
        "Please accept the Document Safety & Legal Proof Warning before submitting KYC documents."
      );
      return;
    }
    setKycBusyShopId(shop.id);
    setStatusError(null);
    setKycStatusNotice(null);
    try {
      const res = await fetch("/api/shops", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          id: shop.id,
          action: "submit_kyc_docs",
          kyc_consent_accepted: true,
          kyc_docs: docs,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json?.docErrors && typeof json.docErrors === "object") {
          setKycDocErrorsByShop((prev) => ({
            ...prev,
            [shop.id]: json.docErrors as Record<string, string>,
          }));
        }
        throw new Error(json?.error || "Failed to upload KYC documents");
      }
      setKycDocErrorsByShop((prev) => ({ ...prev, [shop.id]: {} }));
      setKycStatusNotice(
        json?.autoVerify?.summary ||
          `KYC documents auto-verified for ${shop.shop_name}! All seller options will unlock automatically once Admin views & approves.`
      );
      await loadSellerData(true);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : "Failed to upload KYC documents");
    } finally {
      setKycBusyShopId(null);
    }
  };

  const pendingBookings = bookings.filter((b) => b.status === "pending").length;
  const pendingOrders = orders.filter(
    (o) =>
      o.status === "pending" ||
      (o.status === "accepted" &&
        o.order_status !== "packed" &&
        !o.delivery_partner_id &&
        o.delivery_status !== "delivered")
  ).length;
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

  const activeTab: SellerTab = listingsOnly
    ? "listings"
    : enquiriesOnly
    ? "enquiries"
    : tab;
  const showKpiSummary = !listingsOnly && !enquiriesOnly && activeTab !== "enquiries";
  const visibleBookings =
    !listingsOnly && !enquiriesOnly && (activeTab === "all" || activeTab === "bookings")
      ? bookings
      : [];
  const visibleOrders =
    !listingsOnly && !enquiriesOnly && (activeTab === "all" || activeTab === "orders")
      ? orders
      : [];
  const visibleEnquiries =
    !listingsOnly && (enquiriesOnly || activeTab === "all" || activeTab === "enquiries")
      ? enquiries
      : [];

  return (
    <section className="overflow-hidden rounded-[26px] border border-[#CBE0C4] bg-white shadow-card dark:border-[#26382E] dark:bg-[#14221A]">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] p-4 text-white dark:from-[#0E2819] dark:via-[#163D27] dark:to-[#1F5638]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FDD835] px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] uppercase tracking-wider text-[#142815]">
                {enquiriesOnly ? (
                  <MessageSquare className="h-3 w-3" />
                ) : (
                  <Store className="h-3 w-3" />
                )}
                {listingsOnly
                  ? t.sellerCatalogTitle
                  : enquiriesOnly
                  ? t.tabEnquiries
                  : t.navSellerHub}
              </span>
              {!listingsOnly && (enquiriesOnly ? pendingEnquiries > 0 : totalPending > 0) && (
                <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-medium leading-[1.2] text-white">
                  {enquiriesOnly ? pendingEnquiries : totalPending} New
                </span>
              )}
            </div>
            <h2 className="mt-1.5 text-base font-extrabold tracking-tight sm:text-lg">
              {listingsOnly
                ? t.sellerListingsLabel
                : enquiriesOnly
                ? t.sellerEnquiriesLabel
                : t.sellerHubTitle}
            </h2>
            <p className="text-xs leading-[1.4] text-[#E8F5E9]">
              {listingsOnly
                ? t.profileManageSub
                : enquiriesOnly
                ? t.sellerEnquiriesSubtitle
                : t.sellerHubSubtitle}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                void loadSellerData(false);
              }}
              disabled={loading}
              aria-label="Refresh Seller Hub"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
            {listingsOnly && (
              totalListings < 2 ? (
                <Link
                  href="/bookings?add=1"
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold leading-[1.35] text-[#114C22] shadow-sm transition hover:bg-[#E8F5E9]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t.addBtn}
                </Link>
              ) : (
                <span className="rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-medium leading-[1.2] text-[#FDD835]">
                  2/2 Max
                </span>
              )
            )}
            {(compact || listingsOnly) && (
              <Link
                href="/"
                className="inline-flex items-center gap-0.5 rounded-full bg-[#8BC34A] px-3 py-1.5 text-xs font-semibold leading-[1.35] text-[#0B120E]"
              >
                {t.openFullSellerHubBtn}
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            )}
            {!listingsOnly && !enquiriesOnly && (
              <Link
                href={sellerGlobalKycLocked ? "#" : "/profile?panel=seller_wallet"}
                aria-disabled={sellerGlobalKycLocked}
                onClick={(e) => {
                  if (sellerGlobalKycLocked) e.preventDefault();
                }}
                className={`inline-flex items-center gap-1 rounded-full bg-[#FDD835] px-3 py-1.5 text-xs font-semibold leading-[1.35] text-[#142815] shadow-sm ${
                  sellerGlobalKycLocked ? "opacity-45 cursor-not-allowed" : ""
                }`}
              >
                {sellerGlobalKycLocked ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <Wallet className="h-3.5 w-3.5" />
                )}
                <span>{t.sellerWalletTitle}</span>
              </Link>
            )}
          </div>
        </div>

        {/* 4 Flipkart-Seller KPI Scorecards (hidden in Enquiries tab, Enquiries-only page & Profile listings mode) */}
        {showKpiSummary && (
          <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-2xl bg-white/15 p-2.5 backdrop-blur-sm">
              <p className="flex items-center gap-1 text-xs leading-[1.4] font-bold text-[#DCEDC8]">
                <Clock className="h-3 w-3" />
                {t.sellerPendingLabel}
              </p>
              <p className="mt-0.5 text-lg font-extrabold text-white">{totalPending}</p>
            </div>
            <div className="rounded-2xl bg-white/15 p-2.5 backdrop-blur-sm">
              <p className="flex items-center gap-1 text-xs leading-[1.4] font-bold text-[#DCEDC8]">
                <MessageSquare className="h-3 w-3" />
                {t.sellerEnquiriesLabel}
              </p>
              <p className="mt-0.5 text-lg font-extrabold text-white">{enquiries.length}</p>
            </div>
            <div className="rounded-2xl bg-white/15 p-2.5 backdrop-blur-sm">
              <p className="flex items-center gap-1 text-xs leading-[1.4] font-bold text-[#DCEDC8]">
                <ShoppingBag className="h-3 w-3" />
                {t.sellerBookingsLabel} + {t.sellerOrdersLabel}
              </p>
              <p className="mt-0.5 text-lg font-extrabold text-white">
                {bookings.length + orders.length}
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 p-2.5 backdrop-blur-sm">
              <p className="flex items-center gap-1 text-xs leading-[1.4] font-bold text-[#DCEDC8]">
                <IndianRupee className="h-3 w-3" />
                {t.sellerRevenueLabel}
              </p>
              <p className="mt-0.5 text-lg font-extrabold text-[#FDD835]">
                ₹{Math.round(estRevenue).toLocaleString("en-IN")}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Seller Referral Code Banner (add code for 10% Extra Bonus on next delivered order) */}
      {!compact && !listingsOnly && !enquiriesOnly && sellerRefState?.enabled && (
        <div className="mx-3 mt-3 rounded-2xl border border-[#A5D6A7] bg-[#F1F8E9] p-3 text-xs dark:border-[#2E7D32] dark:bg-[#0D1A12]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-extrabold text-[#14532D] dark:text-[#8BC34A]">
              <Gift className="h-4 w-4 text-[#1B5E20] dark:text-[#FDD835]" />
              {sellerRefState.claim
                ? sellerRefState.claim.status === "rewarded"
                  ? `Referral Bonus Earned: +₹${sellerRefState.claim.reward_amount} (${sellerRefState.claim.referral_code})`
                  : `Referral Active (${sellerRefState.claim.referral_code}) • ${sellerRefState.bonusPct}% Extra Bonus on next delivered order!`
                : `Have a Referral Code? Add it to earn ${sellerRefState.bonusPct}% Extra Bonus on next completed order!`}
            </span>
            {sellerRefState.ownCode && (
              <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[10px] font-black text-[#14532D] dark:bg-[#16241C] dark:text-[#FDD835]">
                Your Code: {sellerRefState.ownCode}
              </span>
            )}
          </div>
          {!sellerRefState.claim && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!accessToken) return;
                const clean = sellerRefInput.trim().toUpperCase();
                if (!clean || clean.length < 4) {
                  setSellerRefMsg({ type: "err", text: "Enter a valid referral code." });
                  return;
                }
                setSellerRefBusy(true);
                setSellerRefMsg(null);
                try {
                  const deviceId = getDeviceFingerprintId();
                  const res = await fetch("/api/referrals", {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization: `Bearer ${accessToken}`,
                      "x-device-id": deviceId,
                    },
                    body: JSON.stringify({
                      role: "seller",
                      referral_code: clean,
                      shop_id: shops[0]?.id,
                      device_fingerprint_id: deviceId,
                    }),
                  });
                  const json = await res.json();
                  if (!res.ok) {
                    setSellerRefMsg({ type: "err", text: json?.error || "Invalid referral code" });
                    return;
                  }
                  setSellerRefInput("");
                  setSellerRefMsg({
                    type: "ok",
                    text: `Code ${clean} applied ✓ — ${sellerRefState.bonusPct}% bonus ready on your next delivered order!`,
                  });
                  await loadSellerData(true);
                } finally {
                  setSellerRefBusy(false);
                }
              }}
              className="mt-2 flex gap-2"
            >
              <input
                type="text"
                value={sellerRefInput}
                onChange={(e) =>
                  setSellerRefInput(e.target.value.toUpperCase().replace(/\s+/g, ""))
                }
                placeholder="Enter Referral Code (e.g. MKSELL-...)"
                className="min-w-0 flex-1 rounded-xl border border-[#CBE0C4] bg-white px-3 py-2 font-mono text-xs font-bold uppercase dark:border-[#26382E] dark:bg-[#0B120E]"
              />
              <button
                type="submit"
                disabled={sellerRefBusy}
                className="rounded-xl bg-[#1B5E20] px-3.5 py-2 text-xs font-extrabold text-white disabled:opacity-50 dark:bg-[#8BC34A] dark:text-[#0B120E]"
              >
                {sellerRefBusy ? "..." : "Apply"}
              </button>
            </form>
          )}
          {sellerRefMsg && (
            <p
              className={`mt-1.5 text-[11px] font-bold ${
                sellerRefMsg.type === "ok"
                  ? "text-emerald-700 dark:text-[#8BC34A]"
                  : "text-rose-700 dark:text-rose-300"
              }`}
            >
              {sellerRefMsg.text}
            </p>
          )}
        </div>
      )}

      {/* Category Filter Tabs (hidden in Enquiries-only or Profile edit-only mode) */}
      {!listingsOnly && !enquiriesOnly && (
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-[#DCE8D8] bg-[#F5F9F3] px-3 py-2.5 dark:border-[#26382E] dark:bg-[#0D1812]">
          {[
            {
              id: "all" as SellerTab,
              label: `${t.tabAllIncoming} (${bookings.length + orders.length + enquiries.length})`,
            },
            { id: "orders" as SellerTab, label: `${t.tabOrders} (${orders.length})` },
            { id: "bookings" as SellerTab, label: `${t.tabBookings} (${bookings.length})` },
            { id: "enquiries" as SellerTab, label: `${t.tabEnquiries} (${enquiries.length})` },
            { id: "listings" as SellerTab, label: `${t.tabListings} (${totalListings})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={sellerGlobalKycLocked}
              onClick={() => setTab(item.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold leading-[1.35] transition disabled:opacity-45 disabled:cursor-not-allowed ${
                activeTab === item.id
                  ? "bg-[#1B5E20] text-white shadow-sm dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  : "bg-white text-[#142815] border border-[#DCE8D8] dark:border-[#26382E] dark:bg-[#16221B] dark:text-gray-200"
              }`}
            >
              {sellerGlobalKycLocked ? "🔒 " : ""}
              {item.label}
            </button>
          ))}
        </div>
      )}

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

        {kycStatusNotice && (
          <p className="rounded-xl bg-emerald-50 p-3 text-xs font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
            {kycStatusNotice}
          </p>
        )}

        {/* SELLER KYC DOCUMENT GATE (All operational options locked until Admin approves) */}
        {unverifiedShops.length > 0 && (
          <div className="space-y-3 rounded-2xl border-2 border-amber-400 bg-amber-50/80 p-3.5 dark:border-amber-700 dark:bg-amber-950/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 text-white">
                  <Lock className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-black text-amber-950 dark:text-amber-100">
                    Seller Document Verification Required (Admin Approval Gate)
                  </h3>
                  <p className="text-[11px] font-semibold text-amber-900 dark:text-amber-300">
                    Upload your shop documents below. All Seller Hub options remain disabled until Admin approves your KYC.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadSellerData(false)}
                className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-extrabold text-amber-900 border border-amber-300 shadow-sm"
              >
                <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
                <span>Check Approval Status</span>
              </button>
            </div>

            {unverifiedShops.map((shop) => {
              const draft = getKycDraft(shop);
              const kycState = String(shop.kyc_status || "pending").toLowerCase();
              const isRejected = kycState === "rejected";
              const isSubmitted =
                kycState === "submitted" ||
                Boolean(shop.aadhaar_doc_url && shop.license_doc_url);
              return (
                <div
                  key={shop.id}
                  className="space-y-2.5 rounded-xl border border-amber-300 bg-white p-3 text-xs dark:border-amber-800 dark:bg-[#101D15]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-black text-[#142815] dark:text-[#F1F5F2]">
                        {shop.shop_name} • {shop.village}
                      </p>
                      <p className="text-[11px] text-gray-500">
                        License: {shop.license_no || "-"}
                        {shop.gst_number ? ` • GST: ${shop.gst_number}` : ""}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                        isRejected
                          ? "bg-rose-100 text-rose-800"
                          : isSubmitted
                          ? "bg-blue-100 text-blue-900"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {isRejected
                        ? "KYC REJECTED • RE-UPLOAD"
                        : isSubmitted
                        ? "DOCS SUBMITTED • PENDING ADMIN APPROVAL"
                        : "UPLOAD DOCS TO ACTIVATE"}
                    </span>
                  </div>

                  {isRejected && shop.kyc_rejection_reason && (
                    <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700">
                      Rejection Reason: {shop.kyc_rejection_reason}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-[11px]">
                    {(
                      [
                        { field: "aadhaar_doc_url", label: "Owner Aadhaar / ID *" },
                        { field: "license_doc_url", label: "Krushi / Shop License *" },
                        { field: "gst_doc_url", label: "GST / PAN Doc (Opt)" },
                        { field: "shop_front_photo_url", label: "Shop Front Photo (Opt)" },
                      ] as const
                    ).map((slot) => {
                      const val = draft[slot.field];
                      const slotErr =
                        kycDocErrorsByShop[shop.id]?.[slot.field] ||
                        shop.kyc_doc_errors?.[slot.field];
                      return (
                        <label
                          key={slot.field}
                          className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed p-2 text-center font-bold dark:bg-[#0B120E] ${
                            slotErr
                              ? "border-rose-500 bg-rose-50 text-rose-900 dark:border-rose-700"
                              : "border-amber-300 bg-amber-50/40 hover:bg-amber-50 dark:border-amber-700"
                          }`}
                        >
                          <span className="truncate w-full text-[10px]">{slot.label}</span>
                          {val ? (
                            <img
                              src={val}
                              alt={slot.label}
                              className="h-14 w-full rounded-lg object-cover border border-emerald-300"
                            />
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                              <Upload className="h-3 w-3" /> Upload
                            </span>
                          )}
                          {slotErr && (
                            <span className="text-[10px] font-black text-rose-700 leading-tight">
                              ⚠ {slotErr}
                            </span>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={kycImgUpload.state.busy}
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              e.target.value = "";
                              if (!f) return;
                              await kycImgUpload.runUpload({
                                file: f,
                                folderPath: `shop-kyc/${shop.id}`,
                                category: "kyc_doc",
                                oldImageUrl: val || null,
                                onSuccess: (res) => {
                                  updateKycDraftField(shop, slot.field, res.publicUrl);
                                  setKycDocErrorsByShop((prev) => {
                                    const cur = { ...(prev[shop.id] || {}) };
                                    delete cur[slot.field];
                                    return { ...prev, [shop.id]: cur };
                                  });
                                },
                              });
                            }}
                          />
                        </label>
                      );
                    })}
                  </div>
                  <ImageUploadStatus
                    busy={kycImgUpload.state.busy}
                    progressText={kycImgUpload.state.progressText}
                    progressPct={kycImgUpload.state.progressPct}
                    errorText={kycImgUpload.state.errorText}
                    onRetry={() => void kycImgUpload.retryLast()}
                  />

                  {/* Mandatory Document Privacy & Legal Proof Warning */}
                  <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-2.5 text-[11px] space-y-1.5 dark:border-rose-900/50 dark:bg-[#161012]">
                    <p className="font-extrabold text-rose-900 dark:text-rose-200">
                      🛡️ दस्तऐवज सुरक्षा व कायदेशीर सूचना (Document Safety & Legal Proof Warning):
                    </p>
                    <p className="font-semibold text-gray-700 dark:text-gray-300 leading-snug">
                      तुमचे दस्तऐवज फक्त Admin कडून View-Only ओळख पडताळणीसाठीच वापरले जातील — त्यांचा कुठेही गैरवापर होणार नाही. परंतु कोणताही फ्रॉड, नियमभंग किंवा हिंसाचार (violence / unlawful activity) झाल्यास हे दस्तऐवज कायदेशीर पुरावा म्हणून वापरले जातील.
                    </p>
                    <label className="flex cursor-pointer items-start gap-2 font-black text-[#142815] dark:text-[#F1F5F2]">
                      <input
                        type="checkbox"
                        checked={Boolean(kycConsentByShop[shop.id])}
                        onChange={(e) =>
                          setKycConsentByShop((prev) => ({
                            ...prev,
                            [shop.id]: e.target.checked,
                          }))
                        }
                        className="mt-0.5 h-4 w-4 accent-[#1B5E20]"
                      />
                      <span>
                        मी सहमत आहे: सर्व दस्तऐवज खरे आहेत व वरील सुरक्षितता व कायदेशीर अटी मला मान्य आहेत.
                      </span>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-gray-500">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                      Auto-verify + Admin View-Only Approval झाल्यावर Seller App unlock होईल.
                    </span>
                    <button
                      type="button"
                      disabled={kycBusyShopId === shop.id || !kycConsentByShop[shop.id]}
                      onClick={() => void handleSubmitKycDocs(shop)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B5E20] px-3.5 py-2 text-xs font-black text-white shadow-sm disabled:opacity-45"
                    >
                      {kycBusyShopId === shop.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileCheck2 className="h-3.5 w-3.5 text-[#FDD835]" />
                      )}
                      <span>
                        {isSubmitted ? "Update KYC Documents" : "Submit KYC for Admin Approval"}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {sellerGlobalKycLocked && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 text-center space-y-1 dark:border-rose-900/50 dark:bg-rose-950/30">
            <p className="text-xs sm:text-sm font-black text-rose-900 dark:text-rose-200 flex items-center justify-center gap-1.5">
              <Lock className="h-4 w-4" /> All Seller Options Disabled Pending Admin KYC Approval
            </p>
            <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
              Order actions, inventory management, catalog sharing, and wallet payouts stay disabled until Admin reviews and approves your uploaded documents.
            </p>
          </div>
        )}

        {loading && bookings.length === 0 && orders.length === 0 && enquiries.length === 0 && (
          <div className="flex items-center justify-center gap-2 py-6 text-xs font-bold text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#1B5E20]" />
            <span>{t.loadingProvidersLabel}</span>
          </div>
        )}

        {/* INCOMING AGRO SHOP ORDERS */}
        {!sellerGlobalKycLocked && visibleOrders.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs leading-[1.4] font-extrabold uppercase tracking-wide text-[#1B5E20] dark:text-[#8BC34A]">
              <ShoppingBag className="h-3.5 w-3.5" />
              {t.sellerOrdersLabel} ({visibleOrders.length})
            </p>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {visibleOrders.map((ord) => {
                const ordShopVerified = isShopVerified(ord.agro_shops?.id);
                const phone10 = cleanTenDigits(ord.mobile);
                const isCancelledOrRejected =
                  ord.status === "cancelled" || ord.status === "rejected";
                const isDelivered =
                  !isCancelledOrRejected &&
                  (ord.status === "delivered" || ord.delivery_status === "delivered");
                const isOutForDelivery =
                  !isCancelledOrRejected &&
                  !isDelivered &&
                  ord.delivery_status === "out_for_delivery";
                const effectiveStatus = isCancelledOrRejected
                  ? ord.status
                  : isDelivered
                  ? "delivered"
                  : isOutForDelivery
                  ? "out_for_delivery"
                  : ord.delivery_status === "picked_up"
                  ? "picked_up"
                  : ord.delivery_status === "assigned"
                  ? "assigned"
                  : ord.status;
                const cancelledByLabel =
                  ord.cancelled_by === "partner"
                    ? t.cancelledByPartner
                    : ord.cancelled_by === "seller"
                    ? t.cancelledBySeller
                    : t.cancelledByBuyer;
                const waUrl = phone10
                  ? `https://wa.me/91${phone10}?text=${encodeURIComponent(
                      `${ord.farmer_name} — #${ord.order_code} (${ord.agro_shops?.shop_name || "Krushi Kendra"}): ${effectiveStatus.toUpperCase()} • ₹${ord.total_amount}`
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
                        <p className="text-xs leading-[1.4] text-gray-500">
                          #{ord.order_code} • {ord.delivery_mode}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] uppercase ${statusPillClasses(
                          effectiveStatus
                        )}`}
                      >
                        {effectiveStatus === "delivered"
                          ? t.stepDelivered
                          : effectiveStatus === "cancelled"
                          ? t.statusCancelledLabel
                          : effectiveStatus === "rejected"
                          ? t.statusRejectedLabel
                          : effectiveStatus.replace(/_/g, " ")}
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
                      <p className="mt-0.5 text-xs leading-[1.4] text-gray-600 dark:text-gray-300">
                        📍 {ord.village} • 📞 {phone10}
                        {(ord.payment_method === "upi_qr" ||
                          ord.payment_method === "netbanking" ||
                          ord.payment_method === "razorpay" ||
                          ord.payment_method === "wallet") &&
                        ord.payment_collected
                          ? ord.payment_method === "netbanking"
                            ? " • Net Banking Paid ✓"
                            : ` • ${t.paidOnlineTag}`
                          : ""}
                      </p>

                      {isCancelledOrRejected && (
                        <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs leading-[1.4] font-bold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
                          {t.cancelReasonPrefix} ({cancelledByLabel}):{" "}
                          {ord.cancel_reason || t.noCancelReasonProvided}
                        </div>
                      )}

                      {isDelivered && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs leading-[1.4] font-extrabold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                          <span>{t.orderDeliveredSafeMsg}</span>
                          {ord.delivery_partner && (
                            <span className="text-xs leading-[1.4] font-bold">
                              {ord.delivery_partner.full_name}
                            </span>
                          )}
                        </div>
                      )}

                      {Array.isArray(ord.items) && ord.items.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {ord.items.map((it, idx) => (
                            <span
                              key={idx}
                              className="rounded-md bg-[#F1F8E9] px-2 py-0.5 text-xs leading-[1.4] font-bold text-[#1B5E20] dark:bg-[#0B120E] dark:text-[#A5D6A7]"
                            >
                              {it.name} × {it.quantity || 1}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Live Delivery Partner Sync Strip ONLY when order is active (NOT delivered, NOT cancelled/rejected) */}
                    {ord.delivery_mode === "delivery" && !isCancelledOrRejected && !isDelivered && (
                      <div className="mt-2 rounded-xl border border-[#CBE0C4] bg-[#F1F8E9]/80 p-2 dark:border-[#2E7D32]/50 dark:bg-[#102016]">
                        {ord.status === "pending" ? (
                          <p className="flex items-center gap-1.5 text-xs leading-[1.4] font-bold text-amber-800 dark:text-amber-300">
                            <Radio className="h-3.5 w-3.5 shrink-0" />
                            {t.partnerAcceptLiveHint}
                          </p>
                        ) : !ord.delivery_partner ? (
                          <p className="flex items-center gap-1.5 text-xs leading-[1.4] font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                            <Radio className="h-3.5 w-3.5 shrink-0 animate-pulse" />
                            {t.searchingPartnerLiveHint}
                            {ord.pickup_otp ? (
                              <span className="ml-auto rounded-md bg-white px-1.5 py-0.5 text-xs leading-[1.4] text-[#14532D] dark:bg-[#0B120E] dark:text-[#A5D6A7]">
                                Pickup OTP: {ord.pickup_otp}
                              </span>
                            ) : null}
                          </p>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="flex items-center gap-1 text-xs leading-[1.4] font-extrabold text-[#14532D] dark:text-[#A5D6A7]">
                                <Truck className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">
                                  {ord.delivery_partner.full_name} ({ord.delivery_partner.vehicle_type.toUpperCase()} • {ord.delivery_partner.vehicle_number})
                                </span>
                              </p>
                              <p className="mt-0.5 text-xs leading-[1.4] font-bold text-gray-600 dark:text-gray-300">
                                {ord.delivery_status === "assigned"
                                  ? t.partnerHeadingPickupMsg
                                  : ord.delivery_status === "picked_up"
                                  ? t.partnerPickedUpMsg
                                  : ord.delivery_status === "out_for_delivery"
                                  ? t.partnerOutForDelMsg
                                  : t.partnerActiveMsg}
                                {ord.pickup_otp && ord.delivery_status === "assigned"
                                  ? ` • Pickup OTP: ${ord.pickup_otp}`
                                  : ""}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {ord.delivery_partner.phone && (
                                <a
                                  href={`tel:+91${cleanTenDigits(ord.delivery_partner.phone)}`}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#1B5E20] px-2 py-1 text-xs leading-[1.4] font-extrabold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                                >
                                  <Phone className="h-3 w-3" />
                                  {t.partnerCallBtn}
                                </a>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {phone10 && (
                        <a
                          href={`tel:+91${phone10}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#2E7D32] bg-white px-2.5 py-1.5 text-xs leading-[1.4] font-extrabold text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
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
                          className="inline-flex items-center gap-1 rounded-xl bg-[#25D366] px-2.5 py-1.5 text-xs leading-[1.4] font-extrabold text-white"
                        >
                          <MessageCircle className="h-3 w-3" />
                          WhatsApp
                        </a>
                      )}
                      {!isCancelledOrRejected && !isDelivered && ord.status === "pending" && (
                        <>
                          <button
                            type="button"
                            disabled={!ordShopVerified || busyId === ord.id}
                            onClick={() => updateOrderStatus(ord.id, "accepted")}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-xs leading-[1.4] font-extrabold text-white disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            {t.acceptBtn}
                          </button>
                          <button
                            type="button"
                            disabled={!ordShopVerified || busyId === ord.id}
                            onClick={() => openSellerCancelModal(ord, "rejected")}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-2.5 py-1.5 text-xs leading-[1.4] font-extrabold text-white disabled:opacity-50"
                          >
                            <XCircle className="h-3 w-3" />
                            {t.rejectBtn}
                          </button>
                        </>
                      )}
                      {!isCancelledOrRejected && !isDelivered && ord.status === "accepted" && (
                        <>
                          {ord.order_status === "placed" && (
                            <button
                              type="button"
                              disabled={!ordShopVerified || busyId === ord.id}
                              onClick={() => updateOrderStatus(ord.id, "accepted")}
                              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-xs leading-[1.4] font-extrabold text-white disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              {t.acceptBtn}
                            </button>
                          )}
                          {ord.order_status !== "packed" &&
                            ord.delivery_status !== "picked_up" &&
                            ord.delivery_status !== "out_for_delivery" && (
                              <button
                                type="button"
                                disabled={!ordShopVerified || busyId === ord.id}
                                onClick={() => updateOrderStatus(ord.id, "packed")}
                                className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-2.5 py-1.5 text-xs leading-[1.4] font-extrabold text-emerald-950 disabled:opacity-50"
                              >
                                <Package className="h-3 w-3" />
                                Mark Packed
                              </button>
                            )}
                          {isOutForDelivery ? (
                            <span className="rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs leading-[1.4] font-bold text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                              {t.outForDeliveryCancelLocked}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!ordShopVerified || busyId === ord.id}
                              onClick={() => openSellerCancelModal(ord, "cancelled")}
                              className="inline-flex items-center gap-1 rounded-xl border border-rose-500 px-2.5 py-1.5 text-xs leading-[1.4] font-extrabold text-rose-700 disabled:opacity-50 dark:text-rose-300"
                            >
                              <XCircle className="h-3 w-3" />
                              {t.cancelOrderBtn}
                            </button>
                          )}
                        </>
                      )}
                      {!isCancelledOrRejected &&
                        !isDelivered &&
                        ord.status === "accepted" &&
                        ord.delivery_mode === "delivery" &&
                        !ord.delivery_partner_id &&
                        ord.delivery_status !== "picked_up" &&
                        ord.delivery_status !== "out_for_delivery" && (
                          <button
                            type="button"
                            disabled={!ordShopVerified || busyId === ord.id}
                            onClick={() => void switchOrderToSelfDelivery(ord.id)}
                            className="inline-flex items-center gap-1 rounded-xl border border-sky-400 bg-sky-50 px-2.5 py-1.5 text-xs leading-[1.4] font-extrabold text-sky-800 disabled:opacity-50 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200"
                          >
                            <Truck className="h-3 w-3" />
                            Self-Delivery (₹0 Rider)
                          </button>
                        )}
                      {ord.delivery_mode === "SELLER_SELF_DELIVERY" && !isDelivered && !isCancelledOrRejected && (
                        <>
                          <span className="rounded-xl bg-sky-100 px-2.5 py-1.5 text-xs font-extrabold text-sky-900 dark:bg-sky-950/50 dark:text-sky-200">
                            Shop Self-Delivery Active
                          </span>
                          {ord.delivery_status !== "out_for_delivery" && (
                            <button
                              type="button"
                              disabled={!ordShopVerified || busyId === ord.id}
                              onClick={() => updateOrderStatus(ord.id, "out_for_delivery")}
                              className="rounded-xl bg-sky-600 px-2.5 py-1.5 text-xs font-extrabold text-white disabled:opacity-50"
                            >
                              Dispatch Self-Delivery
                            </button>
                          )}
                        </>
                      )}
                      {!isCancelledOrRejected &&
                        !isDelivered &&
                        ord.status === "accepted" &&
                        (!ord.delivery_partner_id ||
                          ord.delivery_mode === "pickup" ||
                          ord.delivery_mode === "SELLER_SELF_DELIVERY") && (
                          <button
                            type="button"
                            disabled={!ordShopVerified || busyId === ord.id}
                            onClick={() => updateOrderStatus(ord.id, "delivered")}
                            className="rounded-xl bg-[#1B5E20] px-3 py-1.5 text-xs leading-[1.4] font-extrabold text-white disabled:opacity-50"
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

        {/* INCOMING MACHINERY / LABOR BOOKINGS */}
        {!sellerGlobalKycLocked && visibleBookings.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs leading-[1.4] font-extrabold uppercase tracking-wide text-[#1B5E20] dark:text-[#8BC34A]">
              <CalendarCheck className="h-3.5 w-3.5" />
              {t.sellerBookingsLabel} ({visibleBookings.length})
            </p>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {visibleBookings.map((bk) => {
                const phone10 = cleanTenDigits(bk.farmer_phone);
                const waMsg =
                  language === "mr"
                    ? `नमस्कार ${bk.farmer_name}, तुमचे MeKisan OS बुकिंग #${bk.booking_code} (${bk.providers?.name || ""}) तारीख ${bk.booking_date} साठी स्थिती: ${bk.status.toUpperCase()}. एकूण: ₹${bk.estimated_amount}.`
                    : language === "hi"
                    ? `नमस्ते ${bk.farmer_name}, आपकी MeKisan OS बुकिंग #${bk.booking_code} (${bk.providers?.name || ""}) तारीख ${bk.booking_date} की स्थिति: ${bk.status.toUpperCase()}. कुल: ₹${bk.estimated_amount}.`
                    : `Hello ${bk.farmer_name}, your MeKisan OS booking #${bk.booking_code} (${bk.providers?.name || ""}) for ${bk.booking_date} status: ${bk.status.toUpperCase()}. Total: ₹${bk.estimated_amount}.`;
                const waUrl = phone10
                  ? `https://wa.me/91${phone10}?text=${encodeURIComponent(waMsg)}`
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
                        <p className="text-xs leading-[1.4] text-gray-500">
                          #{bk.booking_code} • 📅 {bk.booking_date}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] uppercase ${statusPillClasses(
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
                      <p className="mt-0.5 text-xs leading-[1.4] text-gray-600 dark:text-gray-300">
                        📍 {bk.village} • Qty: {bk.acres} • 📞 {phone10}
                      </p>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {phone10 && (
                        <a
                          href={`tel:+91${phone10}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#2E7D32] bg-white px-2.5 py-1.5 text-xs leading-[1.4] font-extrabold text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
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
                          className="inline-flex items-center gap-1 rounded-xl bg-[#25D366] px-2.5 py-1.5 text-xs leading-[1.4] font-extrabold text-white"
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
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-xs leading-[1.4] font-extrabold text-white disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            {t.acceptBtn}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === bk.id}
                            onClick={() => updateBookingStatus(bk.id, "rejected")}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-2.5 py-1.5 text-xs leading-[1.4] font-extrabold text-white disabled:opacity-50"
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
                          className="rounded-xl bg-[#1B5E20] px-3 py-1.5 text-xs leading-[1.4] font-extrabold text-white disabled:opacity-50"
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

        {/* INCOMING ENQUIRIES (Clean Name, Phone, Address, Enquiry + Call/WhatsApp/Send Catalog) */}
        {!sellerGlobalKycLocked && visibleEnquiries.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs leading-[1.4] font-extrabold uppercase tracking-wide text-[#1B5E20] dark:text-[#8BC34A]">
              <MessageSquare className="h-3.5 w-3.5" />
              {t.sellerEnquiriesLabel} ({visibleEnquiries.length})
            </p>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {visibleEnquiries.map((enq) => {
                const phone10 = cleanTenDigits(enq.buyer_phone);
                const waUrl = phone10
                  ? `https://wa.me/91${phone10}?text=${encodeURIComponent(
                      `${enq.buyer_name}, regarding your enquiry on MeKisan: "${enq.message}"`
                    )}`
                  : "#";
                return (
                  <div
                    key={enq.id}
                    className="rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3.5 text-xs shadow-sm dark:border-[#26382E] dark:bg-[#0D1711]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-[#142815] dark:text-[#F1F5F2]">
                          {enq.buyer_name}
                        </p>
                        <p className="mt-0.5 text-xs leading-[1.4] font-bold text-[#1B5E20] dark:text-[#8BC34A]">
                          📞 {phone10 || enq.buyer_phone}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] uppercase ${statusPillClasses(
                          enq.status
                        )}`}
                      >
                        {enq.status}
                      </span>
                    </div>

                    <p className="mt-1.5 flex items-center gap-1 text-xs leading-[1.4] font-semibold text-gray-600 dark:text-gray-300">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
                      <span className="truncate">{enq.village}</span>
                    </p>

                    <div className="mt-2 rounded-xl border border-[#DCE8D8] bg-white p-2.5 dark:border-[#26382E] dark:bg-[#16221B]">
                      <p className="text-xs leading-[1.4] font-extrabold uppercase tracking-wide text-gray-400">
                        {t.enquiryLabel}
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-[#142815] dark:text-[#F1F5F2]">
                        “{enq.message}”
                      </p>
                    </div>

                    <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                      {phone10 ? (
                        <a
                          href={`tel:+91${phone10}`}
                          onClick={() => {
                            if (enq.status === "pending") void updateEnquiryStatus(enq.id, "contacted");
                          }}
                          className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#2E7D32] bg-white px-2 py-2 text-xs leading-[1.4] font-extrabold text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
                        >
                          <Phone className="h-3 w-3 shrink-0" />
                          <span className="truncate">{t.callNowBtn}</span>
                        </a>
                      ) : (
                        <span />
                      )}
                      {phone10 ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            if (enq.status === "pending") void updateEnquiryStatus(enq.id, "contacted");
                          }}
                          className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#25D366] px-2 py-2 text-xs leading-[1.4] font-extrabold text-white"
                        >
                          <MessageCircle className="h-3 w-3 shrink-0" />
                          <span className="truncate">WhatsApp</span>
                        </a>
                      ) : (
                        <span />
                      )}
                      <button
                        type="button"
                        onClick={() => handleSendCatalogToEnquirer(enq)}
                        className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#1B5E20] px-2 py-2 text-xs leading-[1.4] font-extrabold text-white shadow-sm dark:bg-[#8BC34A] dark:text-[#0B120E]"
                      >
                        <Share2 className="h-3 w-3 shrink-0" />
                        <span className="truncate">{t.sendCatalogBtn}</span>
                      </button>
                    </div>

                    {/* Explicit Status Update Controls */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#DCE8D8] pt-2 dark:border-[#26382E]">
                      <span className="text-xs leading-[1.4] font-bold text-gray-500">Status:</span>
                      {(["pending", "contacted", "resolved", "closed"] as const).map((st) => {
                        const isActive = enq.status === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            disabled={busyId === enq.id || isActive}
                            onClick={() => void updateEnquiryStatus(enq.id, st)}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium leading-[1.2] capitalize transition ${
                              isActive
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
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* EMPTY INCOMING STATE (No Add button here) */}
        {!sellerGlobalKycLocked &&
          activeTab !== "listings" &&
          !loading &&
          visibleBookings.length === 0 &&
          visibleOrders.length === 0 &&
          visibleEnquiries.length === 0 && (
            <div className="rounded-2xl border border-dashed border-[#CBE0C4] bg-[#F8FCF6] p-5 text-center dark:border-[#26382E] dark:bg-[#0D1711]">
              <p className="text-xs font-bold text-gray-600 dark:text-gray-300">
                {activeTab === "enquiries" ? t.noEnquiriesYet : t.noSellerLeadsYet}
              </p>
            </div>
          )}

        {/* SELLER CATALOG / MY LISTINGS (Flipkart Inventory Style) */}
        {!sellerGlobalKycLocked && activeTab === "listings" && (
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
                        className="space-y-2 rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3 text-xs dark:border-[#26382E] dark:bg-[#0D1711]"
                      >
                        {Array.isArray(prov.photos) && prov.photos.length > 0 && (
                          <div className="flex gap-1.5 overflow-x-auto">
                            {prov.photos.map((url, idx) => (
                              <img
                                key={idx}
                                src={url}
                                alt={`${prov.name} ${idx + 1}`}
                                className="h-16 w-24 shrink-0 rounded-xl object-cover"
                              />
                            ))}
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="inline-flex items-center gap-1 text-xs leading-[1.4] font-extrabold uppercase text-[#1B5E20] dark:text-[#8BC34A]">
                              <Tractor className="h-3 w-3" />
                              {prov.type}
                            </span>
                            <p className="truncate font-extrabold">{prov.name}</p>
                            <p className="text-xs leading-[1.4] text-gray-500">
                              <MapPin className="mr-0.5 inline h-3 w-3" />
                              {prov.village} • ₹{prov.rate}/{prov.rate_unit.replace("per_", "")}
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditProvider(prov)}
                              className="inline-flex items-center gap-1 rounded-full border border-[#DCE8D8] bg-white px-2.5 py-1 text-xs font-semibold leading-[1.35] text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
                            >
                              <Edit3 className="h-3 w-3" />
                              {t.editBtnLabel}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === prov.id}
                              onClick={() => toggleProviderAvailable(prov)}
                              className={`rounded-full px-3 py-1 text-xs font-semibold leading-[1.35] transition ${
                                prov.available
                                  ? "bg-emerald-600 text-white"
                                  : "bg-gray-200 text-gray-700 dark:bg-[#26382E] dark:text-gray-300"
                              }`}
                            >
                              {prov.available ? t.availableOn : t.availableOff}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {shops.length > 0 && (
                  <div className="space-y-3">
                    {catalogNotice && (
                      <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                        {catalogNotice}
                      </p>
                    )}
                    {shops.map((shop) => {
                      const inStockCount = (shop.products || []).filter((p) => p.in_stock).length;
                      return (
                        <div
                          key={shop.id}
                          className="rounded-2xl border border-[#CBE0C4] bg-[#F8FCF6] p-3.5 text-xs shadow-sm dark:border-[#26382E] dark:bg-[#0D1711]"
                        >
                          {Array.isArray(shop.photos) && shop.photos.length > 0 && (
                            <div className="mb-2.5 flex gap-1.5 overflow-x-auto">
                              {shop.photos.map((url, idx) => (
                                <img
                                  key={idx}
                                  src={url}
                                  alt={`${shop.shop_name} ${idx + 1}`}
                                  className="h-16 w-24 shrink-0 rounded-xl object-cover"
                                />
                              ))}
                            </div>
                          )}
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="inline-flex items-center gap-1 text-xs leading-[1.4] font-semibold uppercase text-[#1B5E20] dark:text-[#8BC34A]">
                                <Store className="h-3.5 w-3.5" />
                                {shop.shop_type === "nursery"
                                  ? t.nurseryOption
                                  : t.sellerCatalogTitle}
                              </span>
                              <h4 className="truncate text-sm font-extrabold">{shop.shop_name}</h4>
                              <p className="text-xs leading-[1.4] text-gray-500">
                                {shop.village} • 📞 {shop.phone} • {inStockCount}/
                                {(shop.products || []).length} {t.inStockBadge}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={!shop.verified}
                                onClick={() => void openAddProductModal(shop)}
                                className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold leading-[1.35] text-white shadow-sm disabled:opacity-45 disabled:cursor-not-allowed"
                              >
                                <Plus className="h-3 w-3" />
                                {t.addProductBtn}
                              </button>
                              <button
                                type="button"
                                disabled={!shop.verified}
                                onClick={() => void handleShareCatalog(shop)}
                                className="inline-flex items-center gap-1 rounded-full border border-[#1B5E20] bg-white px-2.5 py-1.5 text-xs font-semibold leading-[1.35] text-[#1B5E20] disabled:opacity-45 disabled:cursor-not-allowed dark:border-[#2E7D32] dark:bg-[#16221B] dark:text-[#8BC34A]"
                              >
                                <Share2 className="h-3 w-3" />
                                {t.shareCatalogBtn}
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditShop(shop)}
                                className="inline-flex items-center gap-1 rounded-full bg-[#1B5E20] px-2.5 py-1.5 text-xs font-semibold leading-[1.35] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                              >
                                <Edit3 className="h-3 w-3" />
                                {t.editShopBtnLabel}
                              </button>
                            </div>
                          </div>

                          <p className="mt-1.5 text-xs leading-[1.4] font-medium text-gray-500 dark:text-gray-400">
                            {t.sellerCatalogSubtitle}
                          </p>

                          {Array.isArray(shop.products) && shop.products.length > 0 ? (
                            <div className="mt-2.5 space-y-1.5">
                              {shop.products.map((prod) => (
                                <div
                                  key={prod.id}
                                  className="flex items-center justify-between gap-2 rounded-xl border border-[#DCE8D8] bg-white px-2.5 py-2 dark:border-[#26382E] dark:bg-[#16221B]"
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    {prod.photo ? (
                                      <img
                                        src={prod.photo}
                                        alt={prod.name}
                                        className="h-9 w-9 shrink-0 rounded-lg object-cover"
                                      />
                                    ) : (
                                      <Package className="h-4 w-4 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
                                    )}
                                    <div className="min-w-0">
                                      <p className="truncate font-bold">{prod.name}</p>
                                      <p className="flex flex-wrap items-center gap-1 text-xs leading-[1.4] font-semibold text-gray-500">
                                        <span>₹{prod.price} / {prod.pack_size}</span>
                                        <span className="rounded-full bg-[#E8F5E9] px-1.5 py-0.5 text-[11px] font-medium leading-[1.2] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                                          {getCategoryLabel(inferProductCategory(prod), language)}
                                        </span>
                                      </p>
                                    </div>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={!shop.verified || busyId === prod.id}
                                      onClick={() => toggleShopProductStock(shop.id, prod)}
                                      className={`rounded-full px-2.5 py-1 text-xs font-semibold leading-[1.35] disabled:opacity-45 ${
                                        prod.in_stock
                                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                          : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                      }`}
                                    >
                                      {prod.in_stock ? t.inStockBadge : t.outOfStockBadge}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!shop.verified || busyId === prod.id}
                                      onClick={() => void openAddProductModal(shop, prod)}
                                      aria-label={`Edit ${prod.name}`}
                                      className="rounded-lg border border-[#DCE8D8] bg-[#F8FCF6] p-1.5 text-[#1B5E20] transition hover:bg-[#E8F5E9] disabled:opacity-50 dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#8BC34A]"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!shop.verified || busyId === prod.id}
                                      onClick={() => void deleteShopProduct(prod)}
                                      aria-label={`Delete ${prod.name}`}
                                      className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 transition hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="mt-2.5 rounded-xl border border-dashed border-[#CBE0C4] px-3 py-2.5 text-xs leading-[1.4] font-semibold text-gray-500 dark:border-[#26382E]">
                              {t.noProductsCatalogHint}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* EDIT SHOP DETAILS MODAL */}
      {editingShop && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center">
          <form
            onSubmit={handleSaveShopEdit}
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">{t.editShopTitle}</h3>
              <button
                type="button"
                onClick={() => setEditingShop(null)}
                className="rounded-full bg-gray-100 p-1.5 text-gray-600 dark:bg-[#0B120E] dark:text-gray-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2.5 text-xs">
              <select
                value={shopForm.shop_type}
                onChange={(e) =>
                  setShopForm((p) => ({
                    ...p,
                    shop_type: e.target.value === "nursery" ? "nursery" : "agro_shop",
                  }))
                }
                className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 text-[15px] font-semibold leading-[1.45] dark:border-[#26382E] dark:bg-[#0B120E]"
              >
                <option value="agro_shop">🏪 {t.agroShopOption}</option>
                <option value="nursery">{t.nurseryOption}</option>
              </select>
              <input
                type="text"
                required
                value={shopForm.shop_name}
                onChange={(e) => setShopForm((p) => ({ ...p, shop_name: e.target.value }))}
                placeholder={t.shopNameLabel}
                className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={shopForm.owner_name}
                  onChange={(e) => setShopForm((p) => ({ ...p, owner_name: e.target.value }))}
                  placeholder={t.ownerNameLabel}
                  className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
                <input
                  type="text"
                  required={shopForm.shop_type !== "nursery"}
                  value={shopForm.license_no}
                  onChange={(e) => setShopForm((p) => ({ ...p, license_no: e.target.value }))}
                  placeholder={
                    shopForm.shop_type === "nursery"
                      ? t.nurseryLicenseOptionalPlaceholder
                      : t.licenseNoLabel
                  }
                  className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
              </div>
              <input
                type="text"
                maxLength={15}
                value={shopForm.gst_number}
                onChange={(e) =>
                  setShopForm((p) => ({ ...p, gst_number: e.target.value.toUpperCase() }))
                }
                placeholder="GSTIN Number (15 chars, Optional if License valid)"
                className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold uppercase dark:border-[#26382E] dark:bg-[#0B120E]"
              />
              <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#DCE8D8] bg-[#F8FCF6] px-3 py-2 font-bold dark:border-[#26382E] dark:bg-[#0B120E]">
                <span>Allow Self-Delivery (Use Own Staff • ₹0 Rider Payout)</span>
                <input
                  type="checkbox"
                  checked={shopForm.allow_self_delivery}
                  onChange={(e) =>
                    setShopForm((p) => ({ ...p, allow_self_delivery: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#1B5E20]"
                />
              </label>
              <div className="rounded-xl border border-[#CBE0C4] bg-[#F8FCF6] px-3 py-2 dark:border-[#26382E] dark:bg-[#0B120E]">
                <label className="flex cursor-pointer items-start gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={shopForm.accepted_merchant_terms}
                    onChange={(e) =>
                      setShopForm((p) => ({ ...p, accepted_merchant_terms: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 accent-[#1B5E20]"
                  />
                  <span>
                    I accept{" "}
                    <button
                      type="button"
                      onClick={() => setShowSellerPolicyModal(true)}
                      className="font-extrabold text-[#1B5E20] underline dark:text-[#8BC34A]"
                    >
                      Merchant Anti-Poaching &amp; Price Parity Policy (EN / मराठी)
                    </button>
                  </span>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="tel"
                  required
                  value={shopForm.phone}
                  onChange={(e) => setShopForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder={t.mobileLabel}
                  className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
                <input
                  type="tel"
                  value={shopForm.whatsapp}
                  onChange={(e) => setShopForm((p) => ({ ...p, whatsapp: e.target.value }))}
                  placeholder={t.whatsappNoPlaceholder}
                  className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
              </div>
              <input
                type="text"
                value={shopForm.address}
                onChange={(e) => setShopForm((p) => ({ ...p, address: e.target.value }))}
                placeholder={t.addressLineLabel}
                className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={shopForm.village}
                  onChange={(e) => setShopForm((p) => ({ ...p, village: e.target.value }))}
                  placeholder={t.cityVillageLabel}
                  className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-2.5 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
                <input
                  type="text"
                  value={shopForm.taluka}
                  onChange={(e) => setShopForm((p) => ({ ...p, taluka: e.target.value }))}
                  placeholder={t.talukaLabel}
                  className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-2.5 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
                <input
                  type="text"
                  value={shopForm.district}
                  onChange={(e) => setShopForm((p) => ({ ...p, district: e.target.value }))}
                  placeholder={t.districtOnlyLabel}
                  className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-2.5 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  step="any"
                  required
                  readOnly
                  value={shopForm.lat}
                  placeholder="GPS Lat (Auto)"
                  className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-2.5 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
                <input
                  type="number"
                  step="any"
                  required
                  readOnly
                  value={shopForm.lng}
                  placeholder="GPS Lng (Auto)"
                  className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-2.5 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
                <button
                  type="button"
                  onClick={() =>
                    navigator.geolocation?.getCurrentPosition((pos) => {
                      setShopForm((p) => ({
                        ...p,
                        lat: pos.coords.latitude.toFixed(6),
                        lng: pos.coords.longitude.toFixed(6),
                      }));
                    })
                  }
                  className="flex items-center justify-center gap-1 rounded-xl bg-[#E8F5E9] font-extrabold text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  GPS
                </button>
              </div>

              {/* Shop Photos Editor */}
              <div className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] p-2.5 dark:border-[#26382E] dark:bg-[#0B120E]">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                    <Camera className="h-3.5 w-3.5" />
                    Shop Photos (Max 3)
                  </span>
                  <label className="cursor-pointer rounded-full bg-[#1B5E20] px-2.5 py-1 text-xs font-semibold leading-[1.35] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                    + Upload
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      disabled={shopPhotoUpload.state.busy}
                      onChange={async (e) => {
                        const files = Array.from(e.target.files || []).slice(
                          0,
                          Math.max(0, 3 - shopForm.photos.length)
                        );
                        e.target.value = "";
                        if (!files.length) return;
                        for (const f of files) {
                          const uploaded = await shopPhotoUpload.runUpload({
                            file: f,
                            folderPath: `shop-photos/${editingShop?.id || "shop"}`,
                            category: "product",
                            onSuccess: (res) => {
                              setShopForm((p) => ({
                                ...p,
                                photos: [...p.photos, res.publicUrl].slice(0, 3),
                              }));
                            },
                          });
                          if (!uploaded) break;
                        }
                      }}
                    />
                  </label>
                </div>
                <ImageUploadStatus
                  busy={shopPhotoUpload.state.busy}
                  progressText={shopPhotoUpload.state.progressText}
                  progressPct={shopPhotoUpload.state.progressPct}
                  errorText={shopPhotoUpload.state.errorText}
                  onRetry={() => void shopPhotoUpload.retryLast()}
                />
                {shopForm.photos.length > 0 && (
                  <div className="mt-2 flex gap-2 overflow-x-auto">
                    {shopForm.photos.map((url, idx) => (
                      <div key={idx} className="relative shrink-0">
                        <img src={url} alt="" className="h-14 w-20 rounded-lg object-cover" />
                        <button
                          type="button"
                          onClick={() => {
                            void deleteOldStorageImage(url, undefined, accessToken);
                            setShopForm((p) => ({
                              ...p,
                              photos: p.photos.filter((_, i) => i !== idx),
                            }));
                          }}
                          className="absolute -right-1 -top-1 rounded-full bg-rose-600 p-0.5 text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {editErr && <p className="font-bold text-rose-600">{editErr}</p>}

              <button
                type="submit"
                disabled={editBusy}
                className="w-full rounded-[12px] bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] py-3 font-semibold text-white min-h-[48px] leading-[1.2]"
              >
                {editBusy ? t.savingLabel : t.saveShopBtn}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT PROVIDER DETAILS MODAL */}
      {editingProv && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center">
          <form
            onSubmit={handleSaveProviderEdit}
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">{t.editServiceTitle}</h3>
              <button
                type="button"
                onClick={() => setEditingProv(null)}
                className="rounded-full bg-gray-100 p-1.5 text-gray-600 dark:bg-[#0B120E] dark:text-gray-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2.5 text-xs">
              <input
                type="text"
                required
                value={provForm.name}
                onChange={(e) => setProvForm((p) => ({ ...p, name: e.target.value }))}
                placeholder={t.serviceNamePlaceholder}
                className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={provForm.owner_name}
                  onChange={(e) => setProvForm((p) => ({ ...p, owner_name: e.target.value }))}
                  placeholder={t.ownerNameLabel}
                  className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
                <input
                  type="tel"
                  required
                  value={provForm.phone}
                  onChange={(e) => setProvForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder={t.mobileLabel}
                  className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={provForm.village}
                  onChange={(e) => setProvForm((p) => ({ ...p, village: e.target.value }))}
                  placeholder={t.cityVillageLabel}
                  className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
                <input
                  type="text"
                  value={provForm.district}
                  onChange={(e) => setProvForm((p) => ({ ...p, district: e.target.value }))}
                  placeholder={t.districtOnlyLabel}
                  className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  required
                  min="1"
                  value={provForm.rate}
                  onChange={(e) => setProvForm((p) => ({ ...p, rate: e.target.value }))}
                  placeholder={t.priceInrLabel}
                  className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
                <select
                  value={provForm.rate_unit}
                  onChange={(e) =>
                    setProvForm((p) => ({
                      ...p,
                      rate_unit: e.target.value as OwnedProvider["rate_unit"],
                    }))
                  }
                  className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-2.5 py-2 font-bold dark:border-[#26382E] dark:bg-[#0B120E]"
                >
                  <option value="per_acre">{t.perAcreLabel}</option>
                  <option value="per_day">{t.perDayLabel}</option>
                  <option value="per_hour">{t.perHourLabel}</option>
                  <option value="per_person">{t.perPersonLabel}</option>
                </select>
              </div>

              {/* Provider Photos Editor */}
              <div className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] p-2.5 dark:border-[#26382E] dark:bg-[#0B120E]">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                    <Camera className="h-3.5 w-3.5" />
                    Machinery / Service Photos (Max 3)
                  </span>
                  <label className="cursor-pointer rounded-full bg-[#1B5E20] px-2.5 py-1 text-xs font-semibold leading-[1.35] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                    + Upload
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      disabled={provPhotoUpload.state.busy}
                      onChange={async (e) => {
                        const files = Array.from(e.target.files || []).slice(
                          0,
                          Math.max(0, 3 - provForm.photos.length)
                        );
                        e.target.value = "";
                        if (!files.length) return;
                        for (const f of files) {
                          const uploaded = await provPhotoUpload.runUpload({
                            file: f,
                            folderPath: `provider-photos/${editingProv?.id || "provider"}`,
                            category: "product",
                            onSuccess: (res) => {
                              setProvForm((p) => ({
                                ...p,
                                photos: [...p.photos, res.publicUrl].slice(0, 3),
                              }));
                            },
                          });
                          if (!uploaded) break;
                        }
                      }}
                    />
                  </label>
                </div>
                <ImageUploadStatus
                  busy={provPhotoUpload.state.busy}
                  progressText={provPhotoUpload.state.progressText}
                  progressPct={provPhotoUpload.state.progressPct}
                  errorText={provPhotoUpload.state.errorText}
                  onRetry={() => void provPhotoUpload.retryLast()}
                />
                {provForm.photos.length > 0 && (
                  <div className="mt-2 flex gap-2 overflow-x-auto">
                    {provForm.photos.map((url, idx) => (
                      <div key={idx} className="relative shrink-0">
                        <img src={url} alt="" className="h-14 w-20 rounded-lg object-cover" />
                        <button
                          type="button"
                          onClick={() => {
                            void deleteOldStorageImage(url, undefined, accessToken);
                            setProvForm((p) => ({
                              ...p,
                              photos: p.photos.filter((_, i) => i !== idx),
                            }));
                          }}
                          className="absolute -right-1 -top-1 rounded-full bg-rose-600 p-0.5 text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {editErr && <p className="font-bold text-rose-600">{editErr}</p>}

              <button
                type="submit"
                disabled={editBusy}
                className="w-full rounded-[12px] bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] py-3 font-semibold text-white min-h-[48px] leading-[1.2]"
              >
                {editBusy ? t.savingLabel : t.saveServiceBtn}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SELLER MANDATORY CANCEL REASON MODAL */}
      {cancelOrderTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center">
          <form
            onSubmit={handleConfirmSellerCancel}
            className="w-full max-w-md rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-rose-700 dark:text-rose-400">
                {cancelOrderTarget.nextStatus === "rejected"
                  ? t.rejectOrderModalTitle
                  : t.cancelOrderModalTitle}{" "}
                • {cancelOrderTarget.orderCode}
              </h3>
              <button
                type="button"
                onClick={() => setCancelOrderTarget(null)}
                className="rounded-full bg-gray-100 p-1.5 text-gray-600 dark:bg-[#0B120E] dark:text-gray-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs leading-[1.4] font-semibold text-gray-500 dark:text-gray-300">
              {t.cancelReasonMandatoryHint}
            </p>
            <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              ⚠️ Penalty Rule: Rejecting confirmed or prepaid orders without a genuine Out-of-Stock reason incurs a ₹50 deduction in Seller Settlements.
            </div>
            <div className="mt-3 space-y-2 text-xs">
              {sellerCancelReasons.map((reason) => (
                <label
                  key={reason}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 font-bold transition ${
                    sellerCancelChoice === reason
                      ? "border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-950/30 dark:text-rose-200"
                      : "border-[#DCE8D8] bg-[#F8FCF6] dark:border-[#26382E] dark:bg-[#0B120E]"
                  }`}
                >
                  <input
                    type="radio"
                    name="seller_cancel_reason"
                    checked={sellerCancelChoice === reason}
                    onChange={() => {
                      setSellerCancelChoice(reason);
                      setSellerCancelErr(null);
                    }}
                    className="accent-rose-600"
                  />
                  <span>{reason}</span>
                </label>
              ))}
              {sellerCancelChoice === sellerCancelReasons[sellerCancelReasons.length - 1] && (
                <textarea
                  rows={2}
                  value={sellerCancelCustom}
                  onChange={(e) => setSellerCancelCustom(e.target.value)}
                  placeholder={t.writeCancelReasonPlaceholder}
                  className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
              )}
              {sellerCancelErr && <p className="font-bold text-rose-600">{sellerCancelErr}</p>}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCancelOrderTarget(null)}
                  className="flex-1 rounded-xl border border-[#DCE8D8] py-2.5 font-extrabold dark:border-[#26382E]"
                >
                  {t.goBackBtn}
                </button>
                <button
                  type="submit"
                  disabled={busyId === cancelOrderTarget.id}
                  className="flex-1 rounded-xl bg-rose-600 py-2.5 font-extrabold text-white disabled:opacity-60"
                >
                  {busyId === cancelOrderTarget.id ? t.cancellingLabel : t.confirmCancelBtn}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* SELLER ADD / EDIT PRODUCT MODAL (Mandatory Price > 0) */}
      {addProdShop && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center">
          <form
            onSubmit={handleSaveNewProduct}
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold">
                  {editingProdProductId ? t.editProductBtn : `+ ${t.addProductBtn}`}
                </h3>
                <p className="text-xs leading-[1.4] font-semibold text-gray-500">
                  {addProdShop.shop_name} • {prodForm.name || t.priceRequiredPlaceholder}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAddProdShop(null);
                  setEditingProdProductId(null);
                }}
                className="rounded-full bg-gray-100 p-1.5 text-gray-600 dark:bg-[#0B120E] dark:text-gray-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!editingProdProductId && (
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setProdMode("custom")}
                  className={`rounded-xl py-2 font-extrabold ${
                    prodMode === "custom"
                      ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                      : "border border-[#DCE8D8] bg-[#F5F7F5] dark:border-[#26382E] dark:bg-[#0B120E]"
                  }`}
                >
                  {t.customProductTab}
                </button>
                <button
                  type="button"
                  onClick={() => setProdMode("catalog")}
                  className={`rounded-xl py-2 font-extrabold ${
                    prodMode === "catalog"
                      ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                      : "border border-[#DCE8D8] bg-[#F5F7F5] dark:border-[#26382E] dark:bg-[#0B120E]"
                  }`}
                >
                  {t.fromCatalogTab}
                </button>
              </div>
            )}

            <div className="mt-3 space-y-2.5 text-xs">
              {!editingProdProductId &&
                (prodMode === "catalog" ? (
                  <>
                    <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                      {(["all", "fertilizer", "seed", "pump", "tool", "nursery", "medicine", "organic", "vet"] as const).map(
                        (cid) => (
                          <button
                            key={cid}
                            type="button"
                            onClick={() => {
                              setCatalogCatFilter(cid);
                              setSelectedCatalogId("");
                            }}
                            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold leading-[1.2] ${
                              catalogCatFilter === cid
                                ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                                : "border border-[#DCE8D8] bg-[#F5F7F5] text-gray-700 dark:border-[#26382E] dark:bg-[#0B120E] dark:text-gray-200"
                            }`}
                          >
                            {cid === "all" ? t.allFilterLabel : getCategoryLabel(cid, language)}
                          </button>
                        )
                      )}
                    </div>
                    <select
                      required
                      value={selectedCatalogId}
                      onChange={(e) => setSelectedCatalogId(e.target.value)}
                      className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                    >
                      <option value="">{t.selectCatalogPlaceholder}</option>
                      {prodCatalog
                        .filter(
                          (c) =>
                            catalogCatFilter === "all" ||
                            inferProductCategory(c) === catalogCatFilter
                        )
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {PRODUCT_CATEGORY_META[inferProductCategory(c)]?.emoji || "📦"} {c.name} ({c.pack_size}) • {c.technical_name}
                          </option>
                        ))}
                    </select>
                  </>
                ) : (
                  <>
                    <select
                      value={prodForm.category}
                      onChange={(e) => {
                        const cat = e.target.value as ProductCategoryId;
                        setProdForm((p) => ({
                          ...p,
                          category: cat,
                          type: PRODUCT_CATEGORY_META[cat]?.dbType || "chemical",
                        }));
                      }}
                      className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-bold dark:border-[#26382E] dark:bg-[#0B120E]"
                    >
                      <option value="fertilizer">{t.itemCategoryFertilizerOnly}</option>
                      <option value="seed">{t.itemCategorySeed}</option>
                      <option value="pump">{t.itemCategoryPump}</option>
                      <option value="tool">{t.itemCategoryTools}</option>
                      <option value="nursery">{t.itemCategoryNursery}</option>
                      <option value="medicine">💊 {t.itemCategoryMedicine}</option>
                      <option value="organic">🌿 {t.itemCategoryOrganic}</option>
                      <option value="vet">{t.itemCategoryVet}</option>
                    </select>
                    <input
                      type="text"
                      required
                      value={prodForm.name}
                      onChange={(e) => setProdForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder={t.productNamePlaceholder}
                      className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                    />
                    <input
                      type="text"
                      value={prodForm.technical_name}
                      onChange={(e) =>
                        setProdForm((p) => ({ ...p, technical_name: e.target.value }))
                      }
                      placeholder={t.techBrandOptionalPlaceholder}
                      className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                    />
                    <div
                      className={
                        prodForm.category === "tool" || prodForm.category === "pump"
                          ? "grid grid-cols-1"
                          : "grid grid-cols-2 gap-2"
                      }
                    >
                      <input
                        type="text"
                        value={prodForm.pack_size}
                        onChange={(e) => setProdForm((p) => ({ ...p, pack_size: e.target.value }))}
                        placeholder={t.packSizeOptionalPlaceholder}
                        className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                      />
                      {prodForm.category !== "tool" && prodForm.category !== "pump" && (
                        <select
                          value={prodForm.type}
                          onChange={(e) =>
                            setProdForm((p) => ({
                              ...p,
                              type: e.target.value === "organic" ? "organic" : "chemical",
                            }))
                          }
                          className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                        >
                          <option value="chemical">{t.chemicalOptionLabel}</option>
                          <option value="organic">{t.organicOptionLabel}</option>
                        </select>
                      )}
                    </div>
                  </>
                ))}

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  required
                  min={1}
                  step="any"
                  value={prodForm.price}
                  onChange={(e) => setProdForm((p) => ({ ...p, price: e.target.value }))}
                  placeholder={t.priceRequiredPlaceholder}
                  className="rounded-xl border border-[#8BC34A] bg-[#F5F7F5] px-3 py-2 font-extrabold dark:border-[#2E7D32] dark:bg-[#0B120E]"
                />
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2 font-bold dark:border-[#26382E] dark:bg-[#0B120E]">
                  <span>{t.inStockBadge}</span>
                  <input
                    type="checkbox"
                    checked={prodForm.in_stock}
                    onChange={(e) =>
                      setProdForm((p) => ({ ...p, in_stock: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#1B5E20]"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-[#DCE8D8] bg-[#F8FCF6] p-2.5 dark:border-[#26382E] dark:bg-[#0B120E]">
                <div className="flex items-center justify-between">
                  <span className="font-bold">{t.productPhotoOptional}</span>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#1B5E20] px-2.5 py-1 text-xs font-semibold leading-[1.35] text-white">
                    <Camera className="h-3 w-3" />
                    {t.choosePhotoBtn}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={prodPhotoUpload.state.busy}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        await prodPhotoUpload.runUpload({
                          file,
                          folderPath: `shop-products/${addProdShop?.id || "catalog"}`,
                          category: "product",
                          oldImageUrl: prodForm.photo || null,
                          onSuccess: (res) => {
                            setProdForm((p) => ({ ...p, photo: res.publicUrl }));
                          },
                        });
                      }}
                    />
                  </label>
                </div>
                <ImageUploadStatus
                  busy={prodPhotoUpload.state.busy}
                  progressText={prodPhotoUpload.state.progressText}
                  progressPct={prodPhotoUpload.state.progressPct}
                  errorText={prodPhotoUpload.state.errorText}
                  onRetry={() => void prodPhotoUpload.retryLast()}
                />
                {prodForm.photo && (
                  <div className="mt-2 flex items-center gap-2">
                    <img src={prodForm.photo} alt="" className="h-12 w-12 rounded-lg object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        void deleteOldStorageImage(prodForm.photo, undefined, accessToken);
                        setProdForm((p) => ({ ...p, photo: "" }));
                      }}
                      className="text-xs leading-[1.4] font-bold text-rose-600"
                    >
                      {t.removePhotoBtn}
                    </button>
                  </div>
                )}
              </div>

              {prodErr && <p className="font-bold text-rose-600">{prodErr}</p>}

              <button
                type="submit"
                disabled={prodBusy || prodPhotoUpload.state.busy}
                className="w-full rounded-[12px] bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] py-3 font-semibold text-white disabled:opacity-60 min-h-[48px] leading-[1.2]"
              >
                {prodBusy ? t.savingLabel : t.saveProductBtn}
              </button>
            </div>
          </form>
        </div>
      )}
      <PolicyTermsModal
        open={showSellerPolicyModal}
        role="seller"
        requireAcceptButton
        onClose={() => setShowSellerPolicyModal(false)}
        onAccept={() => {
          setShopForm((p) => ({ ...p, accepted_merchant_terms: true }));
          setShowSellerPolicyModal(false);
        }}
      />
    </section>
  );
}
