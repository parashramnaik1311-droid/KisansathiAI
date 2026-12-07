"use client";

import React from "react";
import Link from "next/link";
import { Clock, IndianRupee, MapPin, ShieldCheck, Truck } from "lucide-react";
import PublicSiteHeader from "@/components/PublicSiteHeader";
import PublicSiteFooter from "@/components/PublicSiteFooter";
import { BUSINESS_INFO } from "@/data/websiteCatalog";

export default function ShippingPolicyPage() {
  return (
    <div className="min-h-screen bg-[#F7FAF5] text-[#142815] dark:bg-[#060D09] dark:text-[#F1F5F2]">
      <PublicSiteHeader />

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
        <div className="rounded-3xl border border-[#DCE8D8] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#111D16] sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#ECF6E7] px-3 py-1 text-xs font-black text-[#1B5E20] dark:bg-[#1B3324] dark:text-[#8BC34A]">
            <Truck className="h-3.5 w-3.5" />
            <span>Shipping &amp; Delivery Policy</span>
          </div>
          <h1 className="mt-3 text-2xl font-black sm:text-3xl">
            Me-Kisan OS — Hyperlocal Delivery &amp; Pickup Policy
          </h1>
          <p className="mt-2 text-xs font-semibold text-gray-500 dark:text-gray-400">
            Effective Date: April 1, 2026 • Operated by {BUSINESS_INFO.legalEntity}
          </p>
        </div>

        <section className="space-y-3 rounded-2xl border border-[#DCE8D8] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#111D16]">
          <h2 className="flex items-center gap-2 text-base font-black text-[#1B5E20] dark:text-[#8BC34A]">
            <Clock className="h-5 w-5" />
            1. Dispatch &amp; Delivery Timelines
          </h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
            <li>
              <strong>Hyperlocal Farm-Gate Delivery (MK Delivery):</strong> Orders placed from local verified Krushi Seva Kendras within standard service radius are processed immediately and typically delivered <strong>same-day or within 24–48 hours</strong>.
            </li>
            <li>
              <strong>Heavy Inputs, Nursery Plants &amp; Inter-Taluka Dispatch:</strong> Bulk fertilizer bags, live nursery saplings, cattle feed sacks, and specialized equipment are delivered within <strong>2–5 business days</strong> depending on distance and weather conditions.
            </li>
            <li>
              <strong>Self-Pickup Option:</strong> Customers can pick up packed orders directly from the selected Krushi Seva Kendra within 2 hours of order confirmation.
            </li>
          </ul>
        </section>

        <section className="space-y-3 rounded-2xl border border-[#DCE8D8] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#111D16]">
          <h2 className="flex items-center gap-2 text-base font-black text-[#1B5E20] dark:text-[#8BC34A]">
            <IndianRupee className="h-5 w-5" />
            2. Delivery Charges &amp; Transparency
          </h2>
          <div className="rounded-xl bg-[#F4FAF0] p-4 text-sm leading-relaxed text-gray-800 dark:bg-[#16271D] dark:text-gray-200">
            <ul className="space-y-1.5">
              <li>• <strong>Home / Farm Delivery:</strong> ₹25 base fee up to 1 km + ₹25 per additional kilometer calculated upfront by shop-to-farm distance.</li>
              <li>• <strong>Store Self-Pickup:</strong> <strong>₹0 (FREE)</strong> delivery charge.</li>
              <li>• <strong>Platform Handling Fee:</strong> Flat ₹5 per paid order.</li>
            </ul>
          </div>
        </section>

        <section className="space-y-3 rounded-2xl border border-[#DCE8D8] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#111D16]">
          <h2 className="flex items-center gap-2 text-base font-black text-[#1B5E20] dark:text-[#8BC34A]">
            <ShieldCheck className="h-5 w-5" />
            3. Proof of Delivery &amp; OTP Verification
          </h2>
          <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300">
            To ensure complete safety of high-value seeds, pesticides, and veterinary supplements, every MK Delivery Partner captures a pickup photo at the Krushi Kendra and completes handover only after verifying the buyer&apos;s <strong>4-digit Delivery OTP</strong> and drop confirmation photo.
          </p>
        </section>

        <section className="space-y-3 rounded-2xl border border-[#DCE8D8] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#111D16]">
          <h2 className="flex items-center gap-2 text-base font-black text-[#1B5E20] dark:text-[#8BC34A]">
            <MapPin className="h-5 w-5" />
            4. Serviceable Regions &amp; Digital Services
          </h2>
          <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300">
            Physical deliveries operate across serviceable agricultural districts in India via GPS-matched local partner shops. Digital services (AI Crop Scan, Quality Grading Reports, Mandi Rates, Weather Advisories) are delivered instantaneously in-app at zero shipping cost.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Link href="/refund-policy" className="rounded-full bg-[#1B5E20] px-4 py-2 text-xs font-black text-white dark:bg-[#8BC34A] dark:text-[#0B120E]">
              Refund Policy
            </Link>
            <Link href="/contact" className="rounded-full border border-[#DCE8D8] px-4 py-2 text-xs font-black dark:border-[#26382E]">
              Support: {BUSINESS_INFO.supportPhone}
            </Link>
          </div>
        </section>
      </main>

      <PublicSiteFooter />
    </div>
  );
}
