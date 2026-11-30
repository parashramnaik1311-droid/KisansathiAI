"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  backHref?: string;
  rightSlot?: React.ReactNode;
}

export default function PageHeader({
  title,
  subtitle,
  backHref = "/",
  rightSlot,
}: PageHeaderProps) {
  return (
    <header className="rounded-b-[26px] bg-gradient-to-br from-[#8EC63F] via-[#3A8E3D] to-[#114C22] px-4 pb-5 pt-4 text-white shadow-md dark:border-b dark:border-[#26382E] dark:from-[#1D4822] dark:via-[#14381A] dark:to-[#0A2010] lg:mt-4 lg:rounded-[26px] lg:px-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href={backHref}
            aria-label="Back"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm transition active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-[16px] font-extrabold leading-tight sm:text-lg">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-0.5 truncate text-[11px] text-[#DCEDC8] sm:text-xs">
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
