-- =============================================================================
-- Migration 0008: Issue Reports, Moderation & Public Profile Stats
-- SRS Section 3.7 (FR-43 to FR-47), Section 6.1, Section 6.2, UC-06
-- `ratings` was created by 0006 (Spec 06 prompts for ratings after a handover).
-- =============================================================================

-- 1. Reports (FR-44, FR-45, FR-46) — schema per Spec 08 §3.1. Evidence photos are object
-- paths in the private `report-evidence` bucket (`<reporter_id>/<uuid>.<ext>`); admins see
-- them through short-lived signed URLs.
CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('user', 'listing', 'claim')),
  target_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  target_listing_id UUID REFERENCES public.listings(id) ON DELETE SET NULL,
  target_claim_id UUID REFERENCES public.claims(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN (
    'food_safety_or_quality',
    'no_show',
    'misconduct',
    'inappropriate_listing',
    'fake_organization',
    'other'
  )),
  description TEXT NOT NULL CHECK (char_length(description) BETWEEN 10 AND 2000),
  evidence_photos TEXT[] NOT NULL DEFAULT '{}' CHECK (
    array_length(evidence_photos, 1) IS NULL OR array_length(evidence_photos, 1) <= 5
  ),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'resolved', 'dismissed')),
  resolution_action TEXT CHECK (resolution_action IN (
    'none', 'warning', 'listing_removed', 'user_suspended', 'user_banned'
  )),
  outcome_notes TEXT CHECK (char_length(outcome_notes) <= 1000),
  reviewed_by UUID REFERENCES public.users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_status_created ON public.reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_reporter ON public.reports(reporter_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_target_user ON public.reports(target_user_id);

-- 2. Notification for the reporter when their report is reviewed (FR-46, FR-37)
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
    'moderation_warning',
    'report_resolved'
  ));

-- 3. Public profile stats (FR-47): average rating, rating count and completed handovers for
-- one user. SECURITY DEFINER because handover_ledger rows are private to their parties; only
-- the totals leave the function.
CREATE OR REPLACE FUNCTION public.get_public_profile_stats(p_user_id UUID)
RETURNS TABLE (average_rating NUMERIC, rating_count INT, completed_handovers INT)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    (SELECT ROUND(AVG(score)::numeric, 1) FROM public.ratings WHERE rated_user_id = p_user_id),
    (SELECT COUNT(*)::int FROM public.ratings WHERE rated_user_id = p_user_id),
    (SELECT COUNT(*)::int FROM public.handover_ledger
     WHERE donor_id = p_user_id OR recipient_id = p_user_id);
$$;

REVOKE ALL ON FUNCTION public.get_public_profile_stats(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_public_profile_stats(UUID) TO authenticated;

-- 4. Enable Row Level Security (RLS) on All Tables (NFR-12)
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

-- RLS Policies for public.reports (Spec 08 §3.2). Reports are filed and resolved through the
-- NestJS API, which validates targets, evidence and moderation actions.
CREATE POLICY "Reporters read their own reports and admins read all"
  ON public.reports
  FOR SELECT
  TO authenticated
  USING (reporter_id = auth.uid() OR public.is_admin());

REVOKE INSERT, UPDATE, DELETE ON public.reports FROM anon, authenticated;

-- 5. Storage policies for the private report-evidence bucket (0001). Uploads go through the
-- API, which validates and strips image metadata; the reporter and admins may read.
CREATE POLICY "Reporters and admins read report evidence"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'report-evidence'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );
