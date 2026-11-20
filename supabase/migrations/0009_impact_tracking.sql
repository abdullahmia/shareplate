-- Spec 09: Impact Tracking and Reporting (FR-48 to FR-52, Sec 6.1, Sec 6.2)
-- `handover_ledger` and its RLS already exist (0006); the confirm-handover transaction writes
-- one row per completed handover. This migration adds the default conversion rates, keeps the
-- recorded ledger values immutable and exposes the public aggregate totals.

-- 1. Default conversion table (FR-50, Sec 6.1). `boxes` and `packets` are separate units, so
-- the old combined "Meal Boxes / Packets" label is narrowed. Rates stay editable (FR-57);
-- existing rows are never overwritten.
INSERT INTO public.measurement_units (code, name_en, name_bn, meals_per_unit, kg_per_unit)
VALUES
  ('portions', 'Portions / Plates', 'প্লেট / পরিবেশন', 1.0000, 0.4000),
  ('kg', 'Kilograms (kg)', 'কিলোগ্রাম (কেজি)', 2.5000, 1.0000),
  ('trays', 'Catering Trays', 'ক্যাটারিং ট্রে', 10.0000, 4.0000),
  ('boxes', 'Meal Boxes', 'খাবারের বক্স', 1.0000, 0.4500),
  ('packets', 'Food Packets', 'খাবারের প্যাকেট', 0.5000, 0.2000),
  ('liters', 'Liters (L)', 'লিটার', 2.0000, 1.0000)
ON CONFLICT (code) DO NOTHING;

UPDATE public.measurement_units
SET name_en = 'Meal Boxes', name_bn = 'খাবারের বক্স', updated_at = NOW()
WHERE code = 'boxes' AND name_en = 'Meal Boxes / Packets';

-- 2. Recorded impact never changes (FR-50): later rate edits apply only to new handovers. The
-- only permitted update is a party reference becoming NULL when an account or organization is
-- removed (ON DELETE SET NULL, Sec 6.2).
CREATE OR REPLACE FUNCTION public.prevent_handover_ledger_modification()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.claim_id IS DISTINCT FROM OLD.claim_id
    OR NEW.listing_id IS DISTINCT FROM OLD.listing_id
    OR NEW.category_id IS DISTINCT FROM OLD.category_id
    OR NEW.area_id IS DISTINCT FROM OLD.area_id
    OR NEW.quantity IS DISTINCT FROM OLD.quantity
    OR NEW.unit_id IS DISTINCT FROM OLD.unit_id
    OR NEW.estimated_meals IS DISTINCT FROM OLD.estimated_meals
    OR NEW.estimated_kg IS DISTINCT FROM OLD.estimated_kg
    OR NEW.completed_at IS DISTINCT FROM OLD.completed_at
    OR (NEW.donor_id IS DISTINCT FROM OLD.donor_id AND NEW.donor_id IS NOT NULL)
    OR (NEW.donor_org_id IS DISTINCT FROM OLD.donor_org_id AND NEW.donor_org_id IS NOT NULL)
    OR (NEW.recipient_id IS DISTINCT FROM OLD.recipient_id AND NEW.recipient_id IS NOT NULL)
    OR (NEW.recipient_org_id IS DISTINCT FROM OLD.recipient_org_id AND NEW.recipient_org_id IS NOT NULL)
  THEN
    RAISE EXCEPTION 'handover_ledger rows are immutable (FR-48, FR-50)';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_handover_ledger_modification ON public.handover_ledger;
CREATE TRIGGER prevent_handover_ledger_modification
  BEFORE UPDATE ON public.handover_ledger
  FOR EACH ROW EXECUTE FUNCTION public.prevent_handover_ledger_modification();

-- 3. Public aggregate statistics for the home page (FR-52). SECURITY DEFINER because ledger
-- rows are private to their parties; only platform-wide totals leave the function.
CREATE OR REPLACE FUNCTION public.get_public_impact_stats()
RETURNS TABLE (
  total_meals_shared NUMERIC,
  total_kg_saved NUMERIC,
  total_handovers_completed INT,
  verified_organizations_count INT
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    COALESCE((SELECT SUM(estimated_meals) FROM public.handover_ledger), 0),
    COALESCE((SELECT SUM(estimated_kg) FROM public.handover_ledger), 0),
    (SELECT COUNT(*)::int FROM public.handover_ledger),
    (SELECT COUNT(*)::int FROM public.organizations
     WHERE org_role = 'recipient' AND verification_status = 'approved');
$$;

REVOKE ALL ON FUNCTION public.get_public_impact_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_impact_stats() TO anon, authenticated;
