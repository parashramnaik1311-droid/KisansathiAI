"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  Bell,
  MapPin,
  Search,
  ScanLine,
  Droplets,
  Tractor,
  Award,
  TrendingUp,
  ChevronRight,
  CloudRain,
  Sun,
  X,
  Bot,
  ShoppingBag,
  BellRing,
  Store,
} from "lucide-react";
import { useKisan } from "@/context/KisanContext";
import { FEATURED_CROPS } from "@/data/crops";
import { getIrrigationAdvice, getWeatherCondition } from "@/lib/weatherUtils";
import LocationModal from "@/components/LocationModal";
import NotificationModal from "@/components/NotificationModal";
import SafePhoto from "@/components/SafePhoto";
import SellerHubPanel from "@/components/SellerHubPanel";

const FARMER_PHOTO =
  "https://images.unsplash.com/photo-1673538064334-72dcb3cbf181?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=NHwxMjA3fDA&ixlib=rb-4.1.0&q=80&w=800";
const HERO_SCAN_PHOTO =
  "https://images.unsplash.com/photo-1580133318324-f2f76d987dd8?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=NHwxMjA3fDA&ixlib=rb-4.1.0&q=80&w=800";
const HERO_WEATHER_PHOTO =
  "https://images.unsplash.com/photo-1601102907145-5f0d458759e9?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=NHwxMjA3fDA&ixlib=rb-4.1.0&q=80&w=800";

interface NearbyProvider {
  id: string;
  type: string;
  name: string;
  village: string;
  distanceKm: number | null;
  rate: number;
  rate_unit: string;
  photos?: string[];
}

export default function HomePage() {
  const {
    location,
    weather,
    latestMandi,
    farmerName,
    t,
    language,
    isSeller,
    appMode,
    setAppMode,
    unreadNotificationCount,
    notificationPermission,
    requestNotificationPermission,
  } = useKisan();

  const [searchQuery, setSearchQuery] = useState("");
  const [cropCatFilter, setCropCatFilter] = useState("all");
  const [locModalOpen, setLocModalOpen] = useState(false);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [selectedCrop, setSelectedCrop] = useState<(typeof FEATURED_CROPS)[number] | null>(
    null
  );
  const [providers, setProviders] = useState<NearbyProvider[]>([]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (location?.lat && location?.lon) {
      params.set("lat", String(location.lat));
      params.set("lng", String(location.lon));
    }
    fetch(`/api/providers?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.providers)) {
          setProviders(d.providers.slice(0, 4));
        }
      })
      .catch(() => {});
  }, [location]);

  const weatherCondition = weather
    ? getWeatherCondition(weather.weatherCode, language)
    : null;
  const irrigationAdvice = getIrrigationAdvice(weather, language);

  const quickCategories = [
    {
      id: "scan",
      label: t.catScan,
      href: "/scan",
      icon: ScanLine,
      bg: "bg-[#E8F5E9] dark:bg-[#2E7D32]/25",
      color: "text-[#1B5E20] dark:text-[#8BC34A]",
    },
    {
      id: "weather",
      label: t.catWeather,
      href: "/weather",
      icon: Droplets,
      bg: "bg-[#E0F7FA] dark:bg-cyan-950/60",
      color: "text-[#00695C] dark:text-cyan-300",
    },
    {
      id: "bookings",
      label: t.catBookings,
      href: "/bookings",
      icon: Tractor,
      bg: "bg-[#FFF8E1] dark:bg-amber-950/60",
      color: "text-[#E65100] dark:text-amber-300",
    },
    {
      id: "grade",
      label: t.catGrade,
      href: "/grade",
      icon: Award,
      bg: "bg-[#F3E5F5] dark:bg-purple-950/60",
      color: "text-[#6A1B9A] dark:text-purple-300",
    },
    {
      id: "mandi",
      label: t.catMandi,
      href: "/mandi",
      icon: TrendingUp,
      bg: "bg-[#F1F8E9] dark:bg-lime-950/60",
      color: "text-[#33691E] dark:text-[#8BC34A]",
    },
  ];

  const getCropText = (obj: Record<string, string>) => obj[language] || obj.en || obj.mr;

  const filteredCrops = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FEATURED_CROPS.filter((c) => {
      if (cropCatFilter !== "all" && c.category !== cropCatFilter) return false;
      if (!q) return true;
      const name = getCropText(c.names).toLowerCase();
      const advice = getCropText(c.stageAdvice).toLowerCase();
      return (
        name.includes(q) ||
        c.names.en.toLowerCase().includes(q) ||
        advice.includes(q)
      );
    });
  }, [searchQuery, cropCatFilter, language]);

  if (isSeller && appMode === "seller") {
    return (
      <div className="bg-white text-[#142815] dark:bg-[#0B120E] dark:text-[#F1F5F2] lg:rounded-b-[28px] lg:shadow-sm">
        <header className="relative rounded-b-[28px] bg-gradient-to-br from-[#0C3B2E] via-[#14532D] to-[#2E7D32] px-4 pb-5 pt-4 text-white shadow-md dark:border-b dark:border-[#26382E] dark:from-[#081F17] dark:via-[#0E3122] dark:to-[#174A31] lg:mt-4 lg:rounded-[28px] lg:px-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <SafePhoto
                src={FARMER_PHOTO}
                alt={farmerName}
                className="h-11 w-11 shrink-0 rounded-full border-2 border-[#FDD835] object-cover shadow-sm sm:h-12 sm:w-12"
              />
              <div className="min-w-0">
                <span className="inline-block rounded-full bg-[#FDD835] px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider text-[#142815]">
                  {t.sellerWorkspaceTag}
                </span>
                <h1 className="mt-0.5 truncate text-[15.5px] font-extrabold leading-tight tracking-tight sm:text-lg">
                  {t.greetingPrefix} {farmerName}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAppMode("buyer")}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-extrabold text-[#114C22] shadow-sm transition hover:bg-[#E8F5E9]"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                {t.switchToBuyerLabel}
              </button>
              <button
                onClick={() => setNotifModalOpen(true)}
                aria-label="Notifications"
                className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#14532D] shadow-sm transition hover:bg-[#E8F5E9] active:scale-95 dark:bg-[#16221B] dark:text-[#8BC34A]"
              >
                <Bell className="h-4 w-4" />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-extrabold text-white">
                    {unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </header>

        <div className="space-y-4 px-4 py-4 lg:px-6">
          {notificationPermission === "default" && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#CBE0C4] bg-[#F1F8E9] p-3 text-xs dark:border-[#26382E] dark:bg-[#16241C]">
              <div className="flex items-center gap-2">
                <BellRing className="h-4 w-4 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
                <span className="font-bold">
                  नवीन चौकशी आणि ऑनलाइन बुकिंगचे तात्काळ अलर्ट मिळवण्यासाठी Notifications Allow करा.
                </span>
              </div>
              <button
                type="button"
                onClick={requestNotificationPermission}
                className="shrink-0 rounded-full bg-[#1B5E20] px-3 py-1.5 text-[11px] font-extrabold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
              >
                Allow
              </button>
            </div>
          )}

          <SellerHubPanel />

          {/* Quick Seller AI & Buyer Switch Cards */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-extrabold">Farmer AI Tools & Market</h2>
              <button
                type="button"
                onClick={() => setAppMode("buyer")}
                className="text-xs font-bold text-[#1B5E20] underline dark:text-[#8BC34A]"
              >
                Buy Products / Rent Services →
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {quickCategories.map((cat) => {
                const Icon = cat.icon;
                return (
                  <Link
                    key={cat.id}
                    href={cat.href}
                    className="flex items-center gap-2.5 rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3 text-xs font-extrabold transition hover:border-[#8BC34A] dark:border-[#26382E] dark:bg-[#16241C]"
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${cat.bg} ${cat.color}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="truncate">{cat.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        <LocationModal open={locModalOpen} onClose={() => setLocModalOpen(false)} />
        <NotificationModal open={notifModalOpen} onClose={() => setNotifModalOpen(false)} />
      </div>
    );
  }

  return (
    <div className="bg-white text-[#142815] dark:bg-[#0B120E] dark:text-[#F1F5F2] lg:rounded-b-[28px] lg:shadow-sm">
      <header className="relative rounded-b-[28px] bg-gradient-to-br from-[#529A31] via-[#267330] to-[#114C22] px-4 pb-5 pt-4 text-white shadow-md dark:border-b dark:border-[#26382E] dark:from-[#0F2A1B] dark:via-[#163E28] dark:to-[#1F5638] lg:mt-4 lg:rounded-[28px] lg:px-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <SafePhoto
              src={FARMER_PHOTO}
              alt={farmerName}
              className="h-11 w-11 shrink-0 rounded-full border-2 border-[#C5E1A5] object-cover shadow-sm sm:h-12 sm:w-12"
            />
            <div className="min-w-0">
              <h1 className="truncate text-[15.5px] font-extrabold leading-tight tracking-tight drop-shadow-sm sm:text-lg">
                {t.greetingPrefix} {farmerName}
              </h1>
              <p className="mt-0.5 truncate text-[11px] font-medium text-[#E8F5E9] sm:text-xs">
                {t.headerSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isSeller && (
              <button
                type="button"
                onClick={() => setAppMode("seller")}
                className="inline-flex items-center gap-1 rounded-full bg-[#FDD835] px-2.5 py-1.5 text-[10.5px] font-extrabold text-[#142815] shadow-sm"
              >
                <Store className="h-3.5 w-3.5" />
                Seller Hub
              </button>
            )}
            <button
              onClick={() => setNotifModalOpen(true)}
              aria-label="Notifications"
              className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#14532D] shadow-sm transition hover:bg-[#E8F5E9] active:scale-95 dark:bg-[#16221B] dark:text-[#8BC34A]"
            >
              <Bell className="h-4 w-4" />
              {unreadNotificationCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-extrabold text-white">
                  {unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Location Strip + Search */}
      <div className="px-4 pt-3.5 lg:px-6">
        <div className="flex items-center justify-between text-xs">
          <div className="flex min-w-0 items-center gap-1.5 text-[#142815] dark:text-[#F1F5F2]">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
            <span className="font-bold">{t.villageLabel}</span>
            <span className="truncate text-gray-600 dark:text-gray-300">
              • {location ? location.name : t.selectVillageTitle}
            </span>
          </div>
          <button
            onClick={() => setLocModalOpen(true)}
            className="shrink-0 font-bold text-[#2E7D32] underline-offset-2 hover:underline dark:text-[#8BC34A]"
          >
            {t.changeLocation}
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#2E7D32] via-[#1E6B31] to-[#114C22] px-4 py-2.5 shadow-sm dark:border dark:border-[#26382E] dark:from-[#16281E] dark:to-[#0E1C14]">
          <Search className="h-4 w-4 shrink-0 text-[#DCEDC8] dark:text-[#8BC34A]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full bg-transparent text-[13px] font-medium text-white placeholder:text-[#DCEDC8]/85 focus:outline-none dark:text-[#F1F5F2]"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="rounded-full bg-white/15 p-1 text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* MAIN 4 FEATURE BOXES: Scan Crop, Weather, Mandi Price, AI Grading */}
      <section className="px-4 pt-4 lg:px-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          {/* Box 1: Scan Crop */}
          <Link
            href="/scan"
            className="relative flex min-h-[154px] flex-col justify-between overflow-hidden rounded-[22px] bg-gradient-to-br from-[#68AD38] via-[#2F8539] to-[#14532D] p-3.5 text-white shadow-card transition hover:-translate-y-0.5 hover:brightness-105 sm:min-h-[172px] sm:p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/20 text-white">
                <ScanLine className="h-4 w-4" />
              </span>
              <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border-2 border-white/40 bg-[#14532D] shadow-sm">
                <SafePhoto
                  src={HERO_SCAN_PHOTO}
                  alt={t.heroScanTitle}
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
            <div className="mt-2">
              <h2 className="text-[14px] font-extrabold leading-tight text-white drop-shadow-sm sm:text-[15px]">
                {t.catScan}
              </h2>
              <p className="mt-0.5 line-clamp-1 text-[10.5px] font-semibold text-[#F1F8E9]">
                {t.heroScanSub}
              </p>
            </div>
            <div className="mt-2.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[10.5px] font-extrabold text-[#14532D] shadow-sm">
                {t.heroScanCta}
                <ChevronRight className="h-3 w-3" />
              </span>
            </div>
          </Link>

          {/* Box 2: Weather */}
          <Link
            href="/weather"
            className="relative flex min-h-[154px] flex-col justify-between overflow-hidden rounded-[22px] bg-gradient-to-br from-[#3D8B37] via-[#226E2F] to-[#0E421B] p-3.5 text-white shadow-card transition hover:-translate-y-0.5 hover:brightness-105 sm:min-h-[172px] sm:p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="rounded-full bg-[#A8E063] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#0B120E] shadow-sm">
                {weather ? `${weather.temperature}°C` : t.catWeather}
              </span>
              {weatherCondition?.iconType === "rain" ||
              weatherCondition?.iconType === "storm" ? (
                <CloudRain className="h-6 w-6 shrink-0 text-[#DCEDC8]" />
              ) : (
                <Sun className="h-6 w-6 shrink-0 text-[#FDD835]" />
              )}
            </div>
            <div className="mt-2">
              <h2 className="text-[14px] font-extrabold leading-tight text-white drop-shadow-sm sm:text-[15px]">
                {t.heroWeatherTitle}
              </h2>
              <p className="mt-0.5 line-clamp-1 text-[10.5px] font-semibold text-[#E8F5E9]">
                {weather
                  ? `${t.rainLabel}: ${weather.rainProbability}%`
                  : irrigationAdvice.headline}
              </p>
            </div>
            <div className="mt-2.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[10.5px] font-extrabold text-[#14532D] shadow-sm">
                {t.catWeather}
                <ChevronRight className="h-3 w-3" />
              </span>
            </div>
          </Link>

          {/* Box 3: Mandi Price */}
          <Link
            href="/mandi"
            className="relative flex min-h-[154px] flex-col justify-between overflow-hidden rounded-[22px] bg-gradient-to-br from-[#2B8242] via-[#1B602F] to-[#0D3E1C] p-3.5 text-white shadow-card transition hover:-translate-y-0.5 hover:brightness-105 sm:min-h-[172px] sm:p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/20 text-white">
                <TrendingUp className="h-4 w-4" />
              </span>
              <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-extrabold text-[#DCEDC8]">
                APMC
              </span>
            </div>
            <div className="mt-2">
              <h2 className="text-[14px] font-extrabold leading-tight text-white drop-shadow-sm sm:text-[15px]">
                {t.catMandi}
              </h2>
              <p className="mt-0.5 line-clamp-1 text-[10.5px] font-semibold text-[#E8F5E9]">
                {latestMandi[0]
                  ? `${latestMandi[0].commodity}: ₹${latestMandi[0].modal_price}`
                  : t.mandiLiveSubtitle}
              </p>
            </div>
            <div className="mt-2.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[10.5px] font-extrabold text-[#14532D] shadow-sm">
                {t.seeAll}
                <ChevronRight className="h-3 w-3" />
              </span>
            </div>
          </Link>

          {/* Box 4: AI Grading */}
          <Link
            href="/grade"
            className="relative flex min-h-[154px] flex-col justify-between overflow-hidden rounded-[22px] bg-gradient-to-br from-[#519B34] via-[#2A7431] to-[#114C22] p-3.5 text-white shadow-card transition hover:-translate-y-0.5 hover:brightness-105 sm:min-h-[172px] sm:p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/20 text-white">
                <Award className="h-4 w-4" />
              </span>
              <span className="rounded-full bg-[#A8E063] px-2 py-0.5 text-[10px] font-extrabold text-[#0B120E]">
                A / B / C
              </span>
            </div>
            <div className="mt-2">
              <h2 className="text-[14px] font-extrabold leading-tight text-white drop-shadow-sm sm:text-[15px]">
                {t.catGrade}
              </h2>
              <p className="mt-0.5 line-clamp-1 text-[10.5px] font-semibold text-[#E8F5E9]">
                {t.gradeHeroSub}
              </p>
            </div>
            <div className="mt-2.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[10.5px] font-extrabold text-[#14532D] shadow-sm">
                {t.catGrade}
                <ChevronRight className="h-3 w-3" />
              </span>
            </div>
          </Link>
        </div>

        {/* Ask Kisan AI CTA Strip */}
        <Link
          href="/ask"
          className="mt-3 flex items-center justify-between rounded-2xl border border-[#A5D6A7] bg-gradient-to-r from-[#E8F5E9] via-[#F1F8E9] to-[#DCEDC8] px-4 py-3 text-xs font-extrabold text-[#14532D] shadow-sm transition hover:brightness-95 dark:border-[#26382E] dark:from-[#15281D] dark:via-[#193023] dark:to-[#122219] dark:text-[#9CCC65]"
        >
          <span className="flex items-center gap-2">
            <Bot className="h-4 w-4" />
            {t.askAiTitle}
          </span>
          <ChevronRight className="h-4 w-4" />
        </Link>
      </section>

      {/* Quick Category Icons */}
      <section className="px-4 pt-5 lg:px-6">
        <div className="grid grid-cols-5 gap-2 sm:gap-3 md:gap-4">
          {quickCategories.map((cat) => {
            const Icon = cat.icon;
            return (
              <Link
                key={cat.id}
                href={cat.href}
                className="group flex flex-col items-center text-center"
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#DCE8D8] bg-white shadow-card transition group-hover:-translate-y-0.5 group-hover:border-[#4F9A36] dark:border-[#26382E] dark:bg-[#16241C] sm:h-16 sm:w-full">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${cat.bg} ${cat.color}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                </div>
                <span className="mt-1.5 line-clamp-1 text-[10.5px] font-bold leading-tight text-[#142815] dark:text-[#F1F5F2] sm:text-xs">
                  {cat.label}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Featured Crop Advisory (NO hardcoded prices!) */}
      <section className="pt-5">
        <div className="flex items-center justify-between px-4 lg:px-6">
          <h2 className="text-[16px] font-extrabold sm:text-lg">{t.featuredTitle}</h2>
          <Link
            href="/mandi"
            className="flex items-center gap-0.5 text-xs font-bold text-[#2E7D32] dark:text-[#8BC34A]"
          >
            {t.seeAll} <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto px-4 lg:px-6">
          {[
            { id: "all", label: `✨ ${t.catAllAtoZ}` },
            { id: "floriculture", label: `🌸 ${t.catFlowers}` },
            { id: "fruit", label: `🍎 ${t.catFruits}` },
            { id: "medicinal", label: `🌿 ${t.catMedicinal}` },
            { id: "vegetable", label: `🥦 ${t.catVegetables}` },
            { id: "field", label: `🌾 ${t.catFieldCrops}` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCropCatFilter(tab.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                cropCatFilter === tab.id
                  ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  : "border border-[#DCE8D8] bg-[#F5F7F5] text-gray-700 dark:border-[#26382E] dark:bg-[#16221B] dark:text-gray-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto px-4 pb-1 md:grid md:grid-cols-3 md:overflow-visible lg:grid-cols-5 lg:px-6">
          {filteredCrops.map((crop) => {
            const cropName = getCropText(crop.names);
            const liveMandi = latestMandi.find((m) =>
              m.commodity.toLowerCase().includes(crop.id.toLowerCase())
            );
            return (
              <button
                key={crop.id}
                onClick={() => setSelectedCrop(crop)}
                className="flex w-[160px] shrink-0 flex-col overflow-hidden rounded-[20px] border border-[#DCE8D8] bg-white text-left shadow-card transition hover:-translate-y-0.5 dark:border-[#26382E] dark:bg-[#16221B] md:w-full"
              >
                <div className="relative h-24 w-full overflow-hidden bg-[#E8F5E9] sm:h-28">
                  <SafePhoto
                    src={crop.image}
                    alt={cropName}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="w-full flex-1 bg-gradient-to-r from-[#14532D] via-[#247233] to-[#3B8F3B] px-3 py-2.5 text-white dark:from-[#16221B] dark:to-[#101A14]">
                  <p className="truncate text-[13.5px] font-extrabold leading-tight text-white">
                    {cropName}
                  </p>
                  <p className="truncate text-[10px] text-[#DCEDC8]">{crop.variety}</p>
                  <p className="mt-1 truncate text-[11px] font-extrabold text-[#F1F8E9]">
                    {liveMandi
                      ? `₹${liveMandi.modal_price}/qtl`
                      : t.mandiForecastBtn}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Nearby Real Providers from Supabase */}
      <section className="px-4 pt-5 pb-6 lg:px-6">
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-extrabold sm:text-lg">{t.nearbyTitle}</h2>
          <Link
            href="/bookings"
            className="flex items-center gap-0.5 text-xs font-bold text-[#2E7D32] dark:text-[#8BC34A]"
          >
            {t.seeAll} <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {providers.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-dashed border-[#A5D6A7] bg-[#F5F7F5] p-4 text-center text-xs font-bold text-gray-500 dark:border-[#26382E] dark:bg-[#16221B]">
            {t.noDataYet} —{" "}
            <Link href="/bookings" className="underline text-[#1B5E20] dark:text-[#8BC34A]">
              {t.listMachineBtn}
            </Link>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            {providers.map((p) => (
              <Link
                key={p.id}
                href="/bookings"
                className="flex flex-col justify-between overflow-hidden rounded-[20px] border border-[#DCE8D8] bg-white text-xs text-[#142815] shadow-card transition hover:-translate-y-0.5 dark:border-[#26382E] dark:bg-[#16241C] dark:text-[#F1F5F2]"
              >
                <div className="p-3">
                  {Array.isArray(p.photos) && p.photos.length > 0 && (
                    <div className="mb-2 h-20 w-full overflow-hidden rounded-xl bg-[#F5F7F5]">
                      <img
                        src={p.photos[0]}
                        alt={p.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  <span className="rounded-full bg-[#E8F5E9] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                    {p.type.replace("_", " ")}
                  </span>
                  <p className="mt-1.5 truncate text-[13px] font-extrabold text-[#142815] dark:text-[#F1F5F2]">
                    {p.name}
                  </p>
                  <p className="truncate text-[10.5px] text-gray-600 dark:text-gray-300">
                    {p.village}
                  </p>
                </div>
                <div className="flex items-center justify-between bg-gradient-to-r from-[#226E2F] to-[#114C22] px-3 py-2 font-bold text-white dark:from-[#1B3A24] dark:to-[#0F2415]">
                  <span>{p.distanceKm !== null ? `${p.distanceKm} km` : "-"}</span>
                  <span>₹{p.rate}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {selectedCrop && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center">
          <div className="w-full max-w-md rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <SafePhoto
                  src={selectedCrop.image}
                  alt={getCropText(selectedCrop.names)}
                  className="h-14 w-14 rounded-2xl border border-[#DCE8D8] object-cover dark:border-[#26382E]"
                />
                <div>
                  <h3 className="text-lg font-extrabold">
                    {getCropText(selectedCrop.names)}
                  </h3>
                  <p className="text-xs font-medium text-gray-500">
                    {selectedCrop.variety}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedCrop(null)}
                aria-label="Close"
                className="rounded-full bg-gray-100 p-2 text-gray-600 dark:bg-[#0B120E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div className="rounded-2xl bg-[#F5F7F5] p-3.5 dark:bg-[#0B120E]">
                <p className="text-xs font-bold text-[#1B5E20] dark:text-[#8BC34A]">
                  {t.stageAdviceLabel}:
                </p>
                <p className="mt-1 text-xs leading-relaxed">
                  {getCropText(selectedCrop.stageAdvice)}
                </p>
              </div>
              <div className="rounded-2xl bg-[#F5F7F5] p-3.5 dark:bg-[#0B120E]">
                <p className="text-xs font-bold text-[#1B5E20] dark:text-[#8BC34A]">
                  {t.waterMgmtLabel}:
                </p>
                <p className="mt-1 text-xs leading-relaxed">
                  {getCropText(selectedCrop.waterNeed)}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <Link
                href="/scan"
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#8BC34A] py-3 text-xs font-extrabold text-[#0B120E]"
              >
                <ScanLine className="h-4 w-4" />
                {t.checkDiseaseBtn}
              </Link>
              <Link
                href="/mandi"
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#1B5E20] py-3 text-xs font-extrabold text-white dark:bg-[#2E7D32]"
              >
                <TrendingUp className="h-4 w-4" />
                {t.mandiForecastBtn}
              </Link>
            </div>
          </div>
        </div>
      )}

      <LocationModal open={locModalOpen} onClose={() => setLocModalOpen(false)} />
      <NotificationModal open={notifModalOpen} onClose={() => setNotifModalOpen(false)} />
    </div>
  );
}
