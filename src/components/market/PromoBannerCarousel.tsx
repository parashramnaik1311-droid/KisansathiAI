"use client";

import React, { useEffect, useState } from "react";
import SafePhoto from "@/components/SafePhoto";
import type { MarketBanner } from "@/lib/marketTypes";

interface PromoBannerCarouselProps {
  banners: MarketBanner[];
  language: string;
  loading?: boolean;
  onSelectCategorySlug?: (slug: string | null) => void;
}

export default function PromoBannerCarousel({
  banners,
  language,
  loading = false,
  onSelectCategorySlug,
}: PromoBannerCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % banners.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [banners.length]);

  if (loading) {
    return (
      <div className="space-y-2.5">
        <div className="h-40 w-full animate-pulse rounded-[20px] bg-[#E8F5E9] dark:bg-[#16221B]" />
        <div className="flex justify-center gap-1.5">
          <span className="h-2 w-6 rounded-full bg-[#CBE0C4] dark:bg-[#26382E]" />
          <span className="h-2 w-2 rounded-full bg-[#CBE0C4] dark:bg-[#26382E]" />
        </div>
      </div>
    );
  }

  if (banners.length === 0) return null;

  const current = banners[activeIndex % banners.length];
  const isMr = language === "mr";
  const title = (isMr ? current.title_mr : current.title_en) || current.title_en;
  const subtitle =
    (isMr ? current.subtitle_mr : current.subtitle_en) || current.subtitle_en;
  const ctaLabel =
    (isMr ? current.cta_label_mr : current.cta_label_en) || current.cta_label_en;

  return (
    <div className="space-y-2.5">
      <div className="relative flex min-h-[156px] items-center justify-between overflow-hidden rounded-[20px] bg-gradient-to-br from-[#1B5E20] via-[#2E7D32] to-[#4F9A36] p-4 text-white shadow-card dark:from-[#0F2A1B] dark:via-[#163E28] dark:to-[#1F5638]">
        <div className="z-10 flex max-w-[62%] flex-col items-start gap-1.5">
          <h2 className="text-lg font-bold leading-snug text-white sm:text-xl">
            {title}
          </h2>
          {subtitle && (
            <p className="line-clamp-2 text-xs font-medium leading-relaxed text-[#E8F5E9]">
              {subtitle}
            </p>
          )}
          <button
            type="button"
            onClick={() => onSelectCategorySlug?.(current.category_slug)}
            className="mt-2 rounded-full bg-[#142815] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-black active:scale-95 dark:bg-[#8BC34A] dark:text-[#0B120E]"
          >
            {ctaLabel}
          </button>
        </div>

        {/* Product image cutout aligned right */}
        {current.image_url && (
          <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-2xl border-2 border-white/25 bg-white/10 shadow-md sm:h-32 sm:w-32">
            <SafePhoto
              src={current.image_url}
              alt={title}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </div>
        )}
      </div>

      {/* Page indicator dots */}
      {banners.length > 1 && (
        <div className="flex items-center justify-center gap-1.5">
          {banners.map((b, idx) => {
            const active = idx === activeIndex % banners.length;
            return (
              <button
                key={b.id}
                type="button"
                aria-label={`Banner ${idx + 1}`}
                onClick={() => setActiveIndex(idx)}
                className={`h-2 rounded-full transition-all duration-200 ${
                  active
                    ? "w-6 bg-[#2E7D32] dark:bg-[#8BC34A]"
                    : "w-2 bg-[#CBE0C4] dark:bg-[#26382E]"
                }`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
