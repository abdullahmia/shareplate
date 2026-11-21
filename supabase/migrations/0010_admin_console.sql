-- Spec 10: Administration Console (FR-53 to FR-57, NFR-19, NFR-20)
--
-- `audit_logs` (with its immutability trigger) and the reference data tables already exist:
-- they were created by 0001 and 0003, where their first readers and writers arrived. This
-- migration completes them for the admin console:
--   1. Audit log immutability also covers TRUNCATE, and API roles lose mutation privileges.
--   2. Administrators may insert and update reference data through RLS (FR-57).
--   3. Indexes for user and listing search, audit log filters and the analytics queries.

-- 1. Audit Log Immutability (FR-56, NFR-20)
-- Rows can never be updated; a row may be deleted only once it is older than 1 year, and the
-- whole table can never be truncated.
CREATE OR REPLACE FUNCTION public.prevent_audit_log_modification()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'TRUNCATE' THEN
    RAISE EXCEPTION 'audit_logs cannot be truncated (NFR-20)';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'audit_logs rows are immutable (NFR-20)';
  END IF;

  IF OLD.created_at > NOW() - INTERVAL '1 year' THEN
    RAISE EXCEPTION 'audit_logs rows must be retained for at least 1 year (NFR-20)';
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS prevent_audit_log_truncate ON public.audit_logs;
CREATE TRIGGER prevent_audit_log_truncate
  BEFORE TRUNCATE ON public.audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_audit_log_modification();

-- Entries are written by the NestJS API (service role) only
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM anon, authenticated;

-- 2. Reference Data: Admin Writes (FR-57, NFR-19)
-- Reads stay public (0001). The API writes with the service role; these policies let an
-- administrator's own session do the same, and nobody else.
DO $$
DECLARE
  ref_table TEXT;
BEGIN
  FOREACH ref_table IN ARRAY ARRAY['food_categories', 'allergen_tags', 'measurement_units', 'areas']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Admins can insert %1$s" ON public.%1$I', ref_table);
    EXECUTE format(
      'CREATE POLICY "Admins can insert %1$s" ON public.%1$I FOR INSERT WITH CHECK (public.is_admin())',
      ref_table
    );
    EXECUTE format('DROP POLICY IF EXISTS "Admins can update %1$s" ON public.%1$I', ref_table);
    EXECUTE format(
      'CREATE POLICY "Admins can update %1$s" ON public.%1$I FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin())',
      ref_table
    );
  END LOOP;
END $$;

-- Reference rows are referenced by listings and the ledger, so they are deactivated, never deleted
REVOKE DELETE, TRUNCATE ON public.food_categories, public.allergen_tags, public.measurement_units, public.areas
  FROM anon, authenticated;

-- Units gain a creation time like the other lists, for the admin editor and audit trail
ALTER TABLE public.measurement_units
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 3. Indexes
-- User directory search by name, email or phone (FR-53)
CREATE INDEX IF NOT EXISTS idx_users_name_trgm ON public.users USING GIN (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_users_email_trgm ON public.users USING GIN (email gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_users_created_at ON public.users(created_at DESC);

-- Listing moderation search and analytics windows (FR-54, FR-55)
CREATE INDEX IF NOT EXISTS idx_listings_title_trgm ON public.listings USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_listings_created_at ON public.listings(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_listings_area_created ON public.listings(area_id, created_at DESC);

-- First claim per listing (time-to-claim) and claims per window (FR-55)
CREATE INDEX IF NOT EXISTS idx_claims_listing_created ON public.claims(listing_id, created_at);
CREATE INDEX IF NOT EXISTS idx_claims_created_at ON public.claims(created_at DESC);

-- Audit log filters (FR-56)
CREATE INDEX IF NOT EXISTS idx_audit_logs_action_created ON public.audit_logs(action, created_at DESC);
