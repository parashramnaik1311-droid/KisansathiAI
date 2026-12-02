/**
 * Canonical filter categories for products, agro shops, nurseries & machinery/labor providers.
 * All actual listings come from Supabase (`/api/shops`, `/api/providers`).
 */
export const BOOKING_CATEGORIES = [
  {
    id: "all",
    labels: { mr: "सर्व", en: "All", hi: "सभी", kn: "ಎಲ್ಲಾ", bn: "সব", te: "అన్నీ", ta: "அனைத்தும்", gu: "બધું" },
  },
  {
    id: "fertilizer",
    labels: { mr: "🧪 खते", en: "🧪 Fertilizers", hi: "🧪 खाद", kn: "🧪 ಗೊಬ್ಬರ", bn: "🧪 সার", te: "🧪 ఎరువులు", ta: "🧪 உரங்கள்", gu: "🧪 ખાતર" },
  },
  {
    id: "seed",
    labels: { mr: "🌱 बियाणे", en: "🌱 Seeds", hi: "🌱 बीज", kn: "🌱 ಬೀಜಗಳು", bn: "🌱 বীজ", te: "🌱 విత్తనాలు", ta: "🌱 விதைகள்", gu: "🌱 બિયારણ" },
  },
  {
    id: "pump",
    labels: { mr: "🎒 फवारणी पंप", en: "🎒 Spray Pumps", hi: "🎒 स्प्रे पंप", kn: "🎒 ಸ್ಪ್ರೇ ಪಂಪ್", bn: "🎒 স্প্রে পাম্প", te: "🎒 స్ప్రే పంప్", ta: "🎒 தெளிப்பான்", gu: "🎒 સ્પ્રે પંપ" },
  },
  {
    id: "nursery",
    labels: { mr: "🪴 रोपवाटिका", en: "🪴 Nursery", hi: "🪴 नर्सरी", kn: "🪴 ನರ್ಸರಿ", bn: "🪴 নার্সারি", te: "🪴 నర్ಸరీ", ta: "🪴 நாற்றங்கால்", gu: "🪴 નર્સરી" },
  },
  {
    id: "agro",
    labels: { mr: "कृषी सेवा केंद्र", en: "Krushi Kendra", hi: "कृषि केंद्र", kn: "ಕೃಷಿ ಕೇಂದ್ರ", bn: "কৃষি কেন্দ্র", te: "కృషి కేంద్రం", ta: "வேளாண் மையம்", gu: "કૃષિ કેન્દ્ર" },
  },
  {
    id: "tractor",
    labels: { mr: "ट्रॅक्टर", en: "Tractor", hi: "ट्रैक्टर", kn: "ಟ್ರ್ಯಾಕ್ಟರ್", bn: "ট্র্যাক্টর", te: "ట్రాక్టర్", ta: "டிராக்டர்", gu: "ટ્રેક્ટર" },
  },
  {
    id: "drone",
    labels: { mr: "ड्रोन फवारणी", en: "Spray Drone", hi: "स्प्रे ड्रोन", kn: "ಸ್ಪ್ರೇ ಡ್ರೋನ್", bn: "স্প্রে ড্রোন", te: "స్ప్రే డ్రోన్", ta: "தெளிப்பு ட்ரோன்", gu: "સ્પ્રે ડ્રોન" },
  },
  {
    id: "harvester",
    labels: { mr: "हार्वेस्टर", en: "Harvester", hi: "हार्वेस्टर", kn: "ಹಾರ್ವೆಸ್ಟರ್", bn: "হার্ভেস্টার", te: "హార్વેस्टर", ta: "அறுவடை இயந்திரம்", gu: "હાર્વેસ્ટર" },
  },
  {
    id: "labor_team",
    labels: { mr: "मजूर गट", en: "Labor Crew", hi: "मजदूर दल", kn: "ಕಾರ್ಮಿಕರು", bn: "শ্রমিক দল", te: "కూలీలు", ta: "தொழிலாளர்கள்", gu: "મજૂર ટુકડી" },
  },
];

export const BOOKING_SERVICES = [];
