"use client";

import React, { useState } from "react";
import { Info } from "lucide-react";

interface CheckoutBillSummaryCardProps {
  itemTotal: number;
  deliveryFee: number;
  platformFee: number;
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
    <div className="space-y-2 rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3.5 text-xs shadow-sm dark:border-[#26382E] dark:bg-[#0B120E]">
      <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-gray-500">
        Bill Summary
      </p>

      <div className="flex items-center justify-between text-gray-700 dark:text-gray-300">
        <span>{itemsLabel}</span>
        <span className="font-bold text-[#142815] dark:text-[#F1F5F2]">
          ₹{itemTotal.toFixed(0)}
        </span>
      </div>

      <div className="flex items-center justify-between text-gray-700 dark:text-gray-300">
        <span>
          {deliveryLabel}{" "}
          <span className="text-[10.5px] text-gray-500">
            ({deliveryMode === "delivery" ? `~${distanceKm ?? 1} km` : selfPickupFreeLabel})
          </span>
        </span>
        <span className="font-bold text-[#1B5E20] dark:text-[#8BC34A]">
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
            className="rounded-full p-0.5 text-emerald-700 hover:bg-emerald-100 dark:text-[#8BC34A] dark:hover:bg-[#16221B]"
          >
            <Info className="h-3.5 w-3.5" />
          </button>
        </div>
        <span className="font-bold text-[#142815] dark:text-[#F1F5F2]">
          +₹{platformFee.toFixed(0)}
        </span>
      </div>

      {showPlatformTip && (
        <p className="rounded-xl bg-[#E8F5E9] px-2.5 py-2 text-[10.5px] font-semibold leading-snug text-[#14532D] dark:bg-[#16221B] dark:text-[#A5D6A7]">
          Nominal fee supports 24×7 AI crop advisory, real-time GPS rider tracking &amp; secure payments.
        </p>
      )}

      <div className="flex items-center justify-between border-t border-[#DCE8D8] pt-2 text-sm font-extrabold text-[#1B5E20] dark:border-[#26382E] dark:text-[#8BC34A]">
        <span>{payableTotalLabel}</span>
        <span>₹{grandTotal.toFixed(0)}</span>
      </div>
    </div>
  );
}
