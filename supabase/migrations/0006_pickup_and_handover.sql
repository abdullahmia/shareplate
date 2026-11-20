-- =============================================================================
-- Migration 0006: Pickup & Handover — Handover Ledger, Ratings, Volunteer Task Stub
-- SRS Section 3.5 (FR-29 to FR-36), Section 6.2, Section 7.2 & 7.3, FR-43, FR-48
-- `claim_handover_secrets` and the handover code columns on claims were created by 0005.
-- =============================================================================

-- 1. Notification events for pickup coordination (FR-29, FR-37)
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_event_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_event_type_check
  CHECK (event_type IN (
    'verification_decision',
    'claim_received',
    'claim_accepted',
    'claim_declined',
    'claim_cancelled',
    'listing_expired',
    'pickup_reminder_1h',
    'pickup_updated',
    'handover_completed',
    'new_message',
    'search_alert_match',
    'moderation_warning'
  ));

-- 2. Handover Ledger (FR-48, FR-50, Sec 6.2) — schema per Spec 09 §3.1. An immutable row is
-- written inside the confirm-handover transaction; Spec 09 builds the dashboards on it.
-- User references are SET NULL so statistics survive account deletion.
CREATE TABLE IF NOT EXISTS public.handover_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL UNIQUE REFERENCES public.claims(id) ON DELETE RESTRICT,
  listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE RESTRICT,
  donor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  donor_org_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  recipient_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  recipient_org_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  category_id UUID NOT NULL REFERENCES public.food_categories(id),
  area_id UUID NOT NULL REFERENCES public.areas(id),
  quantity NUMERIC(10, 2) NOT NULL CHECK (quantity > 0),
  unit_id UUID NOT NULL REFERENCES public.measurement_units(id),
  estimated_meals NUMERIC(12, 2) NOT NULL CHECK (estimated_meals >= 0),
  estimated_kg NUMERIC(12, 2) NOT NULL CHECK (estimated_kg >= 0),
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_handover_ledger_donor
  ON public.handover_ledger(donor_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_handover_ledger_recipient
  ON public.handover_ledger(recipient_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_handover_ledger_completed_at
  ON public.handover_ledger(completed_at DESC);

-- 3. Ratings (FR-43, Sec 6.2) — schema per Spec 08 §3.1. Created here because a closed
-- handover prompts both parties to rate each other (Spec 06 §6).
CREATE TABLE IF NOT EXISTS public.ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
  rater_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  rated_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  score INT NOT NULL CHECK (score BETWEEN 1 AND 5),
  comment TEXT CHECK (char_length(comment) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT one_rating_per_party_per_claim UNIQUE (claim_id, rater_id),
  CONSTRAINT cannot_rate_self CHECK (rater_id <> rated_user_id)
);

CREATE INDEX IF NOT EXISTS idx_ratings_rated_user ON public.ratings(rated_user_id);

-- 4. Volunteer Delivery Tasks (FR-30, FR-31, FR-32, FR-36) — v1.1 stub so the schema is
-- forward-compatible; no API or UI uses it yet.
CREATE TABLE IF NOT EXISTS public.volunteer_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL UNIQUE REFERENCES public.claims(id) ON DELETE CASCADE,
  volunteer_id UUID REFERENCES public.users(id),
  status TEXT NOT NULL DEFAULT 'open' CHECK (
    status IN ('open', 'assigned', 'picked_up', 'delivered', 'cancelled')
  ),
  last_known_location GEOGRAPHY(POINT, 4326),
  location_updated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_volunteer_tasks_status ON public.volunteer_tasks(status);

-- 5. Missed-pickup job (Sec 7.2): only accepted claims are scanned every five minutes
CREATE INDEX IF NOT EXISTS idx_claims_accepted_listing
  ON public.claims(listing_id) WHERE status = 'accepted';

-- 6. Enable Row Level Security (RLS) on All Tables (NFR-12). Writes go through the NestJS
-- API only, which enforces the handover and rating rules; no client write policies exist.
ALTER TABLE public.handover_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteer_tasks ENABLE ROW LEVEL SECURITY;

-- RLS Policies for public.handover_ledger (Spec 09 §3.2)
CREATE POLICY "Handover parties and admins read ledger rows"
  ON public.handover_ledger
  FOR SELECT
  TO authenticated
  USING (donor_id = auth.uid() OR recipient_id = auth.uid() OR public.is_admin());

-- RLS Policies for public.ratings (Spec 08 §3.2: ratings feed public profiles, FR-47)
CREATE POLICY "Authenticated users read ratings"
  ON public.ratings
  FOR SELECT
  TO authenticated
  USING (true);

-- RLS Policies for public.volunteer_tasks (v1.1: the assigned volunteer and admins)
CREATE POLICY "Assigned volunteers and admins read volunteer tasks"
  ON public.volunteer_tasks
  FOR SELECT
  TO authenticated
  USING (volunteer_id = auth.uid() OR public.is_admin());
