-- =============================================================================
-- Seed Data: Food Categories, Allergen Tags, Measurement Units & Dhaka Areas
-- =============================================================================

-- 1. Food Categories
INSERT INTO public.food_categories (slug, name_en, name_bn, icon, sort_order)
VALUES
  ('cooked-meals', 'Cooked Meals', 'রান্না করা খাবার', 'utensils', 1),
  ('bakery-bread', 'Bakery & Bread', 'বেকারি ও রুটি', 'croissant', 2),
  ('fruits-vegetables', 'Fruits & Vegetables', 'ফল ও শাকসবজি', 'apple', 3),
  ('dairy-eggs', 'Dairy & Eggs', 'দুগ্ধজাত ও ডিম', 'milk', 4),
  ('packaged-dry', 'Packaged & Dry Food', 'প্যাকেটজাত ও শুকনো খাবার', 'package', 5),
  ('beverages', 'Beverages', 'পানীয়', 'cup-soda', 6)
ON CONFLICT (slug) DO NOTHING;

-- 2. Allergen Tags
INSERT INTO public.allergen_tags (slug, name_en, name_bn)
VALUES
  ('nuts', 'Contains Nuts', 'বাদাম রয়েছে'),
  ('dairy', 'Contains Dairy', 'দুগ্ধজাত উপাদান রয়েছে'),
  ('gluten', 'Contains Gluten', 'গ্লুটেন রয়েছে'),
  ('eggs', 'Contains Eggs', 'ডিম রয়েছে'),
  ('seafood', 'Contains Seafood', 'সামুদ্রিক খাবার রয়েছে'),
  ('soy', 'Contains Soy', 'সয়া রয়েছে')
ON CONFLICT (slug) DO NOTHING;

-- 3. Measurement Units & Meal Conversion Rates (FR-50)
INSERT INTO public.measurement_units (code, name_en, name_bn, meals_per_unit, kg_per_unit)
VALUES
  ('portions', 'Portions / Plates', 'প্লেট / পরিবেশন', 1.0000, 0.4000),
  ('kg', 'Kilograms (kg)', 'কিলোগ্রাম (কেজি)', 2.5000, 1.0000),
  ('trays', 'Catering Trays', 'ক্যাটারিং ট্রে', 10.0000, 4.0000),
  ('boxes', 'Meal Boxes', 'খাবারের বক্স', 1.0000, 0.4500),
  ('packets', 'Food Packets', 'খাবারের প্যাকেট', 0.5000, 0.2000),
  ('loaves', 'Loaves', 'পাউরুটি', 4.0000, 0.5000),
  ('liters', 'Liters (L)', 'লিটার', 2.0000, 1.0000)
ON CONFLICT (code) DO NOTHING;

-- 4. Pilot City Areas (Dhaka)
INSERT INTO public.areas (slug, city, name_en, name_bn, center_location)
VALUES
  ('dhanmondi', 'Dhaka', 'Dhanmondi', 'ধানমন্ডি', ST_SetSRID(ST_MakePoint(90.3742, 23.7461), 4326)::geography),
  ('gulshan', 'Dhaka', 'Gulshan', 'গুলশান', ST_SetSRID(ST_MakePoint(90.4152, 23.7925), 4326)::geography),
  ('banani', 'Dhaka', 'Banani', 'বনানী', ST_SetSRID(ST_MakePoint(90.4043, 23.7940), 4326)::geography),
  ('mirpur', 'Dhaka', 'Mirpur', 'মিরপুর', ST_SetSRID(ST_MakePoint(90.3654, 23.8223), 4326)::geography),
  ('uttara', 'Dhaka', 'Uttara', 'উত্তরা', ST_SetSRID(ST_MakePoint(90.3984, 23.8759), 4326)::geography),
  ('mohammadpur', 'Dhaka', 'Mohammadpur', 'মোহাম্মদপুর', ST_SetSRID(ST_MakePoint(90.3589, 23.7662), 4326)::geography),
  ('motijheel', 'Dhaka', 'Motijheel', 'মতিঝিল', ST_SetSRID(ST_MakePoint(90.4178, 23.7330), 4326)::geography)
ON CONFLICT (slug) DO NOTHING;
