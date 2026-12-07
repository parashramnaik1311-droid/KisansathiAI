"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck, Lock, Camera, MapPin, Database, Trash2 } from "lucide-react";
import PublicSiteHeader from "@/components/PublicSiteHeader";
import PublicSiteFooter from "@/components/PublicSiteFooter";
import { BUSINESS_INFO } from "@/data/websiteCatalog";
import { useKisan } from "@/context/KisanContext";

export default function PrivacyPolicyPage() {
  const { language, t } = useKisan();
  const isMr = language === "mr";

  return (
    <div className="min-h-screen bg-[#F7FAF5] text-[#142815] dark:bg-[#060D09] dark:text-[#F1F5F2]">
      <PublicSiteHeader />
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-8 text-[#142815] dark:text-gray-200 sm:px-6">
        <div className="rounded-2xl border border-[#A5D6A7] bg-[#E8F5E9] p-4 dark:border-[#2E7D32] dark:bg-[#16221B]">
          <div className="ios-card-title flex items-center gap-2 text-[#1B5E20] dark:text-[#8BC34A]">
            <ShieldCheck className="h-5 w-5" />
            <span>
              {isMr
                ? "MeKisan OS — Google Play Store Data Privacy धोरण"
                : "MeKisan OS — Google Play Store Data Privacy Policy"}
            </span>
          </div>
          <p className="mt-1.5 text-xs font-medium leading-[1.4] text-gray-600 dark:text-gray-300">
            {isMr
              ? "शेवटचे अपडेट: २९ नोव्हेंबर २०२६ • आमचे अ‍ॅप शेतकऱ्यांचा कोणताही डेटा विकत नाही आणि कोणतीही जाहिरात ट्रॅकिंग वापरत नाही."
              : "Effective Date: November 29, 2026 • MeKisan OS never sells personal data and contains zero third-party advertising trackers."}
          </p>
        </div>

        <section className="space-y-2 rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-4 dark:border-[#26382E] dark:bg-[#16221B]">
          <h2 className="ios-section-heading flex items-center gap-1.5 text-[#1B5E20] dark:text-[#8BC34A]">
            <MapPin className="h-4 w-4" />
            {isMr ? "१. अचूक आणि अंदाजे स्थान (Location Data)" : "1. Location Data (GPS / Village)"}
          </h2>
          <p>
            {isMr
              ? "तुमच्या परवानगीनंतरच GPS स्थान घेतले जाते (किंवा तुम्ही स्वतः गाव शोधू शकता). हे स्थान फक्त (अ) Open-Meteo थेट हवामान अंदाज, (ब) जवळची कृषी सेवा केंद्रे (km अंतर मोजण्यासाठी), आणि (क) जवळचे ट्रॅक्टर/मजूर गट दाखवण्यासाठी वापरले जाते. पार्श्वभूमीत (Background) लोकेशन ट्रॅक केले जात नाही."
              : "Location (GPS coordinates or user-searched village/district) is collected strictly with your consent to (a) fetch local Open-Meteo weather forecasts, (b) calculate real distance to nearby Krushi Seva Kendras, and (c) find nearby machinery/labor providers. Background location is never collected."}
          </p>
        </section>

        <section className="space-y-2 rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-4 dark:border-[#26382E] dark:bg-[#16221B]">
          <h2 className="ios-section-heading flex items-center gap-1.5 text-[#1B5E20] dark:text-[#8BC34A]">
            <Camera className="h-4 w-4" />
            {isMr ? "२. कॅमेरा आणि पानांचे/मालाचे फोटो (Photos & Media)" : "2. Camera, Photos & AI Vision Processing"}
          </h2>
          <p>
            {isMr
              ? "पिकाचे रोग निदान आणि मालाची प्रतवारी तपासण्यासाठी तुम्ही अपलोड केलेले फोटो सुरक्षित HTTPS द्वारे सर्व्हरवरून Google Gemini Vision कडे पाठवले जातात. निदानानंतर मूळ फोटो सर्व्हरवर साठवले जात नाहीत; स्कॅन इतिहास फक्त तुमच्या डिव्हाइसवर (localStorage) राहतो."
              : "Leaf and produce images uploaded for disease detection or AI grading are transmitted over encrypted HTTPS solely to perform real-time Gemini Vision analysis. Raw images are not permanently stored on our servers; scan thumbnails stay locally in your browser unless you delete them."}
          </p>
        </section>

        <section className="space-y-2 rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-4 dark:border-[#26382E] dark:bg-[#16221B]">
          <h2 className="ios-section-heading flex items-center gap-1.5 text-[#1B5E20] dark:text-[#8BC34A]">
            <Database className="h-4 w-4" />
            {isMr ? "३. खाते, ऑर्डर्स आणि बुकिंग माहिती (Personal Info)" : "3. Account, Orders & Bookings Info"}
          </h2>
          <p>
            {isMr
              ? "लॉगिन करताना तुमचा ईमेल किंवा मोबाईल नंबर आणि ऑर्डर/बुकिंग करताना नाव, गाव व फोन नंबर Supabase डेटाबेसमध्ये Row Level Security (RLS) सह सुरक्षित ठेवले जातात. ऑर्डरची माहिती फक्त संबंधित शेतकरी आणि संबंधित कृषी केंद्र दुकानदार यांनाच दिसते."
              : "When signing in or placing a medicine order / machinery booking, your name, mobile number, email, and village are stored in Supabase with strict Row Level Security (RLS) so orders are visible only to you and the selected shop or provider."}
          </p>
        </section>

        <section className="space-y-2 rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-4 dark:border-[#26382E] dark:bg-[#16221B]">
          <h2 className="ios-section-heading flex items-center gap-1.5 text-[#1B5E20] dark:text-[#8BC34A]">
            <Lock className="h-4 w-4" />
            {isMr ? "४. डेटा सुरक्षा व तृतीय-पक्ष सेवा" : "4. Data Security & Third-Party Processors"}
          </h2>
          <ul className="list-disc space-y-1 pl-4">
            <li>Supabase (Authentication, Storage &amp; PostgreSQL Database over TLS)</li>
            <li>Razorpay Payment Gateway (PCI-DSS compliant UPI, Card, NetBanking &amp; Wallet processing — Me-Kisan OS never stores card numbers or UPI PINs)</li>
            <li>Google Gemini API (Leaf Pathology, Produce Grading, Weather &amp; Agronomist Chat)</li>
            <li>Open-Meteo API &amp; OpenStreetMap Overpass/Nominatim (Weather &amp; Public Map Lookup)</li>
            <li>Agmarknet / data.gov.in (Official Government Mandi Prices)</li>
          </ul>
        </section>

        <section className="space-y-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900/50 dark:bg-rose-950/30">
          <h2 className="ios-section-heading flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
            <Trash2 className="h-4 w-4" />
            {isMr ? "५. खाते आणि डेटा हटवण्याचा हक्क (Data Deletion)" : "5. Account & Data Deletion (Play Store & Privacy Policy)"}
          </h2>
          <p>
            {isMr
              ? "तुम्ही कधीही प्रोफाइल पेजवरील 'खाते आणि स्थानिक डेटा हटवा' बटणावर क्लिक करून किंवा support@mekisan.in वर ईमेल करून तुमचे खाते, ऑर्डर्स, बुकिंग आणि स्थानिक डेटा कायमचा हटवू शकता."
              : `You may permanently delete your account, server records (orders, bookings, certificates, shop listings), and local device cache at any time from your Profile page or by emailing ${BUSINESS_INFO.supportEmail}.`}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Link
              href="/profile"
              className="ios-btn-primary bg-[#1B5E20] px-5 text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
            >
              {t.profileTitle} →
            </Link>
            <Link
              href="/terms"
              className="ios-btn-primary border border-gray-300 px-4 dark:border-[#26382E]"
            >
              {t.termsTitle}
            </Link>
            <Link
              href="/refund-policy"
              className="ios-btn-primary border border-gray-300 px-4 dark:border-[#26382E]"
            >
              Refund Policy
            </Link>
          </div>
        </section>
      </div>
      <PublicSiteFooter />
    </div>
  );
}
