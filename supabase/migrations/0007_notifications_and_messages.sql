-- =============================================================================
-- Migration 0007: Notification Delivery, Claim Messages, Realtime & RLS
-- SRS Section 3.6 (FR-37 to FR-42), Section 4.3, Section 6.3, NFR-03
-- `notifications` (0003) and `notification_preferences` (0002) already exist.
-- =============================================================================

-- 1. Notification delivery outbox (FR-38, FR-39)
-- Every notification is written in-app inside the transaction that caused it. Email and SMS
-- are sent afterwards by the API's delivery worker, which claims rows where this is NULL; a
-- rolled-back transaction therefore never sends an email.
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS delivery_attempted_at TIMESTAMPTZ;

-- Rows written before external delivery existed are never sent
UPDATE public.notifications SET delivery_attempted_at = sent_at WHERE delivery_attempted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_delivery_pending
  ON public.notifications(sent_at) WHERE delivery_attempted_at IS NULL;

-- One 1-hour pickup reminder per user per claim, however often the job runs (FR-40)
CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_pickup_reminder
  ON public.notifications(user_id, reference_id) WHERE event_type = 'pickup_reminder_1h';

-- Clients may only flip the read flag on their own notifications, never rewrite them
REVOKE UPDATE ON public.notifications FROM anon, authenticated;
GRANT UPDATE (is_read, read_at) ON public.notifications TO authenticated;
REVOKE INSERT, DELETE ON public.notifications FROM anon, authenticated;

-- 2. Claim Messages (FR-41) — schema per Spec 07 §3.1
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  text TEXT NOT NULL CHECK (char_length(trim(text)) BETWEEN 1 AND 2000),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_claim_sent ON public.messages(claim_id, sent_at ASC);

-- 3. Enable Row Level Security (RLS) on All Tables (NFR-12)
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- RLS Policies for public.messages: the claim's two parties and admins read; sending goes
-- through the NestJS API, which enforces the chat window (FR-41) and rate limits.
CREATE POLICY "Claim parties and admins read claim messages"
  ON public.messages
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.claims c
      WHERE c.id = claim_id
        AND (c.recipient_id = auth.uid() OR public.is_listing_donor(c.listing_id))
    )
    OR public.is_admin()
  );

REVOKE INSERT, UPDATE, DELETE ON public.messages FROM anon, authenticated;

-- 4. Realtime (NFR-03): live unread counts and live chat. Supabase Realtime applies each
-- subscriber's RLS SELECT policies to these events.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['notifications', 'messages'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
