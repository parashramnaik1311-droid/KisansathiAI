"use client";

import React, { useEffect, useState } from "react";
import KisanLogo from "./KisanLogo";

/**
 * Instant launch splash screen shown for a fraction of a second when the app opens,
 * adapting seamlessly between light and dark themes.
 */
export default function LaunchSplash() {
  const [phase, setPhase] = useState<"show" | "fade" | "done">("show");

  useEffect(() => {
    let alreadyShown = false;
    try {
      alreadyShown =
        typeof window !== "undefined" &&
        sessionStorage.getItem("mk_os_splash_done") === "1";
      if (!alreadyShown && typeof window !== "undefined") {
        sessionStorage.setItem("mk_os_splash_done", "1");
      }
    } catch {}

    if (alreadyShown) {
      const raf = window.requestAnimationFrame(() => setPhase("done"));
      return () => window.cancelAnimationFrame(raf);
    }

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const holdMs = reduced ? 100 : 180;
    const unmountMs = holdMs + 120;

    const tFade = window.setTimeout(() => setPhase("fade"), holdMs);
    const tDone = window.setTimeout(() => setPhase("done"), unmountMs);

    return () => {
      window.clearTimeout(tFade);
      window.clearTimeout(tDone);
    };
  }, []);

  if (phase === "done") return null;

  return (
    <div
      role="status"
      aria-label="MeKisan OS"
      onClick={() => setPhase("fade")}
      className={`fixed inset-0 z-[120] flex flex-col items-center justify-center bg-gradient-to-br from-[#F4FAF0] via-white to-[#EAF6E4] transition-all duration-200 dark:from-[#060D09] dark:via-[#0B150F] dark:to-[#0F2417] ${
        phase === "fade" ? "pointer-events-none scale-[1.03] opacity-0" : "opacity-100"
      }`}
    >
      <div className="relative flex flex-col items-center justify-center px-6">
        <div
          aria-hidden="true"
          className="absolute h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(139,195,74,0.24)_0%,rgba(255,213,79,0.12)_45%,transparent_72%)] blur-md dark:bg-[radial-gradient(circle,rgba(139,195,74,0.34)_0%,rgba(255,213,79,0.16)_45%,transparent_72%)]"
        />

        <div className="relative animate-kisan-splash">
          <KisanLogo
            className="h-36 w-36 sm:h-40 sm:w-40"
            alt="MeKisan OS"
            glow={false}
          />
        </div>

        <div className="relative mt-3 text-center animate-kisan-splash">
          <p className="text-xs font-extrabold tracking-widest uppercase text-[#1B5E20]/85 dark:text-[#A5D6A7]/90">
            Smart Farming AI
          </p>
        </div>

        <div className="mt-5 h-1 w-24 overflow-hidden rounded-full bg-[#DCE8D8] dark:bg-[#1E3326]">
          <div className="h-full w-full origin-left animate-kisan-bar rounded-[12px] bg-gradient-to-r from-[#4F9A36] via-[#226E2F] to-[#FBBF24] dark:from-[#8BC34A] dark:to-[#FBBF24] min-h-[48px] leading-[1.2]" />
        </div>
      </div>
    </div>
  );
}
