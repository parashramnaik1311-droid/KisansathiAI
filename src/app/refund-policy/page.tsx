"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Clock, RefreshCw, ShieldCheck } from "lucide-react";
import PublicSiteHeader from "@/components/PublicSiteHeader";
import PublicSiteFooter from "@/components/PublicSiteFooter";
import { BUSINESS_INFO } from "@/data/websiteCatalog";

export default function RefundPolicyPage() {
  return (
    <div className="min-h-screen bg-[#F7FAF5] text-[#142815] dark:bg-[#060D09] dark:text-[#F1F5F2]">
      <PublicSiteHeader />

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
        <div className="rounded-3xl border border-[#DCE8D8] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#111D16] sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#ECF6E7] px-3 py-1 text-xs font-black text-[#1B5E20] dark:bg-[#1B3324] dark:text-[#8BC34A]">
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refund &amp; Cancellation Policy</span>
          </div>
          <h1 className="mt-3 text-2xl font-black sm:text-3xl">
            Me-Kisan OS — Cancellation &amp; Refund Policy
          </h1>
          <p className="mt-2 text-xs font-semibold text-gray-500 dark:text-gray-400">
            Effective Date: April 1, 2026 • Applicable to all prepaid Razorpay, UPI, Card, NetBanking, Wallet, and COD orders on {BUSINESS_INFO.websiteUrl}
          </p>
        </div>

        <section className="space-y-3 rounded-2xl border border-[#DCE8D8] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#111D16]">
          <h2 className="flex items-center gap-2 text-base font-black text-[#1B5E20] dark:text-[#8BC34A]">
            <CheckCircle2 className="h-5 w-5" />
            1. Order Cancellation Policy
          </h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
            <li>
              <strong>Free Pre-Dispatch Cancellation:</strong> Farmers and buyers may cancel any order free of charge from <em>My Orders</em> before the seller or MK Delivery Partner marks the order as <strong>Packed / Out for Delivery</strong>.
            </li>
            <li>
              <strong>Post-Dispatch Orders:</strong> Once dispatched from the Krushi Seva Kendra or Nursery, cancellation cannot be processed online; however, an eligible return/refund claim can be raised upon delivery if items are damaged or incorrect.
            </li>
            <li>
              <strong>Machinery &amp; Farm Services:</strong> Tractor, spray drone, harvester, and labor bookings may be cancelled without penalty at least 4 hours prior to the scheduled slot.
            </li>
          </ul>
        </section>

        <section className="space-y-3 rounded-2xl border border-[#DCE8D8] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#111D16]">
          <h2 className="flex items-center gap-2 text-base font-black text-[#1B5E20] dark:text-[#8BC34A]">
            <AlertCircle className="h-5 w-5" />
            2. Eligible Return &amp; Refund Grounds (Within 7 Days of Delivery)
          </h2>
          <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300">
            Customers can raise a return or refund request directly in the app (with clear product photo proof) or via {BUSINESS_INFO.supportEmail} within <strong>7 days of delivery</strong> for any of the following verified issues:
          </p>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-gray-700 dark:text-gray-300">
            <li><strong>Damaged / Leaked Product (DAMAGED_ITEM):</strong> Torn fertilizer bags, cracked pesticide bottles, or transit damage.</li>
            <li><strong>Wrong Product Delivered (WRONG_ITEM):</strong> Product, pack size, or formulation differs from order confirmation.</li>
            <li><strong>Missing Quantity (MISSING_ITEM):</strong> Short item count compared against the invoice.</li>
            <li><strong>Expired Batch / Non-Fulfillment:</strong> Seller unable to fulfill order or supplied past-expiry agricultural input.</li>
          </ul>
        </section>

        <section className="space-y-3 rounded-2xl border border-[#DCE8D8] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#111D16]">
          <h2 className="flex items-center gap-2 text-base font-black text-[#1B5E20] dark:text-[#8BC34A]">
            <Clock className="h-5 w-5" />
            3. Refund Timeline &amp; Processing Method
          </h2>
          <div className="rounded-xl bg-[#F4FAF0] p-4 text-sm leading-relaxed text-gray-800 dark:bg-[#16271D] dark:text-gray-200">
            Approved refunds for prepaid Razorpay transactions (UPI, Debit/Credit Cards, NetBanking) are initiated within <strong>24–48 hours</strong> of inspection/approval and credited back to the <strong>original payment source within 5–7 business days</strong> (subject to bank processing). Alternatively, customers may opt for instant credit to their in-app Me-Kisan Buyer Wallet.
          </div>
          <p className="text-xs text-gray-600 dark:text-gray-400">
            Note: Opened or partially consumed bottles/seed packets without manufacturing defect or transit damage are non-returnable for agricultural safety compliance.
          </p>
        </section>

        <section className="rounded-2xl border border-[#DCE8D8] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#111D16]">
          <h2 className="flex items-center gap-2 text-base font-black text-[#1B5E20] dark:text-[#8BC34A]">
            <ShieldCheck className="h-5 w-5" />
            4. Need Help With a Refund?
          </h2>
          <p className="mt-2 text-sm text-gray-700 dark:text-gray-300">
            Contact our support &amp; grievance desk at{" "}
            <a href={`mailto:${BUSINESS_INFO.supportEmail}`} className="font-bold text-[#1B5E20] underline dark:text-[#8BC34A]">
              {BUSINESS_INFO.supportEmail}
            </a>{" "}
            or call{" "}
            <a href={BUSINESS_INFO.supportPhoneHref} className="font-bold text-[#1B5E20] underline dark:text-[#8BC34A]">
              {BUSINESS_INFO.supportPhone}
            </a>{" "}
            ({BUSINESS_INFO.workingHours}) with your Order ID.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/contact" className="rounded-full bg-[#1B5E20] px-4 py-2 text-xs font-black text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
              Contact Support
            </Link>
            <Link href="/shipping-policy" className="rounded-full border border-[#DCE8D8] px-4 py-2 text-xs font-black dark:border-[#26382E]">
              Shipping Policy →
            </Link>
          </div>
        </section>
      </main>

      <PublicSiteFooter />
    </div>
  );
}
