"use client";

import React from "react";
import { Minus, Plus } from "lucide-react";

interface QuantityStepperProps {
  quantity: number;
  onIncrement: (e: React.MouseEvent) => void;
  onDecrement: (e: React.MouseEvent) => void;
  size?: "sm" | "md";
}

export default function QuantityStepper({
  quantity,
  onIncrement,
  onDecrement,
  size = "sm",
}: QuantityStepperProps) {
  if (quantity <= 0) {
    return (
      <button
        type="button"
        onClick={onIncrement}
        aria-label="Add to cart"
        className={`flex items-center justify-center rounded-full bg-[#2E7D32] text-white shadow-sm transition hover:bg-[#1B5E20] active:scale-90 dark:bg-[#8BC34A] dark:text-[#0B120E] ${
          size === "md" ? "h-10 w-10" : "h-8 w-8"
        }`}
      >
        <Plus className={size === "md" ? "h-5 w-5" : "h-4 w-4"} strokeWidth={2.5} />
      </button>
    );
  }

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex items-center rounded-full bg-[#2E7D32] text-white shadow-sm dark:bg-[#8BC34A] dark:text-[#0B120E] ${
        size === "md" ? "h-10 gap-2 px-1.5" : "h-8 gap-1.5 px-1"
      }`}
    >
      <button
        type="button"
        onClick={onDecrement}
        aria-label="Decrease quantity"
        className={`flex items-center justify-center rounded-full bg-white/15 transition active:scale-90 dark:bg-black/15 ${
          size === "md" ? "h-7 w-7" : "h-6 w-6"
        }`}
      >
        <Minus className="h-3.5 w-3.5" strokeWidth={2.5} />
      </button>
      <span
        className={`min-w-[16px] text-center font-bold tabular-nums ${
          size === "md" ? "text-sm" : "text-xs"
        }`}
      >
        {quantity}
      </span>
      <button
        type="button"
        onClick={onIncrement}
        aria-label="Increase quantity"
        className={`flex items-center justify-center rounded-full bg-white/15 transition active:scale-90 dark:bg-black/15 ${
          size === "md" ? "h-7 w-7" : "h-6 w-6"
        }`}
      >
        <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
      </button>
    </div>
  );
}
