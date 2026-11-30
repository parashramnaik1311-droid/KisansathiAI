"use client";

import React from "react";
import PageHeader from "@/components/PageHeader";
import DiseaseScanner from "@/components/DiseaseScanner";
import { useKisan } from "@/context/KisanContext";

export default function ScanPage() {
  const { t } = useKisan();

  return (
    <div className="bg-white dark:bg-[#0B120E] lg:bg-transparent lg:dark:bg-transparent">
      <PageHeader title={t.scanTitle} subtitle={t.scanSubtitle} />
      <DiseaseScanner />
    </div>
  );
}
