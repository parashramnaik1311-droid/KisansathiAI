"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  Loader2,
  Lock,
  QrCode,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { POPULAR_UPI_APPS, buildUpiAppDeepLink, type UpiAppOption } from "@/lib/upiApps";

interface UpiCheckoutPanelProps {
  payableAmountInr: number;
  payeeName: string;
  payeeVpa?: string;
  orderNote: string;
  qrDataUrl?: string;
  language?: string;
  busy?: boolean;
  errorText?: string | null;
  onPayWithRazorpayUpi: (params: {
    app: UpiAppOption;
    upiId?: string;
  }) => Promise<void> | void;
  onConfirmDirectUpi?: (params: {
    app: UpiAppOption;
    upiId?: string;
  }) => Promise<void> | void;
  onSwitchToNetBanking?: () => void;
  onBack: () => void;
}

export default function UpiCheckoutPanel({
  payableAmountInr,
  payeeName,
  payeeVpa = "mekisan.pay@okaxis",
  orderNote,
  qrDataUrl = "",
  language = "en",
  busy = false,
  errorText = null,
  onPayWithRazorpayUpi,
  onConfirmDirectUpi,
  onSwitchToNetBanking,
  onBack,
}: UpiCheckoutPanelProps) {
  const isMr = language === "mr";
  const [selectedApp, setSelectedApp] = useState<UpiAppOption | null>(null);
  const [upiIdInput, setUpiIdInput] = useState("");
  const [showQrBox, setShowQrBox] = useState(false);

  const formattedAmount = `₹${Math.round(payableAmountInr).toLocaleString("en-IN")}`;
  const deepLink = selectedApp
    ? buildUpiAppDeepLink({
        app: selectedApp,
        payeeVpa,
        payeeName,
        amountInr: payableAmountInr,
        note: orderNote,
      })
    : "";

  const handlePayClick = async () => {
    if (!selectedApp) return;
    await onPayWithRazorpayUpi({
      app: selectedApp,
      upiId: upiIdInput.trim() || undefined,
    });
  };

  const handleDirectAppOpen = () => {
    if (!selectedApp || !deepLink) return;
    if (typeof window !== "undefined") {
      window.location.href = deepLink;
    }
  };

  return (
    <div className="space-y-4">
      {/* Branded Me-Kisan OS Header */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] px-4 py-3 dark:border-[#26382E] dark:bg-[#0B120E]">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            disabled={busy}
            onClick={onBack}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#CBE0C4] bg-white text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h4 className="text-sm font-extrabold leading-[1.4] text-[#14532D] dark:text-[#A5D6A7]">
              {isMr ? "Me-Kisan OS • UPI अ‍ॅप निवडा" : "Me-Kisan OS • Select UPI App"}
            </h4>
            <p className="text-xs font-medium leading-[1.4] text-gray-500 dark:text-gray-400">
              {isMr
                ? "GPay, PhonePe, Paytm किंवा BHIM निवडा"
                : "Choose GPay, PhonePe, Paytm or BHIM to redirect & pay"}
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-[#FDD835] px-3 py-1 text-xs font-black text-[#0B2915]">
          {formattedAmount}
        </span>
      </div>

      {/* Popular UPI App Selector Grid */}
      <div className="space-y-2">
        <p className="text-xs font-extrabold uppercase tracking-wide text-[#1B5E20] dark:text-[#8BC34A]">
          {isMr ? "UPI अ‍ॅप निवडा (App Redirect)" : "Select UPI App"}
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {POPULAR_UPI_APPS.map((app) => {
            const active = selectedApp?.id === app.id;
            return (
              <button
                key={app.id}
                type="button"
                disabled={busy}
                onClick={() => setSelectedApp(app)}
                className={`flex items-center gap-2.5 rounded-2xl border p-3 text-left transition ${
                  active
                    ? "border-2 border-[#1B5E20] bg-[#E8F5E9] shadow-sm dark:border-[#8BC34A] dark:bg-[#102016]"
                    : "border-[#DCE8D8] bg-white hover:bg-[#F8FCF6] dark:border-[#26382E] dark:bg-[#16221B]"
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[11px] font-black ${app.badgeBg} ${app.badgeText}`}
                >
                  {app.shortName.slice(0, 5)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold leading-[1.35]">
                    {app.name}
                  </p>
                  <p className="truncate text-[10.5px] font-medium text-gray-500 dark:text-gray-400">
                    {isMr ? app.marathiName : "Tap to select"}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected UPI App Confirmation & Redirect Card */}
      {selectedApp && (
        <div className="space-y-3 rounded-2xl border-2 border-[#1B5E20] bg-white p-4 shadow-sm dark:border-[#8BC34A] dark:bg-[#16221B]">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DCE8D8] dark:border-[#26382E]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-black ${selectedApp.badgeBg} ${selectedApp.badgeText}`}
              >
                {selectedApp.shortName}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold leading-[1.4]">
                  Me-Kisan OS • {selectedApp.name}
                </p>
                <p className="truncate text-[11px] font-medium text-gray-500 dark:text-gray-400">
                  {formattedAmount}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => setSelectedApp(null)}
              className="shrink-0 rounded-lg bg-[#E8F5E9] px-2.5 py-1 text-[11px] font-extrabold text-[#1B5E20] dark:bg-[#0B120E] dark:text-[#8BC34A]"
            >
              {isMr ? "अ‍ॅप बदला" : "Change App"}
            </button>
          </div>

          <div className="text-xs">
            <label className="mb-1 block font-bold text-gray-600 dark:text-gray-300">
              {isMr ? "तुमचा UPI ID टाका (पर्यायी)" : "Enter UPI ID (Optional)"}
            </label>
            <input
              type="text"
              value={upiIdInput}
              onChange={(e) => setUpiIdInput(e.target.value)}
              placeholder={`e.g. ${selectedApp.vpaHint}`}
              className="w-full rounded-xl border border-[#CBE0C4] bg-[#F8FCF6] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
            />
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] font-semibold leading-[1.45] text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              {isMr
                ? `${selectedApp.name} अ‍ॅपवर रीडायरेक्ट करून तुमचा UPI PIN टाकून पेमेंट पूर्ण करा.`
                : `You will be redirected to ${selectedApp.name} to authorize ${formattedAmount} safely via UPI PIN.`}
            </span>
          </div>

          {/* Direct Mobile App Redirect Action */}
          <button
            type="button"
            onClick={handleDirectAppOpen}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#1B5E20] bg-[#E8F5E9] px-3 py-2 text-xs font-extrabold text-[#1B5E20] transition hover:bg-[#DCEDC8] dark:border-[#8BC34A] dark:bg-[#0B120E] dark:text-[#8BC34A]"
          >
            <ExternalLink className="h-4 w-4 shrink-0" />
            <span>{`Open ${selectedApp.name} App Directly →`}</span>
          </button>

          {onConfirmDirectUpi && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void onConfirmDirectUpi({
                  app: selectedApp,
                  upiId: upiIdInput.trim() || undefined,
                })
              }
              className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-extrabold text-white disabled:opacity-50"
            >
              <span>
                {isMr
                  ? `${selectedApp.shortName} पेमेंट पूर्ण झाले — ऑर्डर कन्फर्म करा ✓`
                  : `I Paid via ${selectedApp.shortName} App — Confirm Order ✓`}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Optional QR Code Fallback Toggle */}
      {qrDataUrl && (
        <div className="rounded-2xl border border-[#DCE8D8] bg-white p-3 text-center dark:border-[#26382E] dark:bg-[#16221B]">
          <button
            type="button"
            onClick={() => setShowQrBox((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1B5E20] dark:text-[#8BC34A]"
          >
            <QrCode className="h-4 w-4" />
            <span>{showQrBox ? "Hide Scan QR" : "Or Scan Me-Kisan OS UPI QR Code"}</span>
          </button>
          {showQrBox && (
            <div className="mt-3 flex flex-col items-center gap-2">
              <img
                src={qrDataUrl}
                alt="Me-Kisan OS UPI QR"
                className="h-44 w-44 rounded-xl border border-[#DCE8D8] bg-white p-2 object-contain"
              />
              <p className="text-[11px] font-semibold text-gray-500">{payeeVpa}</p>
            </div>
          )}
        </div>
      )}

      {/* Branded Me-Kisan OS Error Banner */}
      {errorText && (
        <div className="space-y-2 rounded-2xl border-2 border-rose-300 bg-rose-50 p-3.5 text-xs dark:border-rose-900/60 dark:bg-rose-950/30">
          <div className="flex items-start gap-2 font-bold text-rose-700 dark:text-rose-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="space-y-0.5">
              <p className="font-black">Me-Kisan OS • Payment Failed / पेमेंट अयशस्वी</p>
              <p className="leading-[1.45] font-semibold">{errorText}</p>
            </div>
          </div>
          {onSwitchToNetBanking && (
            <button
              type="button"
              onClick={onSwitchToNetBanking}
              className="w-full rounded-xl border border-[#1B5E20] py-2 text-xs font-extrabold text-[#1B5E20] dark:text-[#8BC34A]"
            >
              {isMr ? "Net Banking ने प्रयत्न करा" : "Try Net Banking Instead"}
            </button>
          )}
        </div>
      )}

      {/* Blocking Branded Redirect Overlay */}
      {busy && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl space-y-3 dark:border dark:border-[#26382E] dark:bg-[#16221B]">
            <Loader2 className="mx-auto h-9 w-9 animate-spin text-[#1B5E20] dark:text-[#8BC34A]" />
            <p className="text-sm font-black leading-[1.45] text-[#14532D] dark:text-white">
              {`Me-Kisan OS • Connecting to ${selectedApp?.name || "UPI App"}...`}
            </p>
            <p className="text-xs font-semibold leading-[1.45] text-amber-800 dark:text-amber-300">
              Do not press back or close the app while completing UPI payment.
            </p>
          </div>
        </div>
      )}

      {/* Primary Razorpay UPI Pay CTA */}
      <div className="sticky bottom-0 z-10 -mx-1 rounded-2xl border border-[#DCE8D8] bg-white/95 p-3 shadow-md backdrop-blur dark:border-[#26382E] dark:bg-[#16221B]/95">
        <button
          type="button"
          disabled={busy || !selectedApp}
          onClick={() => void handlePayClick()}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#1B5E20] px-4 py-3 text-sm font-extrabold leading-[1.4] text-white shadow-sm transition hover:bg-[#14532D] disabled:opacity-45 dark:bg-[#8BC34A] dark:text-[#0B120E]"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Smartphone className="h-4 w-4" />
          )}
          <span>
            {selectedApp
              ? `Pay ${formattedAmount} via ${selectedApp.shortName} UPI`
              : isMr
              ? `पेमेंट करण्यासाठी UPI अ‍ॅप निवडा (${formattedAmount})`
              : `Select a UPI App to Pay ${formattedAmount}`}
          </span>
        </button>
        <p className="mt-1.5 flex items-center justify-center gap-1 text-[10.5px] font-semibold text-gray-500 dark:text-gray-400">
          <ShieldCheck className="h-3 w-3 text-[#1B5E20] dark:text-[#8BC34A]" />
          <span>Me-Kisan OS Official UPI Gateway</span>
        </p>
      </div>
    </div>
  );
}
