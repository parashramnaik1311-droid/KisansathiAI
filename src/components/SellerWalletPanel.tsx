"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowDownToLine,
  CheckCircle2,
  IndianRupee,
  Landmark,
  Loader2,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { useKisan } from "@/context/KisanContext";

interface SellerBankSummary {
  account_holder: string;
  account_number_masked: string;
  ifsc_masked: string;
  bank_name: string | null;
}

interface SellerWithdrawalItem {
  id: string;
  amount: number;
  bank_account_holder: string;
  bank_account_number_masked: string;
  bank_ifsc_masked: string;
  bank_name: string | null;
  reference_id: string;
  status: string;
  created_at: string;
  transferred_at: string | null;
}

interface SellerWalletSummary {
  availableBalance: number;
  onlineEarnings: number;
  referralBonusTotal?: number;
  referralBonuses?: Array<{
    id: string;
    code: string;
    amount: number;
    order_id: string | null;
    rewarded_at: string | null;
    kind: "referee" | "referrer";
  }>;
  referralClaim?: {
    id: string;
    referral_code: string;
    status: string;
    reward_amount: number;
    note: string | null;
  } | null;
  codOrderSales: number;
  totalWithdrawn: number;
  penaltyDeductions?: number;
  sellerRejectionCount?: number;
  penalties?: Array<{
    id: string;
    order_id: string | null;
    amount: number;
    reason: string | null;
    status: string;
    created_at: string;
  }>;
  bankConfigured: boolean;
  bankSummary: SellerBankSummary | null;
  hasShopProfile: boolean;
  hasVerifiedShop?: boolean;
  withdrawals: SellerWithdrawalItem[];
  razorpayConfigured?: boolean;
  razorpayPayoutReady?: boolean;
}

export default function SellerWalletPanel() {
  const { accessToken, farmerName, t } = useKisan();
  const [summary, setSummary] = useState<SellerWalletSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [bankFormOpen, setBankFormOpen] = useState(false);

  const [accountHolder, setAccountHolder] = useState(farmerName || "");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifsc, setIfsc] = useState("");
  const [bankName, setBankName] = useState("");
  const [savingBank, setSavingBank] = useState(false);
  const [bankError, setBankError] = useState<string | null>(null);
  const [bankNotice, setBankNotice] = useState<string | null>(null);

  const [withdrawAmt, setWithdrawAmt] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [withdrawSuccess, setWithdrawSuccess] = useState<string | null>(null);

  const loadWallet = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch("/api/seller-wallet", {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      });
      if (res.ok) {
        const json = (await res.json()) as SellerWalletSummary;
        setSummary(json);
        if (json.bankSummary?.account_holder && !accountHolder) {
          setAccountHolder(json.bankSummary.account_holder);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [accessToken, accountHolder]);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet]);

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setSavingBank(true);
    setBankError(null);
    setBankNotice(null);
    try {
      const res = await fetch("/api/seller-wallet", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          account_holder: accountHolder.trim(),
          account_number: accountNumber.replace(/\D/g, ""),
          ifsc: ifsc.trim().toUpperCase(),
          bank_name: bankName.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBankError(json?.error || "Failed to save bank details");
        return;
      }
      setSummary(json as SellerWalletSummary);
      setAccountNumber("");
      setIfsc("");
      setBankFormOpen(false);
      setBankNotice("✓");
      window.setTimeout(() => setBankNotice(null), 3000);
    } finally {
      setSavingBank(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    const amt = Number(withdrawAmt);
    if (!Number.isFinite(amt) || amt <= 0) return;

    setWithdrawing(true);
    setWithdrawError(null);
    setWithdrawSuccess(null);
    try {
      const res = await fetch("/api/seller-wallet", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ amount: amt }),
      });
      const json = await res.json();
      if (!res.ok) {
        setWithdrawError(json?.error || "Withdrawal failed");
        return;
      }
      setSummary(json as SellerWalletSummary);
      setWithdrawAmt("");
      setWithdrawSuccess(json?.withdrawal?.reference_id || "Transferred ✓");
      window.setTimeout(() => setWithdrawSuccess(null), 5000);
    } finally {
      setWithdrawing(false);
    }
  };

  if (loading && !summary) {
    return (
      <div className="flex items-center justify-center rounded-[24px] border border-[#DCE8D8] bg-white p-10 dark:border-[#26382E] dark:bg-[#16241C]">
        <Loader2 className="h-6 w-6 animate-spin text-[#1B5E20]" />
      </div>
    );
  }

  const available = summary?.availableBalance ?? 0;

  return (
    <div className="space-y-4">
      {/* Wallet Hero Card */}
      <div className="rounded-[24px] bg-gradient-to-br from-[#0C3B2E] via-[#14532D] to-[#2E7D32] p-5 text-white shadow-card">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-[#DCEDC8]">
              {t.availableWalletBalanceLabel}
            </p>
            <p className="mt-1 flex items-center text-3xl font-black">
              <IndianRupee className="mr-0.5 h-6 w-6 text-[#FDD835]" />
              {available}
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
            <Wallet className="h-6 w-6 text-[#FDD835]" />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/15 pt-3 text-xs">
          <div>
            <p className="text-[11px] font-medium text-[#DCEDC8]">{t.onlineEarningsLabel}</p>
            <p className="font-extrabold">₹{summary?.onlineEarnings ?? 0}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[#DCEDC8]">{t.withdrawnAmountLabel}</p>
            <p className="font-extrabold text-[#FDD835]">₹{summary?.totalWithdrawn ?? 0}</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-medium text-[#DCEDC8]">{t.codOrdersSalesLabel}</p>
            <p className="font-extrabold">₹{summary?.codOrderSales ?? 0}</p>
          </div>
        </div>
        {(summary?.referralBonusTotal ?? 0) > 0 && (
          <div className="mt-2.5 flex items-center justify-between rounded-xl bg-emerald-950/40 px-3 py-1.5 text-xs font-bold text-[#FDD835]">
            <span>🎁 Referral Bonus Credited</span>
            <span>+ ₹{summary?.referralBonusTotal}</span>
          </div>
        )}
        {(summary?.penaltyDeductions ?? 0) > 0 && (
          <div className="mt-2.5 flex items-center justify-between rounded-xl bg-rose-950/60 px-3 py-1.5 text-xs font-bold text-rose-200">
            <span>Rejection Penalties Deducted ({summary?.sellerRejectionCount || summary?.penalties?.length || 0})</span>
            <span>- ₹{summary?.penaltyDeductions}</span>
          </div>
        )}
      </div>

      {/* Withdraw Your Earnings / Missing Bank Check */}
      <div className="space-y-3 rounded-[24px] border border-[#DCE8D8] bg-white p-4 shadow-card dark:border-[#26382E] dark:bg-[#16241C]">
        {summary?.hasShopProfile && summary?.hasVerifiedShop === false && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-bold text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            🔒 Seller KYC Verification Pending: Upload your Shop KYC documents in Seller Hub. Bank account linking and payouts remain disabled until Admin approves your shop.
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E8F5E9] text-[#1B5E20] dark:bg-[#0B120E] dark:text-[#FDD835]">
              <Landmark className="h-4 w-4" />
            </div>
            <h3 className="text-sm font-extrabold">Me-Kisan OS • {t.withdrawYourEarningsBtn}</h3>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-medium leading-[1.2] text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            <ShieldCheck className="h-3 w-3" />
            {summary?.razorpayConfigured ? "Me-Kisan OS + Razorpay ✓" : t.bankEncryptedBadge}
          </span>
        </div>

        {!summary?.bankConfigured && !bankFormOpen ? (
          <div className="space-y-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 dark:border-amber-800 dark:bg-amber-950/40">
            <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
              {t.bankEncryptedBadge}
            </p>
            <button
              type="button"
              disabled={Boolean(summary?.hasShopProfile && summary?.hasVerifiedShop === false)}
              onClick={() => setBankFormOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-4 py-2 text-xs font-extrabold text-white shadow-sm disabled:opacity-45"
            >
              <span>{t.addYourBankDetailsBtn} →</span>
            </button>
          </div>
        ) : null}

        {summary?.bankConfigured && summary.bankSummary && !bankFormOpen && (
          <>
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] px-3.5 py-2.5 text-xs dark:border-[#26382E] dark:bg-[#0B120E]">
              <div className="min-w-0">
                <p className="truncate font-extrabold">
                  {summary.bankSummary.account_holder}
                </p>
                <p className="truncate font-mono text-xs text-gray-500 dark:text-gray-400">
                  {summary.bankSummary.bank_name || "Bank"} •{" "}
                  {summary.bankSummary.account_number_masked} •{" "}
                  {summary.bankSummary.ifsc_masked}
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(summary?.hasShopProfile && summary?.hasVerifiedShop === false)}
                onClick={() => setBankFormOpen(true)}
                className="shrink-0 rounded-lg border border-[#CBE0C4] bg-white px-2.5 py-1 text-xs font-bold text-[#1B5E20] disabled:opacity-45 dark:border-[#26382E] dark:bg-[#16241C] dark:text-[#8BC34A]"
              >
                {t.editBankDetailsBtn}
              </button>
            </div>

            {bankNotice && (
              <p className="text-xs font-bold text-emerald-700 dark:text-[#8BC34A]">
                {t.bankEncryptedBadge} ✓
              </p>
            )}

            <form onSubmit={handleWithdraw} className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {[100, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={available < amt}
                    onClick={() => setWithdrawAmt(String(amt))}
                    className="rounded-full border border-[#CBE0C4] bg-[#F1F8E9] px-3 py-1.5 text-xs font-extrabold text-[#1B5E20] disabled:opacity-40 dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#8BC34A]"
                  >
                    ₹{amt}
                  </button>
                ))}
                {available > 0 && (
                  <button
                    type="button"
                    onClick={() => setWithdrawAmt(String(available))}
                    className="rounded-full bg-[#FDD835] px-3 py-1.5 text-xs font-black text-[#142815]"
                  >
                    ₹{available}
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <div className="relative flex-1">
                  <IndianRupee className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#1B5E20]" />
                  <input
                    type="number"
                    min="1"
                    max={available > 0 ? available : undefined}
                    step="0.01"
                    required
                    value={withdrawAmt}
                    onChange={(e) => setWithdrawAmt(e.target.value)}
                    placeholder="₹ Amount"
                    className="w-full rounded-[12px] border border-[#DCE8D8] bg-[#F8FCF6] py-2.5 pl-9 pr-3 text-sm font-extrabold dark:border-[#26382E] dark:bg-[#0B120E]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={
                    Boolean(summary?.hasShopProfile && summary?.hasVerifiedShop === false) ||
                    withdrawing ||
                    available <= 0 ||
                    !withdrawAmt ||
                    Number(withdrawAmt) <= 0
                  }
                  className="inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-[12px] bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-4 text-xs font-extrabold text-white shadow-sm disabled:opacity-50"
                >
                  {withdrawing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowDownToLine className="h-4 w-4 text-[#FDD835]" />
                  )}
                  <span>{withdrawing ? t.savingLabel : t.withdrawYourEarningsBtn}</span>
                </button>
              </div>
              {withdrawError && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs font-bold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
                  Me-Kisan OS • Payout Error: {withdrawError}
                </div>
              )}
              {withdrawSuccess && (
                <div className="rounded-xl border border-emerald-400 bg-emerald-50 px-3 py-2.5 text-xs font-extrabold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                  Me-Kisan OS • Withdrawal Successful ✓ — {withdrawSuccess}
                </div>
              )}
            </form>
          </>
        )}

        {/* Encrypted Bank Details Form */}
        {bankFormOpen && (
          <form
            onSubmit={handleSaveBank}
            className="space-y-2.5 rounded-2xl border border-[#CBE0C4] bg-[#F8FCF6] p-3.5 text-xs dark:border-[#26382E] dark:bg-[#0B120E]"
          >
            <input
              type="text"
              required
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              placeholder="Account Holder Name *"
              className="w-full rounded-xl border border-[#DCE8D8] bg-white px-3 py-2.5 font-semibold dark:border-[#26382E] dark:bg-[#16241C]"
            />
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                inputMode="numeric"
                required
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
                placeholder="Bank Account Number *"
                className="rounded-xl border border-[#DCE8D8] bg-white px-3 py-2.5 font-mono font-semibold dark:border-[#26382E] dark:bg-[#16241C]"
              />
              <input
                type="text"
                required
                maxLength={11}
                value={ifsc}
                onChange={(e) => setIfsc(e.target.value.toUpperCase())}
                placeholder="IFSC Code (e.g. SBIN0001234) *"
                className="rounded-xl border border-[#DCE8D8] bg-white px-3 py-2.5 font-mono uppercase font-semibold dark:border-[#26382E] dark:bg-[#16241C]"
              />
            </div>
            <input
              type="text"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="Bank Name (Optional)"
              className="w-full rounded-xl border border-[#DCE8D8] bg-white px-3 py-2.5 font-semibold dark:border-[#26382E] dark:bg-[#16241C]"
            />
            {bankError && (
              <p className="rounded-xl bg-rose-50 px-3 py-2 font-bold text-rose-700">
                Me-Kisan OS • Bank Error: {bankError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setBankFormOpen(false)}
                className="flex-1 rounded-xl border border-[#DCE8D8] bg-white py-2.5 font-bold dark:border-[#26382E] dark:bg-[#16241C]"
              >
                {t.goBackBtn}
              </button>
              <button
                type="submit"
                disabled={savingBank}
                className="flex-[2] min-h-[44px] rounded-[12px] bg-[#1B5E20] py-2.5 font-extrabold text-white disabled:opacity-60"
              >
                {savingBank ? t.savingLabel : t.addYourBankDetailsBtn}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Withdrawal History */}
      <div className="space-y-2.5 rounded-[24px] border border-[#DCE8D8] bg-white p-4 shadow-card dark:border-[#26382E] dark:bg-[#16241C]">
        <h3 className="text-sm font-extrabold">{t.withdrawalHistoryTitle}</h3>
        {!summary?.withdrawals?.length ? (
          <p className="rounded-xl border border-dashed border-[#CBE0C4] bg-[#F8FCF6] p-4 text-center text-xs font-semibold text-gray-500 dark:border-[#26382E] dark:bg-[#0B120E]">
            {t.noWithdrawalsYetMsg}
          </p>
        ) : (
          <div className="space-y-2">
            {summary.withdrawals.map((wd) => (
              <div
                key={wd.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3 text-xs dark:border-[#26382E] dark:bg-[#0B120E]"
              >
                <div className="min-w-0">
                  <p className="truncate font-mono font-extrabold">{wd.reference_id}</p>
                  <p className="truncate text-gray-500">
                    {wd.bank_name || "Bank"} {wd.bank_account_number_masked} • {wd.bank_ifsc_masked}
                  </p>
                  <p className="text-[11px] text-gray-400">
                    {new Date(wd.transferred_at || wd.created_at).toLocaleString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-black text-[#1B5E20] dark:text-[#8BC34A]">
                    ₹{wd.amount}
                  </p>
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium leading-[1.2] text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    {wd.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
