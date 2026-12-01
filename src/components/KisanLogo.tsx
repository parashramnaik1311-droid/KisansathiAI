"use client";

import React from "react";

interface KisanLogoProps {
  className?: string;
  alt?: string;
  glow?: boolean;
}

/**
 * Transparent background-removed Kisan OS emblem tuned for both light and dark surfaces.
 */
export default function KisanLogo({
  className = "h-9 w-9",
  alt = "MeKisan OS Logo",
  glow = true,
}: KisanLogoProps) {
  return (
    <img
      src="/brand/kisan-logo-v3.png"
      alt={alt}
      draggable={false}
      className={`select-none bg-transparent object-contain ${
        glow
          ? "drop-shadow-[0_4px_12px_rgba(20,83,45,0.22)] dark:drop-shadow-[0_0_16px_rgba(139,195,74,0.36)]"
          : ""
      } ${className}`}
    />
  );
}
