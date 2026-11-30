"use client";

import React from "react";
import BottomNav from "./BottomNav";

export default function MobileShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen w-full bg-[#DCE6DC] transition-colors duration-200 dark:bg-[#050907] sm:py-5">
      <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col overflow-x-hidden bg-white text-[#142815] shadow-2xl transition-colors duration-200 dark:bg-[#0B120E] dark:text-[#F1F5F2] sm:min-h-[860px] sm:rounded-[38px] sm:border-[6px] sm:border-[#1B5E20]/90 dark:sm:border-[#26382E]">
        <main className="flex-1 pb-24">{children}</main>
        <BottomNav />
      </div>
    </div>
  );
}
