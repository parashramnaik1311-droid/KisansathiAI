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
      src="/brand/kisan-logo-v2.png"
      alt={alt}
      draggable={false}
      className={`select-none bg-transparent object-contain ${
        glow
          ? "drop-shadow-[0_2px_6px_rgba(20,83,45,0.2)] dark:drop-shadow-[0_0_12px_rgba(139,195,74,0.38)]"
          : ""
      } ${className}`}
    />
  );
}
