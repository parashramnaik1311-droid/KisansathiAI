"use client";

import React from "react";
import Link from "next/link";
import { FileText, AlertTriangle, Scale, CheckCircle2 } from "lucide-react";
import PublicSiteHeader from "@/components/PublicSiteHeader";
import PublicSiteFooter from "@/components/PublicSiteFooter";
import { BUSINESS_INFO } from "@/data/websiteCatalog";
import { useKisan } from "@/context/KisanContext";

export default function TermsPage() {
  const { language, t } = useKisan();
  const isMr = language === "mr";

  return (
    <div className="min-h-screen bg-[#F7FAF5] text-[#142815] dark:bg-[#060D09] dark:text-[#F1F5F2]">
      <PublicSiteHeader />
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-8 text-[#142815] dark:text-gray-200 sm:px-6">
        <div className="rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-4 dark:border-[#26382E] dark:bg-[#16221B]">
          <h2 className="ios-section-heading flex items-center gap-1.5 text-[#1B5E20] dark:text-[#8BC34A]">
            <FileText className="h-4 w-4" />
            {isMr ? "१. AI सल्ला आणि मर्यादा (AI Advisory Disclaimer)" : "1. Scope of AI Advisories"}
          </h2>
          <p className="mt-1.5">
            {isMr
              ? "MeKisan OS मधील रोग निदान, हवामान सल्ला, मालाची प्रतवारी आणि बाजारभाव अंदाज हे AI सहाय्यित आणि ऐतिहासिक डेटावर आधारित आहेत. प्रतवारी प्रमाणपत्र हे अधिकृत Agmark प्रमाणपत्र नाही, आणि बाजारभाव अंदाजाची कोणतीही हमी नाही."
              : "Disease detection, weather spray guidance, produce quality grading ('AI-assisted estimate, not an official Agmark certificate'), and mandi price trends ('Estimate based on past data, not guaranteed') are decision-support tools and not substitutes for certified laboratory or government inspections."}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          <h2 className="ios-section-heading flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4" />
            {isMr ? "२. कीटकनाशक सुरक्षितता आणि लेबल नियम" : "2. Pesticide Label & Safety Compliance"}
          </h2>
          <p className="mt-1.5">
            {isMr
              ? "कोणत्याही औषधाची फवारणी करण्यापूर्वी उत्पादनावरील अधिकृत लेबल वाचा आणि स्थानिक कृषी सेवा केंद्र किंवा कृषी विज्ञान केंद्राच्या (KVK) तज्ज्ञांचा सल्ला घ्या. भारतात बंदी असलेल्या कीटकनाशकांची यादी व विक्री अ‍ॅपवर पूर्णपणे प्रतिबंधित आहे."
              : "Users must always follow official pesticide product label instructions, PPE guidelines, and Pre-Harvest Intervals (PHI), and consult a local agronomist or KVK. Listing or ordering pesticides banned in India is strictly prohibited."}
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-4 dark:border-[#26382E] dark:bg-[#16221B]">
          <h2 className="ios-section-heading flex items-center gap-1.5 text-[#1B5E20] dark:text-[#8BC34A]">
            <CheckCircle2 className="h-4 w-4" />
            {isMr ? "३. कृषी सेवा केंद्र आणि अवजारे बुकिंग" : "3. Local Shops & Service Providers"}
          </h2>
          <p className="mt-1.5">
            {isMr
              ? "दुकानांमधील औषधांचे दर, स्टॉक आणि ट्रॅक्टर/मजूर दर हे संबंधित दुकानदार व सेवा प्रदात्यांनी नोंदवलेले असतात. 'Verified' बॅज फक्त प्रशासनाने तपासलेल्या नोंदींवर दिसतो; OpenStreetMap वरील नोंदी अप्रमाणीत असतात — ऑर्डरपूर्वी थेट फोन करून खात्री करा."
              : "Shop product pricing, stock, and machinery rates are submitted by independent local businesses. Only admin-reviewed listings carry a Verified badge; OpenStreetMap listings are clearly marked unverified — always confirm availability directly before payment."}
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-4 dark:border-[#26382E] dark:bg-[#16221B]">
          <h2 className="ios-section-heading flex items-center gap-1.5 text-[#1B5E20] dark:text-[#8BC34A]">
            <CheckCircle2 className="h-4 w-4" />
            {isMr ? "४. ७ दिवसांचे परतावा व रिफंड धोरण (7-Day Return & Refund Policy)" : "4. 7-Day Return & Refund Policy"}
          </h2>
          <p className="mt-1.5">
            {isMr
              ? "ऑर्डर डिलिव्हर झाल्यापासून ७ दिवसांच्या आत खराब (DAMAGED_ITEM), चुकीची (WRONG_ITEM) किंवा कमी आलेली (MISSING_ITEM) वस्तू असल्यास प्रोफाइलमधील Return / Refund विभागातून स्पष्ट फोटो पुराव्यासह परतावा/रिफंड अर्ज करता येतो. मंजूर रिफंड Buyer Wallet मध्ये जमा होतो."
              : "Delivered Market orders are eligible for Return / Refund within 7 days of delivery strictly for DAMAGED_ITEM, WRONG_ITEM, or MISSING_ITEM by submitting clear photo proof from Profile → Return / Refund. Approved refunds credit directly to your Buyer Wallet."}
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-4 dark:border-[#26382E] dark:bg-[#16221B]">
          <h2 className="ios-section-heading flex items-center gap-1.5 text-[#1B5E20] dark:text-[#8BC34A]">
            <Scale className="h-4 w-4" />
            {isMr ? "५. कायदेशीर अधिकारक्षेत्र" : "5. Governing Law"}
          </h2>
          <p className="mt-1.5">
            {isMr
              ? `हे धोरण भारतीय कायद्यांच्या अधीन आहे (अधिकारक्षेत्र: कोल्हापूर, महाराष्ट्र). सर्व व्यवहार INR (₹) मध्ये Razorpay द्वारे सुरक्षितपणे प्रक्रिया केले जातात. तक्रारीसाठी ${BUSINESS_INFO.supportEmail} वर संपर्क साधा.`
              : `These terms are governed by the laws of India under Kolhapur, Maharashtra jurisdiction. All payments are processed securely in INR via Razorpay. For order or compliance support contact ${BUSINESS_INFO.supportEmail}.`}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href="/privacy-policy"
              className="ios-btn-primary bg-[#1B5E20] px-4 text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
            >
              {t.privacyPolicyTitle}
            </Link>
            <Link
              href="/refund-policy"
              className="ios-btn-primary border border-gray-300 px-4 dark:border-[#26382E]"
            >
              Refund Policy
            </Link>
            <Link
              href="/shipping-policy"
              className="ios-btn-primary border border-gray-300 px-4 dark:border-[#26382E]"
            >
              Shipping Policy
            </Link>
            <Link
              href="/contact"
              className="ios-btn-primary border border-gray-300 px-4 dark:border-[#26382E]"
            >
              Contact Us
            </Link>
          </div>
        </div>
      </div>
      <PublicSiteFooter />
    </div>
  );
}
