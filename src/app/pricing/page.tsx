"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Cpu,
  FileText,
  IndianRupee,
  Package,
  Truck,
} from "lucide-react";
import PublicSiteHeader from "@/components/PublicSiteHeader";
import PublicSiteFooter from "@/components/PublicSiteFooter";
import {
  BUSINESS_INFO,
  PRODUCT_CATEGORY_FILTERS,
  SHOWCASE_PRODUCTS,
  SHOWCASE_SERVICES,
} from "@/data/websiteCatalog";

export default function PricingPage() {
  const [selectedCat, setSelectedCat] = useState<string>("all");

  const products =
    selectedCat === "all"
      ? SHOWCASE_PRODUCTS
      : SHOWCASE_PRODUCTS.filter((p) => p.category === selectedCat);

  return (
    <div className="min-h-screen bg-[#F7FAF5] text-[#142815] dark:bg-[#060D09] dark:text-[#F1F5F2]">
      <PublicSiteHeader />

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
        {/* Header */}
        <section className="rounded-3xl border border-[#DCE8D8] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#111D16] sm:p-8">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#ECF6E7] px-3 py-1 text-xs font-black text-[#1B5E20] dark:bg-[#1B3324] dark:text-[#8BC34A]">
            <IndianRupee className="h-3.5 w-3.5" />
            <span>Transparent INR (₹) Pricing &amp; Billing Policy</span>
          </div>
          <h1 className="mt-3 text-2xl font-black sm:text-3xl">
            Me-Kisan OS Products &amp; Services Rate Card
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-gray-600 dark:text-gray-300">
            All prices are displayed in Indian Rupees (INR / ₹) inclusive of applicable seller taxes. Exact itemized charges—Product MRP, Hyperlocal Delivery Fee, and flat ₹5 Platform Handling Fee—are shown clearly prior to Razorpay payment confirmation.
          </p>
        </section>

        {/* Products Catalog Pricing */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-xl font-black text-[#14532D] dark:text-[#8BC34A]">
              <Package className="h-5 w-5" />
              Our Products (Agricultural Inputs &amp; Vet Care)
            </h2>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400">
              All rates inclusive of dealer MRP • No hidden surcharge
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {PRODUCT_CATEGORY_FILTERS.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat(cat.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-black transition-colors ${
                  selectedCat === cat.id
                    ? "bg-[#1B5E20] text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                    : "border border-[#DCE8D8] bg-white text-gray-700 hover:bg-[#ECF6E7] dark:border-[#26382E] dark:bg-[#111D16] dark:text-gray-300"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#DCE8D8] bg-white shadow-sm dark:border-[#26382E] dark:bg-[#111D16]">
            <table className="w-full min-w-[640px] text-left text-xs sm:text-sm">
              <thead className="border-b border-[#DCE8D8] bg-[#F4FAF0] text-[11px] font-black uppercase text-[#1B5E20] dark:border-[#26382E] dark:bg-[#16271D] dark:text-[#8BC34A]">
                <tr>
                  <th className="px-4 py-3">Product Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Pack Size</th>
                  <th className="px-4 py-3 text-right">Indicative MRP (INR)</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF4EB] dark:divide-[#1F3026]">
                {products.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAFDF8] dark:hover:bg-[#16221B]">
                    <td className="px-4 py-3">
                      <p className="font-bold">{item.name}</p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">{item.subtitle}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-[#ECF6E7] px-2.5 py-0.5 text-[11px] font-bold text-[#1B5E20] dark:bg-[#1F3527] dark:text-[#8BC34A]">
                        {item.badge}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-gray-600 dark:text-gray-300">
                      {item.packSize}
                    </td>
                    <td className="px-4 py-3 text-right font-black text-[#14532D] dark:text-[#8BC34A]">
                      ₹{item.priceInr.toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href="/login"
                        className="inline-flex rounded-full bg-[#1B5E20] px-3 py-1 text-[11px] font-black text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
                      >
                        Order
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Services Pricing */}
        <section className="space-y-4">
          <h2 className="flex items-center gap-2 text-xl font-black text-[#14532D] dark:text-[#8BC34A]">
            <Cpu className="h-5 w-5" />
            Our Services &amp; Platform Fees
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {SHOWCASE_SERVICES.map((srv) => (
              <div
                key={srv.id}
                className="flex flex-col justify-between rounded-2xl border border-[#DCE8D8] bg-white p-5 shadow-sm dark:border-[#26382E] dark:bg-[#111D16]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#ECF6E7] px-2.5 py-0.5 text-[11px] font-black text-[#1B5E20] dark:bg-[#1F3527] dark:text-[#8BC34A]">
                      {srv.badge}
                    </span>
                    <span className="text-xs font-black text-emerald-700 dark:text-[#8BC34A]">
                      {srv.priceLabel}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-black">{srv.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                    {srv.description}
                  </p>
                </div>
                <ul className="mt-3 space-y-1 border-t border-[#EDF4EB] pt-3 text-[11px] font-semibold text-gray-700 dark:border-[#1F3026] dark:text-gray-300">
                  {srv.highlights.map((hl) => (
                    <li key={hl} className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* Checkout Fee Breakdown & Sample Razorpay Invoice */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#DCE8D8] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#111D16]">
            <h2 className="flex items-center gap-2 text-lg font-black text-[#1B5E20] dark:text-[#8BC34A]">
              <Truck className="h-5 w-5" />
              Delivery &amp; Platform Charge Structure
            </h2>
            <ul className="mt-4 space-y-3 text-xs leading-relaxed text-gray-700 dark:text-gray-300 sm:text-sm">
              <li className="rounded-xl bg-[#F4FAF0] p-3 dark:bg-[#16271D]">
                <strong>1. Product Subtotal (MRP):</strong> Exact item rate listed by the verified Krushi Seva Kendra / Nursery / Vet Store.
              </li>
              <li className="rounded-xl bg-[#F4FAF0] p-3 dark:bg-[#16271D]">
                <strong>2. Hyperlocal Farm Delivery Fee:</strong> ₹25 base up to 1 km, plus ₹25 per additional km for doorstep delivery. <strong>₹0 (FREE)</strong> when choosing Store Self-Pickup.
              </li>
              <li className="rounded-xl bg-[#F4FAF0] p-3 dark:bg-[#16271D]">
                <strong>3. Platform Handling Fee:</strong> Flat ₹5 per paid order to support 24×7 AI agronomy tools, OTP security, and digital invoice generation.
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border-2 border-[#1B5E20]/25 bg-white p-6 shadow-sm dark:border-[#8BC34A]/30 dark:bg-[#111D16]">
            <div className="flex items-center justify-between border-b border-dashed border-[#DCE8D8] pb-3 dark:border-[#26382E]">
              <div>
                <h2 className="flex items-center gap-2 text-base font-black text-[#1B5E20] dark:text-[#8BC34A]">
                  <FileText className="h-4 w-4" />
                  Sample Order Invoice
                </h2>
                <p className="text-[11px] text-gray-500">{BUSINESS_INFO.legalEntity}</p>
              </div>
              <span className="rounded-lg bg-[#ECF6E7] px-2.5 py-1 text-[11px] font-black text-[#1B5E20] dark:bg-[#1F3527] dark:text-[#8BC34A]">
                #MK-INV-2026-1042
              </span>
            </div>

            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <span>NPK 19:19:19 Water Soluble (1 kg × 2)</span>
                <span className="font-bold">₹370.00</span>
              </div>
              <div className="flex justify-between">
                <span>Azadirachtin 1500 PPM Neem Oil (1 L × 1)</span>
                <span className="font-bold">₹360.00</span>
              </div>
              <div className="flex justify-between border-t border-[#EDF4EB] pt-2 text-gray-600 dark:border-[#1F3026] dark:text-gray-300">
                <span>Item Subtotal (Inclusive of GST)</span>
                <span className="font-bold">₹730.00</span>
              </div>
              <div className="flex justify-between text-gray-600 dark:text-gray-300">
                <span>Hyperlocal Delivery (2 km @ ₹25/km)</span>
                <span className="font-bold">₹50.00</span>
              </div>
              <div className="flex justify-between text-gray-600 dark:text-gray-300">
                <span>Platform Handling Fee</span>
                <span className="font-bold">₹5.00</span>
              </div>
              <div className="flex justify-between border-t border-[#DCE8D8] pt-2 text-sm font-black text-[#14532D] dark:border-[#26382E] dark:text-[#8BC34A]">
                <span>Total Payable (INR)</span>
                <span>₹785.00</span>
              </div>
            </div>
            <p className="mt-3 text-[11px] text-gray-500 dark:text-gray-400">
              * Paid securely via Razorpay (UPI / Card / NetBanking) or Cash on Delivery where eligible. Instant itemized receipt generated inside My Orders.
            </p>
          </div>
        </section>
      </main>

      <PublicSiteFooter />
    </div>
  );
}
