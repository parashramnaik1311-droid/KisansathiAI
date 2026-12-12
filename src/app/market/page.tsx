"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Bell,
  CheckCircle2,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  WifiOff,
  X,
} from "lucide-react";
import { useKisan } from "@/context/KisanContext";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { getMarketTranslations } from "@/lib/marketTranslations";
import LocationHeader from "@/components/market/LocationHeader";
import CategoryChip from "@/components/market/CategoryChip";
import PromoBannerCarousel from "@/components/market/PromoBannerCarousel";
import SectionHeader from "@/components/market/SectionHeader";
import ProductCard from "@/components/market/ProductCard";
import {
  getLocalizedCategoryName,
  getLocalizedOrderStatus,
  type BuyerMarketOrder,
  type MarketBanner,
  type MarketCartItem,
  type MarketCategory,
  type MarketProduct,
} from "@/lib/marketTypes";

// Lazy-load heavy modals, drawers, and seller panel so initial Market load stays fast
const LocationModal = dynamic(() => import("@/components/LocationModal"), {
  ssr: false,
});
const MarketProductDetailModal = dynamic(
  () => import("@/components/market/MarketProductDetailModal"),
  { ssr: false }
);
const MarketCartDrawer = dynamic(
  () => import("@/components/market/MarketCartDrawer"),
  { ssr: false }
);
const SellerMarketPanel = dynamic(
  () => import("@/components/market/SellerMarketPanel"),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-3">
        <div className="h-24 animate-pulse rounded-[20px] bg-white dark:bg-[#16221B]" />
        <div className="h-44 animate-pulse rounded-[20px] bg-white dark:bg-[#16221B]" />
      </div>
    ),
  }
);

const PAGE_SIZE = 20;
const CATALOG_CACHE_KEY = "kisan_market_catalog_cache_v2";

export default function MarketPage() {
  const router = useRouter();
  const {
    t: baseT,
    language,
    location,
    detectGpsLocation,
    accessToken,
    supabaseUser,
    farmerName,
    farmerPhone,
    isSeller,
    appMode,
  } = useKisan();

  const t = useMemo(
    () => ({ ...baseT, ...getMarketTranslations(language) }),
    [baseT, language]
  );

  const isSellerMode = isSeller && appMode === "seller";
  const [sellerView, setSellerView] = useState<"market" | "manage">("market");
  const [isPushedScreen, setIsPushedScreen] = useState(false);
  const [locModalOpen, setLocModalOpen] = useState(false);

  // Search (300ms debounced)
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // Catalog state
  const [categories, setCategories] = useState<MarketCategory[]>([]);
  const [banners, setBanners] = useState<MarketBanner[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [products, setProducts] = useState<MarketProduct[]>([]);
  const [hasServiceableSellers, setHasServiceableSellers] = useState<boolean>(true);
  const [deliveryRadiusKm, setDeliveryRadiusKm] = useState<number>(1);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);

  // Notify me state
  const [notifySent, setNotifySent] = useState(false);
  const [notifyBusy, setNotifyBusy] = useState(false);

  // Cart, wishlist, detail modal & orders
  const [cartItems, setCartItems] = useState<MarketCartItem[]>([]);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [detailProduct, setDetailProduct] = useState<MarketProduct | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [activeOrders, setActiveOrders] = useState<BuyerMarketOrder[]>([]);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const hasRoutingOrderRef = useRef(false);

  useEffect(() => {
    hasRoutingOrderRef.current = activeOrders.some(
      (o) => o.status === "routing" || o.status === "placed"
    );
  }, [activeOrders]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      setIsPushedScreen(sp.get("pushed") === "1" || sp.get("from") === "home");
      setIsOffline(!navigator.onLine);
      const onOnline = () => setIsOffline(false);
      const onOffline = () => setIsOffline(true);
      window.addEventListener("online", onOnline);
      window.addEventListener("offline", onOffline);
      return () => {
        window.removeEventListener("online", onOnline);
        window.removeEventListener("offline", onOffline);
      };
    }
  }, []);

  // Hydrate cached catalog, cart, and wishlist immediately for 0ms perceived render
  useEffect(() => {
    try {
      const cachedCat = localStorage.getItem(CATALOG_CACHE_KEY);
      if (cachedCat) {
        const parsed = JSON.parse(cachedCat);
        if (Array.isArray(parsed?.categories)) setCategories(parsed.categories);
        if (Array.isArray(parsed?.banners)) setBanners(parsed.banners);
        if (Array.isArray(parsed?.products)) {
          setProducts(parsed.products);
          setLoading(false);
        }
      }
      const savedCart = localStorage.getItem("kisan_market_cart_v1");
      if (savedCart) {
        const parsed = JSON.parse(savedCart);
        if (Array.isArray(parsed)) setCartItems(parsed);
      }
      const savedWish = localStorage.getItem("kisan_market_wishlist_v1");
      if (savedWish) {
        const parsed = JSON.parse(savedWish);
        if (Array.isArray(parsed)) setWishlistIds(parsed);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!location) {
      detectGpsLocation();
    }
  }, [location, detectGpsLocation]);

  // 300ms debounced search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    try {
      localStorage.setItem("kisan_market_cart_v1", JSON.stringify(cartItems));
    } catch {}
  }, [cartItems]);

  useEffect(() => {
    try {
      localStorage.setItem("kisan_market_wishlist_v1", JSON.stringify(wishlistIds));
    } catch {}
  }, [wishlistIds]);

  const fetchCatalog = useCallback(
    async (targetPage: number, opts?: { append?: boolean; isRefresh?: boolean }) => {
      if (opts?.append) setLoadingMore(true);
      else if (opts?.isRefresh) setRefreshing(true);
      else if (products.length === 0) setLoading(true);

      setErrorMsg(null);
      try {
        const params = new URLSearchParams();
        if (location?.lat && location?.lon) {
          params.set("lat", String(location.lat));
          params.set("lng", String(location.lon));
        }
        if (selectedCategoryId) params.set("categoryId", selectedCategoryId);
        if (debouncedSearch) params.set("search", debouncedSearch);
        params.set("page", String(targetPage));
        params.set("pageSize", String(PAGE_SIZE));

        const res = await fetch(`/api/market/catalog?${params.toString()}`, {
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error || t.marketLoadError);
        }

        if (Array.isArray(json.categories)) setCategories(json.categories);
        if (Array.isArray(json.banners)) setBanners(json.banners);
        if (typeof json.deliveryRadiusKm === "number") {
          setDeliveryRadiusKm(json.deliveryRadiusKm);
        }
        setHasServiceableSellers(
          json.hasServiceableSellers === undefined
            ? true
            : Boolean(json.hasServiceableSellers)
        );
        setHasMore(Boolean(json.hasMore));
        setPage(targetPage);

        const incomingProducts: MarketProduct[] = Array.isArray(json.products)
          ? json.products
          : [];
        setProducts((prev) =>
          opts?.append ? [...prev, ...incomingProducts] : incomingProducts
        );

        if (targetPage === 1 && !selectedCategoryId && !debouncedSearch) {
          try {
            localStorage.setItem(
              CATALOG_CACHE_KEY,
              JSON.stringify({
                categories: json.categories || [],
                banners: json.banners || [],
                products: incomingProducts,
              })
            );
          } catch {}
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : t.marketLoadError);
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [
      location?.lat,
      location?.lon,
      selectedCategoryId,
      debouncedSearch,
      accessToken,
      t.marketLoadError,
      products.length,
    ]
  );

  useEffect(() => {
    void fetchCatalog(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location?.lat, location?.lon, selectedCategoryId, debouncedSearch]);

  // Infinite scroll observer
  useEffect(() => {
    if (!hasMore || loading || loadingMore) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasMore && !loadingMore) {
          void fetchCatalog(page + 1, { append: true });
        }
      },
      { rootMargin: "180px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, page, fetchCatalog]);

  const loadBuyerOrders = useCallback(async () => {
    if (!accessToken) return;
    try {
      const res = await fetch("/api/market/orders", {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      });
      const json = await res.json();
      if (res.ok && Array.isArray(json.orders)) {
        setActiveOrders(json.orders);
      }
    } catch {}
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken) return;
    const timer = window.setTimeout(() => {
      void loadBuyerOrders();
    }, 300);
    return () => window.clearTimeout(timer);
  }, [accessToken, loadBuyerOrders]);

  // Sync wishlist & cart with server when signed in (deferred slightly to prioritize catalog paint)
  useEffect(() => {
    if (!accessToken) return;
    const timer = window.setTimeout(() => {
      fetch("/api/market/cart", {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && Array.isArray(d.wishlistIds)) {
            setWishlistIds((prev) => Array.from(new Set([...prev, ...d.wishlistIds])));
          }
        })
        .catch(() => {});
    }, 450);
    return () => window.clearTimeout(timer);
  }, [accessToken]);

  // Supabase Realtime updates for buyer's market orders (no activeOrders in deps -> no re-subscribe loop!)
  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    if (!sb || !supabaseUser?.id) return;

    const channel = sb
      .channel(`buyer-market-orders-${supabaseUser.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "market_orders",
          filter: `buyer_id=eq.${supabaseUser.id}`,
        },
        () => {
          void loadBuyerOrders();
        }
      )
      .subscribe();

    const timer = window.setInterval(() => {
      if (hasRoutingOrderRef.current && document.visibilityState === "visible") {
        void loadBuyerOrders();
      }
    }, 12000);

    return () => {
      void sb.removeChannel(channel);
      window.clearInterval(timer);
    };
  }, [supabaseUser?.id, loadBuyerOrders]);

  const getQty = (masterProductId: string) =>
    cartItems.find((c) => c.master_product_id === masterProductId)?.quantity || 0;

  const updateCartQty = (product: MarketProduct | MarketCartItem, nextQty: number) => {
    const qty = Math.max(0, nextQty);
    setCartItems((prev) => {
      if (qty === 0) {
        return prev.filter((p) => p.master_product_id !== product.master_product_id);
      }
      const exists = prev.some((p) => p.master_product_id === product.master_product_id);
      if (exists) {
        return prev.map((p) =>
          p.master_product_id === product.master_product_id ? { ...p, quantity: qty } : p
        );
      }
      return [
        ...prev,
        {
          master_product_id: product.master_product_id,
          name: product.name,
          unit: product.unit,
          price: product.price,
          image_url: product.image_url,
          quantity: qty,
        },
      ];
    });

    if (accessToken) {
      fetch("/api/market/cart", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          action: "set_qty",
          master_product_id: product.master_product_id,
          quantity: qty,
        }),
      }).catch(() => {});
    }
  };

  const handleToggleWishlist = (masterProductId: string) => {
    setWishlistIds((prev) =>
      prev.includes(masterProductId)
        ? prev.filter((id) => id !== masterProductId)
        : [...prev, masterProductId]
    );
    if (accessToken) {
      fetch("/api/market/cart", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          action: "toggle_wishlist",
          master_product_id: masterProductId,
        }),
      }).catch(() => {});
    }
  };

  const handleNotifyMe = async () => {
    if (!location?.lat || !location?.lon) {
      setLocModalOpen(true);
      return;
    }
    setNotifyBusy(true);
    try {
      const res = await fetch("/api/market/catalog", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          action: "notify_me",
          lat: location.lat,
          lng: location.lon,
          address: location.name,
          phone: farmerPhone,
        }),
      });
      if (res.ok) setNotifySent(true);
    } finally {
      setNotifyBusy(false);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    if (!accessToken) return;
    await fetch("/api/market/orders", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ orderId, action: "cancel" }),
    });
    await loadBuyerOrders();
  };

  const totalCartCount = cartItems.reduce((sum, it) => sum + it.quantity, 0);
  const totalCartValue = cartItems.reduce(
    (sum, it) => sum + Number(it.price || 0) * Number(it.quantity || 0),
    0
  );
  const addressShort = location?.name
    ? location.name.split(",")[0]
    : t.selectVillageTitle;

  const routingOrder = activeOrders.find((o) =>
    ["placed", "routing", "accepted", "packed", "out_for_delivery"].includes(o.status)
  );

  return (
    <div
      className={`min-h-screen bg-[#F5FAF3] px-4 pt-4 text-[#142815] dark:bg-[#0B120E] dark:text-[#F1F5F2] lg:px-6 ${
        totalCartCount > 0 ? "pb-28" : "pb-8"
      }`}
    >
      <div className="mx-auto max-w-3xl space-y-5">
        {/* 1. Header row + Delivery Location */}
        <LocationHeader
          title={t.marketTitle}
          deliveringToLabel={t.marketDeliveringTo}
          addressShort={addressShort}
          cartCount={totalCartCount}
          showBack={isPushedScreen}
          onBack={() => router.back()}
          onChangeLocation={() => setLocModalOpen(true)}
          onOpenCart={() => setCartOpen(true)}
        />

        {/* Seller Mode Switcher: Same Market + My Shop & Incoming Orders */}
        {isSellerMode && (
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#DCE8D8] bg-white p-1.5 shadow-sm dark:border-[#26382E] dark:bg-[#16221B]">
            <button
              type="button"
              onClick={() => setSellerView("market")}
              className={`rounded-xl py-2 text-xs font-bold transition ${
                sellerView === "market"
                  ? "bg-[#2E7D32] text-white shadow-sm dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  : "text-[#142815]/75 hover:bg-[#F5FAF3] dark:text-[#F1F5F2]/75 dark:hover:bg-[#0B120E]"
              }`}
            >
              {t.marketTitle}
            </button>
            <button
              type="button"
              onClick={() => setSellerView("manage")}
              className={`rounded-xl py-2 text-xs font-bold transition ${
                sellerView === "manage"
                  ? "bg-[#2E7D32] text-white shadow-sm dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  : "text-[#142815]/75 hover:bg-[#F5FAF3] dark:text-[#F1F5F2]/75 dark:hover:bg-[#0B120E]"
              }`}
            >
              {t.marketSellerTitle}
            </button>
          </div>
        )}

        {isSellerMode && sellerView === "manage" ? (
          <SellerMarketPanel />
        ) : (
          <>
            {/* Offline Banner */}
            {isOffline && (
              <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
                <WifiOff className="h-4 w-4 shrink-0" />
                <span>{t.marketOfflineBanner}</span>
              </div>
            )}

            {/* Non-blocking info strip when products are browsable, but no eligible seller outside 1km can deliver to this spot yet */}
            {!loading && products.length > 0 && !hasServiceableSellers && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs dark:border-amber-900/50 dark:bg-amber-950/30">
                <span className="font-semibold text-amber-900 dark:text-amber-200">
                  {t.marketNoServiceInArea} ({addressShort})
                </span>
                {notifySent ? (
                  <span className="inline-flex items-center gap-1 font-bold text-[#1B5E20] dark:text-[#8BC34A]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {t.marketNotifyMeBtn} ✓
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={notifyBusy}
                    onClick={handleNotifyMe}
                    className="inline-flex items-center gap-1 rounded-full bg-[#2E7D32] px-3 py-1 text-[11px] font-bold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  >
                    <Bell className="h-3 w-3" />
                    <span>{t.marketNotifyMeBtn}</span>
                  </button>
                )}
              </div>
            )}

            {/* Live Active Market Order Banner (Anonymous Partner) */}
            {routingOrder && (
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#A5D6A7] bg-white px-4 py-3 text-left shadow-card transition hover:border-[#2E7D32] dark:border-[#26382E] dark:bg-[#16221B]"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                    #{routingOrder.order_code} • {getLocalizedOrderStatus(routingOrder.status, t)}
                  </p>
                  <p className="truncate text-xs text-gray-600 dark:text-gray-300">
                    {t.marketPartnerLabel} • {t.marketEtaPrefix} {routingOrder.eta_minutes} {t.marketEtaMinsUnit}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[#E8F5E9] px-3 py-1 text-xs font-bold text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                  {t.marketTrackBtn}
                </span>
              </button>
            )}

            {/* 2. Pill Search Bar + Pull-to-Refresh button */}
            <div className="flex items-center gap-2.5">
              <div className="flex flex-1 items-center gap-2.5 rounded-full border border-[#DCE8D8] bg-white px-4 py-2.5 shadow-sm focus-within:border-[#2E7D32] dark:border-[#26382E] dark:bg-[#16221B]">
                <Search className="h-4 w-4 shrink-0 text-[#2E7D32] dark:text-[#8BC34A]" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={t.marketSearchPlaceholder}
                  className="w-full bg-transparent text-sm text-[#142815] placeholder:text-gray-400 focus:outline-none dark:text-[#F1F5F2]"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => setSearchInput("")}
                    aria-label="Clear search"
                    className="rounded-full bg-[#F5F7F5] p-1 text-gray-500 dark:bg-[#0B120E]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => void fetchCatalog(1, { isRefresh: true })}
                aria-label={t.marketPullRefresh}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#DCE8D8] bg-white text-[#2E7D32] shadow-sm transition active:scale-95 dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
              >
                <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              </button>
            </div>

            {/* 3. Horizontal Category Chips (Data-driven) */}
            <section>
              {loading && categories.length === 0 ? (
                <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="flex shrink-0 flex-col items-center gap-1.5">
                      <div className="h-14 w-14 animate-pulse rounded-full bg-[#E8F5E9] dark:bg-[#16221B]" />
                      <div className="h-3 w-12 animate-pulse rounded bg-[#E8F5E9] dark:bg-[#16221B]" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex gap-3.5 overflow-x-auto px-1 py-1 no-scrollbar">
                  <CategoryChip
                    isAll
                    label={t.marketAllCategory}
                    selected={selectedCategoryId === null}
                    onSelect={() => setSelectedCategoryId(null)}
                  />
                  {categories.map((cat) => (
                    <CategoryChip
                      key={cat.id}
                      category={cat}
                      label={getLocalizedCategoryName(cat.slug, t, cat, language)}
                      selected={selectedCategoryId === cat.id}
                      onSelect={() =>
                        setSelectedCategoryId((prev) => (prev === cat.id ? null : cat.id))
                      }
                    />
                  ))}
                </div>
              )}
            </section>

            {/* 4. Promo Banner Carousel */}
            <PromoBannerCarousel
              banners={banners}
              language={language}
              loading={loading && banners.length === 0}
              onSelectCategorySlug={(slug) => {
                if (!slug) return;
                const match = categories.find((c) => c.slug === slug);
                if (match) setSelectedCategoryId(match.id);
              }}
            />

            {/* 5. Fresh Items 2-Column Grid */}
            <section className="space-y-3.5">
              <SectionHeader
                title={t.marketFreshItems}
                actionLabel={selectedCategoryId || debouncedSearch ? t.marketSeeAll : undefined}
                onAction={() => {
                  setSelectedCategoryId(null);
                  setSearchInput("");
                }}
              />

              {loading && products.length === 0 ? (
                <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="h-60 animate-pulse rounded-[18px] border border-[#E2EDE0] bg-white p-3 dark:border-[#26382E] dark:bg-[#16221B]"
                    >
                      <div className="h-28 w-full rounded-2xl bg-[#F5FAF3] dark:bg-[#0B120E]" />
                      <div className="mt-3 h-3 w-12 rounded-full bg-[#E0F2FE] dark:bg-sky-950/50" />
                      <div className="mt-2 h-4 w-3/4 rounded bg-[#E8F5E9] dark:bg-[#26382E]" />
                      <div className="mt-4 flex items-center justify-between">
                        <div className="h-5 w-14 rounded bg-[#E8F5E9] dark:bg-[#26382E]" />
                        <div className="h-8 w-8 rounded-full bg-[#E8F5E9] dark:bg-[#26382E]" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : errorMsg && products.length === 0 ? (
                <div className="rounded-[20px] border border-rose-200 bg-white p-6 text-center shadow-card dark:border-rose-900/50 dark:bg-[#16221B]">
                  <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
                  <p className="mt-2 text-sm font-bold">{errorMsg}</p>
                  <button
                    type="button"
                    onClick={() => void fetchCatalog(1)}
                    className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#2E7D32] px-5 py-2 text-xs font-bold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{t.marketRetryBtn}</span>
                  </button>
                </div>
              ) : products.length === 0 ? (
                <div className="rounded-[20px] border border-[#DCE8D8] bg-white p-6 text-center shadow-card dark:border-[#26382E] dark:bg-[#16221B]">
                  <Sparkles className="mx-auto h-10 w-10 text-[#2E7D32] dark:text-[#8BC34A]" />
                  <h3 className="mt-2 text-base font-bold">{t.marketNoProductsNearYou}</h3>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    {t.marketClearFiltersHint}
                  </p>
                  <div className="mt-4">
                    {notifySent ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F5E9] px-4 py-2 text-xs font-bold text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                        <CheckCircle2 className="h-4 w-4" />
                        {t.marketNotifiedMsg}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={notifyBusy}
                        onClick={handleNotifyMe}
                        className="inline-flex items-center gap-2 rounded-full bg-[#2E7D32] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition active:scale-95 dark:bg-[#8BC34A] dark:text-[#0B120E]"
                      >
                        <Bell className="h-4 w-4" />
                        <span>{t.marketNotifyMeBtn}</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
                    {products.map((prod) => (
                      <ProductCard
                        key={prod.master_product_id}
                        product={prod}
                        quantity={getQty(prod.master_product_id)}
                        wishlisted={wishlistIds.includes(prod.master_product_id)}
                        minsSuffix={t.marketMinsSuffix}
                        onOpenDetail={() => setDetailProduct(prod)}
                        onToggleWishlist={(e) => {
                          e.stopPropagation();
                          handleToggleWishlist(prod.master_product_id);
                        }}
                        onIncrement={(e) => {
                          e.stopPropagation();
                          updateCartQty(prod, getQty(prod.master_product_id) + 1);
                        }}
                        onDecrement={(e) => {
                          e.stopPropagation();
                          updateCartQty(prod, getQty(prod.master_product_id) - 1);
                        }}
                      />
                    ))}
                  </div>

                  <div ref={sentinelRef} className="pt-2 text-center">
                    {loadingMore && (
                      <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#2E7D32] dark:text-[#8BC34A]">
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        <span>{t.marketLoadMore}</span>
                      </div>
                    )}
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </div>

      {/* Floating Sticky Continue to Cart Bar */}
      {totalCartCount > 0 &&
        !cartOpen &&
        !(isSellerMode && sellerView === "manage") && (
          <div className="fixed inset-x-0 bottom-[76px] z-30 mx-auto max-w-lg px-4 lg:bottom-5">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="flex w-full items-center justify-between gap-3 rounded-2xl bg-[#1B5E20] px-4 py-3 text-white shadow-xl ring-1 ring-white/15 transition hover:bg-[#14532D] active:scale-[0.99] dark:bg-[#8BC34A] dark:text-[#0B120E]"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 dark:bg-black/15">
                  <ShoppingBag className="h-4 w-4" />
                </div>
                <div className="text-left">
                  <p className="text-[11px] font-semibold opacity-90">
                    {totalCartCount} {t.marketItemsCountSuffix}
                  </p>
                  <p className="text-sm font-extrabold leading-tight">
                    ₹{totalCartValue.toFixed(0)}
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-extrabold text-[#14532D] shadow-sm dark:bg-[#0B120E] dark:text-[#8BC34A]">
                <span>{t.marketContinueToCartBtn}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </button>
          </div>
        )}

      {/* Lazy-mounted Modals & Drawers */}
      {locModalOpen && (
        <LocationModal open={locModalOpen} onClose={() => setLocModalOpen(false)} />
      )}

      {detailProduct && (
        <MarketProductDetailModal
          product={detailProduct}
          quantity={getQty(detailProduct.master_product_id)}
          wishlisted={wishlistIds.includes(detailProduct.master_product_id)}
          language={language}
          t={t}
          minsSuffix={t.marketMinsSuffix}
          partnerLabel={t.marketPartnerLabel}
          inStockLabel={t.marketInStock}
          descriptionLabel={t.marketDescription}
          addToCartLabel={t.marketAddToCart}
          onClose={() => setDetailProduct(null)}
          onToggleWishlist={() => handleToggleWishlist(detailProduct.master_product_id)}
          onIncrement={() =>
            updateCartQty(detailProduct, getQty(detailProduct.master_product_id) + 1)
          }
          onDecrement={() =>
            updateCartQty(detailProduct, getQty(detailProduct.master_product_id) - 1)
          }
          onContinueToCart={() => {
            setDetailProduct(null);
            setCartOpen(true);
          }}
        />
      )}

      {cartOpen && (
        <MarketCartDrawer
          open={cartOpen}
          onClose={() => setCartOpen(false)}
          cartItems={cartItems}
          activeOrders={activeOrders}
          defaultAddress={location?.name || ""}
          buyerName={farmerName}
          buyerPhone={farmerPhone}
          lat={location?.lat ?? null}
          lng={location?.lon ?? null}
          accessToken={accessToken}
          language={language}
          t={t}
          onUpdateQty={(masterProductId, nextQty) => {
            const item = cartItems.find((c) => c.master_product_id === masterProductId);
            if (item) updateCartQty(item, nextQty);
          }}
          onOrderPlaced={(newOrder) => {
            setCartItems([]);
            setActiveOrders((prev) => [newOrder, ...prev]);
          }}
          onCancelOrder={handleCancelOrder}
        />
      )}
    </div>
  );
}
