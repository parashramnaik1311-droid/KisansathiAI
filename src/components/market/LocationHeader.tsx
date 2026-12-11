"use client";

import React from "react";
import { ArrowLeft, ChevronDown, MapPin, ShoppingCart } from "lucide-react";

interface LocationHeaderProps {
  title: string;
  deliveringToLabel: string;
  addressShort: string;
  cartCount: number;
  showBack?: boolean;
  onBack?: () => void;
  onChangeLocation: () => void;
  onOpenCart: () => void;
}

export default function LocationHeader({
  title,
  deliveringToLabel,
  addressShort,
  cartCount,
  showBack = false,
  onBack,
  onChangeLocation,
  onOpenCart,
}: LocationHeaderProps) {
  return (
    <header className="space-y-2.5 pb-1">
      <div className="flex items-center justify-between gap-3">
        {/* Left slot: circular back button only when pushed */}
        <div className="w-10 shrink-0">
          {showBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DCE8D8] bg-white text-[#142815] shadow-sm transition active:scale-95 dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2]"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          ) : null}
        </div>

        {/* Center: title */}
        <h1 className="ios-page-title text-center text-[#142815] dark:text-[#F1F5F2]">
          {title}
        </h1>

        {/* Right: circular cart button with item-count badge */}
        <button
          type="button"
          onClick={onOpenCart}
          aria-label="Open cart"
          className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#DCE8D8] bg-white text-[#1B5E20] shadow-sm transition hover:bg-[#E8F5E9] active:scale-95 dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
        >
          <ShoppingCart className="h-5 w-5" />
          {cartCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#2E7D32] px-1 text-[11px] font-bold leading-none text-white ring-2 ring-[#F5FAF3] dark:bg-[#8BC34A] dark:text-[#0B120E] dark:ring-[#0B120E]">
              {cartCount > 99 ? "99+" : cartCount}
            </span>
          )}
        </button>
      </div>

      {/* Location selector bar */}
      <button
        type="button"
        onClick={onChangeLocation}
        className="flex w-full items-center justify-center gap-1.5 rounded-full border border-[#DCE8D8] bg-white/90 px-3.5 py-2 text-xs shadow-sm transition hover:border-[#2E7D32] dark:border-[#26382E] dark:bg-[#16221B]"
      >
        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#2E7D32] dark:text-[#8BC34A]" />
        <span className="font-medium text-gray-500 dark:text-gray-400">
          {deliveringToLabel}
        </span>
        <span className="max-w-[200px] truncate font-bold text-[#142815] dark:text-[#F1F5F2]">
          {addressShort}
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#2E7D32] dark:text-[#8BC34A]" />
      </button>
    </header>
  );
}
