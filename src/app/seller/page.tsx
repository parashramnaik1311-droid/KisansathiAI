"use client";

import React from "react";
import PageHeader from "@/components/PageHeader";
import SellerHubPanel from "@/components/SellerHubPanel";
import { useKisan } from "@/context/KisanContext";

export default function SellerHubPage() {
  const { t } = useKisan();

  return (
    <div className="bg-transparent text-[#142815] dark:text-[#F1F5F2]">
      <PageHeader
        title={t.sellerHubTitle}
        subtitle={t.sellerHubSubtitle}
        backHref="/profile"
      />
      <div className="px-4 pt-4 lg:px-0">
        <SellerHubPanel />
      </div>
    </div>
  );
}
