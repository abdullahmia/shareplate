-- =============================================================================
-- Migration 0005: Claim Handover Codes, Handover Secrets, Saved Search Alerts,
-- Discovery Indexes, Realtime & RLS
-- SRS Section 3.4 (FR-22 to FR-28), Section 6.2, Section 8.3, NFR-02
-- `public.claims` itself was created early by 0004 (listing privacy depends on it).
-- =============================================================================

-- 1. Handover code columns on claims (FR-34, Sec 6.2)
-- Only a salted scrypt hash is stored here; the plaintext lives in claim_handover_secrets.
ALTER TABLE public.claims ADD COLUMN IF NOT EXISTS handover_code_hash TEXT;
ALTER TABLE public.claims ADD COLUMN IF NOT EXISTS handover_code_used_at TIMESTAMPTZ;

-- A Recipient holds at most one open claim per listing; change the quantity by cancelling
-- and claiming again.
CREATE UNIQUE INDEX IF NOT EXISTS uq_claims_open_per_recipient
  ON public.claims(listing_id, recipient_id)
  WHERE status IN ('claimed', 'accepted');

-- Donors can read claims on their listings, and a 6-digit code's hash can be brute-forced
-- offline in milliseconds. Clients therefore cannot read the hash column at all.
REVOKE SELECT ON public.claims FROM anon, authenticated;
GRANT SELECT (
  id, listing_id, recipient_id, organization_id, quantity, status, collector_name,
  collector_phone, estimated_arrival_at, note_to_donor, decline_or_cancel_reason, accepted_at,
  collected_at, closed_at, cancelled_at, created_at, updated_at, handover_code_used_at
) ON public.claims TO authenticated;

-- 2. Handover Secrets (FR-34) — schema per Spec 06 §4.1. The Donor must never read the
-- plaintext code, otherwise they could confirm a handover without the collector present.
CREATE TABLE IF NOT EXISTS public.claim_handover_secrets (
  claim_id UUID PRIMARY KEY REFERENCES public.claims(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  code_plain CHAR(6) NOT NULL CHECK (code_plain ~ '^[0-9]{6}$'),
  failed_attempts INT NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Saved Search Alerts (FR-28, v1.1)
CREATE TABLE IF NOT EXISTS public.saved_search_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 80),
  category_ids UUID[] NOT NULL DEFAULT '{}',
  dietary_tags TEXT[] NOT NULL DEFAULT '{}' CHECK (
    dietary_tags <@ ARRAY['halal', 'vegetarian', 'vegan', 'dairy-free']::TEXT[]
  ),
  min_quantity NUMERIC(10, 2) CHECK (min_quantity IS NULL OR min_quantity > 0),
  max_distance_km NUMERIC(5, 2) NOT NULL DEFAULT 10 CHECK (max_distance_km > 0 AND max_distance_km <= 100),
  center_location GEOGRAPHY(POINT, 4326),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_saved_search_alerts_recipient
  ON public.saved_search_alerts(recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_saved_search_alerts_active_center
  ON public.saved_search_alerts USING GIST(center_location) WHERE is_active;

-- 4. Discovery indexes (NFR-02): searches only ever touch listed food
CREATE INDEX IF NOT EXISTS idx_listings_discoverable_location
  ON public.listings USING GIST(approx_location) WHERE status = 'listed';
CREATE INDEX IF NOT EXISTS idx_listings_discoverable_expiry
  ON public.listings(expires_at) WHERE status = 'listed';

-- 5. Enable Row Level Security (RLS) on All Tables (NFR-12)
ALTER TABLE public.claim_handover_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_search_alerts ENABLE ROW LEVEL SECURITY;

-- RLS Policies for public.claim_handover_secrets (writes via the NestJS API only)
CREATE POLICY "Only the claiming recipient reads the handover code"
  ON public.claim_handover_secrets
  FOR SELECT
  TO authenticated
  USING (recipient_id = auth.uid());

-- RLS Policies for public.saved_search_alerts (Spec 05 §3.2: strictly the owner)
CREATE POLICY "Recipients read their own search alerts"
  ON public.saved_search_alerts
  FOR SELECT
  TO authenticated
  USING (recipient_id = auth.uid());

CREATE POLICY "Recipients create their own search alerts"
  ON public.saved_search_alerts
  FOR INSERT
  TO authenticated
  WITH CHECK (recipient_id = auth.uid());

CREATE POLICY "Recipients update their own search alerts"
  ON public.saved_search_alerts
  FOR UPDATE
  TO authenticated
  USING (recipient_id = auth.uid())
  WITH CHECK (recipient_id = auth.uid());

CREATE POLICY "Recipients delete their own search alerts"
  ON public.saved_search_alerts
  FOR DELETE
  TO authenticated
  USING (recipient_id = auth.uid());

-- 6. Realtime (UC-04): Donors see new claims and both sides see remaining quantity change
-- live. Supabase Realtime applies each subscriber's RLS SELECT policies to these events.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['claims', 'listings'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
