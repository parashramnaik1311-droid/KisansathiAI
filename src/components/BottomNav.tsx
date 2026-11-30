"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ScanLine, CalendarCheck, User } from "lucide-react";
import { useKisan } from "@/context/KisanContext";

export default function BottomNav() {
  const pathname = usePathname();
  const { t } = useKisan();

  const NAV_ITEMS = [
    { href: "/", label: t.navHome, icon: Home },
    { href: "/scan", label: t.navScan, icon: ScanLine },
    { href: "/bookings", label: t.navBookings, icon: CalendarCheck },
    { href: "/profile", label: t.navProfile, icon: User },
  ];

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-lg justify-center px-3 pb-3 lg:hidden">
      <nav
        aria-label="Main Navigation"
        className="pointer-events-auto flex w-full items-center justify-between rounded-[26px] bg-gradient-to-r from-[#1B5E20] via-[#2E7D32] to-[#1B5E20] px-3 py-2.5 shadow-nav dark:border dark:border-[#26382E]"
      >
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center justify-center gap-1.5 rounded-full transition-all duration-200 ${
                isActive
                  ? "bg-white px-4 py-2 text-[#1B5E20] shadow-sm dark:bg-[#0B120E] dark:text-[#8BC34A]"
                  : "px-3.5 py-2 text-white/85 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" strokeWidth={isActive ? 2.4 : 2} />
              {isActive ? (
                <span className="text-[12.5px] font-bold tracking-tight">
                  {item.label}
                </span>
              ) : (
                <span className="sr-only">{item.label}</span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
