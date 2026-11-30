"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  ScanLine,
  Droplets,
  TrendingUp,
  CalendarCheck,
  Bot,
  User,
} from "lucide-react";
import { useKisan } from "@/context/KisanContext";
import BottomNav from "./BottomNav";
import HeaderControls from "./HeaderControls";
import AuthOnboardingGate from "./AuthOnboardingGate";
import KisanLogo from "./KisanLogo";
import LaunchSplash from "./LaunchSplash";

const PUBLIC_PATHS = ["/auth/callback", "/privacy-policy", "/terms"];

export default function MobileShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    t,
    supabaseUser,
    supabaseConfigured,
    onboardingCompleted,
    farmerPhone,
    location,
  } = useKisan();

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

  const DESKTOP_NAV = [
    { href: "/", label: t.navHome, icon: Home },
    { href: "/scan", label: t.navScan, icon: ScanLine },
    { href: "/weather", label: t.catWeather, icon: Droplets },
    { href: "/mandi", label: t.catMandi, icon: TrendingUp },
    { href: "/bookings", label: t.navBookings, icon: CalendarCheck },
    { href: "/ask", label: t.askAiTitle, icon: Bot },
    { href: "/profile", label: t.navProfile, icon: User },
  ];

  return (
    <div className="flex min-h-screen w-full flex-col bg-gradient-to-br from-[#F4FAF0] via-white to-[#ECF6E7] text-[#142815] transition-colors duration-200 dark:from-[#050A07] dark:via-[#0B150F] dark:to-[#07110B] dark:text-[#F1F5F2]">
      <LaunchSplash />
      {/* Global Sticky Top Brand Bar with Kisan OS Name */}
      <div className="sticky top-0 z-40 w-full border-b border-white/15 bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] text-white shadow-md dark:border-[#26382E] dark:from-[#0F2A1B] dark:via-[#163E28] dark:to-[#1F5638]">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 p-1 ring-1 ring-white/25 backdrop-blur-sm dark:bg-[#0D2116]/60 dark:ring-[#8BC34A]/30">
              <KisanLogo
                className="h-full w-full drop-shadow-[0_1px_4px_rgba(255,255,255,0.45)]"
                alt="Kisan OS"
                glow={false}
              />
            </div>
            <div className="leading-none">
              <span className="text-[16px] font-extrabold tracking-tight text-white sm:text-[17px]">
                Kisan OS
              </span>
              <span className="ml-1.5 hidden rounded-full bg-white/15 px-2 py-0.5 text-[9.5px] font-bold text-[#DCEDC8] sm:inline-block">
                AI
              </span>
            </div>
          </Link>

          {/* Desktop & Tablet Navigation (only when unlocked) */}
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

          <HeaderControls />
        </div>
      </div>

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

      {/* Mobile & Small Tablet Bottom Navigation (only when unlocked) */}
      {isUnlocked && <BottomNav />}
    </div>
  );
}
