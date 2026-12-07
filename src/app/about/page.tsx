"use client";

import React from "react";
import Link from "next/link";
import {
  BadgeCheck,
  Building2,
  Cpu,
  ShieldCheck,
  Sprout,
  Store,
  Truck,
  Users,
} from "lucide-react";
import PublicSiteHeader from "@/components/PublicSiteHeader";
import PublicSiteFooter from "@/components/PublicSiteFooter";
import { BUSINESS_INFO } from "@/data/websiteCatalog";

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#F7FAF5] text-[#142815] dark:bg-[#060D09] dark:text-[#F1F5F2]">
      <PublicSiteHeader />

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
        <section className="rounded-3xl border border-[#DCE8D8] bg-gradient-to-br from-[#0F2A1B] to-[#1B5E20] p-6 text-white shadow-lg sm:p-10">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-[#FDD835]">
            <Sprout className="h-4 w-4" />
            <span>About {BUSINESS_INFO.brandName}</span>
          </div>
          <h1 className="mt-4 text-2xl font-black leading-tight sm:text-4xl">
            Every Farm&apos;s Need — Genuine Agri Inputs, Vet Care &amp; AI Services
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#DCEDC8] sm:text-base">
            <strong>{BUSINESS_INFO.legalEntity}</strong> builds farmer-first digital commerce and smart agricultural advisory across rural Maharashtra and India. We bridge licensed local Krushi Seva Kendras, Plant Nurseries, Cattle Feed Dealers, and farm machinery operators directly with farmers via transparent INR pricing, hyperlocal dispatch, and multilingual AI crop tools.
          </p>
        </section>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Store,
              title: "Licensed Sellers Only",
              desc: "Every agro-input dealer undergoes GST / Fertilizer & Insecticide license verification before listing.",
            },
            {
              icon: Cpu,
              title: "Free Farmer AI Suite",
              desc: "Zero-cost AI crop disease scanning, produce grading reports, and daily Agmarknet mandi intelligence.",
            },
            {
              icon: Truck,
              title: "Hyperlocal Dispatch",
              desc: "Verified pickup/drop photo proof and 4-digit OTP delivery directly to farms and villages.",
            },
            {
              icon: ShieldCheck,
              title: "Secure INR Payments",
              desc: "UPI, Cards, NetBanking, Wallets via Razorpay with 100% itemized tax-ready order invoices.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-[#DCE8D8] bg-white p-5 shadow-sm dark:border-[#26382E] dark:bg-[#111D16]"
            >
              <item.icon className="h-6 w-6 text-[#1B5E20] dark:text-[#8BC34A]" />
              <h2 className="mt-3 text-sm font-black">{item.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                {item.desc}
              </p>
            </div>
          ))}
        </section>

        <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-[#DCE8D8] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#111D16]">
            <h2 className="flex items-center gap-2 text-lg font-black text-[#1B5E20] dark:text-[#8BC34A]">
              <Users className="h-5 w-5" />
              Who We Serve
            </h2>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-gray-700 dark:text-gray-300 sm:text-sm">
              <li className="flex items-start gap-2">
                <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span><strong>Farmers &amp; Dairy Producers:</strong> Buy certified seeds, fertilizers, crop medicines, sprayers, and dairy supplements at transparent shop rates.</span>
              </li>
              <li className="flex items-start gap-2">
                <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span><strong>Krushi Seva Kendras &amp; Nurseries:</strong> Digitize inventory, receive online prepaid orders, and settle payouts cleanly.</span>
              </li>
              <li className="flex items-start gap-2">
                <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span><strong>Machinery &amp; MK Delivery Partners:</strong> Receive direct service bookings and per-delivery earnings split transparently.</span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-[#DCE8D8] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#111D16]">
            <h2 className="flex items-center gap-2 text-lg font-black text-[#1B5E20] dark:text-[#8BC34A]">
              <Building2 className="h-5 w-5" />
              Business Identity &amp; Compliance
            </h2>
            <dl className="mt-3 space-y-2 text-xs text-gray-700 dark:text-gray-300 sm:text-sm">
              <div>
                <dt className="font-bold text-gray-500 dark:text-gray-400">Operating Entity</dt>
                <dd className="font-black text-[#142815] dark:text-white">{BUSINESS_INFO.legalEntity}</dd>
              </div>
              <div>
                <dt className="font-bold text-gray-500 dark:text-gray-400">Registered Office</dt>
                <dd>{BUSINESS_INFO.address}</dd>
              </div>
              <div>
                <dt className="font-bold text-gray-500 dark:text-gray-400">Grievance &amp; Compliance Officer</dt>
                <dd>{BUSINESS_INFO.grievanceOfficer}</dd>
              </div>
              <div>
                <dt className="font-bold text-gray-500 dark:text-gray-400">Official Support Desk</dt>
                <dd>
                  {BUSINESS_INFO.supportEmail} • {BUSINESS_INFO.supportPhone} ({BUSINESS_INFO.workingHours})
                </dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                href="/pricing"
                className="rounded-full bg-[#1B5E20] px-4 py-2 text-xs font-black text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
              >
                View INR Pricing
              </Link>
              <Link
                href="/contact"
                className="rounded-full border border-[#DCE8D8] px-4 py-2 text-xs font-black dark:border-[#26382E]"
              >
                Contact Support
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicSiteFooter />
    </div>
  );
}
