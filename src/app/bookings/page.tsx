"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  MapPin,
  CheckCircle2,
  X,
  Search,
  Plus,
  Minus,
  Loader2,
  Phone,
  BadgeCheck,
  Navigation,
  AlertTriangle,
  Store,
  MessageCircle,
  MessageSquare,
  ShoppingBag,
  Trash2,
  CalendarCheck,
  Camera,
  Truck,
  KeyRound,
  Radio,
  QrCode,
  Banknote,
  Package,
  Star,
  ChevronRight,
  ArrowLeft,
  Wallet,
  CreditCard,
  Landmark,
  Gift,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import CheckoutBillSummaryCard from "@/components/CheckoutBillSummaryCard";
import PolicyTermsModal from "@/components/PolicyTermsModal";
import NetBankingCheckoutPanel from "@/components/NetBankingCheckoutPanel";
import UpiCheckoutPanel from "@/components/UpiCheckoutPanel";
import type { IndianBankOption } from "@/lib/indianBanks";
import type { UpiAppOption } from "@/lib/upiApps";
import { BOOKING_CATEGORIES } from "@/data/bookings";
import { useKisan } from "@/context/KisanContext";
import ImageUploadStatus from "@/components/ImageUploadStatus";
import { deleteOldStorageImage } from "@/lib/supabaseStorage";
import { useOptimizedImageUpload } from "@/lib/useOptimizedImageUpload";
import { getDeviceFingerprintId } from "@/lib/deviceFingerprint";
import { haversineKm } from "@/lib/geo";
import { openRazorpayCheckout } from "@/lib/razorpayClient";
import {
  computeOrderBilling,
  DEFAULT_PLATFORM_CONFIG,
  type PlatformBillingConfig,
} from "@/lib/billing";
import {
  getCurrentRotationSlot,
  rotateListCyclically,
} from "@/lib/listingRotation";
import {
  getCategoryLabel,
  inferProductCategory,
  inferShopType,
  matchesProductSearch,
  PRODUCT_CATEGORY_META,
  type ProductCategoryId,
  type ShopTypeId,
} from "@/lib/productCategories";

interface ProviderRow {
  id: string;
  user_id?: string | null;
  type: "tractor" | "drone" | "harvester" | "labor_team";
  name: string;
  owner_name: string;
  phone: string;
  village: string;
  district: string;
  lat: number;
  lng: number;
  distanceKm: number | null;
  rate: number;
  rate_unit: "per_day" | "per_acre" | "per_hour" | "per_person";
  available: boolean;
  verified: boolean;
  avgRating?: number | null;
  reviewCount?: number;
  photos?: string[];
}

interface ShopProductRow {
  id: string;
  name: string;
  technical_name: string;
  type: string;
  category?: ProductCategoryId;
  pack_size: string;
  price: number;
  in_stock: boolean;
  photo?: string;
}

interface AgroShopRow {
  id: string;
  owner_user_id?: string | null;
  shop_type?: ShopTypeId;
  shop_name: string;
  owner_name: string;
  phone: string;
  whatsapp?: string;
  address?: string;
  village: string;
  taluka?: string;
  district: string;
  lat: number;
  lng: number;
  distanceKm: number | null;
  verified: boolean;
  isOsmUnverified?: boolean;
  listingNote?: string;
  avgRating?: number | null;
  reviewCount?: number;
  products: ShopProductRow[];
  photos?: string[];
}

interface CatalogProduct {
  id: string;
  name: string;
  technical_name: string;
  type: "organic" | "chemical";
  category?: ProductCategoryId;
  pack_size: string;
}

interface RegItemRow {
  isCustom: boolean;
  categoryTag: "medicine" | "organic" | "fertilizer" | "seed" | "pump" | "tool" | "nursery" | "vet";
  product_id: string;
  name: string;
  technical_name: string;
  pack_size: string;
  price: string;
  in_stock: boolean;
  photo?: string;
}

interface BookingRow {
  id: string;
  booking_code: string;
  provider_id: string;
  farmer_name: string;
  farmer_phone: string;
  village: string;
  booking_date: string;
  acres: number;
  estimated_amount: number;
  status: string;
  providers?: ProviderRow;
}

interface OrderRow {
  id: string;
  order_code: string;
  farmer_name: string;
  mobile?: string;
  village: string;
  items?: Array<{ name?: string; quantity?: number; price?: number }>;
  total_amount: number;
  delivery_mode: string;
  status: string;
  delivery_partner_id?: string | null;
  delivery_status?: string | null;
  item_total?: number | null;
  platform_fee?: number | null;
  delivery_fee?: number | null;
  referral_discount_amount?: number | null;
  referral_discount_pct?: number | null;
  referral_code_used?: string | null;
  delivery_otp?: string | null;
  partner_lat?: number | null;
  partner_lng?: number | null;
  payment_method?: string | null;
  payment_collected?: boolean;
  delivery_partner?: {
    id: string;
    full_name: string;
    phone: string;
    vehicle_type: string;
    vehicle_number: string;
    lat?: number | null;
    lng?: number | null;
  } | null;
  agro_shops?: { shop_name: string; phone?: string; village?: string };
}

interface EnquiryRow {
  id: string;
  enquiry_code: string;
  target_type: "provider" | "shop";
  target_name: string;
  seller_phone?: string;
  buyer_name: string;
  buyer_phone: string;
  village: string;
  message: string;
  channel: string;
  status: string;
  created_at: string;
}

interface EnquiryTarget {
  type: "provider" | "shop";
  id: string;
  name: string;
  phone?: string;
  whatsapp?: string;
  village?: string;
}

function emptyShopItemRow(): RegItemRow {
  return {
    isCustom: false,
    categoryTag: "medicine",
    product_id: "",
    name: "",
    technical_name: "",
    pack_size: "500 g",
    price: "",
    in_stock: true,
    photo: "",
  };
}

export default function BookingsPage() {
  const {
    location,
    detectGpsLocation,
    gpsLoading,
    gpsError,
    farmerName,
    farmerPhone,
    supabaseUser,
    accessToken,
    refreshSellerStatus,
    triggerNotificationSync,
    t,
    language,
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

  const [selectedCat, setSelectedCat] = useState("all");
  const [availableOnly, setAvailableOnly] = useState(true);
  const [search, setSearch] = useState("");
  const [carouselFilter, setCarouselFilter] = useState<{
    product: string;
    aliases: string[];
    catFilter: string;
    label: string;
  } | null>(null);
  const [rotationSlot, setRotationSlot] = useState<number>(0);
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [shops, setShops] = useState<AgroShopRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [myBookings, setMyBookings] = useState<BookingRow[]>([]);
  const [myOrders, setMyOrders] = useState<OrderRow[]>([]);
  const [myOwnedShops, setMyOwnedShops] = useState<AgroShopRow[]>([]);
  const [platformConfig, setPlatformConfig] = useState<PlatformBillingConfig>(
    DEFAULT_PLATFORM_CONFIG
  );

  const [modalProvider, setModalProvider] = useState<ProviderRow | null>(null);
  const [bookingDate, setBookingDate] = useState(
    new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  );
  const [acres, setAcres] = useState(1);
  const [bookName, setBookName] = useState(farmerName);
  const [bookPhone, setBookPhone] = useState(farmerPhone || "");
  const [bookVillage, setBookVillage] = useState(location?.name || "");
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRow | null>(null);

  // Buyer Online Enquiry Modal (for both Providers & Agro Shops)
  const [enquiryTarget, setEnquiryTarget] = useState<EnquiryTarget | null>(null);
  const [enqName, setEnqName] = useState(farmerName);
  const [enqPhone, setEnqPhone] = useState(farmerPhone || "");
  const [enqVillage, setEnqVillage] = useState(location?.name || "");
  const [enqMessage, setEnqMessage] = useState("");
  const [enqBusy, setEnqBusy] = useState(false);
  const [enqError, setEnqError] = useState<string | null>(null);
  const [confirmedEnquiry, setConfirmedEnquiry] = useState<EnquiryRow | null>(null);

  // Buyer Online Shop Order Checkout Modal
  const [orderShop, setOrderShop] = useState<AgroShopRow | null>(null);
  const [shopCartQty, setShopCartQty] = useState<Record<string, number>>({});
  const [customOrderNote, setCustomOrderNote] = useState("");
  const [orderDeliveryMode, setOrderDeliveryMode] = useState<"delivery" | "pickup">("delivery");
  const [orderName, setOrderName] = useState(farmerName);
  const [orderPhone, setOrderPhone] = useState(farmerPhone || "");
  const [orderVillage, setOrderVillage] = useState(location?.name || "");
  const [orderBusy, setOrderBusy] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRow | null>(null);
  const reorderAppliedRef = useRef(false);
  const [checkoutStep, setCheckoutStep] = useState<
    "details" | "payment_choice" | "netbanking" | "upi_qr"
  >("details");
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string>("");
  const [upiDeepLink, setUpiDeepLink] = useState<string>("");
  const [buyerWalletBalance, setBuyerWalletBalance] = useState<number>(0);
  const [buyerReferral, setBuyerReferral] = useState<{
    enabled: boolean;
    discountPct: number;
    maxDiscount: number;
    minOrder: number;
    pendingClaim: { id: string; referral_code: string } | null;
  }>({
    enabled: true,
    discountPct: 10,
    maxDiscount: 500,
    minOrder: 0,
    pendingClaim: null,
  });
  const [checkoutRefInput, setCheckoutRefInput] = useState("");
  const [checkoutRefBusy, setCheckoutRefBusy] = useState(false);
  const [checkoutRefMsg, setCheckoutRefMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [catalogModalShop, setCatalogModalShop] = useState<AgroShopRow | null>(null);
  const [cartShopId, setCartShopId] = useState<string | null>(null);
  const [shopSearchQuery, setShopSearchQuery] = useState("");
  const [shopCatFilter, setShopCatFilter] = useState<ProductCategoryId | "all">("all");
  const [shopCatalogLoading, setShopCatalogLoading] = useState(false);

  // Market Card Full Detail View (Unified for Shops, Nurseries, Tractors, Drones, Harvesters, Labor)
  const [detailTarget, setDetailTarget] = useState<
    | { kind: "shop"; shop: AgroShopRow }
    | { kind: "provider"; provider: ProviderRow }
    | null
  >(null);
  const [serviceDetailProvider, setServiceDetailProvider] = useState<ProviderRow | null>(null);

  // Unified Add Modal: Tractor / Drone / Harvester / Labor Crew / Krushi Seva Kendra
  const [listModalOpen, setListModalOpen] = useState(false);
  const [listBusy, setListBusy] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [pType, setPType] = useState<
    "tractor" | "drone" | "harvester" | "labor_team" | "agro" | "nursery"
  >("tractor");
  const [pName, setPName] = useState("");
  const [pSpecs, setPSpecs] = useState("");
  const [pServices, setPServices] = useState<string[]>([]);
  const [pOwner, setPOwner] = useState("");
  const [pPhone, setPPhone] = useState("");
  const [pVillage, setPVillage] = useState("");
  const [pDistrict, setPDistrict] = useState("");
  const [pRate, setPRate] = useState("");
  const [pUnit, setPUnit] = useState<
    "per_acre" | "per_day" | "per_hour" | "per_person"
  >("per_acre");
  const [pAvailable, setPAvailable] = useState(true);
  const [pLat, setPLat] = useState(
    location?.source === "gps" && location?.lat ? String(location.lat) : ""
  );
  const [pLng, setPLng] = useState(
    location?.source === "gps" && location?.lon ? String(location.lon) : ""
  );
  const [listingGpsCaptured, setListingGpsCaptured] = useState(
    Boolean(
      location?.source === "gps" &&
        location?.lat &&
        location?.lon &&
        !(location.lat === 0 && location.lon === 0)
    )
  );
  const [listingGpsBusy, setListingGpsBusy] = useState(false);
  const [pPhotos, setPPhotos] = useState<string[]>([]);
  const [listingSuccessBanner, setListingSuccessBanner] = useState<string | null>(null);

  // Extra fields when registering Krushi Seva Kendra inside /bookings
  const [shopAddress, setShopAddress] = useState("");
  const [shopTaluka, setShopTaluka] = useState("");
  const [shopLicense, setShopLicense] = useState("");
  const [shopGstNumber, setShopGstNumber] = useState("");
  const [shopReferralCode, setShopReferralCode] = useState("");
  const [shopAllowSelfDelivery, setShopAllowSelfDelivery] = useState(false);
  const [acceptedMerchantTerms, setAcceptedMerchantTerms] = useState(false);
  const [showSellerPolicyModal, setShowSellerPolicyModal] = useState(false);
  const [kycAadhaarDoc, setKycAadhaarDoc] = useState("");
  const [kycLicenseDoc, setKycLicenseDoc] = useState("");
  const [kycGstDoc, setKycGstDoc] = useState("");
  const [kycShopFrontDoc, setKycShopFrontDoc] = useState("");
  const [kycDocConsent, setKycDocConsent] = useState(false);
  const [kycDocErrors, setKycDocErrors] = useState<Record<string, string>>({});
  const itemImgUpload = useOptimizedImageUpload(accessToken);
  const kycImgUpload = useOptimizedImageUpload(accessToken);
  const listingImgUpload = useOptimizedImageUpload(accessToken);
  const kycDocBusy = kycImgUpload.state.busy;
  const [catalog, setCatalog] = useState<CatalogProduct[]>([]);
  const [shopItems, setShopItems] = useState<RegItemRow[]>([emptyShopItemRow()]);

  const formatRateUnit = (unit: ProviderRow["rate_unit"]) => {
    if (unit === "per_acre") return t.perAcreLabel;
    if (unit === "per_day") return t.perDayLabel;
    if (unit === "per_hour") return t.perHourLabel;
    return t.perPersonLabel;
  };

  const formatTypeLabel = (type: ProviderRow["type"]) => {
    if (type === "tractor") return t.tractorOption;
    if (type === "drone") return t.droneOption;
    if (type === "harvester") return t.harvesterOption;
    return t.laborOption;
  };

  const loadListings = useCallback(async () => {
    const listCacheKey = `kisan_bookings_listings_v1_${selectedCat}_${availableOnly ? "1" : "0"}`;
    let hadCache = false;
    try {
      const cached = localStorage.getItem(listCacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed?.providers)) {
          setProviders(parsed.providers.filter((p: unknown) => Boolean(p && typeof p === "object")));
        }
        if (Array.isArray(parsed?.shops)) {
          setShops(parsed.shops.filter((s: unknown) => Boolean(s && typeof s === "object")));
        }
        hadCache = true;
      }
    } catch {}
    if (hadCache) {
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const isShopOrProductCat = ["all", "agro", "nursery", "vet"].includes(selectedCat);
      const isMachineryOnlyCat = ["tractor", "drone", "harvester", "labor_team"].includes(
        selectedCat
      );

      const provParams = new URLSearchParams();
      if (isMachineryOnlyCat) {
        provParams.set("type", selectedCat);
      }
      if (availableOnly) provParams.set("availableOnly", "true");
      if (location?.lat && location?.lon) {
        provParams.set("lat", String(location.lat));
        provParams.set("lng", String(location.lon));
      }

      const shopParams = new URLSearchParams({ includeOsm: "false" });
      if (location?.lat && location?.lon) {
        shopParams.set("lat", String(location.lat));
        shopParams.set("lng", String(location.lon));
      }

      const [provRes, shopsRes] = await Promise.all([
        selectedCat === "all" || isMachineryOnlyCat
          ? fetch(`/api/providers?${provParams.toString()}`, {
              headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
            })
          : Promise.resolve(null),
        isShopOrProductCat
          ? fetch(`/api/shops?${shopParams.toString()}`, {
              headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
            })
          : Promise.resolve(null),
      ]);

      let nextProv: ProviderRow[] = [];
      let nextShops: AgroShopRow[] = [];
      if (provRes) {
        const provJson = await provRes.json();
        if (!provRes.ok) throw new Error(provJson?.error || `Error (${provRes.status})`);
        nextProv = Array.isArray(provJson.providers) ? provJson.providers : [];
        setProviders(nextProv);
      } else {
        setProviders([]);
      }

      if (shopsRes) {
        const shopsJson = await shopsRes.json();
        if (shopsRes.ok && Array.isArray(shopsJson.shops)) {
          nextShops = shopsJson.shops;
          setShops(nextShops);
        }
      } else {
        setShops([]);
      }

      try {
        localStorage.setItem(
          listCacheKey,
          JSON.stringify({
            providers: nextProv.slice(0, 15).map((p) => ({ ...p, photos: [] })),
            shops: nextShops.slice(0, 15).map((s) => ({ ...s, photos: [] })),
          })
        );
      } catch {}
    } catch (err) {
      if (!hadCache) {
        setProviders([]);
        setShops([]);
        setError(err instanceof Error ? err.message : "Failed to load");
      }
    } finally {
      setLoading(false);
    }
  }, [selectedCat, availableOnly, location, accessToken]);

  useEffect(() => {
    fetch("/api/platform-config")
      .then((r) => r.json())
      .then((json) => {
        if (json?.config) setPlatformConfig(json.config);
      })
      .catch(() => {});
  }, []);

  const refreshBuyerReferral = useCallback(() => {
    const headers: Record<string, string> = accessToken
      ? { Authorization: `Bearer ${accessToken}` }
      : {};
    fetch("/api/referrals?role=buyer", { headers, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        const s = d.settings || {};
        const enabled = Boolean(s.referral_enabled ?? true) && Boolean(s.buyer_referral_enabled ?? true);
        const claim = d.buyer?.claim;
        setBuyerReferral({
          enabled,
          discountPct: Number(s.buyer_referral_discount_pct ?? 10),
          maxDiscount: Number(s.buyer_referral_max_discount ?? 500),
          minOrder: Number(s.buyer_referral_min_order ?? 0),
          pendingClaim:
            claim && claim.status === "pending"
              ? { id: String(claim.id), referral_code: String(claim.referral_code) }
              : null,
        });
      })
      .catch(() => {});
  }, [accessToken]);

  const refreshBuyerWallet = useCallback(() => {
    if (!accessToken) {
      setBuyerWalletBalance(0);
      return;
    }
    fetch("/api/wallet", {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.balance === "number") {
          setBuyerWalletBalance(d.balance);
        }
      })
      .catch(() => {});
  }, [accessToken]);

  useEffect(() => {
    refreshBuyerWallet();
    refreshBuyerReferral();
  }, [refreshBuyerWallet, refreshBuyerReferral]);

  const loadMyRecords = useCallback(async () => {
    try {
      const cachedBk = localStorage.getItem("kisan_bookings_cache_v2");
      if (cachedBk) {
        const parsedBk = JSON.parse(cachedBk);
        if (Array.isArray(parsedBk)) {
          setMyBookings(parsedBk.filter((b: unknown) => Boolean(b && typeof b === "object")));
        }
      }
      const cachedOrd = localStorage.getItem("kisan_orders_cache_v2");
      if (cachedOrd) {
        const parsedOrd = JSON.parse(cachedOrd);
        if (Array.isArray(parsedOrd)) {
          setMyOrders(parsedOrd.filter((o: unknown) => Boolean(o && typeof o === "object")));
        }
      }
    } catch {}
    if (accessToken) {
      try {
        const [bkRes, ordRes, ownShopsRes] = await Promise.all([
          fetch("/api/bookings", { headers: { Authorization: `Bearer ${accessToken}` } }),
          fetch("/api/orders", { headers: { Authorization: `Bearer ${accessToken}` } }),
          fetch("/api/shops?ownerOnly=true&includeOsm=false", {
            headers: { Authorization: `Bearer ${accessToken}` },
          }),
        ]);
        const [bkJson, ordJson, ownShopsJson] = await Promise.all([
          bkRes.json().catch(() => ({})),
          ordRes.json().catch(() => ({})),
          ownShopsRes.json().catch(() => ({})),
        ]);
        if (bkRes.ok && Array.isArray(bkJson.bookings)) {
          setMyBookings(bkJson.bookings);
          try {
            localStorage.setItem("kisan_bookings_cache_v2", JSON.stringify(bkJson.bookings.slice(0, 20)));
          } catch {}
        }
        if (ordRes.ok && Array.isArray(ordJson.orders)) {
          setMyOrders(ordJson.orders);
          try {
            localStorage.setItem("kisan_orders_cache_v2", JSON.stringify(ordJson.orders.slice(0, 20)));
          } catch {}
        }
        if (ownShopsRes.ok && Array.isArray(ownShopsJson.shops)) {
          setMyOwnedShops(ownShopsJson.shops);
        }
      } catch {}
    }
  }, [accessToken]);

  useEffect(() => {
    const syncRotation = () => {
      setRotationSlot(getCurrentRotationSlot());
    };
    syncRotation();
    const timer = window.setInterval(syncRotation, 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("from") === "carousel") {
        const product = (sp.get("product") || "").trim().toLowerCase();
        const aliases = (sp.get("aliases") || "")
          .split(",")
          .map((item) => item.trim().toLowerCase())
          .filter(Boolean);
        const catFilter = (sp.get("catFilter") || "").trim().toLowerCase();
        const label = (sp.get("label") || "").trim();
        if (product || catFilter) {
          setCarouselFilter({ product, aliases, catFilter, label });
          setSelectedCat("all");
        }
      }
      const catParam = sp.get("cat");
      if (
        catParam &&
        ["all", "nursery", "agro", "vet", "tractor", "drone", "harvester", "labor_team"].includes(
          catParam
        )
      ) {
        setSelectedCat(catParam);
      }
      if (sp.get("add") === "1" || sp.get("add") === "nursery") {
        if (sp.get("add") === "nursery") setPType("nursery");
        setPOwner((prev) => prev || farmerName || "");
        setPPhone((prev) => prev || farmerPhone || "");
        setPVillage((prev) => prev || location?.name || "");
        setPDistrict((prev) => prev || location?.district || location?.name || "");
      if (location?.source === "gps" && location.lat && location.lon && !(location.lat === 0 && location.lon === 0)) {
        setPLat((prev) => prev || String(location.lat));
        setPLng((prev) => prev || String(location.lon));
        setListingGpsCaptured(true);
      }
        setListModalOpen(true);
      }
    }
  }, [farmerName, farmerPhone, location?.lat, location?.lon, location?.name, location?.district]);

  useEffect(() => {
    loadListings();
  }, [loadListings]);

  useEffect(() => {
    loadMyRecords();
  }, [loadMyRecords]);

  // Handle "Order Again" deep link from /orders
  useEffect(() => {
    if (typeof window === "undefined" || reorderAppliedRef.current) return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("reorder") !== "1") return;
    const qShopId = sp.get("shopId") || "";
    let rawDraft: string | null = null;
    try {
      rawDraft = localStorage.getItem("kisan_reorder_draft_v1");
    } catch {}
    if (!rawDraft) return;
    try {
      const draft = JSON.parse(rawDraft) as {
        shopId?: string;
        shopName?: string;
        phone?: string;
        village?: string;
        lat?: number | null;
        lng?: number | null;
        deliveryMode?: "delivery" | "pickup";
        farmerName?: string;
        mobile?: string;
        items?: Array<{
          id?: string;
          name?: string;
          technical_name?: string;
          pack_size?: string;
          quantity?: number;
          price?: number;
        }>;
      };
      if (!draft?.shopId || (qShopId && draft.shopId !== qShopId)) return;
      reorderAppliedRef.current = true;
      try {
        localStorage.removeItem("kisan_reorder_draft_v1");
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.delete("reorder");
        nextUrl.searchParams.delete("shopId");
        window.history.replaceState({}, "", nextUrl.pathname + nextUrl.search);
      } catch {}

      const draftItems = Array.isArray(draft.items) ? draft.items : [];
      const customNotes = draftItems
        .filter((it) => Number(it.price || 0) <= 0 || it.technical_name === "Custom Request")
        .map((it) =>
          `${it.name || ""}${Number(it.quantity || 1) > 1 ? ` × ${it.quantity}` : ""}`.trim()
        )
        .filter(Boolean);
      const catalogDraftItems = draftItems.filter(
        (it) => Number(it.price || 0) > 0 && it.technical_name !== "Custom Request"
      );

      let approxKm = 1;
      if (
        typeof location?.lat === "number" &&
        typeof location?.lon === "number" &&
        typeof draft.lat === "number" &&
        typeof draft.lng === "number" &&
        draft.lat !== 0 &&
        draft.lng !== 0
      ) {
        const R = 6371;
        const dLat = ((draft.lat - location.lat) * Math.PI) / 180;
        const dLon = ((draft.lng - location.lon) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos((location.lat * Math.PI) / 180) *
            Math.cos((draft.lat * Math.PI) / 180) *
            Math.sin(dLon / 2) ** 2;
        approxKm = Math.max(0.5, Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10);
      }

      const fallbackShop: AgroShopRow = {
        id: draft.shopId,
        shop_name: draft.shopName || "Krushi Seva Kendra",
        owner_name: "",
        phone: draft.phone || "",
        village: draft.village || "",
        district: "",
        lat: Number(draft.lat || 0),
        lng: Number(draft.lng || 0),
        distanceKm: approxKm,
        verified: true,
        products: catalogDraftItems
          .filter((it) => Boolean(it.id))
          .map((it) => ({
            id: String(it.id),
            name: String(it.name || "Product"),
            technical_name: String(it.technical_name || ""),
            type: "chemical",
            pack_size: String(it.pack_size || "1 Pack"),
            price: Number(it.price || 0),
            in_stock: true,
          })),
      };

      const initialQty: Record<string, number> = {};
      for (const it of catalogDraftItems) {
        if (it.id) {
          initialQty[String(it.id)] =
            (initialQty[String(it.id)] || 0) + Math.max(1, Number(it.quantity || 1));
        }
      }

      openShopCheckoutModal(fallbackShop, initialQty, {
        deliveryMode: draft.deliveryMode === "pickup" ? "pickup" : "delivery",
        customNote: customNotes.join(", "),
        farmerName: draft.farmerName || farmerName || "",
        phone: draft.mobile || farmerPhone || "",
        village: draft.village || location?.name || "",
        onProductsLoaded: (liveProducts) => {
          const matchedQty: Record<string, number> = {};
          let missingCount = 0;
          for (const it of catalogDraftItems) {
            const byId = it.id
              ? liveProducts.find((p) => p.id === it.id && p.in_stock)
              : undefined;
            const normName = String(it.name || "").trim().toLowerCase();
            const byName =
              !byId && normName
                ? liveProducts.find(
                    (p) => p.name.trim().toLowerCase() === normName && p.in_stock
                  )
                : undefined;
            const matched = byId || byName;
            if (matched) {
              matchedQty[matched.id] =
                (matchedQty[matched.id] || 0) + Math.max(1, Number(it.quantity || 1));
            } else {
              missingCount += 1;
            }
          }
          setShopCartQty(matchedQty);
          if (missingCount > 0) {
            setOrderError(t.reorderUnavailableMsg);
          }
        },
      });
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep checkout shop distanceKm & metadata synced once live shops list arrives
  useEffect(() => {
    if (!orderShop?.id) return;
    const live = shops.find((s) => s.id === orderShop.id);
    if (!live) return;
    setOrderShop((prev) => {
      if (!prev || prev.id !== live.id) return prev;
      if (prev.distanceKm === live.distanceKm && prev.owner_name === live.owner_name) {
        return prev;
      }
      return {
        ...live,
        products: prev.products?.length ? prev.products : live.products,
      };
    });
  }, [shops, orderShop?.id]);

  useEffect(() => {
    const onLiveSync = () => {
      void loadMyRecords();
    };
    window.addEventListener("kisan-live-sync", onLiveSync);
    const hasActiveOrder = myOrders.some(
      (o) => !["delivered", "rejected", "cancelled"].includes(o.status)
    );
    const timer =
      hasActiveOrder && accessToken
        ? window.setInterval(() => {
            if (document.visibilityState === "visible") {
              void loadMyRecords();
            }
          }, 4000)
        : null;
    return () => {
      window.removeEventListener("kisan-live-sync", onLiveSync);
      if (timer) window.clearInterval(timer);
    };
  }, [loadMyRecords, myOrders, accessToken]);

  useEffect(() => {
    if (!listModalOpen || (pType !== "agro" && pType !== "nursery") || catalog.length > 0) return;
    fetch("/api/shop-products")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.catalog)) setCatalog(d.catalog);
      })
      .catch(() => {});
  }, [listModalOpen, pType, catalog.length]);

  const qLower = search.trim().toLowerCase();

  const matchesCarouselShopProduct = (pr: ShopProductRow): boolean => {
    if (!carouselFilter) return true;
    if (!pr || typeof pr !== "object") return false;
    if (pr.in_stock === false) return false;
    if (carouselFilter.catFilter) {
      return inferProductCategory(pr) === carouselFilter.catFilter;
    }
    const tokens = [carouselFilter.product, ...carouselFilter.aliases].filter(Boolean);
    if (tokens.length === 0) return true;
    const haystack = [pr.name, pr.technical_name, pr.pack_size]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return tokens.some((tok) => haystack.includes(tok));
  };

  const filteredProviders = carouselFilter
    ? []
    : (Array.isArray(providers) ? providers : []).filter((p) => {
        if (!p || typeof p !== "object") return false;
        if (!qLower) return true;
        return (
          String(p.name || "").toLowerCase().includes(qLower) ||
          String(p.owner_name || "").toLowerCase().includes(qLower) ||
          String(p.village || "").toLowerCase().includes(qLower)
        );
      });

  const filteredShops = (Array.isArray(shops) ? shops : []).filter((s) => {
    if (!s || typeof s !== "object") return false;
    const resolvedShopType = inferShopType(s);
    const prods = Array.isArray(s.products) ? s.products.filter(Boolean) : [];

    if (carouselFilter) {
      const hasMatchedProduct = prods.some((pr) => matchesCarouselShopProduct(pr));
      if (!hasMatchedProduct) return false;
    }

    if (selectedCat === "nursery") {
      const hasNurseryItem = prods.some((pr) => inferProductCategory(pr) === "nursery");
      if (resolvedShopType !== "nursery" && !hasNurseryItem) return false;
    } else if (selectedCat === "agro") {
      if (resolvedShopType === "nursery") return false;
    } else if (selectedCat === "vet") {
      const hasVetItem = prods.some((pr) => inferProductCategory(pr) === "vet");
      if (!hasVetItem) return false;
    }

    if (!qLower) return true;
    return (
      String(s.shop_name || "").toLowerCase().includes(qLower) ||
      String(s.owner_name || "").toLowerCase().includes(qLower) ||
      String(s.village || "").toLowerCase().includes(qLower) ||
      prods.some((pr) => matchesProductSearch(pr, qLower))
    );
  });

  // Rotate Market listings cyclically every 30 minutes (top moves to bottom, 2nd moves to top, etc.)
  const rotatedProviders = rotateListCyclically(filteredProviders, rotationSlot);
  const rotatedShops = rotateListCyclically(filteredShops, rotationSlot);

  const clearCarouselFilter = () => {
    setCarouselFilter(null);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "/bookings");
    }
  };

  const openBookingModal = (prov: ProviderRow) => {
    setBookName(farmerName || "");
    setBookPhone((prev) => prev || farmerPhone || "");
    setBookVillage(location?.name || "");
    setAcres(1);
    setBookingError(null);
    setModalProvider(prov);
  };

  const buildBookingWhatsAppUrl = (bk: BookingRow) => {
    const provPhone = bk.providers?.phone ? String(bk.providers.phone).replace(/\D/g, "").slice(-10) : "";
    const msg = [
      `*MeKisan OS Booking: ${bk.booking_code}*`,
      `${bk.providers?.name || ""}`,
      `${t.farmerLabel}: ${bk.farmer_name} (${bk.farmer_phone})`,
      `${t.cityVillageLabel}: ${bk.village}`,
      `${t.dateLabel}: ${bk.booking_date}`,
      `${t.quantityLabel}: ${bk.acres} • Total: ₹${bk.estimated_amount}`,
    ].join("\n");
    return provPhone
      ? `https://wa.me/91${provPhone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  };

  const openEnquiryModal = (target: EnquiryTarget) => {
    setEnqName(farmerName || "");
    setEnqPhone((prev) => prev || farmerPhone || "");
    setEnqVillage(location?.name || "");
    setEnqMessage("");
    setEnqError(null);
    setEnquiryTarget(target);
  };

  const handleSubmitEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquiryTarget) return;
    const cleanPhone = enqPhone.replace(/\D/g, "");
    if (cleanPhone.length < 10) {
      setEnqError(t.invalidMobileMsg);
      return;
    }
    if (!enqVillage.trim()) {
      setEnqError(t.onboardingLocationReq);
      return;
    }
    if (!enqMessage.trim()) {
      setEnqError(t.enquiryMsgLabel);
      return;
    }
    setEnqBusy(true);
    setEnqError(null);
    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          ...(enquiryTarget.type === "shop"
            ? { shop_id: enquiryTarget.id }
            : { provider_id: enquiryTarget.id }),
          target_name: enquiryTarget.name,
          buyer_name: enqName.trim() || farmerName,
          buyer_phone: cleanPhone.slice(-10),
          village: enqVillage.trim(),
          message: enqMessage.trim(),
          channel: "online",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to send enquiry");
      try {
        const raw = localStorage.getItem("kisan_enquiries_cache_v1");
        const existing = raw ? (JSON.parse(raw) as EnquiryRow[]) : [];
        localStorage.setItem(
          "kisan_enquiries_cache_v1",
          JSON.stringify([json.enquiry, ...existing].slice(0, 20))
        );
      } catch {}
      setEnquiryTarget(null);
      setDetailTarget(null);
      setConfirmedEnquiry(json.enquiry);
      void triggerNotificationSync();
    } catch (err) {
      setEnqError(err instanceof Error ? err.message : "Failed to send enquiry");
    } finally {
      setEnqBusy(false);
    }
  };

  const refreshShopCatalogProducts = async (
    shop: AgroShopRow,
    target: "checkout" | "catalog",
    onProductsLoaded?: (products: ShopProductRow[]) => void
  ) => {
    if (!shop?.id || shop.id.startsWith("osm-")) return;
    setShopCatalogLoading(true);
    try {
      const res = await fetch(`/api/shop-products?shopId=${encodeURIComponent(shop.id)}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(json.shopProducts)) {
        const mapped: ShopProductRow[] = json.shopProducts
          .filter((sp: { products?: Record<string, unknown> }) => Boolean(sp?.products))
          .map(
            (sp: {
              id: string;
              price: number;
              in_stock: boolean;
              photo?: string;
              products: {
                name?: string;
                technical_name?: string;
                type?: string;
                category?: string;
                pack_size?: string;
              };
            }) => ({
              id: sp.id,
              name: String(sp.products.name || "Product"),
              technical_name: String(sp.products.technical_name || ""),
              type: String(sp.products.type || "chemical"),
              category: inferProductCategory(sp.products),
              pack_size: String(sp.products.pack_size || "1 Pack"),
              price: Number(sp.price || 0),
              in_stock: Boolean(sp.in_stock),
              photo: sp.photo || "",
            })
          );

        setShops((prev) =>
          prev.map((s) => (s.id === shop.id ? { ...s, products: mapped } : s))
        );
        if (target === "checkout") {
          setOrderShop((prev) => (prev && prev.id === shop.id ? { ...prev, products: mapped } : prev));
        } else {
          setCatalogModalShop((prev) =>
            prev && prev.id === shop.id ? { ...prev, products: mapped } : prev
          );
        }
        onProductsLoaded?.(mapped);
      }
    } finally {
      setShopCatalogLoading(false);
    }
  };

  const openProductListModal = (shop: AgroShopRow, preserveCart = false) => {
    if (!preserveCart && cartShopId !== shop.id) {
      setShopCartQty({});
    }
    setCartShopId(shop.id);
    setShopSearchQuery("");
    setShopCatFilter("all");
    setOrderShop(null);
    setCatalogModalShop(shop);
    void refreshShopCatalogProducts(shop, "catalog");
  };

  const openShopCheckoutModal = (
    shop: AgroShopRow,
    prefilledQty?: Record<string, number>,
    options?: {
      deliveryMode?: "delivery" | "pickup";
      customNote?: string;
      farmerName?: string;
      phone?: string;
      village?: string;
      onProductsLoaded?: (products: ShopProductRow[]) => void;
    }
  ) => {
    setCartShopId(shop.id);
    setOrderName(options?.farmerName || farmerName || "");
    setOrderPhone((prev) => options?.phone || prev || farmerPhone || "");
    setOrderVillage(options?.village || location?.name || "");
    setCustomOrderNote(options?.customNote || "");
    setOrderDeliveryMode(options?.deliveryMode || "delivery");
    setOrderError(null);
    setCheckoutStep("details");
    setUpiQrDataUrl("");
    setUpiDeepLink("");
    if (prefilledQty) {
      const cleaned: Record<string, number> = {};
      for (const [k, v] of Object.entries(prefilledQty)) {
        if (v > 0) cleaned[k] = v;
      }
      setShopCartQty(cleaned);
    } else if (cartShopId !== shop.id) {
      setShopCartQty({});
    }
    setCatalogModalShop(null);
    setOrderShop(shop);
    void refreshShopCatalogProducts(shop, "checkout", options?.onProductsLoaded);
  };

  const getCheckoutAmounts = () => {
    if (!orderShop) {
      return {
        itemsSubtotal: 0,
        distKm: 1,
        deliveryFee: 0,
        platformFee: 0,
        referralDiscountAmount: 0,
        referralDiscountPct: 0,
        referralCodeUsed: undefined as string | undefined,
        grandTotal: 0,
      };
    }
    const itemsSubtotal = (orderShop.products || []).reduce(
      (sum, p) => sum + (shopCartQty[p.id] || 0) * Number(p.price || 0),
      0
    );
    const distKm =
      typeof orderShop.distanceKm === "number" && orderShop.distanceKm > 0
        ? orderShop.distanceKm
        : 1;
    let referralDiscountAmount = 0;
    if (
      buyerReferral.enabled &&
      buyerReferral.pendingClaim &&
      buyerReferral.discountPct > 0 &&
      itemsSubtotal > 0 &&
      itemsSubtotal >= buyerReferral.minOrder
    ) {
      const raw = Math.round(((itemsSubtotal * buyerReferral.discountPct) / 100) * 100) / 100;
      const capped =
        buyerReferral.maxDiscount > 0 ? Math.min(raw, buyerReferral.maxDiscount) : raw;
      referralDiscountAmount = Math.max(0, Math.min(itemsSubtotal, Math.round(capped * 100) / 100));
    }
    const billing = computeOrderBilling({
      itemTotal: itemsSubtotal,
      distanceKm: distKm,
      deliveryMode: orderDeliveryMode,
      config: platformConfig,
      referralDiscountAmount,
    });
    return {
      itemsSubtotal: billing.item_total,
      distKm,
      deliveryFee: billing.delivery_fee,
      platformFee: billing.platform_fee,
      referralDiscountAmount: billing.referral_discount_amount,
      referralDiscountPct: referralDiscountAmount > 0 ? buyerReferral.discountPct : 0,
      referralCodeUsed:
        referralDiscountAmount > 0 ? buyerReferral.pendingClaim?.referral_code : undefined,
      grandTotal: billing.grand_total,
    };
  };

  const handleApplyCheckoutReferral = async () => {
    if (!accessToken) {
      setCheckoutRefMsg({
        type: "err",
        text: language === "mr" ? "रेफरल कोड वापरण्यासाठी लॉगिन करा." : "Please sign in to apply referral code.",
      });
      return;
    }
    const clean = checkoutRefInput.trim().toUpperCase();
    if (!clean || clean.length < 4) {
      setCheckoutRefMsg({
        type: "err",
        text: language === "mr" ? "वैध रेफरल कोड टाका." : "Enter a valid referral code.",
      });
      return;
    }
    setCheckoutRefBusy(true);
    setCheckoutRefMsg(null);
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
          role: "buyer",
          referral_code: clean,
          phone: orderPhone || farmerPhone || undefined,
          device_fingerprint_id: deviceId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCheckoutRefMsg({ type: "err", text: json?.error || "Invalid referral code" });
        return;
      }
      setCheckoutRefInput("");
      setCheckoutRefMsg({
        type: "ok",
        text:
          language === "mr"
            ? `${clean} लागू झाला ✓ — ${json?.settings?.buyer_referral_discount_pct ?? 10}% सूट लागू!`
            : `${clean} applied ✓ — ${json?.settings?.buyer_referral_discount_pct ?? 10}% OFF applied!`,
      });
      refreshBuyerReferral();
    } catch {
      setCheckoutRefMsg({ type: "err", text: "Network error applying code." });
    } finally {
      setCheckoutRefBusy(false);
    }
  };

  const [delayedBankPolling, setDelayedBankPolling] = useState(false);
  const [lastPaidMethodLabel, setLastPaidMethodLabel] = useState<string | null>(null);

  const submitOrderWithPayment = async (
    paymentMethod: "cod" | "upi_qr" | "wallet" | "razorpay" | "netbanking",
    paymentCollected: boolean,
    razorpayProof?: {
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
      selected_bank_code?: string;
      customerName?: string;
      customerPhone?: string;
    }
  ) => {
    if (!orderShop) return;
    if (!hasVerifiedGps || !location) {
      setOrderError(
        "Compulsory Live GPS Location required: Capture your live GPS location before placing an order."
      );
      return;
    }
    const cleanPhone = orderPhone.replace(/\D/g, "");
    const chosenItems = (orderShop.products || [])
      .filter((p) => (shopCartQty[p.id] || 0) > 0)
      .map((p) => ({
        id: p.id,
        name: p.name,
        technical_name: p.technical_name,
        pack_size: p.pack_size,
        quantity: shopCartQty[p.id],
        price: Number(p.price),
      }));

    const finalItems =
      chosenItems.length > 0
        ? chosenItems
        : [
            {
              name: customOrderNote.trim(),
              technical_name: "Custom Request",
              pack_size: "1 Unit",
              quantity: 1,
              price: 0,
            },
          ];

    setOrderBusy(true);
    setOrderError(null);
    try {
      const deviceId = getDeviceFingerprintId();
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-device-id": deviceId,
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          farmer_name: razorpayProof?.customerName?.trim() || orderName.trim() || farmerName,
          mobile: (razorpayProof?.customerPhone || cleanPhone).replace(/\D/g, "").slice(-10),
          village: orderVillage.trim(),
          shop_id: orderShop.id,
          delivery_mode: orderDeliveryMode,
          items: finalItems,
          buyer_lat: location.lat,
          buyer_lng: location.lon,
          buyer_gps_source: location.source,
          distance_km: orderShop.distanceKm ?? 1,
          payment_method: paymentMethod,
          payment_collected: paymentCollected,
          ...(razorpayProof || {}),
          device_fingerprint_id: deviceId,
          buyer_email: supabaseUser?.email || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to place order");
      setMyOrders((prev) => {
        const next = [json.order, ...prev];
        try {
          localStorage.setItem("kisan_orders_cache_v2", JSON.stringify(next.slice(0, 20)));
        } catch {}
        return next;
      });
      setOrderShop(null);
      setDetailTarget(null);
      setShopCartQty({});
      setCartShopId(null);
      setCheckoutStep("details");
      setUpiQrDataUrl("");
      setUpiDeepLink("");
      setConfirmedOrder(json.order);
      refreshBuyerWallet();
      refreshBuyerReferral();
      void triggerNotificationSync();
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : "Failed to place order");
    } finally {
      setOrderBusy(false);
    }
  };

  const handleConfirmShopOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderShop) return;
    if (!hasVerifiedGps) {
      setOrderError(
        "Compulsory Live GPS Location required: Tap 'Detect GPS' above before placing an order."
      );
      return;
    }
    const cleanPhone = orderPhone.replace(/\D/g, "");
    if (cleanPhone.length < 10) {
      setOrderError(t.invalidMobileMsg);
      return;
    }
    if (!orderVillage.trim()) {
      setOrderError(t.onboardingLocationReq);
      return;
    }
    const chosenItems = (orderShop.products || []).filter((p) => (shopCartQty[p.id] || 0) > 0);
    if (chosenItems.length === 0 && !customOrderNote.trim()) {
      setOrderError("Select at least one item or enter your order requirement.");
      return;
    }
    setOrderError(null);
    setCheckoutStep("payment_choice");
  };

  const handleSelectPayWithRazorpay = async (
    args?:
      | {
          bank: IndianBankOption;
          customerName: string;
          customerPhone: string;
        }
      | {
          upiApp: UpiAppOption;
          upiId?: string;
        }
  ) => {
    if (!orderShop) return;
    if (!hasVerifiedGps || !location) {
      setOrderError("Me-Kisan OS • Compulsory Live GPS Location required before placing an order.");
      return;
    }
    const { grandTotal } = getCheckoutAmounts();
    const payable = Math.max(1, grandTotal);
    const selectedBank = args && "bank" in args ? args.bank : undefined;
    const selectedUpiApp = args && "upiApp" in args ? args.upiApp : undefined;
    const customUpiId = args && "upiId" in args ? args.upiId?.trim() : undefined;
    const customerName =
      (args && "customerName" in args ? args.customerName?.trim() : "") ||
      orderName.trim() ||
      farmerName;
    const customerPhone = (
      (args && "customerPhone" in args ? args.customerPhone : "") || orderPhone
    )
      .replace(/\D/g, "")
      .slice(-10);

    setOrderBusy(true);
    setOrderError(null);
    setDelayedBankPolling(false);
    try {
      const res = await fetch("/api/razorpay/create-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          amount: payable,
          purpose: selectedBank
            ? "buyer_netbanking"
            : selectedUpiApp
            ? "buyer_upi"
            : "buyer_order",
          shopId: orderShop.id,
          ...(selectedBank ? { bankCode: selectedBank.code } : {}),
          ...(selectedUpiApp ? { upiApp: selectedUpiApp.id } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to initialize Razorpay");

      if (!json.configured || !json.keyId) {
        setOrderError(
          "Me-Kisan OS • Payment Gateway Error: Razorpay live API keys are missing on server deployment. Configure RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET & NEXT_PUBLIC_RAZORPAY_KEY_ID in Vercel/Netlify environment variables."
        );
        return;
      }

      const rzpResp = await openRazorpayCheckout({
        keyId: json.keyId,
        orderId: json.order.id,
        amountPaise: json.order.amount,
        name: "Me-Kisan OS",
        description: selectedBank
          ? `Me-Kisan OS • ${orderShop.shop_name} (${selectedBank.shortName} NetBanking)`
          : selectedUpiApp
          ? `Me-Kisan OS • ${orderShop.shop_name} (${selectedUpiApp.shortName} UPI)`
          : `Me-Kisan OS • ${orderShop.shop_name}`,
        prefill: {
          name: customerName,
          email: supabaseUser?.email || undefined,
          contact: customerPhone,
          ...(selectedBank ? { method: "netbanking" as const, bank: selectedBank.code } : {}),
          ...(selectedUpiApp
            ? {
                method: "upi" as const,
                ...(customUpiId ? { vpa: customUpiId } : {}),
              }
            : {}),
        },
        notes: {
          shop_id: orderShop.id,
          ...(selectedBank ? { selected_bank_code: selectedBank.code } : {}),
          ...(selectedUpiApp ? { upi_app: selectedUpiApp.shortName } : {}),
        },
      });

      const verifyRes = await fetch("/api/razorpay/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify(rzpResp),
      });
      const verifyJson = await verifyRes.json();
      if (!verifyRes.ok || !verifyJson.verified) {
        if (selectedBank) {
          setDelayedBankPolling(true);
        }
        throw new Error(verifyJson?.error || "Razorpay signature verification failed");
      }

      if (selectedBank) {
        setOrderName(customerName);
        setOrderPhone(customerPhone);
        setLastPaidMethodLabel(`${selectedBank.shortName} NetBanking`);
        await submitOrderWithPayment("netbanking", true, {
          ...rzpResp,
          selected_bank_code: selectedBank.code,
          customerName,
          customerPhone,
        });
      } else if (selectedUpiApp) {
        setLastPaidMethodLabel(`${selectedUpiApp.shortName} UPI`);
        await submitOrderWithPayment("razorpay", true, {
          ...rzpResp,
          customerName,
          customerPhone,
        });
      } else {
        setLastPaidMethodLabel("Razorpay Online");
        await submitOrderWithPayment("razorpay", true, rzpResp);
      }
    } catch (err) {
      setOrderError(
        `Me-Kisan OS • Payment Failed: ${
          err instanceof Error ? err.message : "Razorpay payment was cancelled or failed."
        }`
      );
    } finally {
      setOrderBusy(false);
    }
  };

  const handleSelectPayNowQr = async () => {
    if (!orderShop) return;
    const { grandTotal } = getCheckoutAmounts();
    const payable = Math.max(1, grandTotal);
    const upiUri = `upi://pay?pa=mekisan.pay@okaxis&pn=${encodeURIComponent(
      orderShop.shop_name || "MeKisan Shop"
    )}&am=${payable}&cu=INR&tn=${encodeURIComponent("MeKisan Prepaid Order")}`;
    try {
      const dataUrl = await QRCode.toDataURL(upiUri, {
        width: 240,
        margin: 2,
        color: { dark: "#14532D", light: "#FFFFFF" },
      });
      setUpiDeepLink(upiUri);
      setUpiQrDataUrl(dataUrl);
      setCheckoutStep("upi_qr");
      setOrderError(null);
    } catch {
      setOrderError(t.upiQrErrorMsg);
    }
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalProvider) return;
    const cleanPhone = bookPhone.replace(/\D/g, "");
    if (cleanPhone.length < 10) {
      setBookingError(t.invalidMobileMsg);
      return;
    }
    if (!bookVillage.trim()) {
      setBookingError(t.onboardingLocationReq);
      return;
    }
    setBookingBusy(true);
    setBookingError(null);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          provider_id: modalProvider.id,
          farmer_name: bookName.trim() || farmerName,
          farmer_phone: cleanPhone.slice(-10),
          village: bookVillage.trim() || location?.name || "",
          booking_date: bookingDate,
          acres,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Booking failed");

      setMyBookings((prev) => {
        const next = [json.booking, ...prev];
        try {
          localStorage.setItem("kisan_bookings_cache_v2", JSON.stringify(next.slice(0, 20)));
        } catch {}
        return next;
      });
      setModalProvider(null);
      setDetailTarget(null);
      setConfirmedBooking(json.booking);
      void triggerNotificationSync();
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : "Booking failed");
    } finally {
      setBookingBusy(false);
    }
  };

  const handleSubmitListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setListBusy(true);
    setListError(null);
    try {
      const latNum = Number(pLat);
      const lngNum = Number(pLng);
      if (
        !listingGpsCaptured ||
        !Number.isFinite(latNum) ||
        !Number.isFinite(lngNum) ||
        (latNum === 0 && lngNum === 0)
      ) {
        throw new Error(
          "Compulsory Live GPS Location required: Tap the GPS button below to capture your live shop/service coordinates before listing."
        );
      }

      if (pType === "agro" || pType === "nursery") {
        const isNursery = pType === "nursery";
        const invalidZeroPrice = shopItems.find(
          (item) =>
            (item.product_id || (item.name.trim() && item.technical_name.trim())) &&
            (!Number.isFinite(Number(item.price)) || Number(item.price) <= 0)
        );
        if (invalidZeroPrice) {
          throw new Error(t.priceRequiredListingErr);
        }
        const preparedProducts = shopItems
          .filter(
            (item) =>
              Number(item.price) > 0 &&
              (item.product_id || item.name.trim())
          )
          .map((item) => {
            const cat = item.categoryTag || (isNursery ? "nursery" : "medicine");
            const dbType =
              cat === "organic" || cat === "seed" || cat === "nursery" || cat === "vet"
                ? "organic"
                : "chemical";
            const pack = item.pack_size.trim() || "1 Unit";
            const techFallback = `${item.name.trim()} - ${
              PRODUCT_CATEGORY_META[cat]?.labels?.en || cat
            }`;
            return {
              product_id: item.isCustom ? "" : item.product_id,
              name: item.name.trim(),
              technical_name: item.technical_name.trim() || techFallback,
              category: cat,
              type: dbType,
              pack_size: pack,
              price: Number(item.price),
              in_stock: item.in_stock,
              photo: item.photo || "",
            };
          });

        if (preparedProducts.length === 0) {
          throw new Error(isNursery ? t.nurseryMinItemErr : t.agroMinItemErr);
        }
        if (!acceptedMerchantTerms) {
          throw new Error(
            "Please accept the Merchant Anti-Poaching, Price Parity & Rejection Penalty Terms & Conditions."
          );
        }
        if (!kycAadhaarDoc || !kycLicenseDoc) {
          throw new Error(
            "Please upload both Owner Aadhaar / ID Photo and Shop / Krushi License Photo for Admin Verification."
          );
        }
        if (!kycDocConsent) {
          throw new Error(
            "Please accept the Document Safety & Legal Proof Warning before submitting your KYC documents."
          );
        }
        setKycDocErrors({});

        const deviceId = getDeviceFingerprintId();
        const res = await fetch("/api/shops", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-device-id": deviceId,
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          body: JSON.stringify({
            shop_type: isNursery ? "nursery" : "agro_shop",
            shop_name: pName.trim(),
            owner_name: pOwner.trim(),
            phone: pPhone.trim(),
            address: shopAddress.trim() || pVillage.trim(),
            village: pVillage.trim(),
            taluka: shopTaluka.trim(),
            district: pDistrict.trim() || location?.district || pVillage.trim(),
            lat: latNum,
            lng: lngNum,
            license_no: shopLicense.trim(),
            gst_number: shopGstNumber.trim().toUpperCase(),
            ...(shopReferralCode.trim() ? { referral_code: shopReferralCode.trim().toUpperCase() } : {}),
            allow_self_delivery: shopAllowSelfDelivery,
            accepted_merchant_terms: acceptedMerchantTerms,
            kyc_consent_accepted: kycDocConsent,
            device_fingerprint_id: deviceId,
            gps_captured: listingGpsCaptured,
            products: preparedProducts,
            photos: pPhotos,
            kyc_docs: {
              aadhaar_doc_url: kycAadhaarDoc,
              license_doc_url: kycLicenseDoc,
              gst_doc_url: kycGstDoc,
              shop_front_photo_url: kycShopFrontDoc,
            },
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          if (json?.docErrors && typeof json.docErrors === "object") {
            setKycDocErrors(json.docErrors as Record<string, string>);
          }
          throw new Error(
            json?.code === "LIMIT_REACHED" ? t.maxTwoListingsMsg : json?.error || "Failed to register shop"
          );
        }
      } else {
        const res = await fetch("/api/providers", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          body: JSON.stringify({
            type: pType,
            name: pName.trim(),
            specs: pSpecs.trim(),
            services: pServices,
            owner_name: pOwner.trim(),
            phone: pPhone.trim(),
            village: pVillage.trim(),
            district: pDistrict.trim() || location?.district || pVillage.trim(),
            lat: latNum,
            lng: lngNum,
            rate: Number(pRate),
            rate_unit: pUnit,
            available: pAvailable,
            gps_captured: listingGpsCaptured,
            photos: pPhotos,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(
            json?.code === "LIMIT_REACHED" ? t.maxTwoListingsMsg : json?.error || "Failed to list provider"
          );
        }
      }

      setListModalOpen(false);
      setPName("");
      setPSpecs("");
      setPServices([]);
      setPOwner("");
      setPPhone("");
      setPVillage("");
      setPDistrict("");
      setPRate("");
      setPPhotos([]);
      setShopAddress("");
      setShopTaluka("");
      setShopLicense("");
      setShopGstNumber("");
      setShopAllowSelfDelivery(false);
      setAcceptedMerchantTerms(false);
      setKycAadhaarDoc("");
      setKycLicenseDoc("");
      setKycGstDoc("");
      setKycShopFrontDoc("");
      setKycDocConsent(false);
      setKycDocErrors({});
      setShopItems([emptyShopItemRow()]);
      setSelectedCat("all");
      setListingSuccessBanner(t.listingAddedBanner);
      await Promise.all([loadListings(), refreshSellerStatus(true)]);
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Failed to save listing");
    } finally {
      setListBusy(false);
    }
  };

  const handleBookingStatus = async (id: string, status: string) => {
    try {
      const res = await fetch("/api/bookings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ id, status }),
      });
      const json = await res.json();
      if (res.ok && json.booking) {
        setMyBookings((prev) => prev.map((b) => (b.id === id ? json.booking : b)));
        void triggerNotificationSync();
      }
    } catch {}
  };

  const getTagOptions = () => {
    if (pType === "tractor") {
      return [
        t.implRotavator,
        t.implPlough,
        t.implCultivator,
        t.implSeedDrill,
        t.implTrolley,
        t.implDriverFuel,
      ];
    }
    if (pType === "drone") {
      return [t.capCertifiedPilot, t.capPesticideSpray, t.capNanoUrea, t.capBattery];
    }
    if (pType === "harvester") {
      return [t.harvSoybean, t.harvWheat, t.harvPaddy, t.harvCleanGrain];
    }
    return [t.workWeeding, t.workHarvesting, t.workTransplanting, t.workSpraying];
  };

  return (
    <div className="bg-transparent text-[#142815] dark:text-[#F1F5F2]">
      <PageHeader
        title={t.bookingsTitle}
        subtitle={t.bookingsSubtitle}
      />

      <div className="space-y-4 px-4 pt-4 lg:px-0">
        {listingSuccessBanner && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-[#8BC34A] bg-[#F1F8E9] p-3.5 text-xs font-extrabold text-[#1B5E20] dark:border-[#2E7D32] dark:bg-[#16221B] dark:text-[#8BC34A]">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {listingSuccessBanner}
            </span>
            <button
              type="button"
              onClick={() => setListingSuccessBanner(null)}
              className="rounded-full bg-white p-1 text-gray-600 dark:bg-[#0B120E] dark:text-gray-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {confirmedBooking && (
          <div className="rounded-[22px] border-2 border-[#8BC34A] bg-white p-4 text-xs shadow-card dark:border-[#2E7D32] dark:bg-[#16221B]">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-[#1B5E20] dark:text-[#8BC34A]">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <div>
                  <p className="text-sm font-extrabold">
                    {t.bookingConfirmedMsg}: {confirmedBooking.booking_code}
                  </p>
                  <p className="text-xs leading-[1.4] font-semibold text-gray-600 dark:text-gray-300">
                    {confirmedBooking.providers?.name} • {confirmedBooking.booking_date} • ₹
                    {confirmedBooking.estimated_amount}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmedBooking(null)}
                aria-label="Close receipt"
                className="rounded-full bg-gray-100 p-1 text-gray-600 dark:bg-[#0B120E] dark:text-gray-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {confirmedBooking.providers?.phone && (
                <a
                  href={`tel:+91${confirmedBooking.providers.phone}`}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#2E7D32] bg-[#F1F8E9] py-2 text-xs leading-[1.4] font-extrabold text-[#1B5E20] dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#8BC34A]"
                >
                  <Phone className="h-3.5 w-3.5" />
                  {t.callNowBtn}
                </a>
              )}
              <a
                href={buildBookingWhatsAppUrl(confirmedBooking)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#25D366] py-2 text-xs leading-[1.4] font-extrabold text-white"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </a>
            </div>
          </div>
        )}

        {confirmedOrder && (
          <div className="rounded-[22px] border-2 border-[#2E7D32] bg-white p-4 text-xs shadow-card dark:border-[#8BC34A] dark:bg-[#16221B]">
            <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3 py-1.5 dark:bg-emerald-950/50">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-emerald-800 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-[#8BC34A]" />
                {confirmedOrder.payment_collected || confirmedOrder.payment_method === "wallet"
                  ? "Me-Kisan OS • Payment Successful ✓ (पेमेंट यशस्वी)"
                  : "Me-Kisan OS • Order Confirmed (Cash on Delivery)"}
              </span>
              {lastPaidMethodLabel && confirmedOrder.payment_collected && (
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 dark:bg-[#102016] dark:text-[#8BC34A]">
                  {lastPaidMethodLabel}
                </span>
              )}
            </div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-[#1B5E20] dark:text-[#8BC34A]">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <div>
                  <p className="text-sm font-extrabold">
                    {t.orderConfirmedMsg}: {confirmedOrder.order_code}
                  </p>
                  <p className="text-xs leading-[1.4] font-semibold text-gray-600 dark:text-gray-300">
                    {confirmedOrder.agro_shops?.shop_name} • {confirmedOrder.delivery_mode} • ₹
                    {confirmedOrder.total_amount}
                    {confirmedOrder.payment_method === "wallet"
                      ? ` • ${t.paidViaWalletLabel}`
                      : confirmedOrder.payment_method === "netbanking" && confirmedOrder.payment_collected
                      ? " • PAID (Net Banking) ✓"
                      : confirmedOrder.payment_collected
                      ? ` • PAID Online (${lastPaidMethodLabel || "UPI/Razorpay"}) ✓`
                      : " • Cash on Delivery"}
                  </p>
                  {(() => {
                    const ordFee = Number(confirmedOrder.delivery_fee ?? 0);
                    const ordPlat = Number(confirmedOrder.platform_fee ?? 0);
                    const ordRefDisc = Number(confirmedOrder.referral_discount_amount ?? 0);
                    const ordItems =
                      typeof confirmedOrder.item_total === "number" && confirmedOrder.item_total > 0
                        ? confirmedOrder.item_total
                        : Math.max(0, Number(confirmedOrder.total_amount || 0) + ordRefDisc - ordFee - ordPlat);
                    return (
                      <p className="mt-0.5 text-xs font-medium text-gray-500 dark:text-gray-400">
                        {t.itemsSubtotalLabel}: ₹{ordItems} + {t.deliveryFeeLabel}: ₹{ordFee} + Platform Fee: ₹{ordPlat}
                        {ordRefDisc > 0 ? ` − Referral (${confirmedOrder.referral_code_used || "OFFER"}): ₹${ordRefDisc}` : ""} = ₹{confirmedOrder.total_amount}
                      </p>
                    );
                  })()}
                  {confirmedOrder.delivery_mode === "delivery" && confirmedOrder.delivery_otp && (
                    <p className="mt-1 inline-flex items-center gap-1 rounded-lg bg-[#E8F5E9] px-2 py-0.5 text-xs leading-[1.4] font-extrabold text-[#14532D] dark:bg-[#0B120E] dark:text-[#A5D6A7]">
                      <KeyRound className="h-3 w-3" />
                      {t.deliveryOtpLabel}: {confirmedOrder.delivery_otp} ({t.giveToPartnerHint})
                    </p>
                  )}
                  <div className="mt-2">
                    <Link
                      href="/orders"
                      className="inline-flex items-center gap-1 rounded-xl bg-[#1B5E20] px-3 py-1.5 text-xs leading-[1.4] font-extrabold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                    >
                      <Package className="h-3.5 w-3.5" />
                      {t.trackLiveOrdersBtn}
                    </Link>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmedOrder(null)}
                aria-label="Close order receipt"
                className="rounded-full bg-gray-100 p-1 text-gray-600 dark:bg-[#0B120E] dark:text-gray-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {confirmedEnquiry && (
          <div className="rounded-[22px] border-2 border-[#8BC34A] bg-white p-4 text-xs shadow-card dark:border-[#2E7D32] dark:bg-[#16221B]">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-[#1B5E20] dark:text-[#8BC34A]">
                <MessageSquare className="h-5 w-5 shrink-0" />
                <div>
                  <p className="text-sm font-extrabold">
                    {t.enquirySentMsg} ({confirmedEnquiry.enquiry_code})
                  </p>
                  <p className="text-xs leading-[1.4] font-semibold text-gray-600 dark:text-gray-300">
                    {confirmedEnquiry.target_name} • “{confirmedEnquiry.message}”
                  </p>
                  <div className="mt-2">
                    <Link
                      href="/orders?tab=enquiries"
                      className="inline-flex items-center gap-1 rounded-xl bg-[#1B5E20] px-3 py-1.5 text-xs leading-[1.4] font-extrabold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      {t.viewEnquiriesOrdersBtn}
                    </Link>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmedEnquiry(null)}
                aria-label="Close enquiry receipt"
                className="rounded-full bg-gray-100 p-1 text-gray-600 dark:bg-[#0B120E] dark:text-gray-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Active Supabase Bookings */}
        {myBookings.length > 0 && (
          <div className="rounded-[22px] border border-[#A5D6A7] bg-[#F1F8E9] p-3.5 dark:border-[#26382E] dark:bg-[#16221B]">
            <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
              <CalendarCheck className="h-4 w-4" />
              {t.activeBookings} ({myBookings.length})
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {myBookings.map((bk) => {
                const isProviderOwner =
                  Boolean(supabaseUser?.id) && bk.providers?.user_id === supabaseUser?.id;
                const statusBadgeCls =
                  bk.status === "accepted" || bk.status === "done"
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : bk.status === "cancelled" || bk.status === "rejected"
                    ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                    : "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300";
                return (
                  <div
                    key={bk.id}
                    className="rounded-2xl border border-[#DCE8D8] bg-white p-3 text-xs shadow-sm dark:border-[#26382E] dark:bg-[#0B120E]"
                  >
                    <div className="flex items-start justify-between gap-2 font-bold">
                      <div className="min-w-0">
                        <p className="truncate font-extrabold text-[#142815] dark:text-[#F1F5F2]">
                          {bk.providers?.name || bk.booking_code}
                        </p>
                        <p className="text-xs leading-[1.4] text-gray-500">
                          #{bk.booking_code} • {bk.booking_date}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] uppercase ${statusBadgeCls}`}
                      >
                        {bk.status}
                      </span>
                    </div>

                    <div className="mt-2 flex items-center justify-between rounded-xl bg-[#F5F7F5] px-2.5 py-1.5 text-xs leading-[1.4] font-bold dark:bg-[#16221B]">
                      <span>
                        {bk.acres}{" "}
                        {bk.providers?.rate_unit ? formatRateUnit(bk.providers.rate_unit) : ""}
                      </span>
                      <span className="text-[#1B5E20] dark:text-[#8BC34A]">
                        ₹{bk.estimated_amount}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {bk.providers?.phone && (
                        <a
                          href={`tel:+91${bk.providers.phone}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#DCE8D8] bg-[#F5F7F5] px-2.5 py-1 text-xs leading-[1.4] font-bold text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
                        >
                          <Phone className="h-3 w-3" />
                          {t.callNowBtn}
                        </a>
                      )}
                      <a
                        href={buildBookingWhatsAppUrl(bk)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#25D366] px-2.5 py-1 text-xs leading-[1.4] font-bold text-white"
                      >
                        <MessageCircle className="h-3 w-3" />
                        WhatsApp
                      </a>
                      {bk.status === "pending" && isProviderOwner && (
                        <button
                          onClick={() => handleBookingStatus(bk.id, "accepted")}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs leading-[1.4] font-bold text-white"
                        >
                          {t.acceptBtn}
                        </button>
                      )}
                      {bk.status === "accepted" && isProviderOwner && (
                        <button
                          onClick={() => handleBookingStatus(bk.id, "done")}
                          className="rounded-lg bg-[#1B5E20] px-2.5 py-1 text-xs leading-[1.4] font-bold text-white"
                        >
                          {t.markDeliveredBtn}
                        </button>
                      )}
                      {bk.status === "pending" && (
                        <button
                          onClick={() => handleBookingStatus(bk.id, "cancelled")}
                          className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs leading-[1.4] font-bold text-white"
                        >
                          {t.cancelBtn}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Search & Category Pills */}

        {/* Search + Filter (Premium iOS frosted container) */}
        <div className="flex items-center gap-2.5 rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] px-3.5 py-2.5 shadow-sm dark:border-[#26382E] dark:bg-[#16221B]">
          <Search className="h-4 w-4 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchBookings}
            className="w-full bg-transparent text-[15px] font-normal leading-[1.45] focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="rounded-full bg-white p-1 text-gray-500 shadow-sm hover:text-gray-800 dark:bg-[#0B120E] dark:text-gray-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <label className="flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-2.5 py-1.5 text-xs font-semibold leading-[1.4] shadow-sm dark:bg-[#0B120E]">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => setAvailableOnly(e.target.checked)}
              className="accent-[#1B5E20]"
            />
            {t.availableLabel}
          </label>
        </div>

        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {BOOKING_CATEGORIES.map((cat) => {
            const label = cat.labels[language as keyof typeof cat.labels] || cat.labels.en;
            return (
              <button
                key={cat.id}
                onClick={() => {
                  if (carouselFilter) clearCarouselFilter();
                  setSelectedCat(cat.id);
                }}
                className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-bold ${
                  selectedCat === cat.id
                    ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                    : "bg-[#F5F7F5] text-gray-700 dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-gray-200"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {carouselFilter && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#8BC34A]/60 bg-gradient-to-r from-[#E8F5E9] to-[#F1F8E9] px-4 py-3 text-xs shadow-sm dark:border-[#2E7D32] dark:from-[#13291A] dark:to-[#183121]">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                <Store className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="font-extrabold text-[#14532D] dark:text-[#A5D6A7]">
                  {language === "mr"
                    ? `कॅरोझल फिल्टर: ${carouselFilter.label || carouselFilter.product || carouselFilter.catFilter}`
                    : language === "hi"
                    ? `कैरोसेल फ़िल्टर: ${carouselFilter.label || carouselFilter.product || carouselFilter.catFilter}`
                    : `Carousel Filter: ${carouselFilter.label || carouselFilter.product || carouselFilter.catFilter}`}
                </p>
                <p className="text-[11px] font-semibold text-[#2E7D32] dark:text-emerald-300/90">
                  {language === "mr"
                    ? `फक्त हे प्रॉडक्ट लिस्ट केलेली ${rotatedShops.length} दुकाने दाखवत आहे.`
                    : language === "hi"
                    ? `केवल यह उत्पाद रखने वाली ${rotatedShops.length} दुकानें दिखाई जा रही हैं।`
                    : `Showing only the ${rotatedShops.length} seller shop(s) listing this item.`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={clearCarouselFilter}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#1B5E20] px-3 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#14532D] dark:bg-[#8BC34A] dark:text-[#0B120E]"
            >
              <X className="h-3.5 w-3.5" />
              {language === "mr"
                ? "सर्व दुकाने पहा"
                : language === "hi"
                ? "सभी दुकानें देखें"
                : "View All Shops"}
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-2xl bg-rose-50 p-3 text-xs font-bold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 p-8 text-xs font-bold">
            <Loader2 className="h-5 w-5 animate-spin text-[#1B5E20]" />
            <span>{t.loadingProvidersLabel}</span>
          </div>
        ) : rotatedProviders.length === 0 && rotatedShops.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#A5D6A7] bg-[#F5F7F5] p-6 text-center text-xs font-bold text-gray-500 dark:border-[#26382E] dark:bg-[#16221B]">
            <p>
              {carouselFilter
                ? language === "mr"
                  ? `सध्या "${carouselFilter.label || carouselFilter.product}" उपलब्ध असलेले कोणतेही विक्रेता दुकान आढळले नाही.`
                  : language === "hi"
                  ? `अभी "${carouselFilter.label || carouselFilter.product}" वाली कोई विक्रेता दुकान उपलब्ध नहीं है।`
                  : `No seller shops currently list "${carouselFilter.label || carouselFilter.product}".`
                : t.noDataYet}
            </p>
            {carouselFilter && (
              <button
                type="button"
                onClick={clearCarouselFilter}
                className="mt-3 inline-flex items-center gap-1 rounded-xl bg-[#1B5E20] px-3.5 py-2 text-xs font-extrabold text-white"
              >
                {language === "mr"
                  ? "सर्व दुकाने पहा"
                  : language === "hi"
                  ? "सभी दुकानें देखें"
                  : "View All Shops"}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3.5">
            {/* Search Result Highlight Strip when searching for a product (e.g. pump, seeds, fertilizer, nursery) */}
            {qLower && rotatedShops.length > 0 && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#CBE0C4] bg-[#F1F8E9] px-3.5 py-2.5 text-xs font-semibold leading-[1.4] text-[#14532D] dark:border-[#2E7D32]/50 dark:bg-[#132219] dark:text-[#A5D6A7]">
                <span className="flex items-center gap-1.5 truncate">
                  <Search className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    “{search.trim()}” — {t.matchedShopsBannerPrefix}
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-[#1B5E20] px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                  {rotatedShops.length}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {/* Machinery & Labor Providers */}
            {rotatedProviders.map((prov) => {
              const firstPhoto = Array.isArray(prov.photos) && prov.photos.length > 0 ? prov.photos[0] : null;
              return (
                <div
                  key={prov.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setDetailTarget({ kind: "provider", provider: prov })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setDetailTarget({ kind: "provider", provider: prov });
                    }
                  }}
                  className="group flex cursor-pointer flex-col justify-between overflow-hidden rounded-[22px] border border-[#DCE8D8] bg-gradient-to-br from-white via-[#F9FDF9] to-[#EDF7EE] text-left shadow-card transition hover:border-[#8BC34A] hover:shadow-md active:scale-[0.99] dark:border-[#26382E] dark:from-[#16241C] dark:to-[#101A14]"
                >
                  <div>
                    <div className="relative h-40 w-full overflow-hidden bg-[#E8F5E9] dark:bg-[#0B120E]">
                      {firstPhoto ? (
                        <img
                          src={firstPhoto}
                          alt={prov.name}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-[#E8F5E9] to-[#DCEFD9] text-[#1B5E20]/75 dark:from-[#132419] dark:to-[#0C1710] dark:text-[#8BC34A]/75">
                          <Truck className="h-9 w-9" />
                          <span className="text-xs font-medium leading-[1.4]">
                            {formatTypeLabel(prov.type)}
                          </span>
                        </div>
                      )}
                      {Array.isArray(prov.photos) && prov.photos.length > 1 && (
                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] text-white backdrop-blur-sm">
                          <Camera className="h-3 w-3" />
                          {prov.photos.length}
                        </span>
                      )}
                    </div>

                    <div className="p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                          {formatTypeLabel(prov.type)}
                        </span>
                        {prov.verified && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                            <BadgeCheck className="h-3 w-3" />
                            {t.verifiedBadge}
                          </span>
                        )}
                      </div>

                      <div className="mt-2 flex items-start justify-between gap-2.5">
                        <h3 className="ios-card-title min-w-0 flex-1 line-clamp-2 text-[#142815] dark:text-[#F1F5F2]">
                          {prov.name}
                        </h3>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FFF8E1] px-2.5 py-0.5 text-xs font-bold leading-[1.3] text-[#8D5B00] dark:bg-[#2E2510] dark:text-[#FFD54F]">
                          <Star className="h-3 w-3 fill-current" />
                          {Number(prov.avgRating) > 0
                            ? Number(prov.avgRating).toFixed(1)
                            : t.newShopRating}
                        </span>
                      </div>

                      <p className="mt-1 text-xs font-normal leading-[1.4] text-gray-600 dark:text-gray-300">
                        {prov.owner_name} • {prov.village}
                        {prov.district ? `, ${prov.district}` : ""}
                      </p>

                      {prov.distanceKm !== null && (
                        <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold leading-[1.4] text-[#1B5E20] dark:text-[#8BC34A]">
                          <MapPin className="h-3.5 w-3.5" />
                          {prov.distanceKm} km
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-4 py-2.5 text-white dark:from-[#0F2A1B] dark:to-[#1F5638]">
                    <span className="text-xs font-semibold leading-[1.4] text-[#DCEDC8]">
                      ₹{prov.rate} / {formatRateUnit(prov.rate_unit)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-bold leading-[1.4] text-white">
                      {t.tapCardDetailsHint}
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Registered Krushi Seva Kendra Shops & Plant Nurseries */}
            {rotatedShops.map((shop) => {
              const firstPhoto = Array.isArray(shop.photos) && shop.photos.length > 0 ? shop.photos[0] : null;
              const isNursery = inferShopType(shop) === "nursery";
              return (
                <div
                  key={shop.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setDetailTarget({ kind: "shop", shop })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setDetailTarget({ kind: "shop", shop });
                    }
                  }}
                  className="group flex cursor-pointer flex-col justify-between overflow-hidden rounded-[22px] border border-[#DCE8D8] bg-gradient-to-br from-white via-[#F9FDF9] to-[#EDF7EE] text-left shadow-card transition hover:border-[#8BC34A] hover:shadow-md active:scale-[0.99] dark:border-[#26382E] dark:from-[#16241C] dark:to-[#101A14]"
                >
                  <div>
                    <div className="relative h-40 w-full overflow-hidden bg-[#E8F5E9] dark:bg-[#0B120E]">
                      {firstPhoto ? (
                        <img
                          src={firstPhoto}
                          alt={shop.shop_name}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-[#E8F5E9] to-[#DCEFD9] text-[#1B5E20]/75 dark:from-[#132419] dark:to-[#0C1710] dark:text-[#8BC34A]/75">
                          <Store className="h-9 w-9" />
                          <span className="text-xs font-medium leading-[1.4]">
                            {isNursery ? t.nurseryOption : t.agroShopOption}
                          </span>
                        </div>
                      )}
                      {Array.isArray(shop.photos) && shop.photos.length > 1 && (
                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] text-white backdrop-blur-sm">
                          <Camera className="h-3 w-3" />
                          {shop.photos.length}
                        </span>
                      )}
                    </div>

                    <div className="p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                          <Store className="h-3 w-3" />
                          {isNursery ? t.nurseryOption : t.agroShopOption}
                        </span>
                        {shop.verified && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                            <BadgeCheck className="h-3 w-3" />
                            {t.verifiedBadge}
                          </span>
                        )}
                      </div>

                      <div className="mt-2 flex items-start justify-between gap-2.5">
                        <h3 className="ios-card-title min-w-0 flex-1 line-clamp-2 text-[#142815] dark:text-[#F1F5F2]">
                          {shop.shop_name}
                        </h3>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FFF8E1] px-2.5 py-0.5 text-xs font-bold leading-[1.3] text-[#8D5B00] dark:bg-[#2E2510] dark:text-[#FFD54F]">
                          <Star className="h-3 w-3 fill-current" />
                          {Number(shop.avgRating) > 0
                            ? Number(shop.avgRating).toFixed(1)
                            : t.newShopRating}
                        </span>
                      </div>

                      <p className="mt-1 text-xs font-normal leading-[1.4] text-gray-600 dark:text-gray-300">
                        {shop.owner_name} • {shop.village}
                        {shop.district ? `, ${shop.district}` : ""}
                      </p>

                      {shop.distanceKm !== null && (
                        <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold leading-[1.4] text-[#1B5E20] dark:text-[#8BC34A]">
                          <MapPin className="h-3.5 w-3.5" />
                          {shop.distanceKm} km
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-4 py-2.5 text-white dark:from-[#0F2A1B] dark:to-[#1F5638]">
                    <span className="text-xs font-semibold leading-[1.4] text-[#DCEDC8]">
                      {shop.products?.length || 0} {t.productsCountLabel}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-bold leading-[1.4] text-white">
                      {t.tapCardDetailsHint}
                    </span>
                  </div>
                </div>
              );
            })}
            {/* End cards grid */}
          </div>
          </div>
        )}
      </div>

      {/* UNIFIED MARKET CARD FULL DETAIL VIEW MODAL */}
      {detailTarget && (() => {
        const activeShop =
          detailTarget.kind === "shop"
            ? shops.find((s) => s.id === detailTarget.shop.id) || detailTarget.shop
            : null;
        const activeProvider =
          detailTarget.kind === "provider"
            ? providers.find((p) => p.id === detailTarget.provider.id) || detailTarget.provider
            : null;
        const isShop = Boolean(activeShop);
        const photos = isShop
          ? Array.isArray(activeShop?.photos)
            ? activeShop.photos
            : []
          : Array.isArray(activeProvider?.photos)
          ? activeProvider.photos
          : [];
        const businessName = isShop ? activeShop!.shop_name : activeProvider!.name;
        const ownerName = isShop ? activeShop!.owner_name : activeProvider!.owner_name;
        const rawPhone = isShop ? activeShop!.phone : activeProvider!.phone;
        const cleanPhone = String(rawPhone || "").replace(/\D/g, "").slice(-10);
        const cleanWa = String((isShop ? activeShop!.whatsapp : "") || rawPhone || "")
          .replace(/\D/g, "")
          .slice(-10);
        const avgRating = isShop ? activeShop!.avgRating : activeProvider!.avgRating;
        const reviewCount = isShop ? activeShop!.reviewCount : activeProvider!.reviewCount;
        const distanceKm = isShop ? activeShop!.distanceKm : activeProvider!.distanceKm;
        const lat = isShop ? activeShop!.lat : activeProvider!.lat;
        const lng = isShop ? activeShop!.lng : activeProvider!.lng;
        const badgeLabel = isShop
          ? inferShopType(activeShop!) === "nursery"
            ? t.nurseryOption
            : t.agroShopOption
          : formatTypeLabel(activeProvider!.type);
        const isVerified = isShop ? activeShop!.verified : activeProvider!.verified;

        const rawAddressParts = isShop
          ? [activeShop!.address, activeShop!.village, activeShop!.taluka, activeShop!.district]
          : [activeProvider!.village, activeProvider!.district];
        const dedupedParts: string[] = [];
        const seenParts = new Set<string>();
        for (const part of rawAddressParts) {
          const clean = String(part || "").trim();
          if (!clean) continue;
          const lower = clean.toLowerCase();
          if (seenParts.has(lower)) continue;
          seenParts.add(lower);
          dedupedParts.push(clean);
        }
        const fullAddress = dedupedParts.join(", ");

        return (
          <div
            onClick={() => setDetailTarget(null)}
            className="fixed inset-0 z-[45] flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-white text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]"
            >
              {/* 1. Shop / Business Photo */}
              <div className="relative w-full bg-[#E8F5E9] dark:bg-[#0B120E]">
                {photos.length === 1 ? (
                  <img
                    src={photos[0]}
                    alt={businessName}
                    className="h-56 w-full object-cover sm:h-64"
                  />
                ) : photos.length > 1 ? (
                  <div className="no-scrollbar flex gap-2 overflow-x-auto p-3">
                    {photos.map((url, idx) => (
                      <img
                        key={idx}
                        src={url}
                        alt={`${businessName} ${idx + 1}`}
                        className="h-52 w-[82%] shrink-0 rounded-2xl object-cover sm:h-56"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="flex h-44 w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#E8F5E9] to-[#D4ECD1] text-[#1B5E20]/80 dark:from-[#132419] dark:to-[#0C1710] dark:text-[#8BC34A]/80">
                    {isShop ? <Store className="h-12 w-12" /> : <Truck className="h-12 w-12" />}
                    <span className="text-xs font-medium leading-[1.4]">{badgeLabel}</span>
                  </div>
                )}

                <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-medium leading-[1.2] text-[#1B5E20] shadow-sm dark:bg-[#16221B]/95 dark:text-[#8BC34A]">
                    {badgeLabel}
                  </span>
                  {isVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#1B5E20]/95 px-2.5 py-1 text-[11px] font-medium leading-[1.2] text-white shadow-sm dark:bg-[#8BC34A] dark:text-[#0B120E]">
                      <BadgeCheck className="h-3 w-3" />
                      {t.verifiedBadge}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setDetailTarget(null)}
                  aria-label="Close"
                  className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#142815] shadow-md transition hover:bg-white dark:bg-[#16221B]/95 dark:text-[#F1F5F2]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-4 p-5">
                {/* 2. Shop / Business Name + Rating right in front */}
                <div className="flex items-start justify-between gap-3">
                  <h2 className="ios-section-heading min-w-0 flex-1 text-[#142815] dark:text-[#F1F5F2]">
                    {businessName}
                  </h2>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FFF8E1] px-3 py-1 text-xs font-bold leading-[1.3] text-[#8D5B00] dark:bg-[#2E2510] dark:text-[#FFD54F]">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    {Number(avgRating) > 0 ? Number(avgRating).toFixed(1) : t.newShopRating}
                    {reviewCount && reviewCount > 0 ? ` (${reviewCount})` : ""}
                  </span>
                </div>

                {/* 3. Owner Name & Phone Number */}
                <div className="rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3.5 dark:border-[#26382E] dark:bg-[#0B120E]">
                  <p className="ios-body text-[#142815] dark:text-[#F1F5F2]">
                    <span className="text-xs font-medium leading-[1.4] text-gray-500 dark:text-gray-400">
                      {t.ownerLabel}:{" "}
                    </span>
                    <span className="font-semibold">{ownerName}</span>
                  </p>
                  {rawPhone && (
                    <a
                      href={`tel:+91${cleanPhone}`}
                      className="mt-1 inline-flex items-center gap-1.5 text-[15px] font-semibold leading-[1.4] text-[#1B5E20] hover:underline dark:text-[#8BC34A]"
                    >
                      <Phone className="h-4 w-4 shrink-0" />
                      <span>{rawPhone}</span>
                    </a>
                  )}
                </div>

                {/* 4. Full Address */}
                <div className="rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3.5 dark:border-[#26382E] dark:bg-[#0B120E]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold leading-[1.4] text-[#1B5E20] dark:text-[#8BC34A]">
                      <MapPin className="h-4 w-4 shrink-0" />
                      {t.addressLabel}
                      {distanceKm !== null ? ` • ${distanceKm} km` : ""}
                    </span>
                    {lat && lng ? (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-xs font-semibold leading-[1.35] text-[#1B5E20] dark:bg-[#16221B] dark:text-[#8BC34A]"
                      >
                        <Navigation className="h-3 w-3" />
                        Map
                      </a>
                    ) : null}
                  </div>
                  <p className="ios-body mt-1 text-[#142815] dark:text-[#F1F5F2]">
                    {fullAddress}
                  </p>
                </div>

                {/* 5. Product List (or Service Details) + Enquiry side-by-side */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (isShop && activeShop) {
                        openProductListModal(activeShop);
                      } else if (activeProvider) {
                        setServiceDetailProvider(activeProvider);
                      }
                    }}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] border border-[#1B5E20] bg-[#E8F5E9] px-3 py-2.5 text-[15px] font-semibold leading-[1.2] text-[#1B5E20] transition hover:bg-[#DCEFD9] dark:border-[#8BC34A] dark:bg-[#132419] dark:text-[#8BC34A]"
                  >
                    <Package className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {isShop
                        ? `${t.productListBtn}${
                            activeShop?.products?.length ? ` (${activeShop.products.length})` : ""
                          }`
                        : t.serviceDetailsBtn}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (isShop && activeShop) {
                        openEnquiryModal({
                          type: "shop",
                          id: activeShop.id,
                          name: activeShop.shop_name,
                          phone: activeShop.phone,
                          whatsapp: activeShop.whatsapp,
                          village: activeShop.village,
                        });
                      } else if (activeProvider) {
                        openEnquiryModal({
                          type: "provider",
                          id: activeProvider.id,
                          name: activeProvider.name,
                          phone: activeProvider.phone,
                          village: activeProvider.village,
                        });
                      }
                    }}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] border border-[#DCE8D8] bg-white px-3 py-2.5 text-[15px] font-semibold leading-[1.2] text-[#142815] transition hover:bg-[#F5F7F5] dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#F1F5F2]"
                  >
                    <MessageSquare className="h-4 w-4 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
                    <span className="truncate">{t.sendEnquiryBtn}</span>
                  </button>
                </div>

                {/* 6. Call, WhatsApp & Order Online */}
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-2 gap-2.5">
                    {cleanPhone ? (
                      <a
                        href={`tel:+91${cleanPhone}`}
                        className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-[15px] font-semibold leading-[1.2] text-[#142815] transition hover:bg-[#E8F5E9] dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#F1F5F2]"
                      >
                        <Phone className="h-4 w-4 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
                        <span className="truncate">{t.callNowBtn}</span>
                      </a>
                    ) : (
                      <span className="inline-flex min-h-[48px] items-center justify-center rounded-[12px] border border-[#DCE8D8] bg-[#F5F7F5] px-3 text-xs font-medium text-gray-400 dark:border-[#26382E] dark:bg-[#0B120E]">
                        {t.callNowBtn}
                      </span>
                    )}

                    {cleanWa ? (
                      <a
                        href={`https://wa.me/91${cleanWa}?text=${encodeURIComponent(
                          language === "mr"
                            ? isShop
                              ? `नमस्कार ${ownerName}, MeKisan OS वरून "${businessName}" मधून उत्पादने व माहिती हवी आहे.`
                              : `नमस्कार ${ownerName}, MeKisan OS वरून "${businessName}" (₹${activeProvider!.rate}/${formatRateUnit(
                                  activeProvider!.rate_unit
                                )}) बद्दल माहिती हवी आहे.`
                            : language === "hi"
                            ? isShop
                              ? `नमस्ते ${ownerName}, MeKisan OS से "${businessName}" के उत्पादों और जानकारी के लिए संपर्क कर रहा हूँ।`
                              : `नमस्ते ${ownerName}, MeKisan OS से "${businessName}" (₹${activeProvider!.rate}/${formatRateUnit(
                                  activeProvider!.rate_unit
                                )}) के बारे में जानकारी चाहिए।`
                            : isShop
                            ? `Hello ${ownerName}, I found "${businessName}" on MeKisan OS and would like product details.`
                            : `Hello ${ownerName}, I found "${businessName}" (₹${activeProvider!.rate}/${formatRateUnit(
                                activeProvider!.rate_unit
                              )}) on MeKisan OS and would like booking details.`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] bg-[#25D366] px-3 py-2.5 text-[15px] font-semibold leading-[1.2] text-white shadow-sm transition hover:opacity-95"
                      >
                        <MessageCircle className="h-4 w-4 shrink-0" />
                        <span className="truncate">WhatsApp</span>
                      </a>
                    ) : (
                      <span className="inline-flex min-h-[48px] items-center justify-center rounded-[12px] bg-gray-100 px-3 text-xs font-medium text-gray-400 dark:bg-[#0B120E]">
                        WhatsApp
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (isShop && activeShop) {
                        openShopCheckoutModal(activeShop);
                      } else if (activeProvider) {
                        openBookingModal(activeProvider);
                      }
                    }}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-4 py-3 text-[15px] sm:text-base font-semibold leading-[1.2] text-white shadow-card transition active:scale-[0.99]"
                  >
                    {isShop ? (
                      <>
                        <ShoppingBag className="h-4 w-4 shrink-0" />
                        <span>{t.orderOnlineBtn}</span>
                      </>
                    ) : (
                      <>
                        <CalendarCheck className="h-4 w-4 shrink-0" />
                        <span>
                          {t.bookNow} • ₹{activeProvider!.rate} /{" "}
                          {formatRateUnit(activeProvider!.rate_unit)}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* PROVIDER SERVICE & RATE DETAILS MODAL */}
      {serviceDetailProvider && (
        <div
          onClick={() => setServiceDetailProvider(null)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                  <Truck className="h-3 w-3" />
                  {formatTypeLabel(serviceDetailProvider.type)}
                </span>
                <h3 className="ios-card-title mt-1.5 text-[#142815] dark:text-[#F1F5F2]">
                  {serviceDetailProvider.name}
                </h3>
                <p className="text-xs leading-[1.4] text-gray-500">
                  {serviceDetailProvider.owner_name} • {serviceDetailProvider.village}
                  {serviceDetailProvider.district ? `, ${serviceDetailProvider.district}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setServiceDetailProvider(null)}
                className="rounded-full bg-gray-100 p-2 text-gray-600 dark:bg-[#0B120E] dark:text-gray-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              <div className="flex items-center justify-between rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3.5 dark:border-[#26382E] dark:bg-[#0B120E]">
                <span className="text-xs font-medium leading-[1.4] text-gray-600 dark:text-gray-300">
                  {t.rateLabel}
                </span>
                <span className="text-base font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                  ₹{serviceDetailProvider.rate} / {formatRateUnit(serviceDetailProvider.rate_unit)}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3.5 dark:border-[#26382E] dark:bg-[#0B120E]">
                <span className="text-xs font-medium leading-[1.4] text-gray-600 dark:text-gray-300">
                  {t.ownerLabel}
                </span>
                <span className="text-sm font-semibold text-[#142815] dark:text-[#F1F5F2]">
                  {serviceDetailProvider.owner_name}
                </span>
              </div>

              {serviceDetailProvider.distanceKm !== null && (
                <div className="flex items-center justify-between rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3.5 dark:border-[#26382E] dark:bg-[#0B120E]">
                  <span className="text-xs font-medium leading-[1.4] text-gray-600 dark:text-gray-300">
                    {t.addressLabel}
                  </span>
                  <span className="text-sm font-semibold text-[#1B5E20] dark:text-[#8BC34A]">
                    {serviceDetailProvider.village} ({serviceDetailProvider.distanceKm} km)
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                const target = serviceDetailProvider;
                setServiceDetailProvider(null);
                openBookingModal(target);
              }}
              className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-4 py-3 text-[15px] sm:text-base font-semibold leading-[1.2] text-white shadow-card"
            >
              <CalendarCheck className="h-4 w-4" />
              <span>{t.bookNow}</span>
            </button>
          </div>
        </div>
      )}

      {/* BOOKING CHECKOUT MODAL */}
      {modalProvider && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center">
          <form
            onSubmit={handleConfirmBooking}
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-block rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] uppercase text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                  {formatTypeLabel(modalProvider.type)}
                </span>
                <h3 className="mt-1 text-base font-extrabold">{modalProvider.name}</h3>
                <p className="text-xs text-gray-600 dark:text-gray-300">
                  {modalProvider.owner_name} • {modalProvider.village}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalProvider(null)}
                className="rounded-full bg-gray-100 p-2 text-gray-700 dark:bg-[#0B120E] dark:text-gray-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {/* Quantity / Acres / Hours Stepper (Checkout style) */}
              <div className="flex items-center justify-between rounded-2xl border border-[#DCE8D8] bg-[#F7FBF7] p-3 text-xs dark:border-[#26382E] dark:bg-[#0B120E]">
                <div>
                  <p className="font-extrabold">
                    {modalProvider.rate_unit === "per_person"
                      ? t.numberOfPersonsLabel
                      : t.acresHoursDaysLabel}
                  </p>
                  <p className="text-xs leading-[1.4] font-semibold text-[#1B5E20] dark:text-[#8BC34A]">
                    ₹{modalProvider.rate} / {formatRateUnit(modalProvider.rate_unit)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAcres((a) => Math.max(1, Number((a - 1).toFixed(1))))}
                    aria-label="Decrease quantity"
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#DCE8D8] bg-white font-extrabold text-[#142815] shadow-sm dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    required
                    value={acres}
                    onChange={(e) => setAcres(Math.max(0.5, Number(e.target.value) || 1))}
                    className="w-14 rounded-xl border border-[#DCE8D8] bg-white py-1.5 text-center text-xs font-extrabold text-[#142815] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2]"
                  />
                  <button
                    type="button"
                    onClick={() => setAcres((a) => Number((a + 1).toFixed(1)))}
                    aria-label="Increase quantity"
                    className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#226E2F] to-[#114C22] font-extrabold text-white shadow-sm"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs leading-[1.4] font-bold text-gray-600 dark:text-gray-300">
                    {t.dateLabel}
                  </label>
                  <input
                    type="date"
                    min={new Date().toISOString().slice(0, 10)}
                    required
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold text-[#142815] dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#F1F5F2]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs leading-[1.4] font-bold text-gray-600 dark:text-gray-300">
                    {t.mobileLabel}
                  </label>
                  <input
                    type="tel"
                    maxLength={10}
                    required
                    value={bookPhone}
                    onChange={(e) => setBookPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    placeholder="98XXXXXXXX"
                    className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold text-[#142815] dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#F1F5F2]"
                  />
                </div>
              </div>

              <input
                type="text"
                required
                value={bookName}
                onChange={(e) => setBookName(e.target.value)}
                placeholder={t.farmerLabel}
                className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold text-[#142815] dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#F1F5F2]"
              />

              <input
                type="text"
                required
                value={bookVillage}
                onChange={(e) => setBookVillage(e.target.value)}
                placeholder={t.farmAddress}
                className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold text-[#142815] dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#F1F5F2]"
              />

              {bookingError && <p className="text-xs font-bold text-rose-600">{bookingError}</p>}

              {/* Invoice Summary Card */}
              <div className="space-y-1.5 rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-3 text-xs dark:border-[#26382E] dark:bg-[#0B120E]">
                <div className="flex items-center justify-between text-gray-600 dark:text-gray-300">
                  <span>
                    {t.rateLabel} ({acres} × ₹{modalProvider.rate})
                  </span>
                  <span className="font-bold">
                    ₹{(modalProvider.rate * acres).toFixed(0)}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-[#DCE8D8] pt-1.5 text-sm font-extrabold text-[#1B5E20] dark:border-[#26382E] dark:text-[#8BC34A]">
                  <span>{t.totalPayable}</span>
                  <span>₹{(modalProvider.rate * acres).toFixed(0)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={bookingBusy}
                className="flex w-full items-center justify-center gap-2 rounded-[12px] bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] py-3.5 text-[15px] sm:text-base font-semibold text-white shadow-card transition hover:brightness-105 disabled:opacity-60 min-h-[48px] leading-[1.2]"
              >
                {bookingBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                {bookingBusy ? t.savingLabel : t.confirmBooking}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* UNIFIED LIST MACHINE / LABOR / KRUSHI SEVA KENDRA MODAL */}
      {listModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center">
          <form
            onSubmit={handleSubmitListing}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 text-[#142815] dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="ios-card-title">
                  {pType === "nursery"
                    ? t.nurseryRegisterTitle
                    : pType === "agro"
                    ? t.registerShopTitle
                    : t.listMachineBtn}
                </h3>
                <p className="text-xs leading-[1.4] text-gray-500">{t.savedSupabaseNote}</p>
              </div>
              <button
                type="button"
                onClick={() => setListModalOpen(false)}
                className="rounded-full bg-gray-100 p-2 dark:bg-[#0B120E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2.5">
              <select
                value={pType}
                onChange={(e) => {
                  const val = e.target.value as
                    | "tractor"
                    | "drone"
                    | "harvester"
                    | "labor_team"
                    | "agro"
                    | "nursery";
                  setPType(val);
                  setPServices([]);
                  if (val === "nursery") {
                    setShopItems((prev) =>
                      prev.map((r) => ({
                        ...r,
                        categoryTag: "nursery",
                        pack_size: r.pack_size === "500 g" ? "1 Tray (104 Plants)" : r.pack_size,
                      }))
                    );
                  }
                }}
                className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-bold dark:border-[#26382E] dark:bg-[#0B120E]"
              >
                <option value="tractor">{t.tractorOption}</option>
                <option value="drone">{t.droneOption}</option>
                <option value="harvester">{t.harvesterOption}</option>
                <option value="labor_team">{t.laborOption}</option>
                <option value="agro">{t.agroShopOption}</option>
                <option value="nursery">{t.nurseryOption}</option>
              </select>

              <input
                type="text"
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder={
                  pType === "nursery"
                    ? t.nurseryNamePlaceholder
                    : pType === "agro"
                    ? t.shopNameLabel
                    : pType === "tractor"
                    ? t.tractorModelPlaceholder
                    : pType === "drone"
                    ? t.droneModelPlaceholder
                    : pType === "harvester"
                    ? t.harvesterModelPlaceholder
                    : t.crewNamePlaceholder
                }
                className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
              />

              {pType !== "agro" && pType !== "nursery" ? (
                <>
                  <input
                    type="text"
                    value={pSpecs}
                    onChange={(e) => setPSpecs(e.target.value)}
                    placeholder={
                      pType === "tractor"
                        ? t.hpSpecsPlaceholder
                        : pType === "drone"
                        ? t.tankSpecsPlaceholder
                        : pType === "harvester"
                        ? t.harvesterSpecsPlaceholder
                        : t.crewSpecsPlaceholder
                    }
                    className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                  />

                  <div className="rounded-xl border border-[#DCE8D8] bg-[#F1F8E9] p-2.5 dark:border-[#26382E] dark:bg-[#0B120E]">
                    <p className="text-xs leading-[1.4] font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                      {pType === "tractor"
                        ? t.selectImplementsLabel
                        : pType === "drone"
                        ? t.droneCapabilitiesLabel
                        : pType === "harvester"
                        ? t.harvesterFeaturesLabel
                        : t.laborWorkLabel}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {getTagOptions().map((tag) => {
                        const active = pServices.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() =>
                              setPServices((prev) =>
                                prev.includes(tag)
                                  ? prev.filter((x) => x !== tag)
                                  : [...prev, tag]
                              )
                            }
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium leading-[1.2] ${
                              active
                                ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                                : "border border-gray-200 bg-white text-gray-700 dark:border-[#26382E] dark:bg-[#16221B] dark:text-gray-300"
                            }`}
                          >
                            {active ? "✓ " : "+ "}
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <input
                    type="text"
                    required
                    value={shopAddress}
                    onChange={(e) => setShopAddress(e.target.value)}
                    placeholder={pType === "nursery" ? t.nurseryAddressPlaceholder : t.shopAddressLabel}
                    className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-[15px] font-normal leading-[1.45] dark:border-[#26382E] dark:bg-[#0B120E]"
                  />
                  <input
                    type="text"
                    required={pType === "agro"}
                    value={shopLicense}
                    onChange={(e) => setShopLicense(e.target.value)}
                    placeholder={
                      pType === "nursery"
                        ? t.nurseryLicenseOptionalPlaceholder
                        : t.licenseNoLabel
                    }
                    className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-[15px] font-normal leading-[1.45] dark:border-[#26382E] dark:bg-[#0B120E]"
                  />
                  <input
                    type="text"
                    value={shopGstNumber}
                    onChange={(e) => setShopGstNumber(e.target.value.toUpperCase())}
                    placeholder="GSTIN Number (15-char, Optional if Krushi License entered)"
                    maxLength={15}
                    className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold uppercase dark:border-[#26382E] dark:bg-[#0B120E]"
                  />
                  <input
                    type="text"
                    value={shopReferralCode}
                    onChange={(e) =>
                      setShopReferralCode(e.target.value.toUpperCase().replace(/\s+/g, ""))
                    }
                    placeholder="Seller Referral Code (Optional • 10% Extra Bonus on 1st Order)"
                    className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 font-mono text-xs font-bold uppercase dark:border-[#26382E] dark:bg-[#0B120E]"
                  />
                  <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#DCE8D8] bg-[#F8FCF6] px-3 py-2 text-xs font-bold dark:border-[#26382E] dark:bg-[#0B120E]">
                    <span>Allow Shop Self-Delivery (Own Staff • ₹0 MK Rider Payout)</span>
                    <input
                      type="checkbox"
                      checked={shopAllowSelfDelivery}
                      onChange={(e) => setShopAllowSelfDelivery(e.target.checked)}
                      className="h-4 w-4 accent-[#1B5E20]"
                    />
                  </label>
                </>
              )}

              <input
                type="text"
                required
                value={pOwner}
                onChange={(e) => setPOwner(e.target.value)}
                placeholder={t.ownerNameLabel}
                className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
              />
              <input
                type="tel"
                required
                value={pPhone}
                onChange={(e) => setPPhone(e.target.value)}
                placeholder={`${t.mobileLabel} (10)`}
                className="w-full rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
              />

              <div className={`grid gap-2 ${pType === "agro" || pType === "nursery" ? "grid-cols-3" : "grid-cols-2"}`}>
                <input
                  type="text"
                  required
                  value={pVillage}
                  onChange={(e) => setPVillage(e.target.value)}
                  placeholder={t.cityVillageLabel}
                  className="rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
                {(pType === "agro" || pType === "nursery") && (
                  <input
                    type="text"
                    value={shopTaluka}
                    onChange={(e) => setShopTaluka(e.target.value)}
                    placeholder={t.talukaLabel}
                    className="rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                  />
                )}
                <input
                  type="text"
                  required
                  value={pDistrict}
                  onChange={(e) => setPDistrict(e.target.value)}
                  placeholder={t.districtOnlyLabel}
                  className="rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
              </div>

              {pType === "agro" || pType === "nursery" ? (
                <div className="rounded-2xl border border-[#A5D6A7] bg-[#F1F8E9] p-3 dark:border-[#26382E] dark:bg-[#0B120E]">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold leading-[1.4] text-[#1B5E20] dark:text-[#8BC34A]">
                      {pType === "nursery"
                        ? t.nurseryItemsHeading
                        : t.agroItemsHeading}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setShopItems((prev) => [
                          ...prev,
                          {
                            ...emptyShopItemRow(),
                            categoryTag: pType === "nursery" ? "nursery" : "fertilizer",
                            pack_size: pType === "nursery" ? "1 Tray (104 Plants)" : "1 Pack",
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
                    {shopItems.map((row, idx) => (
                      <div
                        key={idx}
                        className="space-y-1.5 rounded-xl border border-[#DCE8D8] bg-white p-2.5 dark:border-[#26382E] dark:bg-[#16221B]"
                      >
                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-1.5 text-xs leading-[1.4] font-bold">
                            <input
                              type="checkbox"
                              checked={row.isCustom}
                              onChange={(e) =>
                                setShopItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, isCustom: e.target.checked, product_id: "" }
                                      : r
                                  )
                                )
                              }
                            />
                            {t.customItemLabel}
                          </label>
                          {shopItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setShopItems((prev) => prev.filter((_, i) => i !== idx))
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
                              setShopItems((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, product_id: e.target.value } : r
                                )
                              )
                            }
                            className="w-full rounded-lg border border-gray-200 bg-[#F5F7F5] px-2.5 py-1.5 text-xs leading-[1.4] font-bold dark:border-[#26382E] dark:bg-[#0B120E]"
                          >
                            <option value="">{t.selectCatalogOpt}</option>
                            {catalog
                              .filter((p) =>
                                pType === "nursery" ? inferProductCategory(p) === "nursery" : true
                              )
                              .map((p) => (
                                <option key={p.id} value={p.id}>
                                  {PRODUCT_CATEGORY_META[inferProductCategory(p)]?.emoji || "📦"} {p.name} ({p.technical_name} • {p.pack_size})
                                </option>
                              ))}
                          </select>
                        ) : (
                          <div className="space-y-1.5">
                            <select
                              value={row.categoryTag}
                              onChange={(e) =>
                                setShopItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          categoryTag: e.target.value as RegItemRow["categoryTag"],
                                        }
                                      : r
                                  )
                                )
                              }
                              className="w-full rounded-lg border border-gray-200 bg-[#F5F7F5] px-2.5 py-1.5 text-xs leading-[1.4] font-bold dark:border-[#26382E] dark:bg-[#0B120E]"
                            >
                              <option value="fertilizer">{t.itemCategoryFertilizerOnly}</option>
                              <option value="seed">{t.itemCategorySeed}</option>
                              <option value="pump">{t.itemCategoryPump}</option>
                              <option value="tool">{t.itemCategoryTools}</option>
                              <option value="nursery">{t.itemCategoryNursery}</option>
                              <option value="medicine">{t.itemCategoryMedicine}</option>
                              <option value="organic">{t.itemCategoryOrganic}</option>
                              <option value="vet">{t.itemCategoryVet}</option>
                            </select>
                            <input
                              type="text"
                              value={row.name}
                              onChange={(e) =>
                                setShopItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, name: e.target.value } : r
                                  )
                                )
                              }
                              placeholder={t.itemNameLabel}
                              className="w-full rounded-lg border border-gray-200 bg-[#F5F7F5] px-2.5 py-1.5 text-xs leading-[1.4] font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                            />
                            <div className="grid grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                value={row.technical_name}
                                onChange={(e) =>
                                  setShopItems((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? { ...r, technical_name: e.target.value }
                                        : r
                                    )
                                  )
                                }
                                placeholder={t.technicalOrBrandLabel}
                                className="rounded-lg border border-gray-200 bg-[#F5F7F5] px-2.5 py-1.5 text-xs leading-[1.4] font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                              />
                              <input
                                type="text"
                                value={row.pack_size}
                                onChange={(e) =>
                                  setShopItems((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, pack_size: e.target.value } : r
                                    )
                                  )
                                }
                                placeholder={t.packSizeLabel}
                                className="rounded-lg border border-gray-200 bg-[#F5F7F5] px-2.5 py-1.5 text-xs leading-[1.4] font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                              />
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="number"
                            min="1"
                            value={row.price}
                            onChange={(e) =>
                              setShopItems((prev) =>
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
                                setShopItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, in_stock: e.target.checked } : r
                                  )
                                )
                              }
                            />
                            {t.inStockLabel}
                          </label>
                        </div>

                        {/* Per-medicine / Per-product Photo Upload */}
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-[#CBE0C4] bg-[#F8FCF6] px-2.5 py-1.5 dark:border-[#26382E] dark:bg-[#0B120E]">
                          <div className="flex items-center gap-2">
                            {row.photo ? (
                              <div className="relative">
                                <img
                                  src={row.photo}
                                  alt={row.name || "Product"}
                                  className="h-9 w-11 rounded-md object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    void deleteOldStorageImage(row.photo, undefined, accessToken);
                                    setShopItems((prev) =>
                                      prev.map((r, i) => (i === idx ? { ...r, photo: "" } : r))
                                    );
                                  }}
                                  className="absolute -right-1 -top-1 rounded-full bg-rose-600 p-0.5 text-white"
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="flex items-center gap-1 text-xs leading-[1.4] font-bold text-[#1B5E20] dark:text-[#8BC34A]">
                                <Camera className="h-3.5 w-3.5" />
                                {t.uploadItemPhotoBtn}
                              </span>
                            )}
                          </div>
                          <label className="cursor-pointer rounded-full bg-[#E8F5E9] px-2.5 py-1 text-xs font-semibold leading-[1.35] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                            {itemImgUpload.state.busy ? "..." : t.addPhotoBtn}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={itemImgUpload.state.busy}
                              onChange={async (e) => {
                                const f = e.target.files?.[0];
                                e.target.value = "";
                                if (!f) return;
                                await itemImgUpload.runUpload({
                                  file: f,
                                  folderPath: `shop-products/${supabaseUser?.id || "draft"}`,
                                  category: "product",
                                  oldImageUrl: row.photo || null,
                                  onSuccess: (res) => {
                                    setShopItems((prev) =>
                                      prev.map((r, i) => (i === idx ? { ...r, photo: res.publicUrl } : r))
                                    );
                                  },
                                });
                              }}
                            />
                          </label>
                        </div>
                        {idx === shopItems.length - 1 && (
                          <ImageUploadStatus
                            busy={itemImgUpload.state.busy}
                            progressText={itemImgUpload.state.progressText}
                            progressPct={itemImgUpload.state.progressPct}
                            errorText={itemImgUpload.state.errorText}
                            onRetry={() => void itemImgUpload.retryLast()}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min="1"
                    required
                    value={pRate}
                    onChange={(e) => setPRate(e.target.value)}
                    placeholder={t.priceInrLabel}
                    className="rounded-xl border border-gray-200 bg-[#F5F7F5] px-3 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                  />
                  <select
                    value={pUnit}
                    onChange={(e) =>
                      setPUnit(
                        e.target.value as "per_acre" | "per_day" | "per_hour" | "per_person"
                      )
                    }
                    className="rounded-xl border border-gray-200 bg-[#F5F7F5] px-2 py-2 text-xs font-bold dark:border-[#26382E] dark:bg-[#0B120E]"
                  >
                    <option value="per_acre">{t.perAcreLabel}</option>
                    <option value="per_day">{t.perDayLabel}</option>
                    <option value="per_hour">{t.perHourLabel}</option>
                    <option value="per_person">{t.perPersonLabel}</option>
                  </select>
                  <label className="flex items-center gap-1.5 rounded-xl border border-gray-200 bg-[#F5F7F5] px-2.5 py-2 text-xs leading-[1.4] font-bold dark:border-[#26382E] dark:bg-[#0B120E]">
                    <input
                      type="checkbox"
                      checked={pAvailable}
                      onChange={(e) => setPAvailable(e.target.checked)}
                    />
                    {t.availableLabel}
                  </label>
                </div>
              )}

              {/* Seller KYC Document Verification Uploads */}
              {(pType === "agro" || pType === "nursery") && (
                <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50/70 p-3 dark:border-amber-800 dark:bg-amber-950/30">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-amber-950 dark:text-amber-200">
                      📄 Seller KYC Documents (Required Before App Access)
                    </span>
                    {kycDocBusy && (
                      <span className="text-[11px] font-bold text-amber-700">Compressing...</span>
                    )}
                  </div>
                  <p className="text-[11px] font-semibold text-amber-900 dark:text-amber-300">
                    All Seller options stay locked until Admin verifies & approves your uploaded documents.
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    {[
                      {
                        key: "aadhaar_doc_url",
                        label: "Owner Aadhaar / ID *",
                        val: kycAadhaarDoc,
                        set: setKycAadhaarDoc,
                      },
                      {
                        key: "license_doc_url",
                        label: "Krushi / Shop License *",
                        val: kycLicenseDoc,
                        set: setKycLicenseDoc,
                      },
                      {
                        key: "gst_doc_url",
                        label: "GST / PAN Doc (Opt)",
                        val: kycGstDoc,
                        set: setKycGstDoc,
                      },
                      {
                        key: "shop_front_photo_url",
                        label: "Shop Front Photo (Opt)",
                        val: kycShopFrontDoc,
                        set: setKycShopFrontDoc,
                      },
                    ].map((docSlot) => {
                      const slotErr = kycDocErrors[docSlot.key];
                      return (
                        <label
                          key={docSlot.label}
                          className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed p-2 text-center font-bold dark:bg-[#0B120E] ${
                            slotErr
                              ? "border-rose-500 bg-rose-50 text-rose-900 dark:border-rose-700 dark:text-rose-200"
                              : "border-amber-400 bg-white text-amber-950 dark:border-amber-700 dark:text-amber-200"
                          }`}
                        >
                          <span className="truncate w-full">{docSlot.label}</span>
                          {docSlot.val ? (
                            <img
                              src={docSlot.val}
                              alt={docSlot.label}
                              className="h-12 w-full rounded-lg object-cover border border-emerald-300"
                            />
                          ) : (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                              + Upload Photo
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
                                folderPath: `shop-kyc/${supabaseUser?.id || "applicant"}`,
                                category: "kyc_doc",
                                oldImageUrl: docSlot.val || null,
                                onSuccess: (res) => {
                                  docSlot.set(res.publicUrl);
                                  setKycDocErrors((prev) => {
                                    const next = { ...prev };
                                    delete next[docSlot.key];
                                    return next;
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

                  {/* Mandatory Legal Safety & Proof Warning Consent */}
                  <div className="rounded-xl border border-rose-200 bg-white p-2.5 text-[11px] space-y-1.5 dark:border-rose-900/50 dark:bg-[#101D15]">
                    <p className="font-extrabold text-rose-900 dark:text-rose-200">
                      🛡️ दस्तऐवज सुरक्षा व कायदेशीर सूचना (Document Privacy & Proof Warning):
                    </p>
                    <p className="font-semibold text-gray-700 dark:text-gray-300 leading-snug">
                      तुमचे दस्तऐवज केवळ View-Only आहेत आणि फक्त ओळख/KYC पडताळणीसाठीच वापरले जातील — त्यांचा कुठेही गैरवापर होणार नाही. परंतु कोणताही फ्रॉड, नियमभंग किंवा हिंसाचार (violence / unlawful activity) झाल्यास हे दस्तऐवज कायदेशीर पुरावा म्हणून वापरले जातील.
                    </p>
                    <label className="flex cursor-pointer items-start gap-2 font-black text-[#142815] dark:text-[#F1F5F2] pt-0.5">
                      <input
                        type="checkbox"
                        checked={kycDocConsent}
                        onChange={(e) => setKycDocConsent(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-[#1B5E20]"
                      />
                      <span>
                        मी सहमत आहे: माझे सर्व दस्तऐवज खरे आहेत आणि वरील KYC व कायदेशीर अटी मला मान्य आहेत.
                      </span>
                    </label>
                  </div>
                </div>
              )}

              {/* Upload Photos (Tractor / Machinery / Labor / Shop — up to 3) */}
              <div className="rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-3 dark:border-[#26382E] dark:bg-[#0B120E]">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                    <Camera className="h-4 w-4" />
                    {t.uploadPhotosTitle}
                  </span>
                  <label className="cursor-pointer rounded-full bg-[#1B5E20] px-3 py-1 text-xs font-semibold leading-[1.35] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                    {listingImgUpload.state.busy ? "..." : t.addPhotoBtn}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      disabled={listingImgUpload.state.busy}
                      onChange={async (e) => {
                        const files = Array.from(e.target.files || []).slice(
                          0,
                          Math.max(0, 3 - pPhotos.length)
                        );
                        e.target.value = "";
                        if (files.length === 0) return;
                        for (const f of files) {
                          const uploaded = await listingImgUpload.runUpload({
                            file: f,
                            folderPath: `listing-photos/${supabaseUser?.id || "seller"}`,
                            category: "product",
                            onSuccess: (res) => {
                              setPPhotos((prev) => [...prev, res.publicUrl].slice(0, 3));
                            },
                          });
                          if (!uploaded) break;
                        }
                      }}
                    />
                  </label>
                </div>
                <ImageUploadStatus
                  busy={listingImgUpload.state.busy}
                  progressText={listingImgUpload.state.progressText}
                  progressPct={listingImgUpload.state.progressPct}
                  errorText={listingImgUpload.state.errorText}
                  onRetry={() => void listingImgUpload.retryLast()}
                />
                {pPhotos.length > 0 && (
                  <div className="mt-2 flex gap-2 overflow-x-auto">
                    {pPhotos.map((src, idx) => (
                      <div key={idx} className="relative shrink-0">
                        <img
                          src={src}
                          alt={`Upload ${idx + 1}`}
                          className="h-16 w-20 rounded-xl border border-[#DCE8D8] object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            void deleteOldStorageImage(src, undefined, accessToken);
                            setPPhotos((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          aria-label="Remove photo"
                          className="absolute -right-1 -top-1 rounded-full bg-rose-600 p-0.5 text-white shadow"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    step="any"
                    required
                    readOnly
                    value={pLat}
                    placeholder="GPS Lat (Auto)"
                    className="rounded-xl border border-gray-200 bg-[#F5F7F5] px-2.5 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                  />
                  <input
                    type="number"
                    step="any"
                    required
                    readOnly
                    value={pLng}
                    placeholder="GPS Lng (Auto)"
                    className="rounded-xl border border-gray-200 bg-[#F5F7F5] px-2.5 py-2 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                  />
                  <button
                    type="button"
                    disabled={listingGpsBusy}
                    onClick={() => {
                      if (!navigator.geolocation) {
                        setListError("GPS is not supported on this device.");
                        return;
                      }
                      setListingGpsBusy(true);
                      setListError(null);
                      navigator.geolocation.getCurrentPosition(
                        (pos) => {
                          setPLat(pos.coords.latitude.toFixed(6));
                          setPLng(pos.coords.longitude.toFixed(6));
                          setListingGpsCaptured(true);
                          setListingGpsBusy(false);
                        },
                        () => {
                          setListingGpsBusy(false);
                          setListError(
                            "GPS permission denied. Live GPS location is compulsory to list as Seller."
                          );
                        },
                        { enableHighAccuracy: true, timeout: 8000 }
                      );
                    }}
                    className="flex items-center justify-center gap-1 rounded-xl bg-[#E8F5E9] text-xs leading-[1.4] font-extrabold text-[#1B5E20] disabled:opacity-60 dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]"
                  >
                    {listingGpsBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Navigation className="h-3.5 w-3.5" />
                    )}
                    {t.gpsBtn}
                  </button>
                </div>
                {!listingGpsCaptured ? (
                  <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                    ⚠️ Seller लिस्टिंगसाठी लाइव्ह GPS लोकेशन घेणे अनिवार्य आहे (GPS घेतल्याशिवाय लिस्ट होणार नाही).
                  </p>
                ) : (
                  <p className="text-[11px] font-bold text-emerald-700 dark:text-[#8BC34A]">
                    ✓ Live GPS Captured ({Number(pLat).toFixed(4)}, {Number(pLng).toFixed(4)})
                  </p>
                )}
              </div>

              {(pType === "agro" || pType === "nursery") && (
                <div className="rounded-xl border border-[#CBE0C4] bg-[#F8FCF6] p-2.5 text-xs dark:border-[#26382E] dark:bg-[#0B120E]">
                  <label className="flex cursor-pointer items-start gap-2 font-semibold">
                    <input
                      type="checkbox"
                      checked={acceptedMerchantTerms}
                      onChange={(e) => setAcceptedMerchantTerms(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#1B5E20]"
                    />
                    <span>
                      I accept the{" "}
                      <button
                        type="button"
                        onClick={() => setShowSellerPolicyModal(true)}
                        className="font-extrabold text-[#1B5E20] underline dark:text-[#8BC34A]"
                      >
                        Merchant Anti-Poaching, Price Parity &amp; Order Penalty Terms (EN / मराठी)
                      </button>
                      .
                    </span>
                  </label>
                </div>
              )}

              {listError && <p className="text-xs font-bold text-rose-600">{listError}</p>}

              <button
                type="submit"
                disabled={
                  listBusy ||
                  itemImgUpload.state.busy ||
                  kycImgUpload.state.busy ||
                  listingImgUpload.state.busy ||
                  !listingGpsCaptured ||
                  ((pType === "agro" || pType === "nursery") && !acceptedMerchantTerms)
                }
                className="w-full rounded-[12px] bg-[#1B5E20] py-3 text-[15px] sm:text-base font-semibold text-white disabled:opacity-50 dark:bg-[#8BC34A] dark:text-[#0B120E] min-h-[48px] leading-[1.2]"
              >
                {listBusy ? t.savingLabel : t.submitListingBtn}
              </button>
            </div>
          </form>
          <PolicyTermsModal
            open={showSellerPolicyModal}
            role="seller"
            requireAcceptButton
            onClose={() => setShowSellerPolicyModal(false)}
            onAccept={() => {
              setAcceptedMerchantTerms(true);
              setShowSellerPolicyModal(false);
            }}
          />
        </div>
      )}

      {/* BUYER ONLINE ENQUIRY MODAL */}
      {enquiryTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center">
          <form
            onSubmit={handleSubmitEnquiry}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-block rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] uppercase text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                  {enquiryTarget.type === "shop" ? t.agroShopOption : "Service Enquiry"}
                </span>
                <h3 className="mt-1 text-base font-extrabold">{t.enquiryModalTitle}</h3>
                <p className="text-xs text-gray-500">{enquiryTarget.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setEnquiryTarget(null)}
                className="rounded-full bg-gray-100 p-1.5 text-gray-600 dark:bg-[#0B120E] dark:text-gray-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-bold">{t.farmerNameFieldLabel}</label>
                <input
                  type="text"
                  required
                  value={enqName}
                  onChange={(e) => setEnqName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-bold">{t.mobileLabel}</label>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={enqPhone}
                    onChange={(e) => setEnqPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold">{t.cityVillageLabel}</label>
                  <input
                    type="text"
                    required
                    value={enqVillage}
                    onChange={(e) => setEnqVillage(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold">{t.enquiryMsgLabel}</label>
                <textarea
                  rows={3}
                  required
                  value={enqMessage}
                  onChange={(e) => setEnqMessage(e.target.value)}
                  placeholder={t.enquiryMsgPlaceholder}
                  className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                />
              </div>

              {enqError && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                  {enqError}
                </p>
              )}

              <button
                type="submit"
                disabled={enqBusy}
                className="w-full rounded-[12px] bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] py-3 text-[15px] sm:text-base font-semibold text-white shadow-card disabled:opacity-60 min-h-[48px] leading-[1.2]"
              >
                {enqBusy ? t.savingLabel : t.submitEnquiryBtn}
              </button>

              {(enquiryTarget.whatsapp || enquiryTarget.phone) && (
                <div className="flex gap-2 pt-1">
                  {enquiryTarget.phone && (
                    <a
                      href={`tel:+91${enquiryTarget.phone.replace(/\D/g, "").slice(-10)}`}
                      className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-[#DCE8D8] py-2 text-xs leading-[1.4] font-extrabold text-[#1B5E20] dark:border-[#26382E] dark:text-[#8BC34A]"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {t.callNowBtn}
                    </a>
                  )}
                  <a
                    href={`https://wa.me/91${(enquiryTarget.whatsapp || enquiryTarget.phone || "")
                      .replace(/\D/g, "")
                      .slice(-10)}?text=${encodeURIComponent(
                      enqMessage.trim() ||
                        (language === "mr"
                          ? `नमस्कार, MeKisan OS वरून "${enquiryTarget.name}" बद्दल माहिती हवी आहे.`
                          : language === "hi"
                          ? `नमस्ते, MeKisan OS से "${enquiryTarget.name}" के बारे में जानकारी चाहिए।`
                          : `Hello, I found "${enquiryTarget.name}" on MeKisan OS and would like more details.`)
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#25D366] py-2 text-xs leading-[1.4] font-extrabold text-white"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp
                  </a>
                </div>
              )}
            </div>
          </form>
        </div>
      )}

      {/* SELLER AMAZON-STYLE E-COMMERCE STOREFRONT */}
      {catalogModalShop &&
        (() => {
          const allProducts = catalogModalShop.products || [];
          const shopCategories = Array.from(
            new Set(allProducts.map((p) => inferProductCategory(p)))
          );
          const filteredProducts = allProducts.filter((prod) => {
            const cat = inferProductCategory(prod);
            if (shopCatFilter !== "all" && cat !== shopCatFilter) return false;
            if (shopSearchQuery.trim() && !matchesProductSearch(prod, shopSearchQuery)) {
              return false;
            }
            return true;
          });
          const cartCount = allProducts.reduce(
            (sum, p) => sum + (shopCartQty[p.id] || 0),
            0
          );
          const cartSubtotal = allProducts.reduce(
            (sum, p) => sum + (shopCartQty[p.id] || 0) * Number(p.price || 0),
            0
          );
          const allChipLabel = t.allFilterLabel || "All";

          return (
            <div className="fixed inset-0 z-50 flex flex-col bg-[#F5F8F4] text-[#142815] dark:bg-[#0B120E] dark:text-[#F1F5F2]">
              {/* Sticky Amazon-Style Storefront Header */}
              <div className="sticky top-0 z-20 border-b border-[#DCE8D8] bg-white px-4 pb-3 pt-3 shadow-sm dark:border-[#26382E] dark:bg-[#16221B]">
                <div className="mx-auto max-w-4xl">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setCatalogModalShop(null)}
                        aria-label={t.goBackBtn}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DCE8D8] bg-[#F8FCF6] text-[#142815] dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#F1F5F2]"
                      >
                        <ArrowLeft className="h-5 w-5" />
                      </button>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h2 className="truncate text-base font-extrabold leading-[1.2]">
                            {catalogModalShop.shop_name}
                          </h2>
                          {catalogModalShop.verified && (
                            <BadgeCheck className="h-4 w-4 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
                          )}
                        </div>
                        <p className="mt-0.5 flex items-center gap-1 truncate text-xs font-medium text-gray-500 dark:text-gray-400">
                          <MapPin className="h-3 w-3 shrink-0 text-[#2E7D32] dark:text-[#8BC34A]" />
                          <span>{catalogModalShop.village}</span>
                          {typeof catalogModalShop.avgRating === "number" && (
                            <span className="ml-1 inline-flex items-center gap-0.5 font-bold text-amber-600 dark:text-amber-400">
                              <Star className="h-3 w-3 fill-current" />
                              {catalogModalShop.avgRating.toFixed(1)}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openShopCheckoutModal(catalogModalShop, shopCartQty)}
                      className="relative flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[#1B5E20] bg-[#E8F5E9] px-3 text-xs font-extrabold text-[#1B5E20] dark:border-[#8BC34A] dark:bg-[#102016] dark:text-[#8BC34A]"
                    >
                      <ShoppingBag className="h-4 w-4" />
                      <span>{cartCount}</span>
                    </button>
                  </div>

                  {/* Product Search Bar */}
                  <div className="relative mt-2.5">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      value={shopSearchQuery}
                      onChange={(e) => setShopSearchQuery(e.target.value)}
                      placeholder={t.searchShopProductsPlaceholder}
                      className="w-full rounded-xl border border-[#DCE8D8] bg-[#F8FCF6] py-2.5 pl-9 pr-9 text-sm font-medium text-[#142815] placeholder:text-gray-400 focus:border-[#2E7D32] focus:outline-none dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#F1F5F2]"
                    />
                    {shopSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setShopSearchQuery("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-gray-400 hover:text-gray-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {/* Category Filter Pills */}
                  {shopCategories.length > 1 && (
                    <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                      <button
                        type="button"
                        onClick={() => setShopCatFilter("all")}
                        className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                          shopCatFilter === "all"
                            ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                            : "border border-[#DCE8D8] bg-[#F8FCF6] text-gray-600 dark:border-[#26382E] dark:bg-[#0B120E] dark:text-gray-300"
                        }`}
                      >
                        {allChipLabel} ({allProducts.length})
                      </button>
                      {shopCategories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setShopCatFilter(cat)}
                          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                            shopCatFilter === cat
                              ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                              : "border border-[#DCE8D8] bg-[#F8FCF6] text-gray-600 dark:border-[#26382E] dark:bg-[#0B120E] dark:text-gray-300"
                          }`}
                        >
                          {getCategoryLabel(cat, language)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Scrollable Amazon-Style Product Grid */}
              <div className="flex-1 overflow-y-auto px-4 pb-28 pt-4">
                <div className="mx-auto max-w-4xl">
                  {shopCatalogLoading && allProducts.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 py-16 text-sm font-bold text-gray-500">
                      <Loader2 className="h-6 w-6 animate-spin text-[#1B5E20]" />
                      <span>{t.loadingProvidersLabel}</span>
                    </div>
                  ) : filteredProducts.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#CBE0C4] bg-white p-6 text-center dark:border-[#26382E] dark:bg-[#16221B]">
                      <Package className="mx-auto h-10 w-10 text-gray-400" />
                      <p className="mt-2 text-sm font-bold text-gray-600 dark:text-gray-300">
                        {t.noCatalogProductsMsg}
                      </p>
                      <button
                        type="button"
                        onClick={() => openShopCheckoutModal(catalogModalShop, shopCartQty)}
                        className="mt-4 inline-flex min-h-[48px] items-center justify-center rounded-[12px] bg-[#1B5E20] px-5 text-[15px] font-semibold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                      >
                        {t.continueToCartBtn}
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                      {filteredProducts.map((prod) => {
                        const qty = shopCartQty[prod.id] || 0;
                        return (
                          <div
                            key={prod.id}
                            className={`flex flex-col justify-between overflow-hidden rounded-2xl border bg-white shadow-sm transition dark:bg-[#16221B] ${
                              qty > 0
                                ? "border-[#2E7D32] ring-1 ring-[#2E7D32]/30 dark:border-[#8BC34A]"
                                : "border-[#DCE8D8] dark:border-[#26382E]"
                            }`}
                          >
                            <div>
                              {/* Product Image */}
                              <div className="relative h-36 w-full bg-[#F8FCF6] dark:bg-[#0B120E] sm:h-40">
                                {prod.photo ? (
                                  <img
                                    src={prod.photo}
                                    alt={prod.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-[#1B5E20]/50 dark:text-[#8BC34A]/50">
                                    <Package className="h-10 w-10" />
                                  </div>
                                )}
                                <span
                                  className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-medium leading-[1.2] shadow-sm ${
                                    prod.in_stock
                                      ? "bg-emerald-600 text-white"
                                      : "bg-rose-600 text-white"
                                  }`}
                                >
                                  {prod.in_stock ? t.inStockBadge : t.outOfStockBadge}
                                </span>
                              </div>

                              {/* Product Info */}
                              <div className="p-3 pb-2">
                                <span className="inline-block rounded-full bg-[#E8F5E9] px-2 py-0.5 text-[11px] font-medium leading-[1.2] text-[#1B5E20] dark:bg-[#102016] dark:text-[#8BC34A]">
                                  {getCategoryLabel(inferProductCategory(prod), language)}
                                </span>
                                <h3 className="mt-1.5 line-clamp-2 text-sm font-extrabold leading-[1.3]">
                                  {prod.name}
                                </h3>
                                {prod.technical_name && (
                                  <p className="mt-0.5 line-clamp-1 text-xs font-medium text-gray-500 dark:text-gray-400">
                                    {prod.technical_name}
                                  </p>
                                )}
                                <p className="mt-2 text-base font-black text-[#1B5E20] dark:text-[#8BC34A]">
                                  ₹{prod.price}{" "}
                                  <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                                    / {prod.pack_size}
                                  </span>
                                </p>
                              </div>
                            </div>

                            {/* Bottom Action: Add to Cart or - qty + */}
                            <div className="px-3 pb-3 pt-1">
                              {!prod.in_stock ? (
                                <button
                                  type="button"
                                  disabled
                                  className="w-full rounded-xl bg-gray-100 py-2.5 text-xs font-bold text-gray-400 dark:bg-[#0B120E]"
                                >
                                  {t.outOfStockBadge}
                                </button>
                              ) : qty === 0 ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setShopCartQty((prev) => ({
                                      ...prev,
                                      [prod.id]: 1,
                                    }))
                                  }
                                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] py-2.5 text-xs font-extrabold text-white shadow-sm transition active:scale-[0.98]"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  {t.addToCartBtn}
                                </button>
                              ) : (
                                <div className="flex items-center justify-between rounded-xl border border-[#2E7D32] bg-[#E8F5E9] p-1 dark:border-[#8BC34A] dark:bg-[#102016]">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setShopCartQty((prev) => {
                                        const nextQty = (prev[prod.id] || 0) - 1;
                                        if (nextQty <= 0) {
                                          const copy = { ...prev };
                                          delete copy[prod.id];
                                          return copy;
                                        }
                                        return { ...prev, [prod.id]: nextQty };
                                      })
                                    }
                                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-white font-extrabold text-[#1B5E20] shadow-sm dark:bg-[#16221B] dark:text-[#8BC34A]"
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                  <span className="text-sm font-black text-[#14532D] dark:text-[#8BC34A]">
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setShopCartQty((prev) => ({
                                        ...prev,
                                        [prod.id]: (prev[prod.id] || 0) + 1,
                                      }))
                                    }
                                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1B5E20] font-extrabold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Sticky Bottom Continue to Cart Bar */}
              {cartCount > 0 && (
                <div className="sticky bottom-0 z-20 border-t border-[#CBE0C4] bg-white px-4 py-3 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] dark:border-[#26382E] dark:bg-[#16221B]">
                  <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-gray-500 dark:text-gray-400">
                        {cartCount} {t.itemsInCartLabel}
                      </p>
                      <p className="text-lg font-black text-[#1B5E20] dark:text-[#8BC34A]">
                        ₹{cartSubtotal}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openShopCheckoutModal(catalogModalShop, shopCartQty)}
                      className="flex min-h-[48px] flex-1 max-w-xs items-center justify-center gap-2 rounded-[12px] bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-5 text-[15px] font-semibold leading-[1.2] text-white shadow-card transition active:scale-[0.98]"
                    >
                      <ShoppingBag className="h-4 w-4 shrink-0" />
                      <span>{t.continueToCartBtn}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

      {/* BUYER DEDICATED CART & CHECKOUT PAGE */}
      {orderShop &&
        (() => {
          const cartProducts = (orderShop.products || []).filter(
            (p) => (shopCartQty[p.id] || 0) > 0
          );
          const {
            itemsSubtotal,
            distKm,
            deliveryFee,
            platformFee,
            referralDiscountAmount,
            referralDiscountPct,
            referralCodeUsed,
            grandTotal,
          } = getCheckoutAmounts();

          const isOwnShopOrder = Boolean(
            supabaseUser?.id &&
              orderShop.owner_user_id &&
              supabaseUser.id === orderShop.owner_user_id
          );

          let sellerRadiusViolation: { shopName: string; km: number } | null = null;
          let sellerVerifiedDistKm: number | null = null;
          if (!isOwnShopOrder && hasVerifiedGps && location && myOwnedShops.length > 0) {
            for (const own of myOwnedShops) {
              if (own.id === orderShop.id) continue;
              const d = haversineKm(location.lat, location.lon, Number(own.lat), Number(own.lng));
              if (d !== null) {
                if (d <= 1.0) {
                  sellerRadiusViolation = { shopName: own.shop_name, km: d };
                  break;
                }
                if (sellerVerifiedDistKm === null || d < sellerVerifiedDistKm) {
                  sellerVerifiedDistKm = d;
                }
              }
            }
          }

          const sameLocDeliveryKm =
            orderDeliveryMode === "delivery" && hasVerifiedGps && location && orderShop.lat && orderShop.lng
              ? haversineKm(location.lat, location.lon, Number(orderShop.lat), Number(orderShop.lng))
              : null;
          const isSameLocationBlocked = sameLocDeliveryKm !== null && sameLocDeliveryKm <= 0.05;

          return (
            <div className="fixed inset-0 z-50 flex flex-col bg-[#F5F8F4] text-[#142815] dark:bg-[#0B120E] dark:text-[#F1F5F2]">
              {/* Sticky Cart Header */}
              <div className="sticky top-0 z-20 border-b border-[#DCE8D8] bg-white px-4 py-3 shadow-sm dark:border-[#26382E] dark:bg-[#16221B]">
                <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (checkoutStep === "upi_qr" || checkoutStep === "netbanking") {
                          setCheckoutStep("payment_choice");
                        } else if (checkoutStep === "payment_choice") {
                          setCheckoutStep("details");
                        } else {
                          openProductListModal(orderShop, true);
                        }
                      }}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DCE8D8] bg-[#F8FCF6] text-[#142815] dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#F1F5F2]"
                    >
                      <ArrowLeft className="h-5 w-5" />
                    </button>
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-extrabold leading-[1.2]">
                        {t.cartTitle} ({cartProducts.reduce((s, p) => s + (shopCartQty[p.id] || 0), 0)})
                      </h2>
                      <p className="truncate text-xs font-medium text-gray-500 dark:text-gray-400">
                        {orderShop.shop_name} • {orderShop.village}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOrderShop(null)}
                    className="rounded-full bg-gray-100 p-2 text-gray-600 dark:bg-[#0B120E] dark:text-gray-300"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Cart Content */}
              <form
                onSubmit={handleConfirmShopOrder}
                className="flex-1 overflow-y-auto px-4 py-4 pb-10"
              >
                <div className="mx-auto max-w-2xl space-y-4">
                  {checkoutStep === "details" && (
                    <>
                      {/* Cart Items Card */}
                      <div className="rounded-2xl border border-[#DCE8D8] bg-white p-4 shadow-sm dark:border-[#26382E] dark:bg-[#16221B]">
                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#DCE8D8] dark:border-[#26382E]">
                          <div className="flex items-center gap-2">
                            <ShoppingBag className="h-4 w-4 text-[#1B5E20] dark:text-[#8BC34A]" />
                            <h3 className="text-sm font-extrabold">{t.cartTitle}</h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => openProductListModal(orderShop, true)}
                            className="rounded-lg border border-[#2E7D32] bg-[#E8F5E9] px-3 py-1.5 text-xs font-extrabold text-[#1B5E20] dark:border-[#8BC34A] dark:bg-[#102016] dark:text-[#8BC34A]"
                          >
                            {t.addMoreItemsBtn}
                          </button>
                        </div>

                        {shopCatalogLoading && (!orderShop.products || orderShop.products.length === 0) ? (
                          <div className="flex items-center justify-center gap-2 py-8 text-xs font-bold text-gray-500">
                            <Loader2 className="h-4 w-4 animate-spin text-[#1B5E20]" />
                            <span>{t.loadingProvidersLabel}</span>
                          </div>
                        ) : cartProducts.length === 0 ? (
                          <div className="py-6 text-center">
                            <Package className="mx-auto h-10 w-10 text-gray-400" />
                            <p className="mt-2 text-sm font-semibold text-gray-600 dark:text-gray-300">
                              {t.emptyCartMsg}
                            </p>
                            <button
                              type="button"
                              onClick={() => openProductListModal(orderShop, true)}
                              className="mt-4 inline-flex min-h-[48px] items-center justify-center rounded-[12px] bg-[#1B5E20] px-5 text-[15px] font-semibold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                            >
                              {t.browseProductsBtn}
                            </button>
                          </div>
                        ) : (
                          <div className="mt-3 space-y-3">
                            {cartProducts.map((prod) => {
                              const qty = shopCartQty[prod.id] || 0;
                              const lineTotal = qty * Number(prod.price || 0);
                              return (
                                <div
                                  key={prod.id}
                                  className="flex items-start justify-between gap-3 rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3 dark:border-[#26382E] dark:bg-[#0B120E]"
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    {prod.photo ? (
                                      <img
                                        src={prod.photo}
                                        alt={prod.name}
                                        className="h-16 w-16 shrink-0 rounded-xl border border-[#DCE8D8] object-cover dark:border-[#26382E]"
                                      />
                                    ) : (
                                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#16221B] dark:text-[#8BC34A]">
                                        <Package className="h-6 w-6" />
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <p className="truncate text-sm font-extrabold">{prod.name}</p>
                                      {prod.technical_name && (
                                        <p className="truncate text-xs font-medium text-gray-500 dark:text-gray-400">
                                          {prod.technical_name}
                                        </p>
                                      )}
                                      <p className="mt-1 text-xs font-bold text-gray-600 dark:text-gray-300">
                                        ₹{prod.price} / {prod.pack_size}
                                      </p>
                                      <p className="mt-0.5 text-sm font-black text-[#1B5E20] dark:text-[#8BC34A]">
                                        ₹{lineTotal}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex shrink-0 flex-col items-end gap-2">
                                    {/* Delete Product from Cart */}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setShopCartQty((prev) => {
                                          const copy = { ...prev };
                                          delete copy[prod.id];
                                          return copy;
                                        })
                                      }
                                      aria-label="Delete item"
                                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600 transition hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-400"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>

                                    {/* Quantity Stepper */}
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setShopCartQty((prev) => {
                                            const nextQty = (prev[prod.id] || 0) - 1;
                                            if (nextQty <= 0) {
                                              const copy = { ...prev };
                                              delete copy[prod.id];
                                              return copy;
                                            }
                                            return { ...prev, [prod.id]: nextQty };
                                          })
                                        }
                                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCE8D8] bg-white font-extrabold dark:border-[#26382E] dark:bg-[#16221B]"
                                      >
                                        <Minus className="h-3.5 w-3.5" />
                                      </button>
                                      <span className="w-6 text-center text-sm font-black">{qty}</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setShopCartQty((prev) => ({
                                            ...prev,
                                            [prod.id]: (prev[prod.id] || 0) + 1,
                                          }))
                                        }
                                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1B5E20] font-extrabold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                                      >
                                        <Plus className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Delivery Mode & Farmer Address Details */}
                      <div className="space-y-3 rounded-2xl border border-[#DCE8D8] bg-white p-4 shadow-sm dark:border-[#26382E] dark:bg-[#16221B]">
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setOrderDeliveryMode("delivery")}
                            className={`rounded-xl py-2.5 text-xs font-extrabold transition ${
                              orderDeliveryMode === "delivery"
                                ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                                : "bg-[#F5F7F5] dark:bg-[#0B120E]"
                            }`}
                          >
                            {t.homeDeliveryOption}
                          </button>
                          <button
                            type="button"
                            onClick={() => setOrderDeliveryMode("pickup")}
                            className={`rounded-xl py-2.5 text-xs font-extrabold transition ${
                              orderDeliveryMode === "pickup"
                                ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                                : "bg-[#F5F7F5] dark:bg-[#0B120E]"
                            }`}
                          >
                            {t.selfPickupOption}
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={orderName}
                            onChange={(e) => setOrderName(e.target.value)}
                            placeholder={t.farmerNameLabel}
                            className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                          />
                          <input
                            type="tel"
                            maxLength={10}
                            value={orderPhone}
                            onChange={(e) => setOrderPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                            placeholder={t.mobileLabel}
                            className="rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                          />
                        </div>
                        <input
                          type="text"
                          value={orderVillage}
                          onChange={(e) => setOrderVillage(e.target.value)}
                          placeholder={t.cityVillageLabel}
                          className="w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                        />

                        <div>
                          <label className="text-xs font-bold">
                            {cartProducts.length > 0
                              ? t.customItemOptionalLabel
                              : t.customItemRequiredLabel}
                          </label>
                          <input
                            type="text"
                            value={customOrderNote}
                            onChange={(e) => setCustomOrderNote(e.target.value)}
                            placeholder={t.customItemPlaceholder}
                            className="mt-1 w-full rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3 py-2.5 text-xs font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                          />
                        </div>
                      </div>

                      {orderError && (
                        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                          <div className="space-y-0.5">
                            <p className="font-black">Me-Kisan OS • Payment Alert</p>
                            <p className="font-semibold">{orderError}</p>
                          </div>
                        </div>
                      )}

                      {/* Products Subtotal Preview + Anti-Fraud Self-Order / 1 km Radius Check + Place Order Button */}
                      {isOwnShopOrder && (
                        <div className="rounded-2xl border border-rose-300 bg-rose-50 p-3.5 text-xs font-bold text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                          ⚠️ Anti-Fraud Guard: You cannot place an order from your own Agro Shop ({orderShop.shop_name}). Same-user buyer &amp; seller orders are blocked. You can order from other shops after moving &gt; 1 km from your shop.
                        </div>
                      )}

                      {!isOwnShopOrder && sellerRadiusViolation && (
                        <div className="rounded-2xl border border-rose-300 bg-rose-50 p-3.5 text-xs font-bold text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                          🚫 1 km Violated Area: तुमचे Seller शॉप &ldquo;{sellerRadiusViolation.shopName}&rdquo; येथून तुम्ही फक्त{" "}
                          {sellerRadiusViolation.km < 1
                            ? `${Math.round(sellerRadiusViolation.km * 1000)}m`
                            : `${sellerRadiusViolation.km.toFixed(2)} km`}{" "}
                          अंतरावर आहात. स्वतःच्या Seller लोकेशनपासून 1 km च्या आत ऑर्डर देता येत नाही — 1 km बाहेर गेल्यावरच तुम्ही इतर दुकानातून ऑर्डर करू शकता.
                        </div>
                      )}

                      {!isOwnShopOrder && !sellerRadiusViolation && isSameLocationBlocked && (
                        <div className="rounded-2xl border border-rose-300 bg-rose-50 p-3.5 text-xs font-bold text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                          🚫 Same Location Blocked: तुमचे GPS लोकेशन आणि &ldquo;{orderShop.shop_name}&rdquo; चे लोकेशन एकच आहे ({Math.round((sameLocDeliveryKm ?? 0) * 1000)}m). समान लोकेशनवर डिलिव्हरी ऑर्डर देता येत नाही (Self Pickup वापरू शकता).
                        </div>
                      )}

                      {!isOwnShopOrder && !sellerRadiusViolation && !isSameLocationBlocked && sellerVerifiedDistKm !== null && (
                        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-3 text-xs font-bold text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                          ✓ Seller-as-Buyer Verified: तुम्ही तुमच्या शॉपपासून {sellerVerifiedDistKm.toFixed(2)} km (&gt; 1 km) अंतरावर आहात — इतर दुकानातून ऑर्डर करू शकता.
                        </div>
                      )}

                      {!hasVerifiedGps && (
                        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-bold text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200 space-y-2">
                          <p>
                            📍 Compulsory Live GPS: ऑर्डर देण्यापूर्वी तुमचे सध्याचे GPS लोकेशन घेणे अनिवार्य आहे.
                          </p>
                          {gpsError && (
                            <p className="text-[11px] text-rose-700 dark:text-rose-300">{gpsError}</p>
                          )}
                          <button
                            type="button"
                            onClick={detectGpsLocation}
                            disabled={gpsLoading}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B5E20] px-3 py-2 text-xs font-extrabold text-white disabled:opacity-60"
                          >
                            {gpsLoading ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Navigation className="h-3.5 w-3.5" />
                            )}
                            <span>{gpsLoading ? t.detectingGps : t.useGps}</span>
                          </button>
                        </div>
                      )}

                      {/* Buyer Referral Code / Active Discount Banner */}
                      {buyerReferral.enabled && (
                        <div className="rounded-2xl border border-[#A5D6A7] bg-[#F1F8E9] p-3.5 text-xs dark:border-[#2E7D32] dark:bg-[#102016] space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-extrabold text-[#14532D] dark:text-[#8BC34A]">
                              <Gift className="h-4 w-4 text-[#1B5E20] dark:text-[#FDD835]" />
                              {buyerReferral.pendingClaim
                                ? `Referral Active (${buyerReferral.pendingClaim.referral_code})`
                                : language === "mr"
                                ? `रेफरल कोड टाका (${buyerReferral.discountPct}% सूट मिळवा)`
                                : `Have a Referral Code? (${buyerReferral.discountPct}% OFF)`}
                            </span>
                            {referralDiscountAmount > 0 && (
                              <span className="rounded-full bg-[#1B5E20] px-2.5 py-0.5 text-[11px] font-black text-white">
                                -₹{referralDiscountAmount.toFixed(0)} OFF
                              </span>
                            )}
                          </div>
                          {buyerReferral.pendingClaim ? (
                            <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
                              {itemsSubtotal < buyerReferral.minOrder
                                ? `Add items worth ₹${buyerReferral.minOrder} or more to unlock ${buyerReferral.discountPct}% OFF.`
                                : `${buyerReferral.discountPct}% referral discount (-₹${referralDiscountAmount.toFixed(0)}) will be applied automatically at checkout!`}
                            </p>
                          ) : (
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={checkoutRefInput}
                                onChange={(e) =>
                                  setCheckoutRefInput(e.target.value.toUpperCase().replace(/\s+/g, ""))
                                }
                                placeholder="MKBUY-XXXXXX"
                                className="min-w-0 flex-1 rounded-xl border border-[#CBE0C4] bg-white px-3 py-2 font-mono text-xs font-bold uppercase dark:border-[#26382E] dark:bg-[#0B120E]"
                              />
                              <button
                                type="button"
                                disabled={checkoutRefBusy}
                                onClick={() => void handleApplyCheckoutReferral()}
                                className="rounded-xl bg-[#1B5E20] px-3.5 py-2 text-xs font-extrabold text-white disabled:opacity-50 dark:bg-[#8BC34A] dark:text-[#0B120E]"
                              >
                                {checkoutRefBusy ? "..." : language === "mr" ? "लागू करा" : "Apply"}
                              </button>
                            </div>
                          )}
                          {checkoutRefMsg && (
                            <p
                              className={`text-[11px] font-bold ${
                                checkoutRefMsg.type === "ok"
                                  ? "text-emerald-700 dark:text-[#8BC34A]"
                                  : "text-rose-700 dark:text-rose-300"
                              }`}
                            >
                              {checkoutRefMsg.text}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="rounded-2xl border border-[#CBE0C4] bg-white p-4 shadow-sm dark:border-[#26382E] dark:bg-[#16221B]">
                        <div className="mb-3 flex items-center justify-between text-sm font-extrabold">
                          <span>{t.itemsSubtotalLabel}</span>
                          <span className="text-lg font-black text-[#1B5E20] dark:text-[#8BC34A]">
                            ₹{itemsSubtotal}
                          </span>
                        </div>
                        <button
                          type="submit"
                          disabled={
                            orderBusy ||
                            !hasVerifiedGps ||
                            isOwnShopOrder ||
                            Boolean(sellerRadiusViolation) ||
                            isSameLocationBlocked
                          }
                          className="w-full min-h-[48px] rounded-[12px] bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] py-3 text-[15px] sm:text-base font-semibold leading-[1.2] text-white shadow-card transition active:scale-[0.99] disabled:opacity-50"
                        >
                          {orderBusy ? t.savingLabel : t.placeOrderBtn}
                        </button>
                      </div>
                    </>
                  )}

                  {/* STEP 2: CALCULATED BILL BREAKDOWN + CONTINUE TO UPI / CASH ON DELIVERY */}
                  {checkoutStep === "payment_choice" && (
                    <div className="space-y-4">
                      {/* Compact Order Items Recap */}
                      <div className="rounded-2xl border border-[#DCE8D8] bg-white p-4 shadow-sm dark:border-[#26382E] dark:bg-[#16221B]">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DCE8D8] dark:border-[#26382E]">
                          <p className="text-sm font-extrabold">
                            {orderShop.shop_name}
                          </p>
                          <button
                            type="button"
                            onClick={() => setCheckoutStep("details")}
                            className="text-xs font-extrabold text-[#1B5E20] hover:underline dark:text-[#8BC34A]"
                          >
                            {t.editCartBtn}
                          </button>
                        </div>
                        <div className="mt-2.5 space-y-1.5 text-xs">
                          {cartProducts.map((prod) => {
                            const q = shopCartQty[prod.id] || 0;
                            return (
                              <div key={prod.id} className="flex items-center justify-between">
                                <span className="font-semibold text-gray-700 dark:text-gray-200">
                                  {prod.name} × {q}
                                </span>
                                <span className="font-extrabold">
                                  ₹{q * Number(prod.price || 0)}
                                </span>
                              </div>
                            );
                          })}
                          {customOrderNote.trim() && (
                            <p className="font-semibold text-gray-500">
                              + {customOrderNote.trim()}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Calculated Price + Delivery Charges + Platform Fee */}
                      <CheckoutBillSummaryCard
                        itemTotal={itemsSubtotal}
                        deliveryFee={deliveryFee}
                        platformFee={platformFee}
                        referralDiscountAmount={referralDiscountAmount}
                        referralDiscountPct={referralDiscountPct}
                        referralCodeUsed={referralCodeUsed}
                        distanceKm={distKm}
                        deliveryMode={orderDeliveryMode}
                        grandTotal={grandTotal}
                        itemsLabel={t.itemsSubtotalLabel}
                        deliveryLabel={t.deliveryFeeLabel}
                        selfPickupFreeLabel={t.selfPickupFree}
                        payableTotalLabel={t.payableTotalLabel}
                      />

                      {orderError && (
                        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                          <div className="space-y-0.5">
                            <p className="font-black">Me-Kisan OS • Payment Alert</p>
                            <p className="font-semibold">{orderError}</p>
                          </div>
                        </div>
                      )}

                      {/* Payment Options: Wallet Suggestion (if balance >= order total) + Continue to UPI / Cash on Delivery */}
                      <div className="space-y-3 rounded-2xl border border-[#8BC34A] bg-white p-4 shadow-sm dark:border-[#2E7D32] dark:bg-[#16221B]">
                        <p className="text-sm font-extrabold text-[#14532D] dark:text-[#A5D6A7]">
                          {t.choosePaymentPrompt} (₹{grandTotal})
                        </p>

                        {buyerWalletBalance >= grandTotal ? (
                          <div className="rounded-2xl border-2 border-[#2E7D32] bg-[#F1F8E9] p-3 space-y-2 dark:border-[#8BC34A] dark:bg-[#102016]">
                            <div className="flex items-center justify-between text-xs font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                              <span>{t.walletSuggestedBadge}</span>
                              <span>
                                {t.walletBalanceLabel}: ₹{buyerWalletBalance}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={orderBusy}
                              onClick={() => void submitOrderWithPayment("wallet", true)}
                              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-4 py-3 text-[15px] font-semibold leading-[1.2] text-white shadow-sm transition active:scale-[0.99] disabled:opacity-60"
                            >
                              <Wallet className="h-5 w-5 shrink-0 text-[#FDD835]" />
                              <span>
                                {orderBusy ? t.savingLabel : `${t.useWalletToPayBtn} (₹${grandTotal})`}
                              </span>
                            </button>
                          </div>
                        ) : buyerWalletBalance > 0 ? (
                          <p className="rounded-xl bg-[#F8FCF6] px-3 py-2 text-xs font-semibold text-gray-600 dark:bg-[#0B120E] dark:text-gray-300">
                            {t.walletBalanceLabel}: ₹{buyerWalletBalance}
                          </p>
                        ) : null}

                        <button
                          type="button"
                          disabled={orderBusy}
                          onClick={() => void handleSelectPayWithRazorpay()}
                          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#072654] px-4 py-3 text-[15px] font-semibold leading-[1.2] text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
                        >
                          <CreditCard className="h-5 w-5 shrink-0 text-[#528FF0]" />
                          <span>
                            {orderBusy
                              ? t.savingLabel
                              : `Pay Online with Razorpay (UPI / Card • ₹${grandTotal})`}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={orderBusy}
                          onClick={() => {
                            setOrderError(null);
                            setCheckoutStep("netbanking");
                          }}
                          className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-[12px] border border-[#1B5E20] bg-[#F8FCF6] px-4 py-3 text-[14px] font-bold leading-[1.2] text-[#1B5E20] transition hover:bg-[#E8F5E9] disabled:opacity-60 dark:border-[#8BC34A] dark:bg-[#0B120E] dark:text-[#8BC34A]"
                        >
                          <span className="flex items-center gap-2">
                            <Landmark className="h-5 w-5 shrink-0" />
                            <span>
                              {language === "mr"
                                ? `नेट बँकिंग (SBI, HDFC, ICICI, महाराष्ट्र • ₹${grandTotal})`
                                : `Pay via Net Banking (SBI, HDFC, ICICI... • ₹${grandTotal})`}
                            </span>
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0" />
                        </button>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <button
                            type="button"
                            disabled={orderBusy}
                            onClick={() => void handleSelectPayNowQr()}
                            className="flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] bg-[#1B5E20] px-4 py-3 text-[15px] font-semibold leading-[1.2] text-white shadow-sm transition hover:bg-[#14532D] disabled:opacity-60 dark:bg-[#8BC34A] dark:text-[#0B120E]"
                          >
                            <QrCode className="h-5 w-5 shrink-0" />
                            <span>
                              {language === "mr"
                                ? "UPI अ‍ॅप्स (GPay, PhonePe, Paytm)"
                                : "UPI Apps (GPay, PhonePe, Paytm)"}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={orderBusy}
                            onClick={() => void submitOrderWithPayment("cod", false)}
                            className="flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] border-2 border-[#1B5E20] bg-white px-4 py-3 text-[15px] font-semibold leading-[1.2] text-[#1B5E20] transition hover:bg-[#E8F5E9] disabled:opacity-60 dark:border-[#8BC34A] dark:bg-[#0B120E] dark:text-[#8BC34A]"
                          >
                            <Banknote className="h-5 w-5 shrink-0" />
                            <span>{orderBusy ? t.savingLabel : t.codLabel}</span>
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCheckoutStep("details")}
                          className="w-full pt-1 text-center text-xs font-bold text-gray-500 hover:underline"
                        >
                          {t.editCartBtn}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* STEP 2B: DEDICATED NET BANKING BANK SELECTION & DIRECT REDIRECT */}
                  {checkoutStep === "netbanking" && (
                    <NetBankingCheckoutPanel
                      itemTotalInr={itemsSubtotal}
                      deliveryFeeInr={deliveryFee}
                      platformFeeInr={platformFee}
                      payableAmountInr={grandTotal}
                      initialCustomerName={orderName.trim() || farmerName}
                      initialCustomerPhone={orderPhone || farmerPhone || ""}
                      language={language}
                      busy={orderBusy}
                      delayedPolling={delayedBankPolling}
                      errorText={orderError}
                      onPayWithBank={(args) => handleSelectPayWithRazorpay(args)}
                      onSwitchToUpi={() => {
                        setOrderError(null);
                        void handleSelectPayNowQr();
                      }}
                      onBack={() => {
                        setOrderError(null);
                        setCheckoutStep("payment_choice");
                      }}
                    />
                  )}

                  {/* STEP 3: UPI APP SELECTOR (GPAY / PHONEPE / PAYTM / BHIM) & DIRECT REDIRECT */}
                  {checkoutStep === "upi_qr" && (
                    <UpiCheckoutPanel
                      payableAmountInr={grandTotal}
                      payeeName={orderShop?.shop_name || "Me-Kisan OS"}
                      payeeVpa="mekisan.pay@okaxis"
                      orderNote={`Me-Kisan OS • ${orderShop?.shop_name || "Order"}`}
                      qrDataUrl={upiQrDataUrl}
                      language={language}
                      busy={orderBusy}
                      errorText={orderError}
                      onPayWithRazorpayUpi={({ app, upiId }) =>
                        handleSelectPayWithRazorpay({ upiApp: app, upiId })
                      }
                      onConfirmDirectUpi={() => submitOrderWithPayment("upi_qr", true)}
                      onSwitchToNetBanking={() => {
                        setOrderError(null);
                        setCheckoutStep("netbanking");
                      }}
                      onBack={() => {
                        setOrderError(null);
                        setCheckoutStep("payment_choice");
                      }}
                    />
                  )}
                </div>
              </form>
            </div>
          );
        })()}
    </div>
  );
}
