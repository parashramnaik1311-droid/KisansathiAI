"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import {
  Bell,
  BellRing,
  CloudRain,
  TrendingUp,
  Sprout,
  X,
  MessageSquare,
  CalendarCheck,
  ShoppingBag,
  CheckCircle2,
  CheckCheck,
  Check,
} from "lucide-react";
import { useKisan } from "@/context/KisanContext";
import { getIrrigationAdvice } from "@/lib/weatherUtils";

interface NotificationModalProps {
  open: boolean;
  onClose: () => void;
}

export default function NotificationModal({ open, onClose }: NotificationModalProps) {
  const {
    weather,
    location,
    latestMandi,
    scanHistory,
    t,
    language,
    notificationPermission,
    requestNotificationPermission,
    triggerNotificationSync,
    liveNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    isSeller,
    setAppMode,
  } = useKisan();

  const unreadCount = liveNotifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (open) {
      void triggerNotificationSync();
    }
  }, [open, triggerNotificationSync]);

  if (!open) return null;

  const advice = getIrrigationAdvice(weather, language);
  const topMandi = latestMandi[0];
  const latestScan = scanHistory[0];

  const staticAlerts = [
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

  const getLiveIcon = (kind: string) => {
    if (kind === "enquiry") return MessageSquare;
    if (kind === "order") return ShoppingBag;
    return CalendarCheck;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center">
      <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h3 className="ios-card-title">{t.alertsTitle}</h3>
              <p className="text-xs font-normal leading-[1.4] text-gray-500 dark:text-gray-400">{t.alertsSub}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-1 rounded-full bg-[#E8F5E9] px-2.5 py-1.5 text-[11px] font-bold text-[#1B5E20] hover:bg-[#DCEFD7] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Mark all read</span>
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="Close"
              className="rounded-full bg-gray-100 p-2 text-gray-600 hover:bg-gray-200 dark:bg-[#0B120E] dark:text-gray-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Browser Push / Notification Permission Prompt */}
        {notificationPermission !== "unsupported" && (
          <div className="mb-3.5 flex items-center justify-between gap-2 rounded-2xl border border-[#DCE8D8] bg-[#F5F9F3] p-3 text-xs dark:border-[#26382E] dark:bg-[#0B120E]">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
              <div>
                <p className="text-base font-semibold leading-[1.4]">
                  {notificationPermission === "granted"
                    ? t.liveAlertsEnabledTitle
                    : t.enableAlertsTitle}
                </p>
                <p className="text-xs font-normal leading-[1.4] text-gray-500">
                  {notificationPermission === "granted"
                    ? t.alertsEnabledDesc
                    : notificationPermission === "denied"
                    ? t.alertsDeniedDesc
                    : t.alertsDefaultDesc}
                </p>
              </div>
            </div>
            {notificationPermission === "granted" ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-medium leading-[1.2] text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                ON
              </span>
            ) : notificationPermission === "default" ? (
              <button
                type="button"
                onClick={requestNotificationPermission}
                className="shrink-0 rounded-[12px] bg-[#1B5E20] px-3.5 py-2 text-xs font-semibold leading-[1.2] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
              >
                {t.allowBtn}
              </button>
            ) : null}
          </div>
        )}

        <div className="space-y-2.5">
          {liveNotifications.map((item) => {
            const Icon = item.isAdminPush ? BellRing : getLiveIcon(item.kind);
            const isSellerAlert = item.kind !== "buyer_update";
            const badgeText = item.isAdminPush
              ? (item.badge || "LIVE").replace(/_/g, " ")
              : isSellerAlert
              ? "Seller Hub"
              : "Order/Booking";
            const badgeClass = item.isAdminPush
              ? item.badge === "URGENT" || item.badge === "KYC_REJECTED"
                ? "bg-rose-600 text-white"
                : item.badge === "PROMO" || item.badge === "INCENTIVE"
                ? "bg-[#FDD835] text-[#142815]"
                : "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
              : isSellerAlert
              ? "bg-[#FDD835] text-[#142815]"
              : "bg-emerald-700 text-white dark:bg-emerald-500 dark:text-[#0B120E]";
            return (
              <div
                key={item.id}
                className={`flex gap-3 rounded-2xl border p-3.5 transition ${
                  item.read
                    ? "border-gray-200 bg-gray-50/80 opacity-80 dark:border-[#26382E] dark:bg-[#0D1611]"
                    : "border-[#CBE0C4] bg-[#F1F8E9] dark:border-[#2E7D32]/60 dark:bg-[#102016]"
                }`}
              >
                <Link
                  href={item.href}
                  onClick={() => {
                    markNotificationRead(item.id);
                    if (item.href === "/seller" && isSeller) {
                      setAppMode("seller");
                    }
                    onClose();
                  }}
                  className="flex min-w-0 flex-1 gap-3 hover:brightness-95"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase leading-[1.2] ${badgeClass}`}
                        >
                          {badgeText}
                        </span>
                        <p className="truncate text-base font-semibold leading-[1.4] text-[#1B5E20] dark:text-[#8BC34A]">
                          {item.title}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-normal leading-[1.4] text-gray-500">
                        {new Date(item.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[15px] font-normal leading-[1.55] text-[#142815] dark:text-gray-200">
                      {item.body}
                    </p>
                    {item.ctaLabel && (
                      <span className="mt-1.5 inline-flex items-center rounded-md bg-[#1B5E20]/10 px-2 py-0.5 text-[11px] font-bold text-[#1B5E20] dark:bg-[#8BC34A]/20 dark:text-[#8BC34A]">
                        {item.ctaLabel} →
                      </span>
                    )}
                  </div>
                </Link>
                {!item.read ? (
                  <button
                    type="button"
                    onClick={() => markNotificationRead(item.id)}
                    title="Mark as read"
                    className="self-start shrink-0 rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[10px] font-extrabold text-[#1B5E20] hover:bg-emerald-50 dark:border-[#2E7D32] dark:bg-[#16221B] dark:text-[#8BC34A]"
                  >
                    <Check className="inline h-3 w-3 mr-0.5" />
                    Read
                  </button>
                ) : (
                  <span className="self-start shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold text-gray-400">
                    Read ✓
                  </span>
                )}
              </div>
            );
          })}

          {staticAlerts.length === 0 && liveNotifications.length === 0 ? (
            <div className="rounded-2xl bg-[#F5F7F5] p-5 text-center text-[15px] font-normal leading-[1.55] text-gray-500 dark:bg-[#0B120E] dark:text-gray-400">
              {t.noDataYet}
            </div>
          ) : (
            staticAlerts.map((item) => {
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
                      <p className="ios-card-title">{item.title}</p>
                      <span className="text-xs font-medium leading-[1.4] text-gray-400">
                        {item.time}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[15px] font-normal leading-[1.55] text-gray-600 dark:text-gray-300">
                      {item.body}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
