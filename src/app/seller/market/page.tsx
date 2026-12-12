"use client";

import React from "react";
import PageHeader from "@/components/PageHeader";
import SellerMarketPanel from "@/components/market/SellerMarketPanel";
import { useKisan } from "@/context/KisanContext";
import { getMarketTranslations } from "@/lib/marketTranslations";

export default function SellerMarketPage() {
  const { language } = useKisan();
  const mt = React.useMemo(() => getMarketTranslations(language), [language]);

  return (
    <div className="min-h-screen bg-[#F5FAF3] text-[#142815] dark:bg-[#0B120E] dark:text-[#F1F5F2]">
      <PageHeader
        title={mt.marketSellerTitle}
        subtitle={mt.marketSellerSubtitle}
        backHref="/"
      />
      <div className="mx-auto max-w-3xl px-4 py-4 lg:px-6">
        <SellerMarketPanel />
      </div>
    </div>
  );
}
