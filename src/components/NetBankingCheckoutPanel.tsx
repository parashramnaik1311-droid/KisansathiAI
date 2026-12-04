"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Landmark,
  Loader2,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  ALL_INDIAN_BANKS,
  POPULAR_INDIAN_BANKS,
  type IndianBankOption,
} from "@/lib/indianBanks";

interface NetBankingCheckoutPanelProps {
  payableAmountInr: number;
  language?: string;
  busy?: boolean;
  errorText?: string | null;
  onPayWithBank: (bank: IndianBankOption) => Promise<void> | void;
  onSwitchToUpi: () => void;
  onBack: () => void;
}

export default function NetBankingCheckoutPanel({
  payableAmountInr,
  language = "en",
  busy = false,
  errorText = null,
  onPayWithBank,
  onSwitchToUpi,
  onBack,
}: NetBankingCheckoutPanelProps) {
  const isMr = language === "mr";
  const [selectedBank, setSelectedBank] = useState<IndianBankOption>(
    POPULAR_INDIAN_BANKS[1]
  );
  const [searchQuery, setSearchQuery] = useState("");

  const filteredBanks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return ALL_INDIAN_BANKS;
    return ALL_INDIAN_BANKS.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.shortName.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.marathiName.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const formattedAmount = `₹${Math.round(payableAmountInr).toLocaleString("en-IN")}`;

  return (
    <div className="space-y-4">
      {/* Header Row */}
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
              {isMr ? "नेट बँकिंग निवडा (Net Banking)" : "Select Bank for Net Banking"}
            </h4>
            <p className="text-xs font-medium leading-[1.4] text-gray-500 dark:text-gray-400">
              {isMr ? "थेट तुमच्या बँक लॉगिन पेजवर जाईल" : "Direct bank redirection via Razorpay"}
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-[#FDD835] px-3 py-1 text-xs font-black text-[#0B2915]">
          {formattedAmount}
        </span>
      </div>

      {/* Popular Indian Banks Grid */}
      <div className="space-y-2">
        <p className="text-xs font-extrabold uppercase tracking-wide text-[#1B5E20] dark:text-[#8BC34A]">
          {isMr ? "लोकप्रिय भारतीय बँका" : "Popular Indian Banks"}
        </p>
        <div className="grid grid-cols-3 gap-2">
          {POPULAR_INDIAN_BANKS.map((bank) => {
            const active = selectedBank.code === bank.code;
            return (
              <button
                key={bank.code}
                type="button"
                disabled={busy}
                onClick={() => setSelectedBank(bank)}
                className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition ${
                  active
                    ? "border-[#1B5E20] bg-[#E8F5E9] shadow-sm dark:border-[#8BC34A] dark:bg-[#102016]"
                    : "border-[#DCE8D8] bg-white hover:bg-[#F8FCF6] dark:border-[#26382E] dark:bg-[#16221B]"
                }`}
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-[11px] font-black ${bank.accentBg} ${bank.accentText}`}
                >
                  {bank.shortName}
                </span>
                <span className="line-clamp-2 text-[11.5px] font-bold leading-[1.4]">
                  {isMr ? bank.marathiName : bank.name}
                </span>
                <span className="font-mono text-[10px] font-semibold text-gray-400">
                  {bank.code}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search Bar + Full Regional/Commercial Bank List */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isMr
                ? "बँक शोधा (उदा. SBI, महाराष्ट्र, सारस्वत, BOB)..."
                : "Search regional, rural or commercial bank..."
            }
            className="w-full rounded-xl border border-[#CBE0C4] bg-white py-2.5 pl-9 pr-8 text-xs font-semibold leading-[1.4] dark:border-[#26382E] dark:bg-[#0B120E]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
          {filteredBanks.length === 0 ? (
            <p className="rounded-xl bg-[#F5F7F5] py-4 text-center text-xs font-semibold text-gray-500 dark:bg-[#0B120E]">
              {isMr ? "जुळणारी बँक सापडली नाही." : "No matching bank found."}
            </p>
          ) : (
            filteredBanks.map((bank) => {
              const active = selectedBank.code === bank.code;
              return (
                <button
                  key={bank.code}
                  type="button"
                  disabled={busy}
                  onClick={() => setSelectedBank(bank)}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                    active
                      ? "border-[#1B5E20] bg-[#E8F5E9] dark:border-[#8BC34A] dark:bg-[#102016]"
                      : "border-[#DCE8D8] bg-white hover:bg-[#F8FCF6] dark:border-[#26382E] dark:bg-[#16221B]"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[10px] font-black ${bank.accentBg} ${bank.accentText}`}
                    >
                      {bank.shortName}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold leading-[1.4]">
                        {bank.name}
                      </p>
                      <p className="truncate text-[11px] font-medium leading-[1.4] text-gray-500 dark:text-gray-400">
                        {bank.marathiName} • {bank.code}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`h-4 w-4 shrink-0 rounded-full border-2 flex items-center justify-center ${
                      active
                        ? "border-[#1B5E20] dark:border-[#8BC34A]"
                        : "border-gray-300 dark:border-gray-600"
                    }`}
                  >
                    {active && (
                      <span className="h-2 w-2 rounded-full bg-[#1B5E20] dark:bg-[#8BC34A]" />
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Payment Failure / Retry Sheet */}
      {errorText && (
        <div className="space-y-2 rounded-2xl border border-rose-300 bg-rose-50 p-3.5 text-xs dark:border-rose-900/60 dark:bg-rose-950/30">
          <div className="flex items-start gap-2 font-bold text-rose-700 dark:text-rose-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="leading-[1.45]">{errorText}</span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onSwitchToUpi}
              className="flex-1 rounded-xl bg-[#1B5E20] py-2 text-xs font-extrabold text-white"
            >
              {isMr ? "UPI ने प्रयत्न करा" : "Retry with UPI"}
            </button>
            <button
              type="button"
              onClick={() => void onPayWithBank(selectedBank)}
              className="flex-1 rounded-xl border border-[#1B5E20] py-2 text-xs font-extrabold text-[#1B5E20] dark:text-[#8BC34A]"
            >
              {isMr ? "पुन्हा प्रयत्न करा" : "Retry Bank"}
            </button>
          </div>
        </div>
      )}

      {/* Bank Redirecting / Processing Overlay */}
      {busy && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          <div className="leading-[1.45]">
            <p>Do not press back or close the app while connecting to your bank.</p>
            <p className="text-[11px] font-semibold">
              बँकेशी जोडताना कृपया Back दाबू नका किंवा अ‍ॅप बंद करू नका.
            </p>
          </div>
        </div>
      )}

      {/* Sticky Bottom CTA Button */}
      <div className="sticky bottom-0 z-10 -mx-1 rounded-2xl border border-[#DCE8D8] bg-white/95 p-3 shadow-md backdrop-blur dark:border-[#26382E] dark:bg-[#16221B]/95">
        <button
          type="button"
          disabled={busy}
          onClick={() => void onPayWithBank(selectedBank)}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#1B5E20] px-4 py-3 text-sm font-extrabold leading-[1.4] text-white shadow-sm transition hover:bg-[#14532D] disabled:opacity-60 dark:bg-[#8BC34A] dark:text-[#0B120E]"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Landmark className="h-4 w-4" />
          )}
          <span>{`Pay ${formattedAmount} via ${selectedBank.shortName} NetBanking`}</span>
        </button>
        <p className="mt-1.5 flex items-center justify-center gap-1 text-[10.5px] font-semibold text-gray-500 dark:text-gray-400">
          <ShieldCheck className="h-3 w-3 text-[#1B5E20] dark:text-[#8BC34A]" />
          <span>256-bit Secured Razorpay Bank Gateway</span>
        </p>
      </div>
    </div>
  );
}
