"use client";

import React from "react";

interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}

export default function SectionHeader({
  title,
  actionLabel,
  onAction,
}: SectionHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="ios-section-heading font-bold text-[#142815] dark:text-[#F1F5F2]">
        {title}
      </h2>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="text-xs font-bold text-[#2E7D32] transition hover:underline dark:text-[#8BC34A]"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
