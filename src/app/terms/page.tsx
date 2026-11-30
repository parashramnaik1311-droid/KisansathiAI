"use client";

import React from "react";
import Link from "next/link";
import { FileText, AlertTriangle, Scale, CheckCircle2 } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { useKisan } from "@/context/KisanContext";

export default function TermsPage() {
  const { language, t } = useKisan();
  const isMr = language === "mr";

  return (
    <div className="bg-white pb-24 dark:bg-[#0B120E] lg:bg-transparent lg:pb-8 lg:dark:bg-transparent">
      <PageHeader
        title={t.termsTitle}
        subtitle={isMr ? "किसान OS वापर अटी व जबाबदारी" : "Kisan OS Terms of Service & Disclaimers"}
      />

      <div className="space-y-4 px-4 pt-4 text-xs leading-relaxed text-[#142815] dark:text-gray-200 lg:px-0">
        <div className="rounded-2xl border border-[#DCE8D8] bg-[#F5F7F5] p-4 dark:border-[#26382E] dark:bg-[#16221B]">
          <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
            <FileText className="h-4 w-4" />
            {isMr ? "१. AI सल्ला आणि मर्यादा (AI Advisory Disclaimer)" : "1. Scope of AI Advisories"}
          </h2>
          <p className="mt-1.5">
            {isMr
              ? "किसान OS मधील रोग निदान, हवामान सल्ला, मालाची प्रतवारी आणि बाजारभाव अंदाज हे AI सहाय्यित आणि ऐतिहासिक डेटावर आधारित आहेत. प्रतवारी प्रमाणपत्र हे अधिकृत Agmark प्रमाणपत्र नाही, आणि बाजारभाव अंदाजाची कोणतीही हमी नाही."
              : "Disease detection, weather spray guidance, produce quality grading ('AI-assisted estimate, not an official Agmark certificate'), and mandi price trends ('Estimate based on past data, not guaranteed') are decision-support tools and not substitutes for certified laboratory or government inspections."}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          <h2 className="flex items-center gap-1.5 text-sm font-extrabold">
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
          <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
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
          <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
            <Scale className="h-4 w-4" />
            {isMr ? "४. कायदेशीर अधिकारक्षेत्र" : "4. Governing Law"}
          </h2>
          <p className="mt-1.5">
            {isMr
              ? "हे धोरण भारतीय कायद्यांच्या अधीन आहे. सर्व सेवा सद्भावनेने आणि शेतकरी हितासाठी उपलब्ध केल्या आहेत."
              : "These terms are governed by the laws of India. Continued use of Kisan OS constitutes acceptance of these terms and our Privacy Policy."}
          </p>
          <div className="mt-3 flex gap-2">
            <Link
              href="/privacy-policy"
              className="rounded-xl bg-[#1B5E20] px-3 py-2 text-[11px] font-extrabold text-white dark:bg-[#8BC34A] dark:text-[#0B120E]"
            >
              {t.privacyPolicyTitle}
            </Link>
            <Link
              href="/profile"
              className="rounded-xl border border-gray-300 px-3 py-2 text-[11px] font-extrabold dark:border-[#26382E]"
            >
              {t.profileTitle}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
