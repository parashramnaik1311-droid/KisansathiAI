"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  backHref?: string;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
}

export default function PageHeader({
  title,
  subtitle,
  backHref = "/",
  onBack,
  rightSlot,
}: PageHeaderProps) {
  const router = useRouter();

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (
      typeof window !== "undefined" &&
      window.history.length > 1 &&
      document.referrer.startsWith(window.location.origin)
    ) {
      router.back();
      return;
    }
    router.push(backHref);
  };

  return (
    <header className="rounded-b-[24px] bg-gradient-to-br from-[#14532D] via-[#226E2F] to-[#4F9A36] px-4 pb-4 pt-3.5 text-white shadow-md dark:border-b dark:border-[#26382E] dark:from-[#0F2A1B] dark:via-[#163E28] dark:to-[#1F5638] lg:mt-4 lg:rounded-[24px] lg:px-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm transition active:scale-95"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="ios-page-title truncate text-white">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs font-medium leading-[1.4] text-[#DCEDC8]">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {rightSlot ? <div className="flex shrink-0 items-center gap-1.5">{rightSlot}</div> : null}
      </div>
    </header>
  );
}
