"use client";

import React from "react";
import {
  Apple,
  Carrot,
  FlaskConical,
  LayoutGrid,
  Milk,
  ShieldCheck,
  Sprout,
  Wheat,
  Wrench,
} from "lucide-react";
import type { MarketCategory } from "@/lib/marketTypes";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  sprout: Sprout,
  "flask-conical": FlaskConical,
  "shield-check": ShieldCheck,
  wrench: Wrench,
  wheat: Wheat,
  carrot: Carrot,
  apple: Apple,
  milk: Milk,
  all: LayoutGrid,
};

interface CategoryChipProps {
  category?: MarketCategory;
  label: string;
  selected: boolean;
  onSelect: () => void;
  isAll?: boolean;
}

export default function CategoryChip({
  category,
  label,
  selected,
  onSelect,
  isAll = false,
}: CategoryChipProps) {
  const iconKey = isAll ? "all" : category?.icon_name || "sprout";
  const Icon = ICON_MAP[iconKey] || Sprout;

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group flex shrink-0 flex-col items-center gap-1.5 focus:outline-none"
    >
      <div
        style={
          !selected && category?.tint_bg
            ? { backgroundColor: category.tint_bg }
            : undefined
        }
        className={`flex h-14 w-14 items-center justify-center rounded-full transition-all duration-150 ${
          selected
            ? "bg-[#E8F5E9] text-[#1B5E20] ring-2 ring-[#2E7D32] ring-offset-2 ring-offset-[#F5FAF3] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A] dark:ring-[#8BC34A] dark:ring-offset-[#0B120E]"
            : "bg-[#E8F5E9] text-[#1B5E20] shadow-sm group-hover:scale-105 dark:bg-[#16221B] dark:text-[#A5D6A7] dark:ring-1 dark:ring-[#26382E]"
        }`}
      >
        <Icon className="h-6 w-6" />
      </div>
      <span
        className={`max-w-[72px] truncate text-center text-[11px] leading-tight ${
          selected
            ? "font-bold text-[#1B5E20] dark:text-[#8BC34A]"
            : "font-medium text-[#142815]/80 dark:text-[#F1F5F2]/80"
        }`}
      >
        {label}
      </span>
    </button>
  );
}
