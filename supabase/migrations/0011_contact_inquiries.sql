-- Spec 11: Content, Public Pages and Localization (FR-58)
--
-- Messages sent through the public Contact page. The API inserts them with its own database
-- connection (`POST /api/v1/public/contact`, rate-limited per IP); no client role may write
-- them through the Data API. Administrators may read them.
-- Numbered 0011 because 0010 is the Spec 10 admin console migration.

-- 1. Table (limits mirror CONTACT_INQUIRY_LIMITS in @shareplate/common)
CREATE TABLE IF NOT EXISTS public.contact_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 100),
  email TEXT NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254),
  phone TEXT CHECK (phone IS NULL OR char_length(phone) <= 20),
  subject TEXT NOT NULL CHECK (char_length(subject) BETWEEN 3 AND 200),
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 10 AND 2000),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'replied', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.contact_inquiries IS
  'Public Contact page messages (FR-58). Inserted by the API only; administrators read them.';

-- Support works through new inquiries, newest first
CREATE INDEX IF NOT EXISTS idx_contact_inquiries_status_created
  ON public.contact_inquiries (status, created_at DESC);

-- 2. Row Level Security: administrators read; nobody writes through the Data API
ALTER TABLE public.contact_inquiries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read contact inquiries" ON public.contact_inquiries;
CREATE POLICY "Admins can read contact inquiries"
  ON public.contact_inquiries
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Without INSERT/UPDATE/DELETE policies RLS already refuses writes; revoking the privileges
-- as well keeps a future permissive policy from opening the table by accident.
REVOKE ALL ON public.contact_inquiries FROM anon, authenticated;
GRANT SELECT ON public.contact_inquiries TO authenticated;
