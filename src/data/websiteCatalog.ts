export const BUSINESS_INFO = {
  brandName: "Me-Kisan OS",
  legalEntity: "Me-Kisan OS AgriTech & Digital Marketplace",
  tagline: {
    mr: "शेतकऱ्यांच्या प्रत्येक गरजेची पूर्तता — बियाणे, खते, औषधे, पशुखाद्य व AI सेवा थेट बांधावर",
    hi: "हर किसान की ज़रूरत — बीज, खाद, दवाइयाँ, पशु आहार व AI कृषि सेवाएँ सीधे खेत तक",
    en: "Every Farm's Need, Delivered — Genuine Agri Inputs, Vet Care & AI Crop Services",
  },
  address: "Main Agri Bazaar Road, Gadhinglaj, Dist. Kolhapur, Maharashtra 416502, India",
  supportEmail: "support@mekisan.in",
  supportPhone: "+91 96896 89142",
  supportPhoneHref: "tel:+919689689142",
  workingHours: "Mon – Sat, 9:00 AM – 7:00 PM IST",
  grievanceOfficer: "Parashuram Naik (Grievance & Compliance Officer)",
  grievanceEmail: "support@mekisan.in",
  websiteUrl: "https://kisansathiai-ten.vercel.app",
};

export interface ShowcaseProductItem {
  id: string;
  category: "fertilizer" | "seed" | "medicine" | "organic" | "pump" | "tool" | "nursery" | "vet";
  name: string;
  subtitle: string;
  packSize: string;
  priceInr: number;
  image: string;
  badge: string;
}

export const SHOWCASE_PRODUCTS: ShowcaseProductItem[] = [
  {
    id: "prod-urea",
    category: "fertilizer",
    name: "Neem Coated Urea 46% N (युरिया खत)",
    subtitle: "High-efficiency slow-release granular nitrogen fertilizer",
    packSize: "45 kg Bag",
    priceInr: 267,
    image: "/images/carousel/fertilizer.jpg",
    badge: "Fertilizer",
  },
  {
    id: "prod-dap",
    category: "fertilizer",
    name: "DAP 18:46:0 Granular Fertilizer (डीएपी)",
    subtitle: "Di-Ammonium Phosphate for strong root & crop growth",
    packSize: "50 kg Bag",
    priceInr: 1350,
    image: "/images/carousel/fertilizer.jpg",
    badge: "Fertilizer",
  },
  {
    id: "prod-npk",
    category: "fertilizer",
    name: "NPK 19:19:19 Water Soluble + Micro",
    subtitle: "100% water-soluble balanced drip & foliar nutrition",
    packSize: "1 kg Pack",
    priceInr: 185,
    image: "/images/carousel/fertilizer.jpg",
    badge: "Nutrition",
  },
  {
    id: "prod-soybean",
    category: "seed",
    name: "Soybean Certified Seeds (JS-335 / KDS-726)",
    subtitle: "High-germination certified Kharif crop seeds",
    packSize: "30 kg Bag",
    priceInr: 2450,
    image: "/images/carousel/seed.jpg",
    badge: "Certified Seed",
  },
  {
    id: "prod-onion",
    category: "seed",
    name: "Hybrid Red Onion Seeds (कांदा बियाणे N-53)",
    subtitle: "Uniform bulb quality with high storage shelf life",
    packSize: "500 g Pack",
    priceInr: 890,
    image: "/images/carousel/seed.jpg",
    badge: "Seeds",
  },
  {
    id: "prod-pesticide",
    category: "medicine",
    name: "Broad-Spectrum Crop Insecticide & Fungicide",
    subtitle: "CIB&RC approved formulation for pest & blight protection",
    packSize: "500 ml",
    priceInr: 440,
    image: "/images/carousel/medicine.jpg",
    badge: "Crop Care",
  },
  {
    id: "prod-neem",
    category: "organic",
    name: "Azadirachtin 1500 PPM Cold-Pressed Neem Oil",
    subtitle: "Pure botanical pest repellent for sucking pests & mites",
    packSize: "1 L Bottle",
    priceInr: 360,
    image: "/images/carousel/neem-oil.jpg",
    badge: "Neem Oil",
  },
  {
    id: "prod-vermi",
    category: "organic",
    name: "Enriched Organic Vermicompost Manure",
    subtitle: "Microbe-rich soil conditioner for organic farming",
    packSize: "25 kg Bag",
    priceInr: 320,
    image: "/images/carousel/organic.jpg",
    badge: "Organic",
  },
  {
    id: "prod-pump",
    category: "pump",
    name: "16L Double-Motor Battery Knapsack Sprayer",
    subtitle: "Heavy-duty 12V 12Ah agriculture spray pump with brass nozzles",
    packSize: "16 L Unit",
    priceInr: 3200,
    image: "/images/carousel/pump.jpg",
    badge: "Spray Pump",
  },
  {
    id: "prod-tools",
    category: "tool",
    name: "Carbon Steel Pruning Shear & Harvest Sickle Set",
    subtitle: "Ergonomic orchard cutter, khurpi weeder & tempered sickle",
    packSize: "1 Set",
    priceInr: 390,
    image: "/images/carousel/tool.jpg",
    badge: "Farm Tools",
  },
  {
    id: "prod-vet-feed",
    category: "vet",
    name: "Balanced Dairy Cattle Feed Pellets (पशुखाद्य)",
    subtitle: "20% bypass protein balanced nutrition for cows & buffaloes",
    packSize: "50 kg Bag",
    priceInr: 1350,
    image: "/images/carousel/vet.jpg",
    badge: "Vet & Dairy",
  },
  {
    id: "prod-vet-milk",
    category: "vet",
    name: "Dairy Milk Yield Booster & Calcium Gel",
    subtitle: "Chelated Calcium + Phosphorus + Vitamin D3 dairy supplement",
    packSize: "5 L Can",
    priceInr: 680,
    image: "/images/carousel/vet.jpg",
    badge: "Milk Booster",
  },
];

export interface ShowcaseServiceItem {
  id: string;
  title: string;
  priceLabel: string;
  description: string;
  highlights: string[];
  badge: string;
}

export const SHOWCASE_SERVICES: ShowcaseServiceItem[] = [
  {
    id: "srv-ai-scan",
    title: "AI Leaf & Crop Disease Scanner",
    priceLabel: "₹0 (Free for Farmers)",
    description:
      "Instant leaf, stem, and fruit pathology detection via camera using AI Vision, with organic and label-safe chemical treatment guidance.",
    highlights: ["Instant photo diagnosis", "Safe dosage advisory", "Multi-language voice/text"],
    badge: "AI Crop Care",
  },
  {
    id: "srv-grading",
    title: "AI Produce Quality Grading & Certificate",
    priceLabel: "₹0 (Free for Farmers)",
    description:
      "Automated visual produce quality inspection generating downloadable quality reports and nearby APMC bazaar recommendations.",
    highlights: ["Size & ripeness check", "Nearby APMC mandis", "Shareable report"],
    badge: "Quality Tech",
  },
  {
    id: "srv-mandi-weather",
    title: "Live Agmarknet Mandi Rates & Weather Forecast",
    priceLabel: "₹0 (Free for Farmers)",
    description:
      "Real-time government Agmarknet commodity pricing, price-trend forecasting, and hyperlocal Open-Meteo spray-window weather advisories.",
    highlights: ["District-wise live mandi rates", "Spray suitability alerts", "7-day irrigation forecast"],
    badge: "Market Intel",
  },
  {
    id: "srv-machinery",
    title: "Tractor, Spray Drone, Harvester & Labor Booking",
    priceLabel: "₹450 – ₹2,500 / acre or day",
    description:
      "Book verified nearby tractors, agricultural spray drones, combine harvesters, and skilled farm labor crews directly with transparent rates.",
    highlights: ["Verified GPS distance", "Direct owner rates", "Instant WhatsApp & app alerts"],
    badge: "On-Demand Farm Ops",
  },
  {
    id: "srv-delivery",
    title: "MK Hyperlocal Farm-Gate Delivery",
    priceLabel: "₹25 base • ₹25/km (Pickup FREE)",
    description:
      "Fast hyperlocal dispatch from licensed Krushi Seva Kendras to your farm or village, verified with Pickup/Drop photo proofs and 4-digit OTP.",
    highlights: ["Same-day / 24–48 hr dispatch", "Live GPS partner map", "Mandatory delivery OTP"],
    badge: "MK Delivery",
  },
  {
    id: "srv-seller",
    title: "Verified Agro Shop & Nursery Seller Hub",
    priceLabel: "0% Listing Fee (5% Order Commission)",
    description:
      "Complete digital storefront for licensed Krushi Seva Kendras, Plant Nurseries, and Cattle Feed dealers with UPI/Razorpay/NetBanking payouts.",
    highlights: ["KYC verified storefronts", "Real-time inventory control", "Automated bank payouts"],
    badge: "Seller Platform",
  },
];

export const PRODUCT_CATEGORY_FILTERS = [
  { id: "all", label: "All Products" },
  { id: "fertilizer", label: "Fertilizers (खते)" },
  { id: "seed", label: "Seeds (बियाणे)" },
  { id: "medicine", label: "Pesticides (कीटकनाशक)" },
  { id: "organic", label: "Neem & Organic" },
  { id: "pump", label: "Spray Pumps" },
  { id: "tool", label: "Farm Tools" },
  { id: "vet", label: "Vet & Dairy Feed (पशुखाद्य)" },
] as const;
