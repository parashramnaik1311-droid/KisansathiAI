-- Migration 024: Add Vet Products, Milk Farming Supplements & Pashu Khadya ('vet') category.
-- Idempotent and safe for production Postgres / Supabase SQL Editor.

-- 1. Expand products_category_check constraint to include 'vet'
ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_category_check;

ALTER TABLE public.products
  ADD CONSTRAINT products_category_check
  CHECK (category IN ('medicine', 'organic', 'fertilizer', 'seed', 'pump', 'tool', 'nursery', 'vet'));

-- 2. Seed Starter Catalog for Veterinary Products, Milk Farming Supplements & Pashu Khadya
INSERT INTO public.products (name, technical_name, type, category, pack_size, banned) VALUES
  ('Balanced Dairy Cattle Feed Pellets (संतुलित पशुखाद्य गोळी पेंड)', '[VET] Balanced Bypass Protein Pashu Khadya 20%', 'organic', 'vet', '50 kg Bag', FALSE),
  ('Dairy Milk Yield Booster & Calcium Gel (दुग्धवर्धक कॅल्शियम)', '[VET] Chelated Calcium Phosphorus Vitamin D3 Milk Supplement', 'organic', 'vet', '5 L Can', FALSE),
  ('Dairy Cattle Mineral Mixture + Biotin (खनिज मिश्रण - मिनरल मिक्सचर)', '[VET] Area Specific Livestock Mineral Mixture Supplement', 'organic', 'vet', '1 kg Pack', FALSE),
  ('Herbal Livestock Liver Tonic (जनावरांचे लिव्हर टॉनिक)', '[VET] Veterinary Herbal Liver & Digestion Care Liquid', 'organic', 'vet', '1 L Bottle', FALSE),
  ('Udder Care Vitamin H + E Mastitis Guard (कास व सड संरक्षण)', '[VET] Dairy Cow Buffalo Udder Immunity & Fat Booster', 'organic', 'vet', '500 ml', FALSE),
  ('Veterinary Cattle Dewormer Suspension (जंतनाशक पशु औषध)', '[VET] Broad-Spectrum Livestock Albendazole Dewormer', 'organic', 'vet', '100 ml', FALSE)
ON CONFLICT (technical_name) DO UPDATE
SET category = EXCLUDED.category,
    name = EXCLUDED.name,
    type = EXCLUDED.type,
    pack_size = EXCLUDED.pack_size;
