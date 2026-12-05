"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ShoppingBag, Sparkles } from "lucide-react";

interface CarouselEntry {
  id: string;
  emoji: string;
  badge: { mr: string; hi: string; en: string };
  title: { mr: string; hi: string; en: string };
  subtitle: { mr: string; hi: string; en: string };
  gradient: string;
  href: string;
}

const CAROUSEL_ITEMS: CarouselEntry[] = [
  {
    id: "fertilizer",
    emoji: "🧪",
    badge: { mr: "खते", hi: "खाद / उर्वरक", en: "Fertilizers" },
    title: {
      mr: "खते — युरिया, DAP, NPK व पोटॅश",
      hi: "खाद — यूरिया, DAP, NPK व पोटाश",
      en: "Fertilizers — Urea, DAP & NPK",
    },
    subtitle: {
      mr: "क्लिक करा आणि खते विकणारी जवळची अधिकृत दुकाने पहा",
      hi: "क्लिक करें और खाद बेचने वाली नजदीकी दुकानें देखें",
      en: "Tap to view only shops that list Fertilizers",
    },
    gradient: "from-[#14532D] via-[#1B5E20] to-[#2E7D32]",
    href: `/bookings?from=carousel&catFilter=fertilizer&label=${encodeURIComponent("खते (Fertilizers)")}`,
  },
  {
    id: "seed",
    emoji: "🌱",
    badge: { mr: "बियाणे", hi: "बीज", en: "Seeds" },
    title: {
      mr: "प्रमाणित बियाणे (Seeds)",
      hi: "प्रमाणित बीज (Certified Seeds)",
      en: "Certified Crop & Vegetable Seeds",
    },
    subtitle: {
      mr: "सोयाबीन, कापूस, कांदा, टोमॅटो बियाणे असलेली दुकाने पहा",
      hi: "सोयाबीन, कपास, प्याज व सब्जी बीज वाली दुकानें देखें",
      en: "Tap to view only shops that list Seeds",
    },
    gradient: "from-[#1B5E20] via-[#2E7D32] to-[#4F9A36]",
    href: `/bookings?from=carousel&catFilter=seed&label=${encodeURIComponent("बियाणे (Seeds)")}`,
  },
  {
    id: "medicine",
    emoji: "💊",
    badge: { mr: "कीटकनाशक", hi: "कीटनाशक", en: "Pesticides" },
    title: {
      mr: "कीटकनाशक व बुरशीनाशक औषधे",
      hi: "कीटनाशक व फफूंदनाशक दवाइयाँ",
      en: "Pesticides & Crop Protection",
    },
    subtitle: {
      mr: "फवारणीची कीटकनाशके उपलब्ध असलेली कृषी केंद्रे पहा",
      hi: "छिड़काव कीटनाशक रखने वाले कृषि केंद्र देखें",
      en: "Tap to view only shops listing Pesticides",
    },
    gradient: "from-[#0F3D24] via-[#1B5E20] to-[#00695C]",
    href: `/bookings?from=carousel&catFilter=medicine&label=${encodeURIComponent("कीटकनाशक (Pesticides)")}`,
  },
  {
    id: "neem_oil",
    emoji: "🌿",
    badge: { mr: "निम ऑईल", hi: "नीम ऑयल", en: "Neem Oil" },
    title: {
      mr: "निम ऑईल (Neem Oil • Azadirachtin)",
      hi: "नीम ऑयल (Neem Oil • जैविक नियंत्रण)",
      en: "Neem Oil — Pure Botanical Spray",
    },
    subtitle: {
      mr: "निम ऑईल लिस्ट केलेली मोजकी आणि खात्रीशीर दुकाने पहा",
      hi: "नीम ऑयल उपलब्ध रखने वाली विक्रेता दुकानें देखें",
      en: "Tap to view only shops that list Neem Oil",
    },
    gradient: "from-[#1D4ED8] via-[#1B5E20] to-[#15803D]",
    href: `/bookings?from=carousel&product=${encodeURIComponent("neem oil")}&aliases=${encodeURIComponent(
      "neem,azadirachtin,निम,निंबोळी,नीम"
    )}&label=${encodeURIComponent("निम ऑईल (Neem Oil)")}`,
  },
  {
    id: "organic",
    emoji: "🪴",
    badge: { mr: "ऑर्गॅनिक औषध", hi: "जैविक औषध", en: "Organic Bio" },
    title: {
      mr: "ऑर्गॅनिक / सेंद्रिय औषध व जैविक उत्पादने",
      hi: "ऑर्गेनिक / जैविक दवाइयाँ व बायो उत्पाद",
      en: "Organic Medicine & Bio Inputs",
    },
    subtitle: {
      mr: "रासायनिक मुक्त सेंद्रिय औषधे उपलब्ध असलेली दुकाने पहा",
      hi: "जैविक औषधि रखने वाली दुकानें देखें",
      en: "Tap to view only shops with Organic products",
    },
    gradient: "from-[#14532D] via-[#226E2F] to-[#558B2F]",
    href: `/bookings?from=carousel&catFilter=organic&label=${encodeURIComponent("ऑर्गॅनिक औषध (Organic)")}`,
  },
  {
    id: "pump",
    emoji: "🎒",
    badge: { mr: "फवारणी पंप", hi: "स्प्रे पंप", en: "Spray Pumps" },
    title: {
      mr: "बॅटरी व पॉवर फवारणी पंप (Sprayers)",
      hi: "बैटरी व पावर स्प्रे पंप",
      en: "Battery & Power Spray Pumps",
    },
    subtitle: {
      mr: "स्प्रे पंप व नोझल किट विकणारी दुकाने पहा",
      hi: "स्प्रे पंप बेचने वाली दुकानें देखें",
      en: "Tap to view only shops listing Spray Pumps",
    },
    gradient: "from-[#0D47A1] via-[#1565C0] to-[#1B5E20]",
    href: `/bookings?from=carousel&catFilter=pump&label=${encodeURIComponent("फवारणी पंप (Spray Pumps)")}`,
  },
  {
    id: "tool",
    emoji: "🛠️",
    badge: { mr: "फार्म टूल्स", hi: "कृषि औजार", en: "Farm Tools" },
    title: {
      mr: "शेती अवजारे व फार्म टूल्स (Farm Tools)",
      hi: "खेती के औजार व फार्म टूल्स",
      en: "Farm Tools & Agri Equipment",
    },
    subtitle: {
      mr: "विळा, खुरपे, फावडे, ताडपत्री, छाटणी कात्री असलेली दुकाने पहा",
      hi: "कृषि औजार व उपकरण रखने वाली दुकानें देखें",
      en: "Tap to view only shops listing Farm Tools",
    },
    gradient: "from-[#7C2D12] via-[#9A3412] to-[#14532D]",
    href: `/bookings?from=carousel&catFilter=tool&label=${encodeURIComponent("फार्म टूल्स (Farm Tools)")}`,
  },
];

export default function HomeAgriCarousel({ language }: { language: string }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const langKey = (language === "mr" || language === "hi" ? language : "en") as "mr" | "hi" | "en";

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % CAROUSEL_ITEMS.length);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [paused]);

  const item = CAROUSEL_ITEMS[activeIndex];
  const headingText =
    langKey === "mr"
      ? "कृषी निविष्ठा व टूल्स निवडा"
      : langKey === "hi"
      ? "कृषि उत्पाद व टूल्स चुनें"
      : "Shop Agri Inputs & Farm Tools";
  const ctaText =
    langKey === "mr"
      ? "उपलब्ध दुकाने पहा"
      : langKey === "hi"
      ? "उपलब्ध दुकानें देखें"
      : "View Matching Shops";

  return (
    <section
      className="px-4 pt-5 lg:px-6"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h2 className="ios-section-heading flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-[#2E7D32] dark:text-[#8BC34A]" />
          <span>{headingText}</span>
        </h2>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setActiveIndex((prev) => (prev - 1 + CAROUSEL_ITEMS.length) % CAROUSEL_ITEMS.length)
            }
            aria-label="Previous item"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-[#DCE8D8] bg-white text-[#14532D] shadow-sm hover:bg-[#F1F8E9] dark:border-[#26382E] dark:bg-[#16241C] dark:text-[#8BC34A]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveIndex((prev) => (prev + 1) % CAROUSEL_ITEMS.length)}
            aria-label="Next item"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-[#DCE8D8] bg-white text-[#14532D] shadow-sm hover:bg-[#F1F8E9] dark:border-[#26382E] dark:bg-[#16241C] dark:text-[#8BC34A]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Active Single-Item Carousel Slide */}
      <Link
        href={item.href}
        className={`group relative block overflow-hidden rounded-[24px] bg-gradient-to-br ${item.gradient} p-4 sm:p-5 text-white shadow-card transition-all duration-300 hover:brightness-105`}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-[#FDD835] px-2.5 py-0.5 text-[11px] font-black text-[#142815]">
                {item.badge[langKey]}
              </span>
              <span className="text-[11px] font-bold text-white/80">
                {activeIndex + 1} / {CAROUSEL_ITEMS.length}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-black leading-snug text-white">
              {item.title[langKey]}
            </h3>
            <p className="text-xs font-medium leading-relaxed text-emerald-50/90 line-clamp-2">
              {item.subtitle[langKey]}
            </p>
            <span className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-extrabold text-[#14532D] shadow-sm transition group-hover:translate-x-0.5">
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>{ctaText}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </span>
          </div>

          <div className="flex h-20 w-20 sm:h-24 sm:w-24 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm text-4xl sm:text-5xl shadow-inner border border-white/20">
            <span aria-hidden="true">{item.emoji}</span>
          </div>
        </div>
      </Link>

      {/* Quick Select Pills / Dots */}
      <div className="no-scrollbar mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1">
        {CAROUSEL_ITEMS.map((entry, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                isActive
                  ? "bg-[#1B5E20] text-[#FDD835] shadow-sm dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  : "border border-[#DCE8D8] bg-white text-gray-700 hover:bg-[#F1F8E9] dark:border-[#26382E] dark:bg-[#16241C] dark:text-gray-200"
              }`}
            >
              <span>{entry.emoji}</span>
              <span>{entry.badge[langKey]}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
