"use client";

import React from "react";
import { Clock, Heart } from "lucide-react";
import SafePhoto from "@/components/SafePhoto";
import QuantityStepper from "./QuantityStepper";
import type { MarketProduct } from "@/lib/marketTypes";

interface ProductCardProps {
  product: MarketProduct;
  quantity: number;
  wishlisted: boolean;
  minsSuffix: string;
  onOpenDetail: () => void;
  onToggleWishlist: (e: React.MouseEvent) => void;
  onIncrement: (e: React.MouseEvent) => void;
  onDecrement: (e: React.MouseEvent) => void;
}

export default function ProductCard({
  product,
  quantity,
  wishlisted,
  minsSuffix,
  onOpenDetail,
  onToggleWishlist,
  onIncrement,
  onDecrement,
}: ProductCardProps) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpenDetail}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenDetail();
        }
      }}
      className="group relative flex flex-col justify-between rounded-[18px] border border-[#E2EDE0] bg-white p-3 text-left shadow-card transition hover:-translate-y-0.5 hover:border-[#A5D6A7] dark:border-[#26382E] dark:bg-[#16221B]"
    >
      {/* Top-right heart wishlist button */}
      <button
        type="button"
        onClick={onToggleWishlist}
        aria-label="Toggle wishlist"
        className="absolute right-2.5 top-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[#F5F7F5] text-gray-500 transition active:scale-90 dark:bg-[#0B120E] dark:text-gray-300"
      >
        <Heart
          className={`h-4 w-4 ${
            wishlisted ? "fill-rose-500 text-rose-500" : ""
          }`}
        />
      </button>

      {/* Centered product image */}
      <div className="mb-2.5 flex h-28 w-full items-center justify-center overflow-hidden rounded-2xl bg-[#F5FAF3] p-2 dark:bg-[#0B120E]">
        <SafePhoto
          src={product.image_url || "/images/carousel/seed.jpg"}
          alt={product.name}
          loading="lazy"
          className="h-full w-full rounded-xl object-contain transition duration-200 group-hover:scale-105"
        />
      </div>

      {/* Quantity/unit light-blue pill + name + ETA */}
      <div className="space-y-1">
        <span className="inline-block rounded-full bg-[#E0F2FE] px-2 py-0.5 text-[11px] font-semibold leading-tight text-[#0369A1] dark:bg-sky-950/60 dark:text-sky-300">
          {product.unit}
        </span>

        <h3 className="line-clamp-2 min-h-[2.4rem] text-sm font-bold leading-snug text-[#142815] dark:text-[#F1F5F2]">
          {product.name}
        </h3>

        <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[#2E7D32] dark:text-[#8BC34A]">
          <Clock className="h-3 w-3 shrink-0" />
          <span>
            {product.delivery_eta_mins} {minsSuffix}
          </span>
        </div>
      </div>

      {/* Price + Circular "+" / Stepper */}
      <div className="mt-2.5 flex items-center justify-between gap-2 pt-1">
        <span className="text-base font-extrabold text-[#142815] dark:text-[#F1F5F2]">
          ₹{Number(product.price).toFixed(0)}
        </span>
        <QuantityStepper
          quantity={quantity}
          onIncrement={onIncrement}
          onDecrement={onDecrement}
        />
      </div>
    </div>
  );
}
