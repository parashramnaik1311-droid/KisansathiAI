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
    const timer = window.setTimeout(() => dismissToastAlert(), 6500);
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

  const handleModeSwitch = () => {
    const nextMode: "buyer" | "seller" = isSellerMode ? "buyer" : "seller";
    setAppMode(nextMode);
    if (pathname !== "/" && pathname !== "/profile") {
      router.replace("/");
    }
  };

  const DESKTOP_NAV = isSellerMode
    ? [
        { href: "/", label: "Seller Hub", icon: Store },
        { href: "/seller", label: t.tabAllIncoming, icon: CalendarCheck },
        { href: "/bookings", label: t.catBookings, icon: ShoppingBag },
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
        { href: "/orders", label: "My Orders", icon: ShoppingBag },
        { href: "/ask", label: t.askAiTitle, icon: Bot },
        { href: "/profile", label: t.navProfile, icon: User },
      ];

  return (
    <div className="flex min-h-screen w-full flex-col bg-gradient-to-br from-[#F4FAF0] via-white to-[#ECF6E7] text-[#142815] transition-colors duration-200 dark:from-[#050A07] dark:via-[#0B150F] dark:to-[#07110B] dark:text-[#F1F5F2]">
      <LaunchSplash />

      {/* Global Sticky Top Brand Bar with Kisan OS Name & Role Switcher */}
      <div
        className={`sticky top-0 z-40 w-full border-b border-white/15 text-white shadow-md dark:border-[#26382E] ${
          isSellerMode
            ? "bg-gradient-to-r from-[#0C3B2E] via-[#14532D] to-[#2E7D32] dark:from-[#081F17] dark:via-[#0E3122] dark:to-[#174A31]"
            : "bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] dark:from-[#0F2A1B] dark:via-[#163E28] dark:to-[#1F5638]"
        }`}
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <KisanLogo
              className="h-10 w-10 shrink-0"
              alt="MeKisan OS"
              glow={false}
            />
            <div className="leading-none">
              <span className="text-[16px] font-extrabold tracking-tight text-white sm:text-[17px]">
                MeKisan OS
              </span>
              {isSellerMode ? (
                <span className="ml-1.5 inline-block rounded-full bg-[#FDD835] px-2 py-0.5 text-[9.5px] font-extrabold text-[#142815]">
                  SELLER
                </span>
              ) : (
                <span className="ml-1.5 hidden rounded-full bg-white/15 px-2 py-0.5 text-[9.5px] font-bold text-[#DCEDC8] sm:inline-block">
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

          <div className="flex items-center gap-1.5">
            {isUnlocked && isSeller && (
              <button
                type="button"
                onClick={handleModeSwitch}
                className={`inline-flex h-9 items-center gap-1 rounded-full px-2.5 text-[11px] font-extrabold shadow-sm transition active:scale-95 ${
                  isSellerMode
                    ? "bg-white text-[#14532D] hover:bg-[#E8F5E9]"
                    : "bg-[#FDD835] text-[#142815] hover:brightness-95"
                }`}
              >
                {isSellerMode ? (
                  <>
                    <ShoppingBag className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Buyer Mode</span>
                    <span className="sm:hidden">Buy</span>
                  </>
                ) : (
                  <>
                    <Store className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Seller Mode</span>
                    <span className="sm:hidden">Seller</span>
                  </>
                )}
              </button>
            )}
            <HeaderControls
              onOpenNotifications={isUnlocked ? () => setNotifModalOpen(true) : undefined}
            />
          </div>
        </div>
      </div>

      {/* Live In-App Toast Notification Banner */}
      {isUnlocked && toastAlert && (
        <div className="fixed inset-x-0 top-16 z-50 mx-auto max-w-md px-4">
          <div className="flex items-start gap-2.5 rounded-2xl border-2 border-[#8BC34A] bg-white p-3 text-[#142815] shadow-2xl dark:border-[#8BC34A]/60 dark:bg-[#14221A] dark:text-[#F1F5F2]">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/40 dark:text-[#8BC34A]">
              <BellRing className="h-4 w-4" />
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
              <p className="truncate text-xs font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                {toastAlert.title}
              </p>
              <p className="line-clamp-2 text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                {toastAlert.body}
              </p>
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
