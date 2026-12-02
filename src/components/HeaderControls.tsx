"use client";

import React, { useState, useRef, useEffect } from "react";
import { Sun, Moon, Globe, Check, ChevronDown, Bell } from "lucide-react";
import { LANGUAGES } from "@/data/translations";
import { useKisan } from "@/context/KisanContext";

export default function HeaderControls({
  extraRight,
  onOpenNotifications,
}: {
  extraRight?: React.ReactNode;
  onOpenNotifications?: () => void;
}) {
  const {
    language,
    setLanguage,
    darkMode,
    toggleDarkMode,
    unreadNotificationCount,
    notificationPermission,
  } = useKisan();
  const [langOpen, setLangOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setLangOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const currentLang = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {/* Language Switcher Pill + Dropdown */}
      <div className="relative shrink-0" ref={menuRef}>
        <button
          onClick={() => setLangOpen((o) => !o)}
          aria-label="Language Switcher"
          className="flex h-8 items-center gap-1 rounded-full bg-white/15 px-2.5 text-xs font-medium leading-[1.2] text-white backdrop-blur-sm transition hover:bg-white/25 active:scale-95 sm:h-9"
        >
          <Globe className="h-3.5 w-3.5 text-[#DCEDC8]" />
          <span>{currentLang.short}</span>
          <ChevronDown className="h-3 w-3 opacity-80" />
        </button>

        {langOpen && (
          <div className="absolute right-0 top-11 z-50 w-44 overflow-hidden rounded-2xl border border-[#DCE8D8] bg-white py-1.5 text-[#142815] shadow-xl dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2]">
            {LANGUAGES.map((item) => {
              const active = item.code === language;
              return (
                <button
                  key={item.code}
                  onClick={() => {
                    setLanguage(item.code);
                    setLangOpen(false);
                  }}
                  className={`flex w-full items-center justify-between px-3.5 py-2 text-left text-xs font-bold transition ${
                    active
                      ? "bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#A5D6A7]"
                      : "hover:bg-[#F5F7F5] dark:hover:bg-[#26382E]/50"
                  }`}
                >
                  <span>{item.label}</span>
                  {active && <Check className="h-3.5 w-3.5" />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Sun / Moon Dark Mode Toggle */}
      <button
        onClick={toggleDarkMode}
        aria-label={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm transition hover:bg-white/25 active:scale-95 sm:h-9 sm:w-9"
      >
        {darkMode ? (
          <Sun className="h-4 w-4 text-[#FDD835]" />
        ) : (
          <Moon className="h-4 w-4 text-[#DCEDC8]" />
        )}
      </button>

      {/* Global Notification Bell */}
      {onOpenNotifications && (
        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label="Notifications"
          title="Notifications"
          className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#14532D] shadow-sm transition hover:bg-[#E8F5E9] active:scale-95 dark:bg-[#16221B] dark:text-[#8BC34A] sm:h-9 sm:w-9"
        >
          <Bell className="h-4 w-4" />
          {unreadNotificationCount > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-medium leading-[1.2] text-white ring-2 ring-white dark:ring-[#16221B]">
              {unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}
            </span>
          ) : notificationPermission === "default" ? (
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#F59E0B]" />
          ) : null}
        </button>
      )}

      {extraRight}
    </div>
  );
}
