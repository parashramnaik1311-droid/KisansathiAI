"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Landmark,
  Loader2,
  Lock,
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
  itemTotalInr: number;
  deliveryFeeInr: number;
  platformFeeInr: number;
  payableAmountInr: number;
  initialCustomerName?: string;
  initialCustomerPhone?: string;
  language?: string;
  busy?: boolean;
  delayedPolling?: boolean;
  errorText?: string | null;
  onPayWithBank: (params: {
    bank: IndianBankOption;
    customerName: string;
    customerPhone: string;
  }) => Promise<void> | void;
  onSwitchToUpi: () => void;
  onBack: () => void;
}

export default function NetBankingCheckoutPanel({
  itemTotalInr,
  deliveryFeeInr,
  platformFeeInr,
  payableAmountInr,
  initialCustomerName = "",
  initialCustomerPhone = "",
  language = "en",
  busy = false,
  delayedPolling = false,
  errorText = null,
  onPayWithBank,
  onSwitchToUpi,
  onBack,
}: NetBankingCheckoutPanelProps) {
  const isMr = language === "mr";
  // Must stay null initially until user picks a bank explicitly
  const [selectedBank, setSelectedBank] = useState<IndianBankOption | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [customerName, setCustomerName] = useState(initialCustomerName);
  const [customerPhone, setCustomerPhone] = useState(
    initialCustomerPhone.replace(/\D/g, "").slice(-10)
  );
  const [localErr, setLocalErr] = useState<string | null>(null);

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
  const combinedErr = localErr || errorText;

  const handleSubmitBankPay = () => {
    if (!selectedBank) return;
    const cleanPhone = customerPhone.replace(/\D/g, "").slice(-10);
    if (customerName.trim().length < 2 || cleanPhone.length < 10) {
      setLocalErr(
        isMr
          ? "कृपया खातेधारकाचे नाव आणि १० अंकी मोबाईल नंबर भरा."
          : "Please enter Account Holder Name and valid 10-digit Mobile Number for your receipt."
      );
      return;
    }
    setLocalErr(null);
    void onPayWithBank({
      bank: selectedBank,
      customerName: customerName.trim(),
      customerPhone: cleanPhone,
    });
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] px-4 py-3 dark:border-[#26382E] dark:bg-[#0B120E]">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            disabled={busy || delayedPolling}
            onClick={onBack}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#CBE0C4] bg-white text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#8BC34A]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h4 className="text-sm font-extrabold leading-[1.4] text-[#14532D] dark:text-[#A5D6A7]">
              {isMr ? "नेट बँकिंग निवडा (Net Banking)" : "Net Banking Checkout"}
            </h4>
            <p className="text-xs font-medium leading-[1.4] text-gray-500 dark:text-gray-400">
              {isMr
                ? "बँक निवडल्यानंतर पेमेंट फॉर्म उघडेल"
                : "Select your bank to confirm and pay securely"}
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-[#FDD835] px-3 py-1 text-xs font-black text-[#0B2915]">
          {formattedAmount}
        </span>
      </div>

      {/* Delayed Bank Confirmation State */}
      {delayedPolling ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-center space-y-2.5 dark:border-amber-800 dark:bg-amber-950/30">
          <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#1B5E20] dark:text-[#FDD835]" />
          <p className="text-sm font-black leading-[1.45] text-[#14532D] dark:text-amber-100">
            Payment Processing – बँकेकडून कन्फर्मेशनची प्रतीक्षा आहे (Waiting for bank confirmation)
          </p>
          <p className="text-xs font-semibold text-amber-800 dark:text-amber-200">
            Checking bank status every 5 seconds. Do not close this page.
          </p>
        </div>
      ) : (
        <>
          {/* 1. Popular Indian Banks Grid */}
          <div className="space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-wide text-[#1B5E20] dark:text-[#8BC34A]">
              {isMr ? "लोकप्रिय भारतीय बँका" : "Popular Indian Banks"}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {POPULAR_INDIAN_BANKS.map((bank) => {
                const active = selectedBank?.code === bank.code;
                return (
                  <button
                    key={bank.code}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setSelectedBank(bank);
                      setLocalErr(null);
                    }}
                    className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition ${
                      active
                        ? "border-2 border-[#1B5E20] bg-[#E8F5E9] shadow-sm dark:border-[#8BC34A] dark:bg-[#102016]"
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

          {/* 2. Search Bar & Commercial / Gramin / Co-op Banks */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search your bank / तुमची बँक शोधा"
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

            <div className="max-h-44 space-y-1.5 overflow-y-auto pr-0.5">
              {filteredBanks.length === 0 ? (
                <p className="rounded-xl bg-[#F5F7F5] py-4 text-center text-xs font-semibold text-gray-500 dark:bg-[#0B120E]">
                  {isMr ? "जुळणारी बँक सापडली नाही." : "No matching bank found."}
                </p>
              ) : (
                filteredBanks.map((bank) => {
                  const active = selectedBank?.code === bank.code;
                  return (
                    <button
                      key={bank.code}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setSelectedBank(bank);
                        setLocalErr(null);
                      }}
                      className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                        active
                          ? "border-2 border-[#1B5E20] bg-[#E8F5E9] dark:border-[#8BC34A] dark:bg-[#102016]"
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

          {/* 3. Dynamic Payment Confirmation Form Card (Appears once Bank Selected) */}
          {selectedBank && (
            <div className="space-y-3 rounded-2xl border-2 border-[#1B5E20] bg-white p-4 shadow-sm dark:border-[#8BC34A] dark:bg-[#16221B]">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DCE8D8] dark:border-[#26382E]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-black ${selectedBank.accentBg} ${selectedBank.accentText}`}
                  >
                    {selectedBank.shortName}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold leading-[1.4]">
                      {selectedBank.name} ({selectedBank.code})
                    </p>
                    <p className="truncate text-[11px] font-medium text-gray-500 dark:text-gray-400">
                      {selectedBank.marathiName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setSelectedBank(null)}
                  className="shrink-0 rounded-lg bg-[#E8F5E9] px-2.5 py-1 text-[11px] font-extrabold text-[#1B5E20] dark:bg-[#0B120E] dark:text-[#8BC34A]"
                >
                  {isMr ? "बँक बदला" : "Change Bank"}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
                <div>
                  <label className="mb-1 block font-bold text-gray-600 dark:text-gray-300">
                    {isMr ? "खातेधारकाचे नाव *" : "Account Holder / Customer Name *"}
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={isMr ? "पूर्ण नाव" : "Full name"}
                    className="w-full rounded-xl border border-[#CBE0C4] bg-[#F8FCF6] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-gray-600 dark:text-gray-300">
                    {isMr ? "मोबाईल नंबर *" : "Mobile Number *"}
                  </label>
                  <input
                    type="tel"
                    maxLength={10}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, ""))}
                    placeholder="10-digit mobile"
                    className="w-full rounded-xl border border-[#CBE0C4] bg-[#F8FCF6] px-3 py-2 font-semibold dark:border-[#26382E] dark:bg-[#0B120E]"
                  />
                </div>
              </div>

              {/* Itemized Price Breakdown */}
              <div className="rounded-xl border border-[#DCE8D8] bg-[#F8FCF6] p-3 text-xs space-y-1 dark:border-[#26382E] dark:bg-[#0B120E]">
                <div className="flex justify-between font-medium text-gray-600 dark:text-gray-300">
                  <span>{isMr ? "वस्तूंची किंमत (Item Total)" : "Item Total"}</span>
                  <span>₹{Math.round(itemTotalInr)}</span>
                </div>
                <div className="flex justify-between font-medium text-gray-600 dark:text-gray-300">
                  <span>{isMr ? "डिलिव्हरी शुल्क" : "Delivery Fee"}</span>
                  <span>{deliveryFeeInr > 0 ? `₹${Math.round(deliveryFeeInr)}` : "FREE"}</span>
                </div>
                <div className="flex justify-between font-medium text-gray-600 dark:text-gray-300">
                  <span>{isMr ? "प्लॅटफॉर्म शुल्क" : "Platform / Handling Fee"}</span>
                  <span>₹{Math.round(platformFeeInr)}</span>
                </div>
                <div className="flex justify-between border-t border-[#CBE0C4] pt-1.5 font-extrabold text-[#14532D] dark:border-[#26382E] dark:text-[#A5D6A7]">
                  <span>{isMr ? "एकूण देय रक्कम" : "Final Payable Amount"}</span>
                  <span>{formattedAmount}</span>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] font-semibold leading-[1.45] text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {`You will be securely redirected to ${selectedBank.name}'s official login page to complete payment via Customer ID/Password & OTP.`}
                </span>
              </div>
            </div>
          )}

          {/* Error & Failure Recovery Sheet */}
          {combinedErr && (
            <div className="space-y-2 rounded-2xl border border-rose-300 bg-rose-50 p-3.5 text-xs dark:border-rose-900/60 dark:bg-rose-950/30">
              <div className="flex items-start gap-2 font-bold text-rose-700 dark:text-rose-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="leading-[1.45]">{combinedErr}</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onSwitchToUpi}
                  className="flex-1 rounded-xl bg-[#1B5E20] py-2 text-xs font-extrabold text-white"
                >
                  {isMr ? "UPI किंवा दुसरी बँक वापरा" : "Retry with UPI or Another Bank"}
                </button>
                <button
                  type="button"
                  onClick={() => setLocalErr(null)}
                  className="rounded-xl border border-[#1B5E20] px-3 py-2 text-xs font-extrabold text-[#1B5E20] dark:text-[#8BC34A]"
                >
                  {isMr ? "बँक बदला" : "Change Bank"}
                </button>
              </div>
            </div>
          )}

          {/* Blocking Connecting Overlay */}
          {busy && selectedBank && (
            <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm">
              <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl space-y-3 dark:border dark:border-[#26382E] dark:bg-[#16221B]">
                <Loader2 className="mx-auto h-9 w-9 animate-spin text-[#1B5E20] dark:text-[#8BC34A]" />
                <p className="text-sm font-black leading-[1.45] text-[#14532D] dark:text-white">
                  {`Connecting to ${selectedBank.name}... Do not press back or close the app.`}
                </p>
                <p className="text-xs font-semibold leading-[1.45] text-amber-800 dark:text-amber-300">
                  बँकेशी जोडताना कृपया Back दाबू नका किंवा अ‍ॅप बंद करू नका.
                </p>
              </div>
            </div>
          )}

          {/* Sticky Bottom CTA Button (Disabled until Bank Selected) */}
          <div className="sticky bottom-0 z-10 -mx-1 rounded-2xl border border-[#DCE8D8] bg-white/95 p-3 shadow-md backdrop-blur dark:border-[#26382E] dark:bg-[#16221B]/95">
            <button
              type="button"
              disabled={busy || !selectedBank}
              onClick={handleSubmitBankPay}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#1B5E20] px-4 py-3 text-sm font-extrabold leading-[1.4] text-white shadow-sm transition hover:bg-[#14532D] disabled:opacity-45 dark:bg-[#8BC34A] dark:text-[#0B120E]"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Landmark className="h-4 w-4" />
              )}
              <span>
                {selectedBank
                  ? `Pay ${formattedAmount} via ${selectedBank.shortName} NetBanking`
                  : isMr
                  ? `पेमेंट करण्यासाठी बँक निवडा (${formattedAmount})`
                  : `Select a Bank to Pay ${formattedAmount}`}
              </span>
            </button>
            <p className="mt-1.5 flex items-center justify-center gap-1 text-[10.5px] font-semibold text-gray-500 dark:text-gray-400">
              <ShieldCheck className="h-3 w-3 text-[#1B5E20] dark:text-[#8BC34A]" />
              <span>256-bit Secured Razorpay Bank Gateway</span>
            </p>
          </div>
        </>
      )}
    </div>
  );
}
