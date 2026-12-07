"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Cpu,
  Globe,
  IndianRupee,
  LogIn,
  Moon,
  Package,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Sun,
  Tractor,
  Truck,
} from "lucide-react";
import KisanLogo from "./KisanLogo";
import PublicSiteFooter from "./PublicSiteFooter";
import { LANGUAGES } from "@/data/translations";
import {
  BUSINESS_INFO,
  PRODUCT_CATEGORY_FILTERS,
  SHOWCASE_PRODUCTS,
  SHOWCASE_SERVICES,
} from "@/data/websiteCatalog";
import { useKisan } from "@/context/KisanContext";

interface PublicWebsiteLandingProps {
  onOpenLogin?: () => void;
  isAuthenticated?: boolean;
}

export default function PublicWebsiteLanding({
  onOpenLogin,
  isAuthenticated = false,
}: PublicWebsiteLandingProps) {
  const { language, setLanguage, darkMode, toggleDarkMode } = useKisan();
  const [selectedCat, setSelectedCat] = useState<string>("all");

  const filteredProducts =
    selectedCat === "all"
      ? SHOWCASE_PRODUCTS
      : SHOWCASE_PRODUCTS.filter((p) => p.category === selectedCat);

  const heroTitle =
    language === "mr"
      ? "शेतीसाठी खात्रीशीर निविष्ठा, पशुखाद्य व AI सेवा — थेट बांधावर"
      : language === "hi"
      ? "हर खेत की ज़रूरत — बीज, खाद, दवाइयाँ, पशु आहार व AI सेवाएँ घर तक"
      : "Every Farm's Need — Genuine Agri Inputs, Vet Care & AI Services";

  const heroSubtitle =
    language === "mr"
      ? "मान्यताप्राप्त कृषी सेवा केंद्रे, रोपवाटिका, दुग्धपूरक पशुखाद्य, ट्रॅक्टर/ड्रोन बुकिंग आणि मोफत AI पीक रोग निदान एकाच प्लॅटफॉर्मवर."
      : language === "hi"
      ? "पंजीकृत कृषि केंद्रों से खाद, बीज, दवाइयाँ, पशु आहार, ट्रैक्टर/ड्रोन बुकिंग और मुफ़्त AI फसल रोग जाँच एक ही प्लेटफॉर्म पर।"
      : "Order certified seeds, fertilizers, crop medicines, cattle feed & dairy supplements from verified Krushi Seva Kendras with transparent INR pricing and farm-gate delivery.";

  return (
    <div className="min-h-screen bg-[#F7FAF5] text-[#142815] dark:bg-[#060D09] dark:text-[#F1F5F2]">
      {/* Top Compliance & Trust Strip (Paidavaar-inspired) */}
      <div className="bg-[#0F2A1B] px-4 py-1.5 text-center text-[11px] font-bold text-[#DCEDC8]">
        100% Genuine Krushi Kendra Products • Transparent INR Pricing • Hyperlocal Farm Delivery • 24×7 AI Crop Advisory
      </div>

      {/* Public Website Sticky Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#DCE8D8] bg-white/95 backdrop-blur-md shadow-sm dark:border-[#26382E] dark:bg-[#0B150F]/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <KisanLogo className="h-9 w-9 shrink-0 sm:h-10 sm:w-10" alt="Me-Kisan OS" glow={false} />
            <div className="min-w-0">
              <span className="block truncate text-base font-black tracking-tight text-[#14532D] dark:text-[#8BC34A] sm:text-lg">
                Me-Kisan OS
              </span>
              <span className="block truncate text-[10px] font-bold text-gray-500 dark:text-gray-400">
                Agri Inputs &amp; Smart Farm Services
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-5 text-xs font-extrabold text-[#142815] dark:text-gray-200 md:flex">
            <a href="#our-products" className="hover:text-[#1B5E20] dark:hover:text-[#8BC34A]">
              Our Products
            </a>
            <a href="#our-services" className="hover:text-[#1B5E20] dark:hover:text-[#8BC34A]">
              Our Services
            </a>
            <Link href="/pricing" className="hover:text-[#1B5E20] dark:hover:text-[#8BC34A]">
              Pricing
            </Link>
            <Link href="/about" className="hover:text-[#1B5E20] dark:hover:text-[#8BC34A]">
              About Us
            </Link>
            <Link href="/contact" className="hover:text-[#1B5E20] dark:hover:text-[#8BC34A]">
              Contact Us
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-1 rounded-full border border-[#DCE8D8] bg-[#F5F7F5] px-2 py-1 text-[11px] font-bold dark:border-[#26382E] dark:bg-[#16221B]">
              <Globe className="h-3.5 w-3.5 text-[#1B5E20] dark:text-[#8BC34A]" />
              <select
                aria-label="Select Language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="bg-transparent text-xs font-bold focus:outline-none"
              >
                {LANGUAGES.slice(0, 3).map((l) => (
                  <option key={l.code} value={l.code} className="text-black">
                    {l.short}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Toggle theme"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#DCE8D8] bg-[#F5F7F5] text-[#14532D] dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#FDD835]"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {isAuthenticated ? (
              <Link
                href="/bookings"
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#14532D] to-[#2E7D32] px-4 py-2 text-xs font-extrabold text-white shadow-sm"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                <span>Open Market</span>
              </Link>
            ) : onOpenLogin ? (
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#14532D] to-[#2E7D32] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-105"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Login / Order</span>
              </button>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#14532D] to-[#2E7D32] px-4 py-2 text-xs font-extrabold text-white shadow-sm"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Login / Order</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section (Paidavaar-style Split Showcase) */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#114223] via-[#1B5E20] to-[#2E7D32] text-white">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
          <div className="space-y-5 lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDD835] px-3.5 py-1 text-xs font-black text-[#142815]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Me-Kisan OS • Verified Agri Marketplace &amp; AI Advisory</span>
            </span>

            <h1 className="text-3xl font-black leading-tight tracking-tight sm:text-4xl lg:text-[42px]">
              {heroTitle}
            </h1>

            <p className="max-w-2xl text-sm font-medium leading-relaxed text-[#E8F5E9] sm:text-base">
              {heroSubtitle}
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <a
                href="#our-products"
                className="inline-flex items-center gap-2 rounded-xl bg-[#FDD835] px-5 py-3 text-sm font-black text-[#142815] shadow-md transition hover:brightness-95"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Explore Products (₹)</span>
              </a>
              <a
                href="#our-services"
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-extrabold text-white backdrop-blur-sm transition hover:bg-white/20"
              >
                <Cpu className="h-4 w-4" />
                <span>Explore Our Services</span>
              </a>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-3 sm:max-w-lg">
              <div className="rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-sm">
                <p className="text-lg font-black text-[#FDD835]">8+ Categories</p>
                <p className="text-[11px] font-semibold text-[#DCEDC8]">Inputs, Tools &amp; Vet Care</p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-sm">
                <p className="text-lg font-black text-[#FDD835]">₹25/km</p>
                <p className="text-[11px] font-semibold text-[#DCEDC8]">Farm Delivery (Pickup Free)</p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-sm">
                <p className="text-lg font-black text-[#FDD835]">6 Services</p>
                <p className="text-[11px] font-semibold text-[#DCEDC8]">AI Scan, Mandi &amp; Tractors</p>
              </div>
            </div>
          </div>

          {/* Right Product Category Mosaic */}
          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            {[
              { img: "/images/carousel/fertilizer.jpg", title: "Fertilizers & NPK", price: "From ₹185" },
              { img: "/images/carousel/neem-oil.jpg", title: "Neem Oil & Organic", price: "From ₹320" },
              { img: "/images/carousel/pump.jpg", title: "Spray Pumps & Tools", price: "From ₹390" },
              { img: "/images/carousel/vet.jpg", title: "Vet & Pashu Khadya", price: "From ₹680" },
            ].map((card) => (
              <a
                key={card.title}
                href="#our-products"
                className="group overflow-hidden rounded-2xl border border-white/20 bg-white/10 shadow-lg backdrop-blur-sm transition hover:-translate-y-0.5"
              >
                <div className="h-28 w-full overflow-hidden sm:h-32">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={card.img}
                    alt={card.title}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="p-2.5">
                  <p className="truncate text-xs font-extrabold text-white">{card.title}</p>
                  <p className="text-[11px] font-bold text-[#FDD835]">{card.price}</p>
                </div>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Main Focus #1: OUR PRODUCTS (with INR Pricing) */}
      <section id="our-products" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F5E9] px-3 py-1 text-xs font-black text-[#1B5E20] dark:bg-[#16221B] dark:text-[#8BC34A]">
              <Package className="h-3.5 w-3.5" />
              <span>OUR PRODUCTS</span>
            </span>
            <h2 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
              Genuine Krushi Inputs, Spray Equipment &amp; Vet Products
            </h2>
            <p className="mt-1 text-xs font-medium text-gray-600 dark:text-gray-300 sm:text-sm">
              Transparent INR pricing from KYC-verified Krushi Seva Kendras, Plant Nurseries, and Livestock Feed Shops.
            </p>
          </div>
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1B5E20] hover:underline dark:text-[#8BC34A]"
          >
            <span>Full INR Price List &amp; Fee Breakdown</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Interactive Product Category Tabs */}
        <div className="no-scrollbar mt-6 flex gap-2 overflow-x-auto pb-2">
          {PRODUCT_CATEGORY_FILTERS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCat(cat.id)}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-extrabold transition ${
                selectedCat === cat.id
                  ? "bg-[#1B5E20] text-[#FDD835] shadow-sm dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  : "border border-[#DCE8D8] bg-white text-gray-700 hover:bg-[#F1F8E9] dark:border-[#26382E] dark:bg-[#16221B] dark:text-gray-200"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Product Showcase Grid */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {filteredProducts.map((prod) => (
            <div
              key={prod.id}
              className="flex flex-col justify-between overflow-hidden rounded-[22px] border border-[#DCE8D8] bg-white shadow-sm transition hover:border-[#8BC34A] hover:shadow-md dark:border-[#26382E] dark:bg-[#15221B]"
            >
              <div>
                <div className="relative h-40 w-full overflow-hidden bg-[#E8F5E9]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={prod.image} alt={prod.name} className="h-full w-full object-cover" />
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-[#14532D]/90 px-2.5 py-0.5 text-[10px] font-extrabold text-[#FDD835]">
                    {prod.badge}
                  </span>
                </div>
                <div className="p-4">
                  <h3 className="line-clamp-2 text-sm font-extrabold leading-snug">{prod.name}</h3>
                  <p className="mt-1 line-clamp-2 text-xs text-gray-600 dark:text-gray-300">
                    {prod.subtitle}
                  </p>
                  <p className="mt-2.5 text-xs font-semibold text-gray-500 dark:text-gray-400">
                    Pack Size: <span className="font-bold text-[#142815] dark:text-white">{prod.packSize}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#DCE8D8] bg-[#F8FCF6] px-4 py-3 dark:border-[#26382E] dark:bg-[#0E1913]">
                <div>
                  <span className="text-[10px] font-bold uppercase text-gray-500">Indicative MRP</span>
                  <p className="text-base font-black text-[#1B5E20] dark:text-[#8BC34A]">
                    ₹{prod.priceInr.toLocaleString("en-IN")}
                  </p>
                </div>
                {onOpenLogin ? (
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="rounded-xl bg-[#1B5E20] px-3 py-2 text-xs font-extrabold text-white hover:bg-[#14532D] dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  >
                    Order Now
                  </button>
                ) : (
                  <Link
                    href="/bookings"
                    className="rounded-xl bg-[#1B5E20] px-3 py-2 text-xs font-extrabold text-white hover:bg-[#14532D] dark:bg-[#8BC34A] dark:text-[#0B120E]"
                  >
                    Order Now
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Main Focus #2: OUR SERVICES */}
      <section
        id="our-services"
        className="border-y border-[#DCE8D8] bg-white py-12 dark:border-[#26382E] dark:bg-[#0B150F]"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF8E1] px-3 py-1 text-xs font-black text-[#8D5B00] dark:bg-[#2E2510] dark:text-[#FDD835]">
              <Tractor className="h-3.5 w-3.5" />
              <span>OUR SERVICES</span>
            </span>
            <h2 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
              End-to-End Digital Agriculture, Machinery &amp; Delivery Services
            </h2>
            <p className="mt-1 text-xs font-medium text-gray-600 dark:text-gray-300 sm:text-sm">
              Beyond inputs: free AI crop intelligence, on-demand tractors &amp; spray drones, verified seller storefronts, and OTP-secured farm delivery.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {SHOWCASE_SERVICES.map((srv) => (
              <div
                key={srv.id}
                className="flex flex-col justify-between rounded-[22px] border border-[#DCE8D8] bg-[#F8FCF6] p-5 shadow-sm dark:border-[#26382E] dark:bg-[#15221B]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#E8F5E9] px-2.5 py-0.5 text-[11px] font-extrabold text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
                      {srv.badge}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-xs font-black text-[#14532D] dark:text-[#FDD835]">
                      <IndianRupee className="h-3 w-3" />
                      {srv.priceLabel.replace(/^₹/, "")}
                    </span>
                  </div>
                  <h3 className="mt-3 text-base font-black leading-snug">{srv.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                    {srv.description}
                  </p>
                </div>

                <ul className="mt-4 space-y-1.5 border-t border-[#DCE8D8] pt-3 dark:border-[#26382E]">
                  {srv.highlights.map((hl) => (
                    <li
                      key={hl}
                      className="flex items-center gap-1.5 text-xs font-semibold text-[#1B5E20] dark:text-[#A5D6A7]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Transparent Billing, Delivery & Checkout Compliance Section */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-[24px] border border-[#CBE0C4] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#15221B] lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F5E9] px-3 py-1 text-xs font-black text-[#1B5E20] dark:bg-[#2E7D32]/30 dark:text-[#8BC34A]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>TRANSPARENT BILLING &amp; CHECKOUT</span>
            </span>
            <h2 className="mt-2 text-xl font-black sm:text-2xl">
              Clear INR Order Summary — Zero Hidden Charges
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-gray-600 dark:text-gray-300 sm:text-sm">
              Every customer sees an itemized bill before confirming payment via UPI, Razorpay Cards/NetBanking, Wallet, or Cash on Delivery:
            </p>

            <div className="mt-4 space-y-2.5 rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-4 text-xs dark:border-[#26382E] dark:bg-[#0B120E]">
              <div className="flex items-center justify-between font-bold">
                <span>1. Product MRP / Shop Item Total</span>
                <span className="text-[#1B5E20] dark:text-[#8BC34A]">As listed by seller (₹)</span>
              </div>
              <div className="flex items-center justify-between font-bold">
                <span>2. Home Delivery Fee (MK Delivery Partner)</span>
                <span className="text-[#1B5E20] dark:text-[#8BC34A]">₹25 up to 1 km • ₹25/km beyond</span>
              </div>
              <div className="flex items-center justify-between font-bold">
                <span>3. Self Pickup from Shop</span>
                <span className="text-emerald-700 dark:text-emerald-400">FREE (₹0)</span>
              </div>
              <div className="flex items-center justify-between font-bold">
                <span>4. Platform Service Fee</span>
                <span className="text-[#1B5E20] dark:text-[#8BC34A]">₹5 flat per active order</span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2.5">
              <Link
                href="/shipping-policy"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3.5 py-2 text-xs font-extrabold hover:bg-[#E8F5E9] dark:border-[#26382E] dark:bg-[#0B120E]"
              >
                <Truck className="h-3.5 w-3.5 text-[#1B5E20] dark:text-[#8BC34A]" />
                Shipping &amp; Delivery Policy
              </Link>
              <Link
                href="/refund-policy"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE8D8] bg-[#F5F7F5] px-3.5 py-2 text-xs font-extrabold hover:bg-[#E8F5E9] dark:border-[#26382E] dark:bg-[#0B120E]"
              >
                <BadgeCheck className="h-3.5 w-3.5 text-[#1B5E20] dark:text-[#8BC34A]" />
                7-Day Refund &amp; Cancellation Policy
              </Link>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-[24px] bg-gradient-to-br from-[#14532D] to-[#1B5E20] p-6 text-white shadow-card lg:col-span-5">
            <div className="space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FDD835] text-[#142815]">
                <Store className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-black">
                Are you a Krushi Kendra, Nursery, or Delivery Partner?
              </h3>
              <p className="text-xs leading-relaxed text-[#DCEDC8]">
                List your shop or farm machinery on {BUSINESS_INFO.brandName} with quick KYC verification, manage stock in real time, and accept secure online &amp; COD orders directly from local farmers.
              </p>
              <div className="space-y-1.5 pt-1 text-xs text-[#E8F5E9]">
                <p>• Helpline: {BUSINESS_INFO.supportPhone}</p>
                <p>• Email: {BUSINESS_INFO.supportEmail}</p>
                <p>• Office: {BUSINESS_INFO.address}</p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-2.5">
              {onOpenLogin ? (
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#FDD835] px-4 py-3 text-xs font-black text-[#142815] shadow-md"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Sign In / Register Now</span>
                </button>
              ) : (
                <Link
                  href="/login"
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#FDD835] px-4 py-3 text-xs font-black text-[#142815] shadow-md"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Sign In / Register Now</span>
                </Link>
              )}
              <Link
                href="/contact"
                className="inline-flex items-center justify-center rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-xs font-extrabold text-white hover:bg-white/20"
              >
                Contact Support
              </Link>
            </div>
          </div>
        </div>
      </section>

      <PublicSiteFooter />
    </div>
  );
}
