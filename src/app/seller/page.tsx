"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import SellerHubPanel from "@/components/SellerHubPanel";
import { useKisan } from "@/context/KisanContext";

export default function SellerHubPage() {
  const router = useRouter();
  const { t, isSeller, appMode, authLoading } = useKisan();

  useEffect(() => {
    if (!authLoading && (!isSeller || appMode !== "seller")) {
      router.replace("/");
    }
  }, [authLoading, isSeller, appMode, router]);

  if (authLoading || !isSeller || appMode !== "seller") {
    return null;
  }

  return (
    <div className="bg-transparent text-[#142815] dark:text-[#F1F5F2]">
      <PageHeader
        title={t.tabEnquiries}
        subtitle={t.sellerEnquiriesSubtitle}
        backHref="/"
      />
      <div className="px-4 pt-4 lg:px-0">
        <SellerHubPanel enquiriesOnly />
      </div>
    </div>
  );
}
