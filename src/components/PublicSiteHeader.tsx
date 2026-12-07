"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Globe, LogIn, Moon, Sun } from "lucide-react";
import KisanLogo from "./KisanLogo";
import { LANGUAGES } from "@/data/translations";
import { useKisan } from "@/context/KisanContext";

const NAV_LINKS = [
  { href: "/#our-products", label: "Our Products" },
  { href: "/#our-services", label: "Our Services" },
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About Us" },
  { href: "/contact", label: "Contact" },
];

export default function PublicSiteHeader({ backToApp }: { backToApp?: boolean }) {
  const pathname = usePathname();
  const { language, setLanguage, darkMode, toggleDarkMode, supabaseUser } = useKisan();

  return (
    <>
      <div className="bg-[#0F2A1B] px-4 py-1.5 text-center text-[11px] font-bold text-[#DCEDC8]">
        Me-Kisan OS • Verified Krushi Kendra Products &amp; Farm Services • Transparent INR (₹) Billing
      </div>
      <header className="sticky top-0 z-40 border-b border-[#DCE8D8] bg-white/95 backdrop-blur-md shadow-sm dark:border-[#26382E] dark:bg-[#0B150F]/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <KisanLogo className="h-9 w-9 shrink-0 sm:h-10 sm:w-10" alt="Me-Kisan OS" glow={false} />
            <div className="min-w-0">
              <span className="block truncate text-base font-black tracking-tight text-[#14532D] dark:text-[#8BC34A] sm:text-lg">
                Me-Kisan OS
              </span>
              <span className="block truncate text-[10px] font-bold text-gray-500 dark:text-gray-400">
                Agri Inputs &amp; Smart Farm Services
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-5 text-xs font-extrabold text-[#142815] dark:text-gray-200 md:flex">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`transition-colors hover:text-[#1B5E20] dark:hover:text-[#8BC34A] ${
                  pathname === item.href ? "text-[#1B5E20] underline underline-offset-4 dark:text-[#8BC34A]" : ""
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <label className="relative flex items-center">
              <Globe className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[#1B5E20] dark:text-[#8BC34A]" />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                aria-label="Language"
                className="h-8 rounded-full border border-[#CBE0C4] bg-[#F4FAF0] pl-7 pr-2.5 text-[11px] font-bold text-[#1B5E20] outline-none dark:border-[#26382E] dark:bg-[#15241C] dark:text-[#8BC34A]"
              >
                {LANGUAGES.slice(0, 3).map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.short}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Toggle theme"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE8D8] bg-[#F5F7F5] text-gray-700 dark:border-[#26382E] dark:bg-[#15241C] dark:text-gray-200"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            <Link
              href={supabaseUser || backToApp ? "/" : "/login"}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#1B5E20] px-3.5 text-xs font-black text-white shadow-sm hover:bg-[#144718] dark:bg-[#8BC34A] dark:text-[#0B120E]"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>{supabaseUser ? "Open App" : "Login / Order"}</span>
            </Link>
          </div>
        </div>
      </header>
    </>
  );
}
