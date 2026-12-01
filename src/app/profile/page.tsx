"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  MapPin,
  Award,
  ScanLine,
  CalendarCheck,
  TrendingUp,
  Droplets,
  Check,
  Edit3,
  Bot,
  ShieldCheck,
  FileText,
  Trash2,
  LogOut,
  Store,
  BellRing,
  ShoppingBag,
  Plus,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import SafePhoto from "@/components/SafePhoto";
import { useKisan } from "@/context/KisanContext";
import LocationModal from "@/components/LocationModal";
import SupabaseAuthBox from "@/components/SupabaseAuthBox";
import KisanLogo from "@/components/KisanLogo";
import SellerHubPanel from "@/components/SellerHubPanel";

const FARMER_PHOTO =
  "https://images.unsplash.com/photo-1673538064334-72dcb3cbf181?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=NHwxMjA3fDA&ixlib=rb-4.1.0&q=80&w=800";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function ProfilePage() {
  const {
    farmerName,
    customFarmerName,
    setFarmerName,
    farmerPhone,
    location,
    scanHistory,
    certificates,
    supabaseUser,
    accessToken,
    signOutSupabase,
    isSeller,
    appMode,
    setAppMode,
    notificationPermission,
    requestNotificationPermission,
    sendTestNotification,
    t,
  } = useKisan();

  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState(customFarmerName || farmerName);
  const [locOpen, setLocOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteMsg, setDeleteMsg] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null
  );
  const [installedMsg, setInstalledMsg] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === "accepted") {
      setInstalledMsg(true);
      setInstallPrompt(null);
    }
  };

  return (
    <div className="bg-transparent text-[#142815] dark:text-[#F1F5F2]">
      <PageHeader title={t.profileTitle} subtitle={t.profileSubtitle} />

      <div className="space-y-4 px-4 pt-4 lg:px-0">
        <div className="flex items-center justify-between rounded-[24px] border border-[#DCE8D8] bg-white p-4 shadow-card dark:border-[#26382E] dark:bg-[#16241C]">
          <div className="flex items-center gap-3">
            <SafePhoto
              src={FARMER_PHOTO}
              alt={farmerName}
              className="h-14 w-14 rounded-full border-2 border-[#2E7D32] object-cover dark:border-[#8BC34A]"
            />
            <div>
              {editing ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    className="w-36 rounded-xl border border-[#2E7D32] bg-white px-2.5 py-1 text-xs font-bold dark:bg-[#0B120E]"
                  />
                  <button
                    onClick={() => {
                      setFarmerName(nameDraft.trim());
                      setEditing(false);
                    }}
                    className="rounded-xl bg-[#1B5E20] p-1.5 text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <h2 className="text-base font-extrabold">{farmerName}</h2>
                  <button
                    onClick={() => {
                      setNameDraft(customFarmerName || farmerName);
                      setEditing(true);
                    }}
                    aria-label="Edit Name"
                    className="text-[#2E7D32] dark:text-[#8BC34A]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <button
                onClick={() => setLocOpen(true)}
                className="mt-1 flex items-center gap-1 text-xs font-semibold text-[#2E7D32] dark:text-[#8BC34A]"
              >
                <MapPin className="h-3.5 w-3.5" />
                {location ? location.name : t.selectVillageTitle}
              </button>
              {farmerPhone && (
                <p className="mt-0.5 text-[11px] font-bold text-gray-600 dark:text-gray-300">
                  📞 +91 {farmerPhone}
                </p>
              )}
            </div>
          </div>
        </div>

        <SupabaseAuthBox />

        {/* Dual Role Mode & Live Push Notification Alerts Bar */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {isSeller && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#CBE0C4] bg-white px-3.5 py-2.5 text-xs shadow-sm dark:border-[#26382E] dark:bg-[#16241C]">
              <div>
                <p className="font-extrabold">App Mode</p>
                <p className="text-[10.5px] text-gray-500">
                  {appMode === "seller" ? "Seller Mode (Active)" : "Buyer Mode (Active)"}
                </p>
              </div>
              <div className="flex rounded-full bg-[#F1F8E9] p-1 dark:bg-[#0B120E]">
                <button
                  type="button"
                  onClick={() => setAppMode("seller")}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-extrabold ${
                    appMode === "seller"
                      ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                      : "text-gray-600 dark:text-gray-300"
                  }`}
                >
                  <Store className="h-3 w-3" />
                  Seller
                </button>
                <button
                  type="button"
                  onClick={() => setAppMode("buyer")}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-extrabold ${
                    appMode === "buyer"
                      ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                      : "text-gray-600 dark:text-gray-300"
                  }`}
                >
                  <ShoppingBag className="h-3 w-3" />
                  Buyer
                </button>
              </div>
            </div>
          )}

          {notificationPermission !== "unsupported" && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#CBE0C4] bg-white px-3.5 py-2.5 text-xs shadow-sm dark:border-[#26382E] dark:bg-[#16241C]">
              <div className="flex items-center gap-2">
                <BellRing className="h-4 w-4 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
                <div>
                  <p className="font-extrabold">Notifications</p>
                  <p className="text-[10.5px] text-gray-500">
                    {notificationPermission === "granted"
                      ? "Alerts Enabled ✓"
                      : notificationPermission === "denied"
                      ? "Blocked in Browser"
                      : "Allow Enquiry & Booking Alerts"}
                  </p>
                </div>
              </div>
              {notificationPermission === "default" ? (
                <button
                  type="button"
                  onClick={requestNotificationPermission}
                  className="shrink-0 rounded-full bg-[#1B5E20] px-3 py-1 text-[10.5px] font-extrabold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                >
                  Allow
                </button>
              ) : notificationPermission === "granted" ? (
                <button
                  type="button"
                  onClick={() => {
                    void sendTestNotification();
                  }}
                  className="shrink-0 rounded-full border border-[#8BC34A] bg-[#F1F8E9] px-3 py-1 text-[10.5px] font-extrabold text-[#1B5E20] hover:bg-[#DCEDC8] dark:bg-[#102016] dark:text-[#A5D6A7]"
                >
                  Test Alert
                </button>
              ) : null}
            </div>
          )}
        </div>

        {/* Shop & Service Details Editor ONLY when switched to Seller Mode */}
        {isSeller && appMode === "seller" ? (
          <SellerHubPanel listingsOnly />
        ) : !isSeller ? (
          <div className="rounded-[24px] border border-dashed border-[#A5D6A7] bg-[#F8FCF6] p-4 text-center dark:border-[#26382E] dark:bg-[#16241C]">
            <p className="text-xs font-bold text-[#142815] dark:text-[#F1F5F2]">
              {t.noSellerListingsYet}
            </p>
            <Link
              href="/bookings?add=1"
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-4 py-2 text-xs font-extrabold text-white shadow-sm"
            >
              <Plus className="h-3.5 w-3.5" />
              {t.addSellerListingBtn}
            </Link>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-[#E8F5E9] p-3 text-center dark:border dark:border-[#26382E] dark:bg-[#16221B]">
            <p className="text-xl font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
              {scanHistory.length}
            </p>
            <p className="text-[11px] font-bold text-[#2E7D32] dark:text-gray-300">
              {t.scansCount}
            </p>
          </div>
          <div className="rounded-2xl bg-[#E8F5E9] p-3 text-center dark:border dark:border-[#26382E] dark:bg-[#16221B]">
            <p className="text-xl font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
              {certificates.length}
            </p>
            <p className="text-[11px] font-bold text-[#2E7D32] dark:text-gray-300">
              {t.certsCount}
            </p>
          </div>
        </div>

        <div className="rounded-[24px] bg-gradient-to-br from-[#14532D] via-[#226E2F] to-[#4F9A36] p-4 text-white shadow-card dark:border dark:border-[#26382E] dark:from-[#0F2A1B] dark:via-[#163E28] dark:to-[#1F5638]">
          <div className="flex items-start gap-3">
            <KisanLogo
              className="h-14 w-14 shrink-0"
              alt="MeKisan OS"
              glow={false}
            />
            <div className="flex-1">
              <h3 className="text-sm font-extrabold">{t.installPwaTitle}</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#DCEDC8]">
                {t.installPwaDesc}
              </p>
              {installPrompt && (
                <button
                  onClick={handleInstallClick}
                  className="mt-3 rounded-full bg-[#8BC34A] px-4 py-2 text-xs font-extrabold text-[#0B120E]"
                >
                  {t.installBtn}
                </button>
              )}
              {installedMsg && (
                <p className="mt-2 text-xs font-bold text-[#A5D6A7]">✓ Installed!</p>
              )}
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-sm font-extrabold">{t.allFeatures}</h3>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { href: "/ask", icon: Bot, label: t.askAiTitle },
              { href: "/scan", icon: ScanLine, label: t.scanTitle },
              { href: "/weather", icon: Droplets, label: t.weatherTitle },
              { href: "/grade", icon: Award, label: t.gradeTitle },
              ...(isSeller && appMode === "seller"
                ? [{ href: "/seller", icon: Store, label: t.sellerHubTitle }]
                : []),
              { href: "/bookings", icon: CalendarCheck, label: t.bookingsTitle },
              { href: "/mandi", icon: TrendingUp, label: t.mandiTitle },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-[#F5F7F5] px-4 py-3 text-xs font-bold transition hover:border-[#A5D6A7] dark:border-[#26382E] dark:bg-[#16221B]"
                >
                  <Icon className="h-4 w-4 text-[#1B5E20] dark:text-[#8BC34A]" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Legal, Privacy Policy, Terms & Account Deletion (Play Store Compliant) */}
        <div className="space-y-2.5 rounded-[24px] border border-[#DCE8D8] bg-[#F5F7F5] p-4 dark:border-[#26382E] dark:bg-[#16221B]">
          <h3 className="text-sm font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
            {t.legalSectionTitle}
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <Link
              href="/privacy-policy"
              className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[11px] font-bold dark:border-[#26382E] dark:bg-[#0B120E]"
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
              <span className="truncate">{t.privacyPolicyTitle}</span>
            </Link>
            <Link
              href="/terms"
              className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[11px] font-bold dark:border-[#26382E] dark:bg-[#0B120E]"
            >
              <FileText className="h-4 w-4 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
              <span className="truncate">{t.termsTitle}</span>
            </Link>
          </div>

          {supabaseUser && (
            <button
              onClick={signOutSupabase}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-100 py-2.5 text-xs font-extrabold text-amber-950 dark:bg-amber-950/50 dark:text-amber-200"
            >
              <LogOut className="h-4 w-4" />
              {t.signOutBtn}
            </button>
          )}

          <button
            type="button"
            disabled={deleteBusy}
            onClick={async () => {
              if (!window.confirm(t.deleteAccountConfirm)) return;
              setDeleteBusy(true);
              setDeleteMsg(null);
              try {
                if (accessToken) {
                  await fetch("/api/account/delete", {
                    method: "POST",
                    headers: { Authorization: `Bearer ${accessToken}` },
                  });
                }
                await signOutSupabase();
                Object.keys(localStorage)
                  .filter((k) => k.startsWith("kisan_"))
                  .forEach((k) => localStorage.removeItem(k));
                setDeleteMsg(t.accountDeletedMsg);
              } finally {
                setDeleteBusy(false);
              }
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-extrabold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
          >
            <Trash2 className="h-4 w-4" />
            {supabaseUser ? t.deleteAccountBtn : t.clearLocalDataBtn}
          </button>

          {deleteMsg && (
            <p className="text-center text-xs font-bold text-emerald-700 dark:text-emerald-300">
              {deleteMsg}
            </p>
          )}
        </div>
      </div>

      <LocationModal open={locOpen} onClose={() => setLocOpen(false)} />
    </div>
  );
}
