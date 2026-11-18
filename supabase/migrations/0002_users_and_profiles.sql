-- =============================================================================
-- Migration 0002: Users, Private Details, Public Profiles View & RLS Policies
-- SRS Section 3.1 (FR-01 to FR-08), Section 6.1, NFR-12, NFR-13, NFR-14
-- =============================================================================

-- 1. Users Table (1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
  email TEXT UNIQUE,
  phone TEXT UNIQUE,
  role public.user_role NOT NULL DEFAULT 'donor',
  donor_type TEXT CHECK (
    donor_type IS NULL OR donor_type IN (
      'individual',
      'restaurant',
      'hotel',
      'caterer',
      'grocery',
      'event',
      'company'
    )
  ),
  status public.user_status NOT NULL DEFAULT 'pending_verification',
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'bn')),
  avatar_url TEXT,
  terms_accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  privacy_accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  failed_login_attempts INT NOT NULL DEFAULT 0 CHECK (failed_login_attempts >= 0),
  locked_until TIMESTAMPTZ,
  deletion_requested_at TIMESTAMPTZ,
  anonymized_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT email_or_phone_required CHECK (
    anonymized_at IS NOT NULL OR email IS NOT NULL OR phone IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS idx_users_role_status ON public.users(role, status);
CREATE INDEX IF NOT EXISTS idx_users_deletion_requested ON public.users(deletion_requested_at)
  WHERE deletion_requested_at IS NOT NULL AND anonymized_at IS NULL;

-- 2. User Private Details Table (NFR-12: Isolates sensitive address & phone data)
CREATE TABLE IF NOT EXISTS public.user_private_details (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  address_line TEXT,
  area_id UUID REFERENCES public.areas(id) ON DELETE SET NULL,
  location GEOGRAPHY(POINT, 4326),
  secondary_phone TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. User Notification Preferences Table (FR-05, FR-42)
CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  in_app BOOLEAN NOT NULL DEFAULT TRUE,
  email BOOLEAN NOT NULL DEFAULT TRUE,
  sms BOOLEAN NOT NULL DEFAULT FALSE,
  web_push BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, event_type)
);

-- 4. Public Profiles View (Exposes non-sensitive fields only)
CREATE OR REPLACE VIEW public.public_profiles AS
SELECT
  u.id,
  u.name,
  u.role,
  u.donor_type,
  u.avatar_url,
  u.created_at
FROM public.users u
WHERE u.status = 'active';

-- 5. Helper Function to Check Admin Role in RLS Policies
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users
    WHERE id = auth.uid()
      AND role = 'admin'
      AND status = 'active'
  );
$$;

-- 6. Trigger to Sync auth.users Creation with public.users & Default Preferences
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.user_role;
  v_status public.user_status;
BEGIN
  v_role := COALESCE((NEW.raw_user_meta_data->>'role')::public.user_role, 'donor');
  v_status := COALESCE((NEW.raw_user_meta_data->>'status')::public.user_status, 'pending_verification');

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
    v_status,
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

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- 7. Enable Row Level Security (RLS) on All Tables (NFR-12)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_private_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

-- RLS Policies for public.users
CREATE POLICY "Users can read their own profile or admin can read all"
  ON public.users
  FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

CREATE POLICY "Users can update their own non-privileged profile fields"
  ON public.users
  FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT role FROM public.users WHERE id = auth.uid())
    AND status = (SELECT status FROM public.users WHERE id = auth.uid())
  );

-- RLS Policies for public.user_private_details
CREATE POLICY "Users and admins can read private details"
  ON public.user_private_details
  FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Users can update their own private details"
  ON public.user_private_details
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- RLS Policies for public.notification_preferences
CREATE POLICY "Users can read their own notification preferences"
  ON public.notification_preferences
  FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Users can update their own notification preferences"
  ON public.notification_preferences
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
