"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RefreshCw } from "lucide-react";

const CHUNK_RELOAD_KEY = "mekisan_chunk_reload_once";

function isStaleChunkError(err: Error | undefined): boolean {
  const msg = String(err?.message || "");
  const name = String(err?.name || "");
  return (
    name === "ChunkLoadError" ||
    msg.includes("ChunkLoadError") ||
    msg.includes("Loading chunk") ||
    msg.includes("Failed to fetch dynamically imported module")
  );
}

export default function RouteErrorFallback({
  error,
  reset,
  homeHref = "/",
}: {
  error: Error & { digest?: string };
  reset: () => void;
  homeHref?: string;
}) {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isStaleChunkError(error)) {
      try {
        if (!sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
          sessionStorage.setItem(CHUNK_RELOAD_KEY, "1");
          if ("caches" in window) {
            void caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))));
          }
          window.location.reload();
        }
      } catch {}
    }
  }, [error]);

  const handleHardReload = async () => {
    try {
      if ("caches" in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
      localStorage.removeItem("kisan_bookings_cache_v2");
      localStorage.removeItem("kisan_orders_cache_v2");
      Object.keys(localStorage)
        .filter((k) => k.startsWith("kisan_bookings_listings_v1_"))
        .forEach((k) => localStorage.removeItem(k));
    } catch {}
    window.location.reload();
  };

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md items-center justify-center px-4 py-10">
      <div className="w-full space-y-4 rounded-[24px] border border-rose-200 bg-white p-5 text-center shadow-card dark:border-rose-900/60 dark:bg-[#16221B]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-extrabold text-[#142815] dark:text-[#F1F5F2]">
            पेज लोड करताना त्रुटी आली
          </h2>
          <p className="text-xs font-medium text-gray-600 dark:text-gray-300">
            तात्पुरता कॅशे किंवा नेटवर्क अडथळा आला आहे. खालील बटण दाबून पुन्हा प्रयत्न करा.
          </p>
          {error?.message && (
            <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[11px] font-mono text-rose-800 break-words dark:bg-rose-950/40 dark:text-rose-200">
              {error.message}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#1B5E20] bg-[#E8F5E9] px-4 py-2.5 text-xs font-extrabold text-[#1B5E20] dark:border-[#8BC34A] dark:bg-[#102016] dark:text-[#8BC34A]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            पुन्हा प्रयत्न करा
          </button>
          <button
            type="button"
            onClick={() => void handleHardReload()}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1B5E20] px-4 py-2.5 text-xs font-extrabold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            कॅशे साफ करून रीलोड करा
          </button>
        </div>
        <Link
          href={homeHref}
          className="inline-flex items-center justify-center gap-1 text-xs font-bold text-gray-500 hover:underline dark:text-gray-400"
        >
          <Home className="h-3.5 w-3.5" />
          होम पेजवर जा
        </Link>
      </div>
    </div>
  );
}
