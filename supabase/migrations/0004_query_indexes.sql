-- =============================================================================
-- Migration 0004: Query-Driven Indexes
-- Matches indexes to the queries the NestJS API runs through Drizzle and covers every
-- foreign key, as recommended by the Supabase Performance Advisor (unindexed_foreign_keys).
-- =============================================================================

-- 1. Admin verification queue (FR-10)
-- The queue filters by one status (default: pending) and pages through it oldest first, and
-- the admin dashboard counts pending organizations. Leading with the status and ordering by
-- updated_at serves both without a sort; the optional org_role filter is applied on top.
DROP INDEX IF EXISTS public.idx_organizations_verification_queue;
CREATE INDEX IF NOT EXISTS idx_organizations_verification_queue
  ON public.organizations(verification_status, updated_at);

-- 2. Foreign keys without a covering index
-- Deleting an area or a reviewing admin otherwise scans these tables to apply ON DELETE SET NULL.
CREATE INDEX IF NOT EXISTS idx_organizations_area ON public.organizations(area_id);
CREATE INDEX IF NOT EXISTS idx_organizations_reviewed_by ON public.organizations(reviewed_by);
CREATE INDEX IF NOT EXISTS idx_user_private_details_area ON public.user_private_details(area_id);
