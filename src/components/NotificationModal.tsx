"use client";

import React from "react";
import { Bell, CloudRain, TrendingUp, Sprout, X } from "lucide-react";
import { useKisan } from "@/context/KisanContext";
import { getIrrigationAdvice } from "@/lib/weatherUtils";

interface NotificationModalProps {
  open: boolean;
  onClose: () => void;
}

export default function NotificationModal({ open, onClose }: NotificationModalProps) {
  const { weather, location, latestMandi, scanHistory, t, language } = useKisan();
  if (!open) return null;

  const advice = getIrrigationAdvice(weather, language);
  const topMandi = latestMandi[0];
  const latestScan = scanHistory[0];

  const alerts = [
    ...(weather && location
      ? [
          {
            id: "w-1",
            icon: CloudRain,
            color: "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
            title: location.name,
            body: `${advice.headline} (${weather.temperature}°C, Rain ${weather.rainProbability}%)`,
            time: `${weather.source} • ${weather.updatedAt}`,
          },
        ]
      : []),
    ...(topMandi
      ? [
          {
            id: "m-1",
            icon: TrendingUp,
            color:
              "bg-emerald-100 text-[#1B5E20] dark:bg-emerald-900/40 dark:text-[#8BC34A]",
            title: `${topMandi.commodity} — ${topMandi.market}`,
            body: `₹${topMandi.modal_price}/qtl (₹${topMandi.min_price}–₹${topMandi.max_price})`,
            time: `${topMandi.source} • ${topMandi.arrival_date}`,
          },
        ]
      : []),
    ...(latestScan
      ? [
          {
            id: "s-1",
            icon: Sprout,
            color: "bg-lime-100 text-[#33691E] dark:bg-lime-900/40 dark:text-[#A5D6A7]",
            title: `${latestScan.cropName || t.catScan}`,
            body: latestScan.diseaseName,
            time: new Date(latestScan.date).toLocaleDateString(),
          },
        ]
      : []),
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center">
      <div className="w-full max-w-md rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">{t.alertsTitle}</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">{t.alertsSub}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-full bg-gray-100 p-2 text-gray-600 hover:bg-gray-200 dark:bg-[#0B120E] dark:text-gray-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {alerts.length === 0 ? (
          <div className="rounded-2xl bg-[#F5F7F5] p-5 text-center text-xs font-semibold text-gray-500 dark:bg-[#0B120E] dark:text-gray-400">
            {t.noDataYet}
          </div>
        ) : (
          <div className="space-y-3">
            {alerts.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.id}
                  className="flex gap-3 rounded-2xl border border-gray-100 bg-[#F5F7F5] p-3.5 dark:border-[#26382E] dark:bg-[#0B120E]"
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.color}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold">{item.title}</p>
                      <span className="text-[10px] font-medium text-gray-400">
                        {item.time}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                      {item.body}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
