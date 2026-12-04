"use client";

import React, { useState } from "react";
import { ShieldCheck, X, CheckCircle2, FileText, Globe } from "lucide-react";

export type PolicyRole = "buyer" | "seller";

interface PolicyTermsModalProps {
  open: boolean;
  role: PolicyRole;
  initialLang?: string;
  onClose: () => void;
  onAccept?: () => void;
  requireAcceptButton?: boolean;
}

const BUYER_CLAUSES = {
  en: [
    {
      title: "1. Genuine Orders & Anti-Fraud Rule",
      body: "You may not place orders from your own Agro Shop or collude with a Seller or Delivery Partner using the same phone, bank account, UPI ID, or device to claim delivery incentives, referral bonuses, or promotional credits. Violating orders are blocked and flagged automatically.",
    },
    {
      title: "2. Order Cancellation Lock & Fee",
      body: "Free order cancellation is permitted ONLY while the order is in PLACED status. Once the Seller moves the order to ACCEPTED or PACKED, a cancellation fee (₹30 default) applies. Once DISPATCHED (Picked Up / Out for Delivery), buyer cancellation is strictly locked.",
    },
    {
      title: "3. 7-Day Return & Refund Policy (Photo Proof Mandatory)",
      body: "Refund/return requests on delivered orders are accepted strictly within 7 days of delivery for DAMAGED_ITEM, WRONG_ITEM, or MISSING_ITEM via Profile → Return / Refund, and require uploading clear photo proof of the parcel/product.",
    },
    {
      title: "4. Non-Withdrawable Refund Wallet & Verified OTP",
      body: "Eligible prepaid refunds are credited to your Buyer Wallet for future MeKisan Market orders only (cannot be withdrawn to bank). Always verify your 4-digit Delivery OTP only when receiving the correct goods.",
    },
  ],
  mr: [
    {
      title: "१. अस्सल ऑर्डर्स आणि फसवणूक-विरोधी नियम (Anti-Fraud)",
      body: "तुम्ही स्वतःच्याच दुकानातून स्वतःसाठी ऑर्डर देऊ शकत नाही किंवा तोच मोबाईल, बँक खाते, UPI ID किंवा डिव्हाइस वापरून विक्रेता किंवा डिलिव्हरी पार्टनरसोबत संगनमत करून बोनस/प्रोमो घेऊ शकत नाही. असे ऑर्डर्स प्रणालीद्वारे आपोआप ब्लॉक व फ्लॅग केले जातात.",
    },
    {
      title: "२. ऑर्डर रद्द करण्याचे नियम व शुल्क (Cancellation Lock)",
      body: "ऑर्डर फक्त PLACED अवस्थेत असताना मोफत रद्द करता येते. विक्रेत्याने ऑर्डर ACCEPTED किंवा PACKED केल्यास ₹३० रद्द शुल्क लागू होईल. ऑर्डर DISPATCHED (Picked Up / Out for Delivery) झाल्यानंतर रद्द करणे पूर्णतः बंद (Locked) असते.",
    },
    {
      title: "३. ७ दिवसांचे परतावा आणि रिफंड धोरण (फोटो पुरावा अनिवार्य)",
      body: "पोहोचलेल्या ऑर्डरवर डिलिव्हरीपासून ७ दिवसांच्या आत प्रोफाइलमधील Return / Refund पर्यायाद्वारे फक्त DAMAGED_ITEM (खराब वस्तू), WRONG_ITEM (चुकीची वस्तू) किंवा MISSING_ITEM (कमी वस्तू) या ३ कारणांसाठी फोटो पुराव्यासह रिफंड अर्ज करता येतो.",
    },
    {
      title: "४. बायर्स रिफंड वॉलेट व OTP सुरक्षा",
      body: "रद्द किंवा मंजूर रिफंडची रक्कम Buyer Wallet मध्ये जमा होते जी फक्त पुढील MeKisan Market ऑर्डरसाठी वापरता येते (बँकेत काढता येत नाही). योग्य माल ताब्यात घेतानाच डिलिव्हरी OTP शेअर करा.",
    },
  ],
};

const SELLER_CLAUSES = {
  en: [
    {
      title: "1. Mandatory GST / Krushi Kendra License",
      body: "Every Agro Shop must furnish a valid GSTIN or official Krushi Kendra / Fertilizer / Seed / Pesticide license number during onboarding. Providing fake or expired credentials will lead to immediate suspension.",
    },
    {
      title: "2. Anti-Poaching & Price Parity Agreement",
      body: "Merchants are strictly prohibited from inserting direct-order pamphlets, personal UPI QR flyers, or WhatsApp offers inside parcels to poach MeKisan buyers off-platform. Listed prices must maintain fair parity with your offline MRP.",
    },
    {
      title: "3. Order Rejection Penalty",
      body: "Confirm stock accurately before listing. Rejecting or cancelling already-confirmed or prepaid orders without a valid out-of-stock reason increments your Seller Rejection Count and triggers a ₹50 penalty deduction in your Settlement Ledger.",
    },
    {
      title: "4. Merchant Self-Delivery vs MK Delivery Pool",
      body: "When fulfilling via your own staff (SELLER_SELF_DELIVERY toggle), orders bypass MK Delivery partners and rider payout is ₹0. Self-ordering your own shop inventory or sharing bank/UPI/phone/device with the assigned MK Rider is strictly prohibited and flagged for audit.",
    },
  ],
  mr: [
    {
      title: "१. वैध GST किंवा कृषी केंद्र परवाना अनिवार्य",
      body: "प्रत्येक कृषी केंद्राने नोंदणी करताना वैध GST क्रमांक किंवा कृषी सेवा केंद्र / खते / बियाणे / कीटकनाशक परवाना क्रमांक देणे बंधनकारक आहे. चुकीची माहिती दिल्यास खाते निलंबित केले जाईल.",
    },
    {
      title: "२. ग्राहक पळवणूक बंदी (Anti-Poaching) व दर समता (Price Parity)",
      body: "पार्सलमध्ये स्वतःचे डायरेक्ट ऑर्डर पॅम्प्लेट्स, वैयक्तिक UPI QR किंवा WhatsApp वर थेट खरेदीचे मेसेज टाकून MeKisan ग्राहकांना प्लॅटफॉर्मबाहेर नेण्यास सक्त मनाई आहे. अ‍ॅपवरील दर ऑफलाइन MRP शी सुसंगत असणे आवश्यक आहे.",
    },
    {
      title: "३. ऑर्डर नाकारल्यास दंड (Order Rejection Penalty)",
      body: "पेड किंवा कन्फर्म झालेली ऑर्डर वैध 'Out of Stock' कारणाशिवाय नाकारल्यास किंवा रद्द केल्यास तुमच्या Seller Settlement खात्यातून ₹५० दंड कपात केला जाईल व Rejection Count वाढवला जाईल.",
    },
    {
      title: "४. स्वतःची डिलिव्हरी (Self-Delivery) व अँटी-फ्रॉड नियम",
      body: "तुम्ही स्वतःच्या कर्मचाऱ्यांद्वारे डिलिव्हरी (SELLER_SELF_DELIVERY) निवडल्यास MK Delivery पार्टनर नेमला जात नाही व रायडर पेआउट ₹० राहते. स्वतःच्याच दुकानावर बनावट ऑर्डर देणे किंवा रायडरसोबत फोन/बँक/UPI/डिव्हाइस शेअर करणे दंडनीय गुन्हा आहे.",
    },
  ],
};

export default function PolicyTermsModal({
  open,
  role,
  initialLang = "en",
  onClose,
  onAccept,
  requireAcceptButton = false,
}: PolicyTermsModalProps) {
  const [modalLang, setModalLang] = useState<"en" | "mr">(
    initialLang === "mr" ? "mr" : "en"
  );

  if (!open) return null;

  const clauses = role === "seller" ? SELLER_CLAUSES[modalLang] : BUYER_CLAUSES[modalLang];
  const heading =
    role === "seller"
      ? modalLang === "mr"
        ? "विक्रेता अटी, अँटी-पोचिंग आणि दर धोरण"
        : "Seller Terms, Anti-Poaching & Price Parity Policy"
      : modalLang === "mr"
      ? "खरेदीदार नियम, रद्द व रिफंड धोरण"
      : "Buyer Terms, Cancellation & Refund Policy";

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/65 backdrop-blur-[2px] sm:items-center p-0 sm:p-4">
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] bg-white text-[#142815] shadow-2xl dark:border dark:border-[#26382E] dark:bg-[#16221B] dark:text-[#F1F5F2] sm:rounded-[28px]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-5 py-4 text-white">
          <div className="flex min-w-0 items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 shrink-0 text-[#FDD835]" />
            <div className="min-w-0">
              <h3 className="truncate text-sm font-extrabold">{heading}</h3>
              <p className="text-[11px] text-[#DCEDC8]">MeKisan OS Ecosystem Compliance</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setModalLang((l) => (l === "en" ? "mr" : "en"))}
              className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/30"
            >
              <Globe className="h-3 w-3" />
              {modalLang === "en" ? "मराठी" : "English"}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close policy"
              className="rounded-full bg-white/15 p-1.5 text-white hover:bg-white/25"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Clauses */}
        <div className="flex-1 space-y-3 overflow-y-auto p-5 text-xs leading-relaxed">
          {clauses.map((c) => (
            <div
              key={c.title}
              className="rounded-2xl border border-[#DCE8D8] bg-[#F8FCF6] p-3.5 dark:border-[#26382E] dark:bg-[#0B120E]"
            >
              <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#1B5E20] dark:text-[#8BC34A]">
                <FileText className="h-3.5 w-3.5 shrink-0" />
                {c.title}
              </p>
              <p className="mt-1.5 text-gray-700 dark:text-gray-300">{c.body}</p>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="border-t border-[#DCE8D8] bg-white px-5 py-3.5 dark:border-[#26382E] dark:bg-[#16221B]">
          {requireAcceptButton && onAccept ? (
            <button
              type="button"
              onClick={() => {
                onAccept();
                onClose();
              }}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#14532D] via-[#226E2F] to-[#4F9A36] px-4 text-sm font-bold text-white shadow"
            >
              <CheckCircle2 className="h-4 w-4 text-[#FDD835]" />
              {modalLang === "mr" ? "मी सर्व अटी व धोरणे स्वीकारतो" : "I Accept All Terms & Policies"}
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[42px] w-full items-center justify-center rounded-xl border border-[#DCE8D8] bg-[#F8FCF6] text-xs font-bold text-[#1B5E20] dark:border-[#26382E] dark:bg-[#0B120E] dark:text-[#8BC34A]"
            >
              {modalLang === "mr" ? "बंद करा" : "Close"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
