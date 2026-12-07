"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  ScanLine,
  Droplets,
  TrendingUp,
  CalendarCheck,
  Bot,
  User,
  Store,
  ShoppingBag,
  BellRing,
  X,
  MessageSquare,
  Wrench,
  RefreshCw,
  Download,
  FlaskConical,
} from "lucide-react";
import { useKisan } from "@/context/KisanContext";
import BottomNav from "./BottomNav";
import HeaderControls from "./HeaderControls";
import AuthOnboardingGate from "./AuthOnboardingGate";
import KisanLogo from "./KisanLogo";
import LaunchSplash from "./LaunchSplash";
import NotificationModal from "./NotificationModal";

const PUBLIC_PATHS = [
  "/auth/callback",
  "/login",
  "/website",
  "/about",
  "/pricing",
  "/contact",
  "/privacy-policy",
  "/terms",
  "/refund-policy",
  "/shipping-policy",
];

const PUBLIC_WEBSITE_ROUTES = [
  "/login",
  "/website",
  "/about",
  "/pricing",
  "/contact",
  "/privacy-policy",
  "/terms",
  "/refund-policy",
  "/shipping-policy",
];

export default function MobileShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [dismissedUpdateVer, setDismissedUpdateVer] = useState<string | null>(null);
  const [reloadingUpdate, setReloadingUpdate] = useState(false);
  const {
    t,
    supabaseUser,
    supabaseConfigured,
    authLoading,
    onboardingCompleted,
    farmerPhone,
    location,
    isSeller,
    appMode,
    setAppMode,
    toastAlert,
    dismissToastAlert,
    appConfigStatus,
    refreshAppConfig,
  } = useKisan();

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("kisan_dismissed_update_ver");
      if (saved) setDismissedUpdateVer(saved);
    } catch {}
  }, []);

  const handleApplyAppUpdate = async () => {
    if (appConfigStatus?.storeUrl) {
      window.open(appConfigStatus.storeUrl, "_blank", "noopener,noreferrer");
      return;
    }
    setReloadingUpdate(true);
    try {
      if ("caches" in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => {})));
      }
    } catch {}
    window.location.reload();
  };

  useEffect(() => {
    if (!toastAlert) return;
    const durationMs = toastAlert.isAdminPush ? 16000 : 7500;
    const timer = window.setTimeout(() => dismissToastAlert(), durationMs);
    return () => window.clearTimeout(timer);
  }, [toastAlert, dismissToastAlert]);

  const isPublicPath = PUBLIC_PATHS.some((p) => pathname.startsWith(p));
  const isFullBleedPublicSite =
    PUBLIC_WEBSITE_ROUTES.some((p) => pathname.startsWith(p)) ||
    (pathname === "/" && supabaseConfigured && !supabaseUser);
  const isUnlocked =
    isPublicPath ||
    !supabaseConfigured ||
    Boolean(
      supabaseUser &&
        onboardingCompleted &&
        farmerPhone.replace(/\D/g, "").length >= 10 &&
        location
    );

  const isSellerMode = isSeller && appMode === "seller";

  useEffect(() => {
    if (!authLoading && !isSellerMode && pathname.startsWith("/seller")) {
      router.replace("/");
    }
  }, [authLoading, isSellerMode, pathname, router]);

  const DESKTOP_NAV = isSellerMode
    ? [
        { href: "/", label: t.navSellerHub, icon: Store },
        { href: "/seller", label: t.tabEnquiries, icon: MessageSquare },
        { href: "/orders", label: t.myOrdersLabel, icon: ShoppingBag },
        { href: "/bookings", label: t.catBookings, icon: CalendarCheck },
        { href: "/mandi", label: t.catMandi, icon: TrendingUp },
        { href: "/scan", label: t.navScan, icon: ScanLine },
        { href: "/profile", label: t.navProfile, icon: User },
      ]
    : [
        { href: "/", label: t.navHome, icon: Home },
        { href: "/scan", label: t.navScan, icon: ScanLine },
        { href: "/weather", label: t.catWeather, icon: Droplets },
        { href: "/mandi", label: t.catMandi, icon: TrendingUp },
        { href: "/bookings", label: t.navBookings, icon: CalendarCheck },
        { href: "/orders", label: t.myOrdersLabel, icon: ShoppingBag },
        { href: "/ask", label: t.askAiTitle, icon: Bot },
        { href: "/profile", label: t.navProfile, icon: User },
      ];

  return (
    <div className="flex min-h-screen w-full flex-col bg-gradient-to-br from-[#F4FAF0] via-white to-[#ECF6E7] text-[#142815] transition-colors duration-200 dark:from-[#050A07] dark:via-[#0B150F] dark:to-[#07110B] dark:text-[#F1F5F2]">
      <LaunchSplash />

      {/* Global Sticky Top Brand Bar (Clean layout — Bell always inside viewport) */}
      {!isFullBleedPublicSite && (
        <div
          className={`sticky top-0 z-40 w-full border-b border-white/15 text-white shadow-md dark:border-[#26382E] ${
            isSellerMode
              ? "bg-gradient-to-r from-[#0C3B2E] via-[#14532D] to-[#2E7D32] dark:from-[#081F17] dark:via-[#0E3122] dark:to-[#174A31]"
              : "bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] dark:from-[#0F2A1B] dark:via-[#163E28] dark:to-[#1F5638]"
          }`}
        >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2">
            <KisanLogo
              className="h-9 w-9 shrink-0 sm:h-10 sm:w-10"
              alt="MeKisan OS"
              glow={false}
            />
            <div className="flex min-w-0 items-center leading-none">
              <span className="truncate text-[17px] font-bold leading-[1.3] tracking-tight text-white sm:text-[18px]">
                MeKisan OS
              </span>
              {isSellerMode ? (
                <span className="ml-1.5 shrink-0 rounded-full bg-[#FDD835] px-2 py-0.5 text-[10px] font-medium leading-[1.2] text-[#142815]">
                  SELLER
                </span>
              ) : (
                <span className="ml-1.5 hidden shrink-0 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium leading-[1.2] text-[#DCEDC8] sm:inline-block">
                  AI
                </span>
              )}
            </div>
          </Link>

          {/* Desktop & Tablet Navigation */}
          {isUnlocked && (
            <nav
              aria-label="Desktop Navigation"
              className="hidden items-center gap-1 lg:flex"
            >
              {DESKTOP_NAV.map((item) => {
                const isActive =
                  item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                      isActive
                        ? "bg-white text-[#1B5E20] shadow-sm dark:bg-[#8BC34A] dark:text-[#0B120E]"
                        : "text-white/85 hover:bg-white/15 hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          )}

          <div className="flex shrink-0 items-center gap-1.5">
            <HeaderControls
              onOpenNotifications={isUnlocked ? () => setNotifModalOpen(true) : undefined}
            />
          </div>
        </div>
        </div>
      )}

      {/* Live Zomato-Style In-App Push Alert Banner */}
      {!isPublicPath && toastAlert && (isUnlocked || toastAlert.isAdminPush) && (
        <div className="fixed inset-x-0 top-16 z-50 mx-auto max-w-md px-3 sm:px-4 animate-in fade-in slide-in-from-top-3">
          <div
            className={`rounded-2xl border-2 p-3.5 shadow-2xl ${
              toastAlert.badge === "URGENT" || toastAlert.badge === "KYC_REJECTED"
                ? "border-rose-500 bg-white text-[#142815] dark:bg-[#1E1418] dark:text-[#F1F5F2]"
                : toastAlert.isAdminPush
                ? "border-[#FDD835] bg-gradient-to-br from-white to-[#F7FBF3] text-[#142815] dark:from-[#132219] dark:to-[#0D1A12] dark:text-[#F1F5F2]"
                : "border-[#8BC34A] bg-white text-[#142815] dark:border-[#8BC34A]/60 dark:bg-[#14221A] dark:text-[#F1F5F2]"
            }`}
          >
            <div className="flex items-start gap-2.5">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  toastAlert.badge === "URGENT" || toastAlert.badge === "KYC_REJECTED"
                    ? "bg-rose-600 text-white"
                    : "bg-[#1B5E20] text-[#FDD835] dark:bg-[#8BC34A] dark:text-[#0B120E]"
                }`}
              >
                <BellRing className="h-5 w-5" />
              </div>
              <Link
                href={toastAlert.href}
                onClick={() => {
                  if (toastAlert.href === "/seller" && isSeller) {
                    setAppMode("seller");
                  }
                  dismissToastAlert();
                }}
                className="min-w-0 flex-1"
              >
                <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                  {toastAlert.badge && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                        toastAlert.badge === "URGENT" || toastAlert.badge === "KYC_REJECTED"
                          ? "bg-rose-600 text-white"
                          : toastAlert.badge === "PROMO" || toastAlert.badge === "INCENTIVE"
                          ? "bg-[#FDD835] text-[#142815]"
                          : "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-200"
                      }`}
                    >
                      {toastAlert.badge.replace(/_/g, " ")}
                    </span>
                  )}
                  <span className="text-[10px] font-bold text-gray-400">ME-KISAN OS • LIVE</span>
                </div>
                <p className="text-sm font-extrabold leading-snug text-[#1B5E20] dark:text-[#8BC34A]">
                  {toastAlert.title}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs font-medium leading-relaxed text-gray-700 dark:text-gray-200">
                  {toastAlert.body}
                </p>
                {toastAlert.ctaLabel && (
                  <span className="mt-2 inline-flex items-center rounded-lg bg-[#1B5E20] px-2.5 py-1 text-[11px] font-black text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                    {toastAlert.ctaLabel} →
                  </span>
                )}
              </Link>
              <button
                type="button"
                onClick={dismissToastAlert}
                aria-label="Dismiss notification"
                className="rounded-full p-1 text-gray-500 hover:bg-gray-100 dark:hover:bg-[#0B120E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Fluid Responsive Container */}
      <main
        className={
          isFullBleedPublicSite
            ? "w-full flex-1"
            : `mx-auto w-full max-w-6xl flex-1 lg:px-6 ${
                isUnlocked ? "pb-24 lg:pb-10" : "pb-8"
              }`
        }
      >
        <div className="min-h-full bg-transparent">
          <AuthOnboardingGate>{children}</AuthOnboardingGate>
        </div>
      </main>

      {/* Global / Per-App Maintenance Mode Blocking Overlay */}
      {appConfigStatus?.maintenanceMode && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-gradient-to-br from-[#0F2919] via-[#14532D] to-[#1B5E20] p-5 text-white">
          <div className="w-full max-w-md rounded-[28px] border border-white/15 bg-white/10 p-6 text-center backdrop-blur-md shadow-2xl space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FDD835] text-[#142815] shadow-lg">
              <Wrench className="h-8 w-8" />
            </div>
            <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-[#FDD835]">
              {appConfigStatus.app === "seller" ? "SELLER APP" : "BUYER APP"} • MAINTENANCE MODE
            </span>
            <h2 className="text-xl font-black leading-tight">
              System Maintenance in Progress
            </h2>
            <p className="text-sm font-medium leading-relaxed text-emerald-50">
              {appConfigStatus.maintenanceMessage ||
                "Me-Kisan OS is currently undergoing scheduled maintenance. Please check back shortly."}
            </p>
            {appConfigStatus.maintenanceEndsAt && (
              <p className="rounded-xl bg-black/25 px-3 py-2 text-xs font-bold text-[#FDD835]">
                Expected Online:{" "}
                {new Date(appConfigStatus.maintenanceEndsAt).toLocaleString("en-IN")}
              </p>
            )}
            <button
              type="button"
              onClick={() => void refreshAppConfig()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#FDD835] px-5 py-3 text-sm font-black text-[#142815] shadow-md transition active:scale-95"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Check App Status Again</span>
            </button>
          </div>
        </div>
      )}

      {/* Staged Testing Rollout / Mandatory Force Update Overlay */}
      {!appConfigStatus?.maintenanceMode &&
        appConfigStatus?.updateAvailable &&
        (appConfigStatus.isForceUpdate ||
          dismissedUpdateVer !== appConfigStatus.latestVersion) && (
          <div className="fixed inset-0 z-[85] flex items-end justify-center bg-black/70 p-4 backdrop-blur-[2px] sm:items-center">
            <div className="w-full max-w-md rounded-[28px] border border-[#CBE0C4] bg-white p-5 text-[#142815] shadow-2xl dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                      appConfigStatus.isForceUpdate
                        ? "bg-rose-600 text-white"
                        : "bg-[#1B5E20] text-[#FDD835] dark:bg-[#8BC34A] dark:text-[#0B120E]"
                    }`}
                  >
                    {appConfigStatus.rolloutMode === "testing" ? (
                      <FlaskConical className="h-6 w-6" />
                    ) : (
                      <Download className="h-6 w-6" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                          appConfigStatus.isForceUpdate
                            ? "bg-rose-600 text-white"
                            : "bg-indigo-600 text-white"
                        }`}
                      >
                        {appConfigStatus.isForceUpdate
                          ? "Mandatory Update"
                          : appConfigStatus.rolloutMode === "testing"
                          ? "Beta / Test Rollout"
                          : "Update Available"}
                      </span>
                      <span className="text-[11px] font-mono font-bold text-gray-500">
                        v{appConfigStatus.currentVersion || "1.0.0"} → v{appConfigStatus.latestVersion}
                      </span>
                    </div>
                    <h3 className="text-base font-black leading-snug">
                      {appConfigStatus.updateTitle || "New Me-Kisan OS Update Available"}
                    </h3>
                  </div>
                </div>
                {!appConfigStatus.isForceUpdate && (
                  <button
                    type="button"
                    onClick={() => {
                      setDismissedUpdateVer(appConfigStatus.latestVersion);
                      try {
                        sessionStorage.setItem(
                          "kisan_dismissed_update_ver",
                          appConfigStatus.latestVersion
                        );
                      } catch {}
                    }}
                    aria-label="Later"
                    className="rounded-full bg-gray-100 p-1.5 text-gray-500 dark:bg-[#0B120E]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <p className="rounded-2xl bg-[#F5F9F3] p-3.5 text-xs font-medium leading-relaxed text-gray-700 dark:bg-[#0B120E] dark:text-gray-300">
                {appConfigStatus.updateNotes ||
                  "Performance improvements, bug fixes, and latest features."}
              </p>

              <div className="flex gap-2.5">
                {!appConfigStatus.isForceUpdate && (
                  <button
                    type="button"
                    onClick={() => {
                      setDismissedUpdateVer(appConfigStatus.latestVersion);
                      try {
                        sessionStorage.setItem(
                          "kisan_dismissed_update_ver",
                          appConfigStatus.latestVersion
                        );
                      } catch {}
                    }}
                    className="flex-1 rounded-2xl border border-gray-200 py-3 text-xs font-extrabold text-gray-600 dark:border-[#26382E] dark:text-gray-300"
                  >
                    Later
                  </button>
                )}
                <button
                  type="button"
                  disabled={reloadingUpdate}
                  onClick={() => void handleApplyAppUpdate()}
                  className={`flex-1 inline-flex items-center justify-center gap-2 rounded-2xl py-3 text-xs font-black text-white shadow-md ${
                    appConfigStatus.isForceUpdate
                      ? "bg-rose-600 hover:bg-rose-700"
                      : "bg-[#1B5E20] hover:bg-[#14532D] dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  }`}
                >
                  <Download className="h-4 w-4" />
                  <span>{reloadingUpdate ? "Updating..." : "Update Now"}</span>
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Mobile & Small Tablet Bottom Navigation */}
      {!isFullBleedPublicSite && isUnlocked && <BottomNav />}
      {!isFullBleedPublicSite && isUnlocked && (
        <NotificationModal open={notifModalOpen} onClose={() => setNotifModalOpen(false)} />
      )}
    </div>
  );
}
