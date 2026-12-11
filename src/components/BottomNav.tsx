"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  ScanLine,
  User,
  Store,
  ShoppingBag,
  ShoppingBasket,
  MessageSquare,
} from "lucide-react";
import { useKisan } from "@/context/KisanContext";

export default function BottomNav() {
  const pathname = usePathname();
  const { t, isSeller, appMode } = useKisan();

  const isSellerMode = isSeller && appMode === "seller";

  const NAV_ITEMS = isSellerMode
    ? [
        { href: "/", label: t.navSellerHub, icon: Store },
        { href: "/market", label: t.navMarket, icon: ShoppingBasket },
        { href: "/seller", label: t.tabEnquiries, icon: MessageSquare },
        { href: "/orders", label: t.myOrdersLabel, icon: ShoppingBag },
        { href: "/profile", label: t.navProfile, icon: User },
      ]
    : [
        { href: "/", label: t.navHome, icon: Home },
        { href: "/market", label: t.navMarket, icon: ShoppingBasket },
        { href: "/scan", label: t.navScan, icon: ScanLine },
        { href: "/orders", label: t.myOrdersLabel, icon: ShoppingBag },
        { href: "/profile", label: t.navProfile, icon: User },
      ];

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-lg justify-center px-3 pb-3 lg:hidden">
      <nav
        aria-label="Main Navigation"
        className="pointer-events-auto flex w-full items-center justify-between rounded-[26px] bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-3 py-2.5 shadow-nav dark:border dark:border-[#26382E] dark:from-[#0F2A1B] dark:via-[#163E28] dark:to-[#1F5638]"
      >
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : item.href === "/market"
              ? pathname === "/market" || pathname.startsWith("/market/") || pathname.startsWith("/seller/market")
              : item.href === "/seller"
              ? pathname === "/seller"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center justify-center gap-1.5 rounded-full transition-all duration-200 ${
                isActive
                  ? "bg-gradient-to-r from-white to-[#E8F5E9] px-4 py-2 text-[#14532D] shadow-sm dark:from-[#9CCC65] dark:to-[#689F38] dark:text-[#0B120E]"
                  : "px-3.5 py-2 text-white/85 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" strokeWidth={isActive ? 2.4 : 2} />
              {isActive ? (
                <span className="text-[11px] font-medium leading-[1.2] tracking-tight">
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
