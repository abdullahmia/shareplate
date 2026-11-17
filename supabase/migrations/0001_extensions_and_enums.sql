-- =============================================================================
-- Migration 0001: Extensions, Core Enums, Reference Tables, Storage & Baseline RLS
-- =============================================================================

-- 1. Required Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- 2. Core Domain Enums (Section 4.1)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    CREATE TYPE public.user_role AS ENUM ('donor', 'recipient', 'admin');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_status') THEN
    CREATE TYPE public.user_status AS ENUM (
      'pending_verification',
      'active',
      'suspended',
      'banned',
      'deactivated'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'verification_status') THEN
    CREATE TYPE public.verification_status AS ENUM (
      'pending',
      'approved',
      'rejected',
      'info_requested'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'listing_status') THEN
    CREATE TYPE public.listing_status AS ENUM (
      'listed',
      'paused',
      'fully_claimed',
      'expired',
      'cancelled',
      'closed'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'claim_status') THEN
    CREATE TYPE public.claim_status AS ENUM (
      'claimed',
      'accepted',
      'declined',
      'collected',
      'closed',
      'cancelled',
      'expired'
    );
  END IF;
END $$;

-- 3. Configurable Reference Data Tables (NFR-19, FR-50, FR-57)
CREATE TABLE IF NOT EXISTS public.food_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  icon TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.allergen_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.measurement_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  meals_per_unit NUMERIC(10, 4) NOT NULL CHECK (meals_per_unit > 0),
  kg_per_unit NUMERIC(10, 4) NOT NULL CHECK (kg_per_unit >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL DEFAULT 'Dhaka',
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  center_location GEOGRAPHY(POINT, 4326) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_areas_center_location ON public.areas USING GIST(center_location);

-- 4. Enable Row Level Security (RLS) on Every Reference Table (NFR-12)
ALTER TABLE public.food_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.allergen_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.measurement_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.areas ENABLE ROW LEVEL SECURITY;

-- Public read access for reference data; write access restricted to service_role (NestJS API)
CREATE POLICY "Public can read active food categories"
  ON public.food_categories FOR SELECT USING (true);

CREATE POLICY "Public can read active allergen tags"
  ON public.allergen_tags FOR SELECT USING (true);

CREATE POLICY "Public can read measurement units"
  ON public.measurement_units FOR SELECT USING (true);

CREATE POLICY "Public can read areas"
  ON public.areas FOR SELECT USING (true);

-- 5. Supabase Storage Buckets (Section 4.2, NFR-10, NFR-12)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('listing-photos', 'listing-photos', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('verification-docs', 'verification-docs', false, 10485760, ARRAY['application/pdf', 'image/jpeg', 'image/png']),
  ('report-evidence', 'report-evidence', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;
