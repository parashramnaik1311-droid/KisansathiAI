-- Migration 010: Expand Marketplace Catalog for Seeds (Biyane), Fertilizers (Khate),
-- Spray Pumps & Tools (Favarani Pump), Crop Medicines, and Ropvatika / Plant Nurseries.
-- Idempotent and safe for production Postgres / Supabase SQL Editor.

-- 1. Distinguish Krushi Seva Kendra (`agro_shop`) vs Ropvatika/Nursery (`nursery`)
ALTER TABLE public.agro_shops
  ADD COLUMN IF NOT EXISTS shop_type TEXT NOT NULL DEFAULT 'agro_shop';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'agro_shops_shop_type_check'
  ) THEN
    ALTER TABLE public.agro_shops
      ADD CONSTRAINT agro_shops_shop_type_check
      CHECK (shop_type IN ('agro_shop', 'nursery'));
  END IF;
END $$;

-- 2. Categorize products (seed, fertilizer, pump, tool, nursery, organic, medicine)
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'medicine';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'products_category_check'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_category_check
      CHECK (category IN ('medicine', 'organic', 'fertilizer', 'seed', 'pump', 'tool', 'nursery'));
  END IF;
END $$;

-- Update existing seed organic rows
UPDATE public.products
SET category = 'organic'
WHERE type = 'organic' AND category = 'medicine';

-- 3. Seed Starter Catalog for Seeds, Fertilizers, Spray Pumps & Tools, and Nursery Saplings
INSERT INTO public.products (name, technical_name, type, category, pack_size, banned) VALUES
  -- Seeds (Biyane)
  ('Soybean Certified Seeds (JS-335 / KDS-726)', 'Glycine max Certified Seed', 'organic', 'seed', '30 kg Bag', FALSE),
  ('Onion Red Seeds (कांदा बियाणे N-53 / Bhima)', 'Allium cepa Hybrid Onion Seed', 'organic', 'seed', '500 g', FALSE),
  ('Hybrid F1 Tomato Seeds (टोमॅटो संकरित बियाणे)', 'Solanum lycopersicum F1 Hybrid Seed', 'organic', 'seed', '10 g', FALSE),
  ('Bt Cotton Hybrid Seeds (कापूस बियाणे)', 'Gossypium hirsutum BG-II Seed', 'organic', 'seed', '475 g Packet', FALSE),
  ('Hybrid Maize Seeds (मका संकरित बियाणे)', 'Zea mays F1 Hybrid Seed', 'organic', 'seed', '5 kg', FALSE),
  ('Marigold Orange F1 Seeds (झेंडू बियाणे)', 'Tagetes erecta F1 Hybrid Seed', 'organic', 'seed', '10 g', FALSE),

  -- Fertilizers (Khate)
  ('Neem Coated Urea 46% N (युरिया खत)', 'Nitrogen 46% Urea Granular', 'chemical', 'fertilizer', '45 kg Bag', FALSE),
  ('DAP 18:46:0 Fertilizer (डीएपी खत)', 'Di-Ammonium Phosphate 18-46-0', 'chemical', 'fertilizer', '50 kg Bag', FALSE),
  ('NPK 19:19:19 Water Soluble (विद्राव्य खत)', 'NPK 19-19-19 + TE Water Soluble', 'chemical', 'fertilizer', '1 kg', FALSE),
  ('Potash MOP 0:0:60 (पोटॅश खत)', 'Muriate of Potash 60% K2O', 'chemical', 'fertilizer', '50 kg Bag', FALSE),
  ('Nano Urea Liquid Fertilizer (नॅनो युरिया)', 'Nano Nitrogen Liquid 4% N', 'chemical', 'fertilizer', '500 ml', FALSE),
  ('Organic Vermicompost (सेंद्रिय गांडूळ खत)', 'Enriched Vermicompost Organic Manure', 'organic', 'fertilizer', '25 kg Bag', FALSE),
  ('Chelated Micronutrient Mix (सूक्ष्म अन्नद्रव्ये)', 'EDTA Zn-Fe-Mn-Cu-B Micronutrient Mix', 'chemical', 'fertilizer', '1 kg', FALSE),

  -- Spray Pumps & Farm Tools (Favarani Pump)
  ('Battery Knapsack Spray Pump 16L (बॅटरी फवारणी पंप)', '12V 12Ah Double-Motor Battery Sprayer 16L', 'chemical', 'pump', '16 L Unit', FALSE),
  ('Manual Knapsack Hand Spray Pump 16L (हात फवारणी पंप)', 'HDPE Tank Manual Piston Sprayer 16L', 'chemical', 'pump', '16 L Unit', FALSE),
  ('4-Stroke Petrol Power Spray Pump 20L (पॉवर स्प्रेअर)', '25cc/35cc Engine Power Sprayer 20L', 'chemical', 'pump', '20 L Unit', FALSE),
  ('Brass Hollow Cone Spray Nozzle & Lance Kit', 'High-Pressure Brass Nozzle + Gun Kit', 'chemical', 'pump', '1 Set', FALSE),
  ('Drip Irrigation Screen Filter & Fittings Kit', '2-Inch 120 Mesh Drip Screen Filter Kit', 'chemical', 'pump', '1 Set', FALSE),

  -- Nursery / Ropvatika Saplings (रोपवाटिका रोपे)
  ('Tomato F1 Cocopeat Seedlings (टोमॅटो रोपे ट्रे)', 'Solanum lycopersicum Nursery Tray (104 Plants)', 'organic', 'nursery', '1 Tray (104 Plants)', FALSE),
  ('Chilli Hybrid Nursery Seedlings (मिरची रोपे ट्रे)', 'Capsicum annuum Nursery Tray (104 Plants)', 'organic', 'nursery', '1 Tray (104 Plants)', FALSE),
  ('Onion Transplanting Seedlings (कांदा रोपे पेंडी)', 'Allium cepa Healthy Nursery Saplings', 'organic', 'nursery', '1 Bundle', FALSE),
  ('Marigold / झेंडू Nursery Seedlings', 'Tagetes erecta Cocopeat Tray (104 Plants)', 'organic', 'nursery', '1 Tray (104 Plants)', FALSE),
  ('Red Lady Papaya Saplings (पपई रोपे)', 'Carica papaya Red Lady-786 Bag Plants', 'organic', 'nursery', '10 Plants', FALSE),
  ('Bhagwa Pomegranate Tissue/Air-Layer Plants (डाळिंब कलम)', 'Punica granatum Bhagwa Healthy Sapling', 'organic', 'nursery', '1 Plant', FALSE),
  ('Kesar / Alphonso Mango Grafted Sapling (आंबा कलम)', 'Mangifera indica Grafted Nursery Plant', 'organic', 'nursery', '1 Plant', FALSE)
ON CONFLICT (technical_name) DO UPDATE
SET category = EXCLUDED.category;
