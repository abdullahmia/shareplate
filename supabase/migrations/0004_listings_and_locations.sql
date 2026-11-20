-- =============================================================================
-- Migration 0004: Food Listings, Private Pickup Locations, Recurring Schedules,
-- Claims (early) & RLS
-- SRS Section 3.3 (FR-14 to FR-21), Section 6.1, Section 6.2, Section 8.3, NFR-12, NFR-22
-- =============================================================================

-- 1. Listings Table (FR-14 to FR-19)
-- Holds publicly searchable data. `approx_location` is a grid-snapped point (~500 m cell,
-- see computeApproxLocation in @shareplate/common) so PostGIS distance search works without
-- leaking the exact building or apartment (FR-17, Sec 8.3).
CREATE TABLE IF NOT EXISTS public.listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  description TEXT CHECK (char_length(description) <= 1000),
  category_id UUID NOT NULL REFERENCES public.food_categories(id),
  quantity NUMERIC(10, 2) NOT NULL CHECK (quantity > 0),
  remaining_quantity NUMERIC(10, 2) NOT NULL CHECK (
    remaining_quantity >= 0 AND remaining_quantity <= quantity
  ),
  unit_id UUID NOT NULL REFERENCES public.measurement_units(id),
  dietary_tags TEXT[] NOT NULL DEFAULT '{}',
  allergen_tags UUID[] NOT NULL DEFAULT '{}',
  storage_notes TEXT NOT NULL,
  prepared_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  pickup_window_start TIMESTAMPTZ NOT NULL,
  pickup_window_end TIMESTAMPTZ NOT NULL,
  auto_accept_first_claim BOOLEAN NOT NULL DEFAULT FALSE,
  area_id UUID NOT NULL REFERENCES public.areas(id),
  approx_location GEOGRAPHY(POINT, 4326) NOT NULL,
  photos TEXT[] NOT NULL DEFAULT '{}' CHECK (
    array_length(photos, 1) IS NULL OR array_length(photos, 1) <= 5
  ),
  safety_confirmed BOOLEAN NOT NULL CHECK (safety_confirmed = TRUE),
  status public.listing_status NOT NULL DEFAULT 'listed',
  template_source_id UUID REFERENCES public.listings(id) ON DELETE SET NULL,
  recurring_schedule_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_expiry_time CHECK (expires_at > prepared_at),
  CONSTRAINT valid_pickup_window CHECK (
    pickup_window_end > pickup_window_start AND pickup_window_end <= expires_at
  ),
  CONSTRAINT valid_dietary_tags CHECK (
    dietary_tags <@ ARRAY['halal', 'vegetarian', 'vegan', 'dairy-free']::TEXT[]
  )
);

CREATE INDEX IF NOT EXISTS idx_listings_status_expires ON public.listings(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_listings_approx_location ON public.listings USING GIST(approx_location);
CREATE INDEX IF NOT EXISTS idx_listings_donor_id ON public.listings(donor_id, created_at DESC);

-- 2. Private Pickup Locations (FR-17, FR-35, Sec 8.3)
-- Exact address, pin, instructions and phone live apart from the searchable listing.
CREATE TABLE IF NOT EXISTS public.listing_private_locations (
  listing_id UUID PRIMARY KEY REFERENCES public.listings(id) ON DELETE CASCADE,
  exact_address TEXT NOT NULL,
  exact_location GEOGRAPHY(POINT, 4326) NOT NULL,
  pickup_instructions TEXT,
  contact_phone TEXT NOT NULL
);

-- 3. Recurring Listing Schedules (FR-21, v2.0)
CREATE TABLE IF NOT EXISTS public.recurring_listing_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  template_listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  cron_days INT[] NOT NULL CHECK (
    array_length(cron_days, 1) BETWEEN 1 AND 7 AND cron_days <@ ARRAY[1, 2, 3, 4, 5, 6, 7]
  ), -- ISO weekdays, e.g. {1,2,3,4,5} for Mon-Fri
  publish_time TIME NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Dhaka',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  -- Local date of the last generated listing, so each schedule publishes at most once a day
  last_generated_on DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recurring_schedules_active
  ON public.recurring_listing_schedules(is_active, donor_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'listings_recurring_schedule_id_fkey'
  ) THEN
    ALTER TABLE public.listings
      ADD CONSTRAINT listings_recurring_schedule_id_fkey
      FOREIGN KEY (recurring_schedule_id)
      REFERENCES public.recurring_listing_schedules(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 4. Claims Table — schema owned by Spec 05, created here because listing privacy (FR-17),
-- edit/cancel rules (FR-18) and auto-expiry (FR-19) all depend on claim status. Handover
-- code columns are added by Spec 05/06 together with their secrets table.
CREATE TABLE IF NOT EXISTS public.claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE RESTRICT,
  recipient_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  quantity NUMERIC(10, 2) NOT NULL CHECK (quantity > 0),
  status public.claim_status NOT NULL DEFAULT 'claimed',
  collector_name TEXT,
  collector_phone TEXT,
  estimated_arrival_at TIMESTAMPTZ,
  note_to_donor TEXT CHECK (char_length(note_to_donor) <= 500),
  decline_or_cancel_reason TEXT,
  accepted_at TIMESTAMPTZ,
  collected_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_claims_listing_status ON public.claims(listing_id, status);
CREATE INDEX IF NOT EXISTS idx_claims_recipient_status ON public.claims(recipient_id, status);

-- 5. RLS Helper Functions
-- SECURITY DEFINER so listing policies can consult claims (and later claim policies can
-- consult listings) without the policies recursing into each other.
CREATE OR REPLACE FUNCTION public.is_listing_donor(p_listing_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.listings WHERE id = p_listing_id AND donor_id = auth.uid()
  );
$$;

-- True when the current user holds a claim on the listing, optionally in one of `p_statuses`
CREATE OR REPLACE FUNCTION public.has_listing_claim(
  p_listing_id UUID,
  p_statuses public.claim_status[] DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.claims
    WHERE listing_id = p_listing_id
      AND recipient_id = auth.uid()
      AND (p_statuses IS NULL OR status = ANY(p_statuses))
  );
$$;

-- 6. Enable Row Level Security (RLS) on All Tables (NFR-12)
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_private_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_listing_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claims ENABLE ROW LEVEL SECURITY;

-- Writes to listings, locations, schedules and claims go through the NestJS API only, which
-- enforces ownership, editable statuses and food-safety rules; no client write policies exist.

-- RLS Policies for public.listings
CREATE POLICY "Authenticated users read listed food; owners, claimants and admins read all"
  ON public.listings
  FOR SELECT
  TO authenticated
  USING (
    status = 'listed'
    OR donor_id = auth.uid()
    OR public.is_admin()
    OR public.has_listing_claim(id)
  );

-- RLS Policies for public.listing_private_locations (FR-17, FR-35, Sec 8.3)
CREATE POLICY "Only the donor, accepted claimants and admins read exact pickup locations"
  ON public.listing_private_locations
  FOR SELECT
  TO authenticated
  USING (
    public.is_listing_donor(listing_id)
    OR public.has_listing_claim(
      listing_id,
      ARRAY['accepted', 'collected', 'closed']::public.claim_status[]
    )
    OR public.is_admin()
  );

-- RLS Policies for public.recurring_listing_schedules
CREATE POLICY "Donors read their own recurring schedules or admin can read all"
  ON public.recurring_listing_schedules
  FOR SELECT
  TO authenticated
  USING (donor_id = auth.uid() OR public.is_admin());

-- RLS Policies for public.claims (refined by Spec 05)
CREATE POLICY "Claimants, the listing donor and admins read claims"
  ON public.claims
  FOR SELECT
  TO authenticated
  USING (
    recipient_id = auth.uid()
    OR public.is_listing_donor(listing_id)
    OR public.is_admin()
  );

-- 7. Storage: the `listing-photos` bucket (0001) is public-read so listing cards can show
-- photos. Objects are stored as `<donor_id>/<uuid>.<ext>` and uploaded only through the
-- NestJS API, which validates them and strips EXIF/GPS metadata; no client write policies.
