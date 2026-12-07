"use client";

import React from "react";
import Link from "next/link";
import { Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import KisanLogo from "./KisanLogo";
import { BUSINESS_INFO } from "@/data/websiteCatalog";

export default function PublicSiteFooter() {
  return (
    <footer className="mt-12 border-t border-[#CBE0C4] bg-[#0F2A1B] text-[#E8F5E9] dark:border-[#26382E] dark:bg-[#060E09]">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          {/* Brand & Identity */}
          <div className="space-y-3 md:col-span-1">
            <div className="flex items-center gap-2.5">
              <KisanLogo className="h-10 w-10 shrink-0" alt={BUSINESS_INFO.brandName} glow={false} />
              <div>
                <p className="text-base font-black text-white">{BUSINESS_INFO.brandName}</p>
                <p className="text-[11px] font-semibold text-[#A5D6A7]">
                  Smart Agri Commerce &amp; AI Services
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-[#C8E6C9]">
              Empowering Indian farmers and licensed Krushi Seva Kendras with verified agricultural inputs, cattle nutrition, AI diagnostics, and farm-gate delivery.
            </p>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold text-[#FDD835]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>256-Bit SSL • Razorpay Verified Payments</span>
            </div>
          </div>

          {/* Products & Services */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#FDD835]">
              Products &amp; Services
            </h3>
            <ul className="space-y-1.5 text-xs text-[#DCEDC8]">
              <li>
                <Link href="/pricing" className="hover:text-white hover:underline">
                  All Products &amp; INR Pricing
                </Link>
              </li>
              <li>
                <Link href="/bookings" className="hover:text-white hover:underline">
                  Agri Market (Shops &amp; Nurseries)
                </Link>
              </li>
              <li>
                <Link href="/bookings?cat=vet" className="hover:text-white hover:underline">
                  Vet Products &amp; Pashu Khadya
                </Link>
              </li>
              <li>
                <Link href="/scan" className="hover:text-white hover:underline">
                  AI Leaf &amp; Crop Disease Scan
                </Link>
              </li>
              <li>
                <Link href="/mandi" className="hover:text-white hover:underline">
                  Live Mandi Prices &amp; Weather
                </Link>
              </li>
            </ul>
          </div>

          {/* Company & Compliance Policies (Mandatory Razorpay Links) */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#FDD835]">
              Policies &amp; Legal
            </h3>
            <ul className="space-y-1.5 text-xs text-[#DCEDC8]">
              <li>
                <Link href="/about" className="hover:text-white hover:underline">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-white hover:underline">
                  Contact Us &amp; Grievance
                </Link>
              </li>
              <li>
                <Link href="/privacy-policy" className="hover:text-white hover:underline">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-white hover:underline">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link href="/refund-policy" className="hover:text-white hover:underline">
                  Refund &amp; Cancellation Policy
                </Link>
              </li>
              <li>
                <Link href="/shipping-policy" className="hover:text-white hover:underline">
                  Shipping &amp; Delivery Policy
                </Link>
              </li>
            </ul>
          </div>

          {/* Registered Contact Details */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#FDD835]">
              Registered Office &amp; Support
            </h3>
            <ul className="space-y-2 text-xs text-[#DCEDC8]">
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8BC34A]" />
                <span>{BUSINESS_INFO.address}</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 shrink-0 text-[#8BC34A]" />
                <a href={BUSINESS_INFO.supportPhoneHref} className="hover:text-white hover:underline">
                  {BUSINESS_INFO.supportPhone}
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 shrink-0 text-[#8BC34A]" />
                <a
                  href={`mailto:${BUSINESS_INFO.supportEmail}`}
                  className="hover:text-white hover:underline"
                >
                  {BUSINESS_INFO.supportEmail}
                </a>
              </li>
              <li className="text-[11px] text-[#A5D6A7]">
                Support Hours: {BUSINESS_INFO.workingHours}
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-[11px] text-[#A5D6A7]">
          <p>
            © {new Date().getFullYear()} {BUSINESS_INFO.legalEntity}. All rights reserved.
          </p>
          <p>
            Accepted Payments: UPI (GPay, PhonePe, Paytm), Cards, NetBanking via Razorpay &amp; Cash on Delivery
          </p>
        </div>
      </div>
    </footer>
  );
}
