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
} from "lucide-react";
import { useKisan } from "@/context/KisanContext";
import BottomNav from "./BottomNav";
import HeaderControls from "./HeaderControls";
import AuthOnboardingGate from "./AuthOnboardingGate";
import KisanLogo from "./KisanLogo";
import LaunchSplash from "./LaunchSplash";
import NotificationModal from "./NotificationModal";

const PUBLIC_PATHS = ["/auth/callback", "/privacy-policy", "/terms"];

export default function MobileShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [notifModalOpen, setNotifModalOpen] = useState(false);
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
  } = useKisan();

  useEffect(() => {
    if (!toastAlert) return;
    const durationMs = toastAlert.isAdminPush ? 16000 : 7500;
    const timer = window.setTimeout(() => dismissToastAlert(), durationMs);
    return () => window.clearTimeout(timer);
  }, [toastAlert, dismissToastAlert]);

  const isPublicPath = PUBLIC_PATHS.some((p) => pathname.startsWith(p));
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
        className={`mx-auto w-full max-w-6xl flex-1 lg:px-6 ${
          isUnlocked ? "pb-24 lg:pb-10" : "pb-8"
        }`}
      >
        <div className="min-h-full bg-transparent">
          <AuthOnboardingGate>{children}</AuthOnboardingGate>
        </div>
      </main>

      {/* Mobile & Small Tablet Bottom Navigation */}
      {isUnlocked && <BottomNav />}
      {isUnlocked && (
        <NotificationModal open={notifModalOpen} onClose={() => setNotifModalOpen(false)} />
      )}
    </div>
  );
}
