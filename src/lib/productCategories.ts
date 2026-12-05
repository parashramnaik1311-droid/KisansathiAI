/**
 * Canonical product categories, shop types (Krushi Seva Kendra + Ropvatika/Nursery),
 * starter catalog presets, and multilingual product search matching.
 */

export type ProductCategoryId =
  | "seed"
  | "fertilizer"
  | "pump"
  | "tool"
  | "medicine"
  | "organic"
  | "nursery"
  | "vet";

export type ShopTypeId = "agro_shop" | "nursery";

export interface CatalogPresetItem {
  id: string;
  name: string;
  technical_name: string;
  category: ProductCategoryId;
  type: "organic" | "chemical";
  pack_size: string;
}

export const PRODUCT_CATEGORY_META: Record<
  ProductCategoryId,
  {
    emoji: string;
    labels: Record<"mr" | "en" | "hi" | "kn" | "bn" | "te" | "ta" | "gu", string>;
    dbType: "organic" | "chemical";
    searchAliases: string[];
  }
> = {
  seed: {
    emoji: "🌱",
    labels: {
      mr: "बियाणे",
      en: "Seeds",
      hi: "बीज",
      kn: "ಬೀಜಗಳು",
      bn: "বীজ",
      te: "విత్తనాలు",
      ta: "விதைகள்",
      gu: "બિયારણ",
    },
    dbType: "organic",
    searchAliases: ["seed", "seeds", "biyane", "bija", "hybrid", "बियाणे", "बीज", "बियाणं"],
  },
  fertilizer: {
    emoji: "🧪",
    labels: {
      mr: "खते",
      en: "Fertilizers",
      hi: "खाद / उर्वरक",
      kn: "ಗೊಬ್ಬರ",
      bn: "সার",
      te: "ఎరువులు",
      ta: "உரங்கள்",
      gu: "ખાતર",
    },
    dbType: "chemical",
    searchAliases: [
      "fertilizer",
      "fertilizers",
      "khat",
      "khate",
      "khad",
      "urea",
      "dap",
      "npk",
      "potash",
      "mop",
      "vermicompost",
      "खत",
      "खते",
      "खाद",
      "उर्वरक",
    ],
  },
  pump: {
    emoji: "🎒",
    labels: {
      mr: "फवारणी पंप",
      en: "Spray Pumps",
      hi: "स्प्रे पंप",
      kn: "ಸ್ಪ್ರೇ ಪಂಪ್",
      bn: "স্প্রে পাম্প",
      te: "స్ప్రే పంప్",
      ta: "தெளிப்பான்",
      gu: "સ્પ્રે પંપ",
    },
    dbType: "chemical",
    searchAliases: [
      "pump",
      "sprayer",
      "spray pump",
      "favarni",
      "favarani",
      "knapsack",
      "nozzle",
      "drip",
      "पंप",
      "फवारणी",
      "स्प्रे",
    ],
  },
  tool: {
    emoji: "🛠️",
    labels: {
      mr: "शेती अवजारे व साधने",
      en: "Farm Tools & Equipment",
      hi: "कृषि औजार व उपकरण",
      kn: "ಕೃಷಿ ಉಪಕರಣಗಳು",
      bn: "কৃষি সরঞ্জাম",
      te: "వ్యవసాయ పనిముట్లు",
      ta: "விவசாயக் கருவிகள்",
      gu: "ખેતીના ઓજારો અને સાધનો",
    },
    dbType: "chemical",
    searchAliases: [
      "tool",
      "tools",
      "equipment",
      "hardware",
      "sickle",
      "vila",
      "weeder",
      "khurpi",
      "khurpe",
      "secateur",
      "cutter",
      "shear",
      "spade",
      "shovel",
      "hoe",
      "tarpaulin",
      "tadpatri",
      "mulching",
      "shade net",
      "crate",
      "gloves",
      "avjare",
      "avzare",
      "अवजारे",
      "साधने",
      "विळा",
      "खुरपे",
      "फावडे",
      "ताडपत्री",
      "मल्चिंग",
      "औजार",
      "उपकरण",
    ],
  },
  nursery: {
    emoji: "🪴",
    labels: {
      mr: "रोपवाटिका / रोपे",
      en: "Nursery Saplings",
      hi: "नर्सरी पौधे",
      kn: "ನರ್ಸರಿ ಸಸಿಗಳು",
      bn: "নার্সারি চারা",
      te: "నర్సరీ మొక్కలు",
      ta: "நாற்றங்கால் நாற்றுகள்",
      gu: "નર્સરી રોપા",
    },
    dbType: "organic",
    searchAliases: [
      "nursery",
      "ropvatika",
      "ropwatika",
      "rope",
      "sapling",
      "seedling",
      "plant",
      "tray",
      "kalme",
      "रोपवाटिका",
      "नर्सरी",
      "रोपे",
      "कलम",
      "पौधे",
    ],
  },
  medicine: {
    emoji: "💊",
    labels: {
      mr: "औषधे (रसायन)",
      en: "Crop Medicines",
      hi: "फसल दवाइयाँ",
      kn: "ಬೆಳೆ ಔಷಧಿ",
      bn: "ফসলের ওষুধ",
      te: "పంట మందులు",
      ta: "பயிர் மருந்து",
      gu: "પાક દવાઓ",
    },
    dbType: "chemical",
    searchAliases: [
      "medicine",
      "pesticide",
      "fungicide",
      "insecticide",
      "aushadh",
      "dava",
      "औषध",
      "औषधे",
      "कीटकनाशक",
      "दवा",
    ],
  },
  organic: {
    emoji: "🌿",
    labels: {
      mr: "सेंद्रिय / जैविक",
      en: "Organic / Bio",
      hi: "जैविक उत्पाद",
      kn: "ಸಾವಯವ",
      bn: "জৈব",
      te: "సేంద్రీయ",
      ta: "இயற்கை",
      gu: "સજીવ / ઓર્ગેનિક",
    },
    dbType: "organic",
    searchAliases: ["organic", "bio", "neem", "sendriya", "jaivik", "सेंद्रिय", "जैविक"],
  },
  vet: {
    emoji: "🐄",
    labels: {
      mr: "पशुखाद्य व दुग्धपूरक",
      en: "Vet & Dairy Feed",
      hi: "पशु आहार व डेयरी",
      kn: "ಪಶು ಆಹಾರ ಮತ್ತು ಡೈರಿ",
      bn: "পশুখাদ্য ও ডেয়ারি",
      te: "పశుగ్రాసం & డెయిరీ",
      ta: "கால்நடை தீவனம் & பால்",
      gu: "પશુ આહાર અને ડેરી",
    },
    dbType: "organic",
    searchAliases: [
      "vet",
      "veterinary",
      "pashu",
      "pashukhadya",
      "pashu khadya",
      "cattle",
      "cattle feed",
      "dairy",
      "milk",
      "milk farming",
      "milk booster",
      "supplement",
      "supplements",
      "mineral mixture",
      "calcium",
      "udder",
      "mastitis",
      "livestock",
      "buffalo",
      "cow",
      "fodder",
      "पशुखाद्य",
      "पशु",
      "दुग्धपूरक",
      "दुग्ध",
      "दूध",
      "जनावरे",
      "डेअरी",
      "पशु आहार",
      "डेयरी",
    ],
  },
};

export const CATALOG_PRESETS: CatalogPresetItem[] = [
  // Seeds (बियाणे)
  {
    id: "preset:seed-soybean",
    name: "Soybean Certified Seeds (JS-335 / KDS-726)",
    technical_name: "Glycine max Certified Seed",
    category: "seed",
    type: "organic",
    pack_size: "30 kg Bag",
  },
  {
    id: "preset:seed-onion",
    name: "Onion Red Seeds (कांदा बियाणे N-53 / Bhima)",
    technical_name: "Allium cepa Hybrid Onion Seed",
    category: "seed",
    type: "organic",
    pack_size: "500 g",
  },
  {
    id: "preset:seed-tomato",
    name: "Hybrid F1 Tomato Seeds (टोमॅटो संकरित बियाणे)",
    technical_name: "Solanum lycopersicum F1 Hybrid Seed",
    category: "seed",
    type: "organic",
    pack_size: "10 g",
  },
  {
    id: "preset:seed-cotton",
    name: "Bt Cotton Hybrid Seeds (कापूस बियाणे)",
    technical_name: "Gossypium hirsutum BG-II Seed",
    category: "seed",
    type: "organic",
    pack_size: "475 g Packet",
  },
  {
    id: "preset:seed-maize",
    name: "Hybrid Maize Seeds (मका संकरित बियाणे)",
    technical_name: "Zea mays F1 Hybrid Seed",
    category: "seed",
    type: "organic",
    pack_size: "5 kg",
  },
  {
    id: "preset:seed-marigold",
    name: "Marigold Orange F1 Seeds (झेंडू बियाणे)",
    technical_name: "Tagetes erecta F1 Hybrid Seed",
    category: "seed",
    type: "organic",
    pack_size: "10 g",
  },

  // Fertilizers (खते)
  {
    id: "preset:fert-urea",
    name: "Neem Coated Urea 46% N (युरिया खत)",
    technical_name: "Nitrogen 46% Urea Granular",
    category: "fertilizer",
    type: "chemical",
    pack_size: "45 kg Bag",
  },
  {
    id: "preset:fert-dap",
    name: "DAP 18:46:0 Fertilizer (डीएपी खत)",
    technical_name: "Di-Ammonium Phosphate 18-46-0",
    category: "fertilizer",
    type: "chemical",
    pack_size: "50 kg Bag",
  },
  {
    id: "preset:fert-npk-19",
    name: "NPK 19:19:19 Water Soluble (विद्राव्य खत)",
    technical_name: "NPK 19-19-19 + TE Water Soluble",
    category: "fertilizer",
    type: "chemical",
    pack_size: "1 kg",
  },
  {
    id: "preset:fert-mop",
    name: "Potash MOP 0:0:60 (पोटॅश खत)",
    technical_name: "Muriate of Potash 60% K2O",
    category: "fertilizer",
    type: "chemical",
    pack_size: "50 kg Bag",
  },
  {
    id: "preset:fert-nano-urea",
    name: "Nano Urea Liquid Fertilizer (नॅनो युरिया)",
    technical_name: "Nano Nitrogen Liquid 4% N",
    category: "fertilizer",
    type: "chemical",
    pack_size: "500 ml",
  },
  {
    id: "preset:fert-vermi",
    name: "Organic Vermicompost (सेंद्रिय गांडूळ खत)",
    technical_name: "Enriched Vermicompost Organic Manure",
    category: "fertilizer",
    type: "organic",
    pack_size: "25 kg Bag",
  },
  {
    id: "preset:fert-micro",
    name: "Chelated Micronutrient Mix (सूक्ष्म अन्नद्रव्ये)",
    technical_name: "EDTA Zn-Fe-Mn-Cu-B Micronutrient Mix",
    category: "fertilizer",
    type: "chemical",
    pack_size: "1 kg",
  },

  // Spray Pumps & Farm Tools (फवारणी पंप व अवजारे)
  {
    id: "preset:pump-battery-16",
    name: "Battery Knapsack Spray Pump 16L (बॅटरी फवारणी पंप)",
    technical_name: "12V 12Ah Double-Motor Battery Sprayer 16L",
    category: "pump",
    type: "chemical",
    pack_size: "16 L Unit",
  },
  {
    id: "preset:pump-manual-16",
    name: "Manual Knapsack Hand Spray Pump 16L (हात फवारणी पंप)",
    technical_name: "HDPE Tank Manual Piston Sprayer 16L",
    category: "pump",
    type: "chemical",
    pack_size: "16 L Unit",
  },
  {
    id: "preset:pump-power-20",
    name: "4-Stroke Petrol Power Spray Pump 20L (पॉवर स्प्रेअर)",
    technical_name: "25cc/35cc Engine Power Sprayer 20L",
    category: "pump",
    type: "chemical",
    pack_size: "20 L Unit",
  },
  {
    id: "preset:pump-nozzle",
    name: "Brass Hollow Cone Spray Nozzle & Lance Kit",
    technical_name: "High-Pressure Brass Nozzle + Gun Kit",
    category: "pump",
    type: "chemical",
    pack_size: "1 Set",
  },
  {
    id: "preset:pump-drip-filter",
    name: "Drip Irrigation Screen Filter & Fittings Kit",
    technical_name: "2-Inch 120 Mesh Drip Screen Filter Kit",
    category: "pump",
    type: "chemical",
    pack_size: "1 Set",
  },

  // Farm Tools & Equipment (शेती अवजारे व साधने)
  {
    id: "preset:tool-secateur",
    name: "Garden Pruning Shear / Secateur Cutter (छाटणी कात्री)",
    technical_name: "High Carbon Steel Pruning Secateur Tool",
    category: "tool",
    type: "chemical",
    pack_size: "1 Unit",
  },
  {
    id: "preset:tool-sickle",
    name: "Harvest Sickle / Vila (धारदार विळा)",
    technical_name: "Tempered Steel Serrated Harvest Sickle Tool",
    category: "tool",
    type: "chemical",
    pack_size: "1 Unit",
  },
  {
    id: "preset:tool-weeder",
    name: "Hand Weeder / Khurpi Set (खुरपे / तण काढणी अवजार)",
    technical_name: "Forged Steel Hand Weeder Tool",
    category: "tool",
    type: "chemical",
    pack_size: "1 Unit",
  },
  {
    id: "preset:tool-spade",
    name: "Heavy Farm Spade / Phawda (शेती फावडे)",
    technical_name: "Tempered Iron Blade Spade with Handle Tool",
    category: "tool",
    type: "chemical",
    pack_size: "1 Unit",
  },
  {
    id: "preset:tool-tarpaulin",
    name: "Waterproof Farm Tarpaulin Sheet (ताडपत्री)",
    technical_name: "UV Stabilized HDPE Farm Tarpaulin 18x24 ft Tool",
    category: "tool",
    type: "chemical",
    pack_size: "1 Sheet",
  },
  {
    id: "preset:tool-mulching",
    name: "Silver-Black Mulching Film Roll (मल्चिंग पेपर)",
    technical_name: "25 Micron UV Mulching Film 400m Equipment",
    category: "tool",
    type: "chemical",
    pack_size: "1 Roll (400m)",
  },
  {
    id: "preset:tool-crate",
    name: "Heavy Plastic Harvest Crate 25kg (हार्वेस्ट कॅरेट)",
    technical_name: "Food-Grade HDPE Agricultural Harvest Crate Tool",
    category: "tool",
    type: "chemical",
    pack_size: "1 Crate",
  },
  {
    id: "preset:tool-ppe",
    name: "Spray Safety Kit — Gloves, Mask & Goggles (फवारणी सुरक्षा संच)",
    technical_name: "Chemical Resistant Spray PPE Safety Kit Tool",
    category: "tool",
    type: "chemical",
    pack_size: "1 Set",
  },

  // Nursery / Ropvatika Saplings (रोपवाटिका / नर्सरी रोपे)
  {
    id: "preset:nursery-tomato",
    name: "Tomato F1 Cocopeat Seedlings (टोमॅटो रोपे ट्रे)",
    technical_name: "Solanum lycopersicum Nursery Tray (104 Plants)",
    category: "nursery",
    type: "organic",
    pack_size: "1 Tray (104 Plants)",
  },
  {
    id: "preset:nursery-chilli",
    name: "Chilli Hybrid Nursery Seedlings (मिरची रोपे ट्रे)",
    technical_name: "Capsicum annuum Nursery Tray (104 Plants)",
    category: "nursery",
    type: "organic",
    pack_size: "1 Tray (104 Plants)",
  },
  {
    id: "preset:nursery-onion",
    name: "Onion Transplanting Seedlings (कांदा रोपे पेंडी)",
    technical_name: "Allium cepa Healthy Nursery Saplings",
    category: "nursery",
    type: "organic",
    pack_size: "1 Bundle",
  },
  {
    id: "preset:nursery-marigold",
    name: "Marigold / झेंडू Nursery Seedlings",
    technical_name: "Tagetes erecta Cocopeat Tray (104 Plants)",
    category: "nursery",
    type: "organic",
    pack_size: "1 Tray (104 Plants)",
  },
  {
    id: "preset:nursery-papaya",
    name: "Red Lady Papaya Saplings (पपई रोपे)",
    technical_name: "Carica papaya Red Lady-786 Bag Plants",
    category: "nursery",
    type: "organic",
    pack_size: "10 Plants",
  },
  {
    id: "preset:nursery-pomegranate",
    name: "Bhagwa Pomegranate Tissue/Air-Layer Plants (डाळिंब कलम)",
    technical_name: "Punica granatum Bhagwa Healthy Sapling",
    category: "nursery",
    type: "organic",
    pack_size: "1 Plant",
  },
  {
    id: "preset:nursery-mango",
    name: "Kesar / Alphonso Mango Grafted Sapling (आंबा कलम)",
    technical_name: "Mangifera indica Grafted Nursery Plant",
    category: "nursery",
    type: "organic",
    pack_size: "1 Plant",
  },

  // Vet Products, Milk Farming Supplements & Pashu Khadya (पशुखाद्य व दुग्धपूरक)
  {
    id: "preset:vet-pashukhadya",
    name: "Balanced Dairy Cattle Feed Pellets (संतुलित पशुखाद्य गोळी पेंड)",
    technical_name: "[VET] Balanced Bypass Protein Pashu Khadya 20%",
    category: "vet",
    type: "organic",
    pack_size: "50 kg Bag",
  },
  {
    id: "preset:vet-milk-booster",
    name: "Dairy Milk Yield Booster & Calcium Gel (दुग्धवर्धक कॅल्शियम)",
    technical_name: "[VET] Chelated Calcium Phosphorus Vitamin D3 Milk Supplement",
    category: "vet",
    type: "organic",
    pack_size: "5 L Can",
  },
  {
    id: "preset:vet-mineral-mix",
    name: "Dairy Cattle Mineral Mixture + Biotin (खनिज मिश्रण - मिनरल मिक्सचर)",
    technical_name: "[VET] Area Specific Livestock Mineral Mixture Supplement",
    category: "vet",
    type: "organic",
    pack_size: "1 kg Pack",
  },
  {
    id: "preset:vet-liver-tonic",
    name: "Herbal Livestock Liver Tonic (जनावरांचे लिव्हर टॉनिक)",
    technical_name: "[VET] Veterinary Herbal Liver & Digestion Care Liquid",
    category: "vet",
    type: "organic",
    pack_size: "1 L Bottle",
  },
  {
    id: "preset:vet-udder-care",
    name: "Udder Care Vitamin H + E Mastitis Guard (कास व सड संरक्षण)",
    technical_name: "[VET] Dairy Cow Buffalo Udder Immunity & Fat Booster",
    category: "vet",
    type: "organic",
    pack_size: "500 ml",
  },
  {
    id: "preset:vet-dewormer",
    name: "Veterinary Cattle Dewormer Suspension (जंतनाशक पशु औषध)",
    technical_name: "[VET] Broad-Spectrum Livestock Albendazole Dewormer",
    category: "vet",
    type: "organic",
    pack_size: "100 ml",
  },
];

export function normalizeCategoryId(raw?: string | null): ProductCategoryId {
  const val = String(raw || "").trim().toLowerCase();
  if (val === "seed" || val === "seeds") return "seed";
  if (val === "fertilizer" || val === "fertilizers") return "fertilizer";
  if (val === "pump" || val === "pumps" || val === "sprayer" || val === "sprayers") return "pump";
  if (val === "tool" || val === "tools" || val === "equipment" || val === "hardware") return "tool";
  if (val === "nursery" || val === "ropvatika" || val === "sapling") return "nursery";
  if (
    val === "vet" ||
    val === "veterinary" ||
    val === "pashu" ||
    val === "pashu_khadya" ||
    val === "pashukhadya" ||
    val === "cattle_feed" ||
    val === "dairy"
  ) {
    return "vet";
  }
  if (val === "organic") return "organic";
  return "medicine";
}

export function inferProductCategory(product?: {
  category?: string | null;
  name?: string | null;
  technical_name?: string | null;
  type?: string | null;
} | null): ProductCategoryId {
  if (!product) return "medicine";
  if (product.category && String(product.category).trim()) {
    const explicit = String(product.category).trim().toLowerCase();
    if (["seed", "fertilizer", "pump", "tool", "tools", "nursery", "organic", "medicine", "vet"].includes(explicit)) {
      return normalizeCategoryId(explicit);
    }
  }

  const hay = `${product.name || ""} ${product.technical_name || ""}`.toLowerCase();
  if (
    hay.includes("[vet]") ||
    hay.includes("veterinary") ||
    hay.includes("pashu") ||
    hay.includes("khadya") ||
    hay.includes("cattle feed") ||
    hay.includes("dairy") ||
    hay.includes("milk farming") ||
    hay.includes("milk yield") ||
    hay.includes("milk booster") ||
    hay.includes("mineral mixture") ||
    hay.includes("udder") ||
    hay.includes("mastitis") ||
    hay.includes("livestock") ||
    hay.includes("dewormer") ||
    hay.includes("पशुखाद्य") ||
    hay.includes("पशु") ||
    hay.includes("दुग्ध") ||
    hay.includes("जनावरे") ||
    hay.includes("डेअरी") ||
    hay.includes("पशु आहार") ||
    hay.includes("डेयरी")
  ) {
    return "vet";
  }
  if (
    hay.includes("[nursery]") ||
    hay.includes("[रोपवाटिका]") ||
    hay.includes("nursery") ||
    hay.includes("seedling") ||
    hay.includes("sapling") ||
    hay.includes("cocopeat") ||
    hay.includes("104 plants") ||
    hay.includes("रोपे") ||
    hay.includes("कलम") ||
    hay.includes("रोपवाटिका")
  ) {
    return "nursery";
  }
  if (
    hay.includes("[tool]") ||
    hay.includes("[tools]") ||
    hay.includes("[अवजारे") ||
    hay.includes("sickle") ||
    hay.includes("weeder") ||
    hay.includes("khurpi") ||
    hay.includes("khurpe") ||
    hay.includes("secateur") ||
    hay.includes("pruning shear") ||
    hay.includes("spade") ||
    hay.includes("shovel") ||
    hay.includes("phawda") ||
    hay.includes("tarpaulin") ||
    hay.includes("tadpatri") ||
    hay.includes("mulching") ||
    hay.includes("shade net") ||
    hay.includes("harvest crate") ||
    hay.includes("farm tool") ||
    hay.includes("equipment") ||
    hay.includes("विळा") ||
    hay.includes("खुरपे") ||
    hay.includes("फावडे") ||
    hay.includes("ताडपत्री") ||
    hay.includes("अवजारे") ||
    hay.includes("साधने") ||
    hay.includes("कात्री")
  ) {
    return "tool";
  }
  if (
    hay.includes("[pump]") ||
    hay.includes("spray pump") ||
    hay.includes("sprayer") ||
    hay.includes("knapsack") ||
    hay.includes("nozzle") ||
    hay.includes("drip") ||
    hay.includes("फवारणी पंप") ||
    hay.includes("पंप") ||
    hay.includes("पॉवर स्प्रेअर")
  ) {
    return "pump";
  }
  if (
    hay.includes("[seed]") ||
    hay.includes("[बियाणे]") ||
    hay.includes("seed") ||
    hay.includes("bija") ||
    hay.includes("biyane") ||
    hay.includes("बियाणे") ||
    hay.includes("बीज")
  ) {
    return "seed";
  }
  if (
    hay.includes("[fertilizer]") ||
    hay.includes("[खते") ||
    hay.includes("urea") ||
    hay.includes("dap") ||
    hay.includes("npk") ||
    hay.includes("potash") ||
    hay.includes("vermicompost") ||
    hay.includes("micronutrient") ||
    hay.includes("humic") ||
    hay.includes("manure") ||
    hay.includes("fertilizer") ||
    hay.includes("खत") ||
    hay.includes("खाद")
  ) {
    return "fertilizer";
  }
  if (product.type === "organic") return "organic";
  return "medicine";
}

export function inferShopType(shop?: {
  shop_type?: string | null;
  shop_name?: string | null;
  license_no?: string | null;
  products?: Array<{ category?: string | null; name?: string | null; technical_name?: string | null }>;
} | null): ShopTypeId {
  if (!shop) return "agro_shop";
  if (String(shop.shop_type || "").toLowerCase() === "nursery") return "nursery";
  if (String(shop.license_no || "").toUpperCase().startsWith("NURSERY")) return "nursery";
  const nameLower = String(shop.shop_name || "").toLowerCase();
  if (
    nameLower.includes("nursery") ||
    nameLower.includes("ropvatika") ||
    nameLower.includes("ropwatika") ||
    nameLower.includes("रोपवाटिका") ||
    nameLower.includes("नर्सरी")
  ) {
    return "nursery";
  }
  if (
    Array.isArray(shop.products) &&
    shop.products.length > 0 &&
    shop.products.every((p) => inferProductCategory(p) === "nursery")
  ) {
    return "nursery";
  }
  return "agro_shop";
}

export function getCategoryLabel(cat: ProductCategoryId, lang: string): string {
  const meta = PRODUCT_CATEGORY_META[cat] || PRODUCT_CATEGORY_META.medicine;
  const key = (lang in meta.labels ? lang : "en") as keyof typeof meta.labels;
  return `${meta.emoji} ${meta.labels[key]}`;
}

export function matchesProductSearch(
  product: {
    name?: string | null;
    technical_name?: string | null;
    category?: string | null;
    type?: string | null;
    pack_size?: string | null;
  },
  query: string
): boolean {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return false;
  const name = String(product.name || "").toLowerCase();
  const tech = String(product.technical_name || "").toLowerCase();
  const pack = String(product.pack_size || "").toLowerCase();
  if (name.includes(q) || tech.includes(q) || pack.includes(q)) return true;

  const cat = inferProductCategory(product);
  const meta = PRODUCT_CATEGORY_META[cat];
  if (!meta) return false;
  const tokens = q.split(/\s+/).filter((w) => w.length >= 2);
  const searchTargets = [
    ...meta.searchAliases,
    ...Object.values(meta.labels).map((v) => v.toLowerCase()),
  ];
  return (
    searchTargets.some((alias) => alias.includes(q) || q.includes(alias)) ||
    (tokens.length > 0 &&
      tokens.every(
        (tok) =>
          name.includes(tok) ||
          tech.includes(tok) ||
          searchTargets.some((alias) => alias.includes(tok))
      ))
  );
}
