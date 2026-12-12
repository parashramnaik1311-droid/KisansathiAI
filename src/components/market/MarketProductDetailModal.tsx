"use client";

import React from "react";
import { ArrowRight, Clock, Heart, ShieldCheck, X } from "lucide-react";
import SafePhoto from "@/components/SafePhoto";
import QuantityStepper from "./QuantityStepper";
import { getLocalizedCategoryName, type MarketProduct } from "@/lib/marketTypes";

interface MarketProductDetailModalProps {
  product: MarketProduct | null;
  quantity: number;
  wishlisted: boolean;
  language: string;
  t: Record<string, string>;
  minsSuffix: string;
  partnerLabel: string;
  inStockLabel: string;
  descriptionLabel: string;
  addToCartLabel: string;
  onClose: () => void;
  onToggleWishlist: () => void;
  onIncrement: () => void;
  onDecrement: () => void;
  onContinueToCart?: () => void;
}

export default function MarketProductDetailModal({
  product,
  quantity,
  wishlisted,
  language,
  t,
  minsSuffix,
  partnerLabel,
  inStockLabel,
  descriptionLabel,
  addToCartLabel,
  onClose,
  onToggleWishlist,
  onIncrement,
  onDecrement,
  onContinueToCart,
}: MarketProductDetailModalProps) {
  if (!product) return null;

  const categoryLabel = getLocalizedCategoryName(
    product.category_slug,
    t,
    {
      name_en: product.category_name_en,
      name_mr: product.category_name_mr,
    },
    language
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]">
        <div className="mb-3 flex items-center justify-between">
          <span className="rounded-full bg-[#E8F5E9] px-3 py-1 text-xs font-bold text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
            {categoryLabel}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleWishlist}
              aria-label="Toggle wishlist"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F7F5] text-gray-600 dark:bg-[#0B120E] dark:text-gray-300"
            >
              <Heart
                className={`h-4 w-4 ${wishlisted ? "fill-rose-500 text-rose-500" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F7F5] text-gray-600 dark:bg-[#0B120E] dark:text-gray-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mb-4 flex h-52 w-full items-center justify-center overflow-hidden rounded-2xl bg-[#F5FAF3] p-4 dark:bg-[#0B120E]">
          <SafePhoto
            src={product.image_url || "/images/carousel/seed.jpg"}
            alt={product.name}
            className="h-full w-full rounded-xl object-contain"
          />
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-xs font-semibold text-[#0369A1] dark:bg-sky-950/60 dark:text-sky-300">
              {product.unit}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-xs font-bold text-[#2E7D32] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
              <Clock className="h-3 w-3" />
              {product.delivery_eta_mins} {minsSuffix}
            </span>
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              • {inStockLabel}
            </span>
          </div>

          <h2 className="text-xl font-bold leading-snug">{product.name}</h2>

          <div className="flex items-center gap-2 rounded-2xl border border-[#DCE8D8] bg-[#F5FAF3] px-3 py-2 text-xs font-semibold text-[#1B5E20] dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#A5D6A7]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>{product.fulfillment_label || partnerLabel}</span>
          </div>

          {product.description && (
            <div className="pt-1">
              <p className="text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {descriptionLabel}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
                {product.description}
              </p>
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#E2EDE0] pt-4 dark:border-[#26382E]">
          <div>
            <p className="text-xs text-gray-500 dark:text-gray-400">{t.marketPriceLabel}</p>
            <p className="text-2xl font-extrabold text-[#142815] dark:text-[#F1F5F2]">
              ₹{Number(product.price).toFixed(0)}
            </p>
          </div>

          {quantity > 0 ? (
            <div className="flex items-center gap-2.5">
              <QuantityStepper
                size="md"
                quantity={quantity}
                onIncrement={onIncrement}
                onDecrement={onDecrement}
              />
              {onContinueToCart && (
                <button
                  type="button"
                  onClick={onContinueToCart}
                  className="ios-btn-primary bg-[#142815] px-4 text-xs text-white shadow-sm transition hover:bg-black active:scale-95 dark:bg-[#8BC34A] dark:text-[#0B120E]"
                >
                  <span>{t.marketContinueToCartBtn}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onIncrement}
              className="ios-btn-primary bg-[#2E7D32] px-6 text-white shadow-sm transition hover:bg-[#1B5E20] active:scale-95 dark:bg-[#8BC34A] dark:text-[#0B120E]"
            >
              {addToCartLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
