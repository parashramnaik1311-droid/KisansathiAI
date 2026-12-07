"use client";

import React, { useState } from "react";
import { Info } from "lucide-react";

interface CheckoutBillSummaryCardProps {
  itemTotal: number;
  deliveryFee: number;
  platformFee: number;
  referralDiscountAmount?: number;
  referralDiscountPct?: number;
  referralCodeUsed?: string;
  distanceKm?: number;
  deliveryMode: "delivery" | "pickup";
  grandTotal: number;
  itemsLabel?: string;
  deliveryLabel?: string;
  selfPickupFreeLabel?: string;
  payableTotalLabel?: string;
}

export default function CheckoutBillSummaryCard({
  itemTotal,
  deliveryFee,
  platformFee,
  referralDiscountAmount = 0,
  referralDiscountPct = 0,
  referralCodeUsed,
  distanceKm,
  deliveryMode,
  grandTotal,
  itemsLabel = "Item Total",
  deliveryLabel = "Delivery Fee",
  selfPickupFreeLabel = "Self Pickup",
  payableTotalLabel = "Total Payable",
}: CheckoutBillSummaryCardProps) {
  const [showPlatformTip, setShowPlatformTip] = useState(false);

  return (
    <div className="space-y-2.5 rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-4 text-[15px] leading-[1.55] shadow-sm dark:border-[#26382E] dark:bg-[#0B120E]">
      <p className="text-xs font-medium uppercase tracking-wider leading-[1.4] text-gray-500">
        Bill Summary
      </p>

      <div className="flex items-center justify-between text-gray-700 dark:text-gray-300">
        <span>{itemsLabel}</span>
        <span className="font-semibold text-[#142815] dark:text-[#F1F5F2]">
          ₹{itemTotal.toFixed(0)}
        </span>
      </div>

      <div className="flex items-center justify-between text-gray-700 dark:text-gray-300">
        <span>
          {deliveryLabel}{" "}
          <span className="text-xs font-normal leading-[1.4] text-gray-500">
            ({deliveryMode === "delivery" ? `~${distanceKm ?? 1} km • ₹25/km` : selfPickupFreeLabel})
          </span>
        </span>
        <span className="font-semibold text-[#1B5E20] dark:text-[#8BC34A]">
          {deliveryFee > 0 ? `+₹${deliveryFee.toFixed(0)}` : "FREE (₹0)"}
        </span>
      </div>

      <div className="relative flex items-center justify-between text-gray-700 dark:text-gray-300">
        <div className="flex items-center gap-1.5">
          <span>Platform Fee</span>
          <button
            type="button"
            aria-label="Platform fee details"
            onClick={() => setShowPlatformTip((v) => !v)}
            className="rounded-full p-1 text-emerald-700 hover:bg-emerald-100 dark:text-[#8BC34A] dark:hover:bg-[#16221B]"
          >
            <Info className="h-4 w-4" />
          </button>
        </div>
        <span className="font-semibold text-[#142815] dark:text-[#F1F5F2]">
          +₹{platformFee.toFixed(0)}
        </span>
      </div>

      {referralDiscountAmount > 0 && (
        <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-2.5 py-1.5 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
          <span className="text-xs font-extrabold">
            Referral Offer ({referralDiscountPct > 0 ? `${referralDiscountPct}% OFF` : "Discount"}
            {referralCodeUsed ? ` • ${referralCodeUsed}` : ""})
          </span>
          <span className="text-sm font-black">-₹{referralDiscountAmount.toFixed(0)}</span>
        </div>
      )}

      {showPlatformTip && (
        <p className="rounded-xl bg-[#E8F5E9] px-3 py-2 text-xs font-medium leading-[1.4] text-[#14532D] dark:bg-[#16221B] dark:text-[#A5D6A7]">
          Nominal fee supports 24×7 AI crop advisory, real-time GPS rider tracking &amp; secure payments.
        </p>
      )}

      <div className="flex items-center justify-between border-t border-[#DCE8D8] pt-2.5 text-base font-semibold leading-[1.4] text-[#1B5E20] dark:border-[#26382E] dark:text-[#8BC34A]">
        <span>{payableTotalLabel}</span>
        <span>₹{grandTotal.toFixed(0)}</span>
      </div>
    </div>
  );
}
