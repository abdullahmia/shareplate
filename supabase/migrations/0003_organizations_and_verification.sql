-- =============================================================================
-- Migration 0003: Organizations, Verification Documents, Members, Audit Logs,
-- In-App Notifications, Storage Policies & RLS
-- SRS Section 3.2 (FR-09 to FR-13), Section 6.1, Section 6.3, NFR-10, NFR-12, NFR-20
-- =============================================================================

-- 1. Organizations Table (FR-09, FR-13)
CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  org_role public.user_role NOT NULL CHECK (org_role IN ('recipient', 'donor')),
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 150),
  org_type TEXT NOT NULL CHECK (org_type IN (
    'ngo', 'charity', 'orphanage', 'shelter', 'community_kitchen',
    'restaurant', 'hotel', 'caterer', 'grocery', 'company'
  )),
  registration_number TEXT NOT NULL,
  contact_person_name TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  address_line TEXT NOT NULL,
  area_id UUID REFERENCES public.areas(id) ON DELETE SET NULL,
  location GEOGRAPHY(POINT, 4326),
  estimated_beneficiaries INT CHECK (estimated_beneficiaries IS NULL OR estimated_beneficiaries > 0),
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  verified_badge BOOLEAN NOT NULL DEFAULT FALSE,
  admin_review_reason TEXT,
  reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT org_type_matches_role CHECK (
    (org_role = 'recipient' AND org_type IN ('ngo', 'charity', 'orphanage', 'shelter', 'community_kitchen'))
    OR (org_role = 'donor' AND org_type IN ('restaurant', 'hotel', 'caterer', 'grocery', 'company'))
  ),
  CONSTRAINT verified_badge_requires_approval CHECK (
    verified_badge = FALSE OR verification_status = 'approved'
  )
);

CREATE INDEX IF NOT EXISTS idx_organizations_owner ON public.organizations(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_organizations_verification_queue
  ON public.organizations(verification_status, org_role, updated_at);

-- 2. Organization Documents Table (FR-09, NFR-10, Sec 6.3)
CREATE TABLE IF NOT EXISTS public.organization_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL CHECK (document_type IN (
    'registration_certificate', 'tax_id', 'trade_license', 'authorization_letter', 'other'
  )),
  file_path TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  file_size_bytes INT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  -- Set to reviewed_at + 1 year on approval/rejection; cleared again if the org resubmits
  expires_retention_at TIMESTAMPTZ,
  -- Set once the retention job has deleted the file from the verification-docs bucket
  purged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_organization_documents_org
  ON public.organization_documents(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_organization_documents_retention
  ON public.organization_documents(expires_retention_at)
  WHERE purged_at IS NULL AND expires_retention_at IS NOT NULL;

-- 3. Organization Members Table (Sec 6.1: an organization belongs to one or more users)
CREATE TABLE IF NOT EXISTS public.organization_members (
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  member_role TEXT NOT NULL DEFAULT 'owner' CHECK (member_role IN ('owner', 'staff')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, user_id)
);

-- A user acts on behalf of a single organization, so `/organizations/me` is unambiguous
CREATE UNIQUE INDEX IF NOT EXISTS uq_organization_members_user
  ON public.organization_members(user_id);

-- 4. Public Organizations View (FR-12: exposes non-sensitive fields of approved orgs only)
CREATE OR REPLACE VIEW public.public_organizations AS
SELECT
  o.id,
  o.name,
  o.org_role,
  o.org_type,
  o.verified_badge,
  o.verification_status,
  o.area_id
FROM public.organizations o
WHERE o.verification_status = 'approved';

-- 5. Audit Logs Table (FR-56, NFR-20) — schema owned by Spec 10, created here because
-- verification decisions are the first audited admin action.
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN (
    'user', 'organization', 'listing', 'claim', 'report', 'reference_data'
  )),
  target_id UUID NOT NULL,
  reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}',
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_action ON public.audit_logs(actor_id, action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_target ON public.audit_logs(target_type, target_id);

CREATE OR REPLACE FUNCTION public.prevent_audit_log_modification()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'audit_logs rows are immutable (NFR-20)';
  END IF;

  IF OLD.created_at > NOW() - INTERVAL '1 year' THEN
    RAISE EXCEPTION 'audit_logs rows must be retained for at least 1 year (NFR-20)';
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS prevent_audit_log_modification ON public.audit_logs;
CREATE TRIGGER prevent_audit_log_modification
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_modification();

-- 6. In-App Notifications Table (FR-37) — schema owned by Spec 07, created here because
-- verification decisions are the first event that notifies a user.
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'verification_decision',
    'claim_received',
    'claim_accepted',
    'claim_declined',
    'claim_cancelled',
    'listing_expired',
    'pickup_reminder_1h',
    'handover_completed',
    'new_message',
    'search_alert_match',
    'moderation_warning'
  )),
  title_en TEXT NOT NULL,
  title_bn TEXT NOT NULL,
  body_en TEXT NOT NULL,
  body_bn TEXT NOT NULL,
  reference_type TEXT CHECK (reference_type IN ('listing', 'claim', 'organization', 'report')),
  reference_id UUID,
  channels_dispatched TEXT[] NOT NULL DEFAULT '{in_app}',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications(user_id, is_read, sent_at DESC);

-- 7. Helper Function to Check Organization Membership in RLS Policies
CREATE OR REPLACE FUNCTION public.is_org_member(p_organization_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members
    WHERE organization_id = p_organization_id
      AND user_id = auth.uid()
  );
$$;

-- 8. Enable Row Level Security (RLS) on All Tables (NFR-12)
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Writes to organizations, documents and members go through the NestJS API only, which
-- enforces ownership, editable statuses and file validation; no client write policies exist.

-- RLS Policies for public.organizations
CREATE POLICY "Members and admins can read full organization rows"
  ON public.organizations
  FOR SELECT
  USING (public.is_org_member(id) OR public.is_admin());

-- RLS Policies for public.organization_documents
CREATE POLICY "Members and admins can read organization documents"
  ON public.organization_documents
  FOR SELECT
  USING (public.is_org_member(organization_id) OR public.is_admin());

-- RLS Policies for public.organization_members
CREATE POLICY "Users can read their own memberships or admin can read all"
  ON public.organization_members
  FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

-- RLS Policies for public.audit_logs (inserted by the NestJS API only)
CREATE POLICY "Admins can read audit logs"
  ON public.audit_logs
  FOR SELECT
  USING (public.is_admin());

-- RLS Policies for public.notifications
CREATE POLICY "Users can read their own notifications"
  ON public.notifications
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can mark their own notifications as read"
  ON public.notifications
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 9. Storage Policies for the private verification-docs bucket (NFR-12)
-- Objects are stored as `<organization_id>/<uuid>.<ext>`. Uploads and deletes happen through
-- the NestJS API (service role); clients can only read their own organization's files.
CREATE POLICY "Org members and admins can read verification docs"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'verification-docs'
    AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1
        FROM public.organization_members m
        WHERE m.organization_id::text = (storage.foldername(name))[1]
          AND m.user_id = auth.uid()
      )
    )
  );

-- 10. Harden Account Provisioning & Privileged User Columns (fixes 0002)
-- Anyone can sign up directly against Supabase Auth with arbitrary user metadata, so the
-- provisioning trigger must not take `role` or `status` from it: self-registered accounts are
-- always pending donors or recipients. Administrators are promoted by updating public.users.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.user_role;
BEGIN
  v_role := CASE
    WHEN NEW.raw_user_meta_data->>'role' = 'recipient' THEN 'recipient'::public.user_role
    ELSE 'donor'::public.user_role
  END;

  INSERT INTO public.users (
    id,
    name,
    email,
    phone,
    role,
    donor_type,
    status,
    language,
    terms_accepted_at,
    privacy_accepted_at
  )
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(COALESCE(NEW.email, 'User'), '@', 1)),
    NEW.email,
    NEW.phone,
    v_role,
    NEW.raw_user_meta_data->>'donorType',
    'pending_verification',
    COALESCE(NEW.raw_user_meta_data->>'language', 'en'),
    NOW(),
    NOW()
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_private_details (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.notification_preferences (user_id, event_type, in_app, email, sms)
  VALUES
    (NEW.id, 'claim_received', TRUE, TRUE, FALSE),
    (NEW.id, 'claim_accepted', TRUE, TRUE, TRUE),
    (NEW.id, 'pickup_reminder_1h', TRUE, TRUE, TRUE),
    (NEW.id, 'handover_completed', TRUE, TRUE, FALSE)
  ON CONFLICT (user_id, event_type) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Clients may edit only their own name, language and avatar (Spec 02 §3.2). Role, status,
-- email/phone (login identifiers) and lockout counters change through the NestJS API only.
REVOKE UPDATE ON public.users FROM anon, authenticated;
GRANT UPDATE (name, language, avatar_url) ON public.users TO authenticated;
