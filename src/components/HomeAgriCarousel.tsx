"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface CarouselEntry {
  id: string;
  image: string;
  label: { mr: string; hi: string; en: string };
  href: string;
}

const CAROUSEL_ITEMS: CarouselEntry[] = [
  {
    id: "fertilizer",
    image: "/images/carousel/fertilizer.jpg",
    label: {
      mr: "खते (Fertilizers)",
      hi: "खाद / उर्वरक (Fertilizers)",
      en: "Fertilizers",
    },
    href: `/bookings?from=carousel&catFilter=fertilizer&label=${encodeURIComponent("खते (Fertilizers)")}`,
  },
  {
    id: "seed",
    image: "/images/carousel/seed.jpg",
    label: {
      mr: "बियाणे (Seeds)",
      hi: "प्रमाणित बीज (Seeds)",
      en: "Seeds",
    },
    href: `/bookings?from=carousel&catFilter=seed&label=${encodeURIComponent("बियाणे (Seeds)")}`,
  },
  {
    id: "medicine",
    image: "/images/carousel/medicine.jpg",
    label: {
      mr: "कीटकनाशक (Pesticides)",
      hi: "कीटनाशक (Pesticides)",
      en: "Pesticides",
    },
    href: `/bookings?from=carousel&catFilter=medicine&label=${encodeURIComponent("कीटकनाशक (Pesticides)")}`,
  },
  {
    id: "neem_oil",
    image: "/images/carousel/neem-oil.jpg",
    label: {
      mr: "निम ऑईल (Neem Oil)",
      hi: "नीम ऑयल (Neem Oil)",
      en: "Neem Oil",
    },
    href: `/bookings?from=carousel&product=${encodeURIComponent("neem oil")}&aliases=${encodeURIComponent(
      "neem,azadirachtin,निम,निंबोळी,नीम"
    )}&label=${encodeURIComponent("निम ऑईल (Neem Oil)")}`,
  },
  {
    id: "organic",
    image: "/images/carousel/organic.jpg",
    label: {
      mr: "ऑर्गॅनिक औषध (Organic)",
      hi: "जैविक / ऑर्गेनिक औषध",
      en: "Organic Medicine",
    },
    href: `/bookings?from=carousel&catFilter=organic&label=${encodeURIComponent("ऑर्गॅनिक औषध (Organic)")}`,
  },
  {
    id: "pump",
    image: "/images/carousel/pump.jpg",
    label: {
      mr: "फवारणी पंप (Spray Pumps)",
      hi: "स्प्रे पंप (Spray Pumps)",
      en: "Spray Pumps",
    },
    href: `/bookings?from=carousel&catFilter=pump&label=${encodeURIComponent("फवारणी पंप (Spray Pumps)")}`,
  },
  {
    id: "tool",
    image: "/images/carousel/tool.jpg",
    label: {
      mr: "फार्म टूल्स (Farm Tools)",
      hi: "कृषि औजार (Farm Tools)",
      en: "Farm Tools",
    },
    href: `/bookings?from=carousel&catFilter=tool&label=${encodeURIComponent("फार्म टूल्स (Farm Tools)")}`,
  },
  {
    id: "vet",
    image: "/images/carousel/vet.jpg",
    label: {
      mr: "पशुखाद्य व दुग्धपूरक (Vet & Dairy)",
      hi: "पशु आहार व डेयरी सप्लीमेंट",
      en: "Vet & Dairy Supplements",
    },
    href: `/bookings?from=carousel&catFilter=vet&label=${encodeURIComponent(
      "पशुखाद्य व दुग्धपूरक (Vet & Dairy)"
    )}`,
  },
];

export default function HomeAgriCarousel({ language }: { language: string }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const langKey = (language === "mr" || language === "hi" ? language : "en") as "mr" | "hi" | "en";

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % CAROUSEL_ITEMS.length);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [paused]);

  const goPrev = () =>
    setActiveIndex((prev) => (prev - 1 + CAROUSEL_ITEMS.length) % CAROUSEL_ITEMS.length);

  const goNext = () => setActiveIndex((prev) => (prev + 1) % CAROUSEL_ITEMS.length);

  return (
    <section
      className="px-4 pt-5 lg:px-6"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => {
        setPaused(true);
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        const startX = touchStartX.current;
        const endX = e.changedTouches[0]?.clientX ?? null;
        if (startX !== null && endX !== null) {
          const delta = endX - startX;
          if (delta > 36) goPrev();
          else if (delta < -36) goNext();
        }
        touchStartX.current = null;
        setPaused(false);
      }}
    >
      <div className="relative h-44 sm:h-52 md:h-56 w-full overflow-hidden rounded-[22px] bg-[#E8F5E9] shadow-card dark:bg-[#16221B]">
        {/* Pure Sliding Image Track */}
        <div
          className="flex h-full w-full transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${activeIndex * 100}%)` }}
        >
          {CAROUSEL_ITEMS.map((entry) => (
            <Link
              key={entry.id}
              href={entry.href}
              aria-label={entry.label[langKey]}
              className="relative block h-full w-full shrink-0"
            >
              <img
                src={entry.image}
                alt={entry.label[langKey]}
                loading="lazy"
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />
              <span className="pointer-events-none absolute bottom-3 left-3.5 rounded-full bg-black/50 px-3 py-1 text-xs font-bold text-white backdrop-blur-sm">
                {entry.label[langKey]}
              </span>
            </Link>
          ))}
        </div>

        {/* Floating Prev / Next Controls */}
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous image"
          className="absolute left-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm transition hover:bg-black/55"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={goNext}
          aria-label="Next image"
          className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm transition hover:bg-black/55"
        >
          <ChevronRight className="h-4 w-4" />
        </button>

        {/* Bottom Dot Indicators */}
        <div className="absolute bottom-3 right-3.5 flex items-center gap-1.5">
          {CAROUSEL_ITEMS.map((entry, idx) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Slide ${idx + 1}: ${entry.label[langKey]}`}
              className={`h-1.5 rounded-full transition-all ${
                idx === activeIndex ? "w-5 bg-white" : "w-1.5 bg-white/55 hover:bg-white/80"
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
