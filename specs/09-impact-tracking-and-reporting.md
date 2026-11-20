# Spec 09: Impact Tracking and Reporting

**SRS Reference:** Section 3.8 (FR-48 to FR-52), Section 6.1 (Reference data: meal conversion rates), Section 6.2 & 6.3 (Retention)  
**Status:** Completed  
**Dependencies:** [06-pickup-and-handover.md](./06-pickup-and-handover.md), [10-administration.md](./10-administration.md)

---

## 1. Overview & Scope

Track every completed food handover to measure social and environmental impact. Automatically convert shared quantities and units into estimated **meals served** and **kilograms saved** using an administrator-configurable conversion table. Provide Donors and Recipients with personal impact dashboards and histories, allow Donors to download PDF donation receipts/summaries for any chosen date range, and display live aggregate statistics on the public home page.

---

## 2. Requirements Traceability

| ID | Requirement | Priority | Release |
| --- | --- | --- | --- |
| FR-48 | The system shall record each completed handover with quantity, category, date, donor and recipient. | Must | v1.0 |
| FR-49 | The system shall give each user a dashboard of their own history and totals (meals or kilograms shared, handovers completed). | Should | v1.1 |
| FR-50 | The system shall estimate meals served from quantity and unit using a configurable conversion table. | Should | v1.0 |
| FR-51 | The system shall let Donors download a donation receipt or summary (PDF) for a chosen period. | Could | v2.0 |
| FR-52 | The system shall show public aggregate statistics on the home page. | Should | v1.0 |
| Sec 6.2 | Deleting a user shall anonymise personal fields but keep handover records needed for statistics. | Must | v1.0 |

---

## 3. Database Schema & RLS Policies

### 3.1 Tables

#### `public.measurement_units` (Configurable Conversion Table — `FR-50`, `FR-57`)
```sql
CREATE TABLE public.measurement_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE, -- e.g. 'kg', 'portions', 'trays', 'boxes', 'liters', 'loaves'
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  meals_per_unit NUMERIC(10, 4) NOT NULL CHECK (meals_per_unit > 0), -- e.g. 1 kg = 2.5 meals; 1 portion = 1.0 meal
  kg_per_unit NUMERIC(10, 4) NOT NULL CHECK (kg_per_unit >= 0),      -- e.g. 1 kg = 1.0 kg; 1 portion = 0.4 kg
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `public.handover_ledger` (`FR-48`, `Sec 6.2`)
Immutable ledger row written inside the `confirm-handover` transaction (`Spec 06`). Uses `ON DELETE SET NULL` for user references so historical statistics remain intact even if a user account is later deleted (`Sec 6.2`).
```sql
CREATE TABLE public.handover_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL UNIQUE REFERENCES public.claims(id) ON DELETE RESTRICT,
  listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE RESTRICT,
  donor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  donor_org_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  recipient_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  recipient_org_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  category_id UUID NOT NULL REFERENCES public.food_categories(id),
  area_id UUID NOT NULL REFERENCES public.areas(id),
  quantity NUMERIC(10, 2) NOT NULL,
  unit_id UUID NOT NULL REFERENCES public.measurement_units(id),
  estimated_meals NUMERIC(12, 2) NOT NULL,
  estimated_kg NUMERIC(12, 2) NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_handover_ledger_donor ON public.handover_ledger(donor_id, completed_at DESC);
CREATE INDEX idx_handover_ledger_recipient ON public.handover_ledger(recipient_id, completed_at DESC);
CREATE INDEX idx_handover_ledger_completed_at ON public.handover_ledger(completed_at DESC);
```

### 3.2 Row Level Security (RLS)
- **`public.measurement_units`**:
  - `SELECT`: Public / Everyone.
  - `INSERT` / `UPDATE`: `admin` role only (`FR-57`).
- **`public.handover_ledger`**:
  - `SELECT`: Restricted to `donor_id = auth.uid()`, `recipient_id = auth.uid()`, and `admin` role.
  - Public aggregate statistics (`FR-52`) are exposed via a security-definer Postgres view/RPC `public.get_public_impact_stats()` that returns only totals (`total_meals_shared`, `total_kg_saved`, `total_handovers_completed`, `verified_organizations_count`) without exposing individual PII.

---

## 4. API Endpoints & Contracts (`apps/api`)

| Method | Endpoint | Auth / Role | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/impact/public` | Public (Cached 5m) | Return aggregate platform impact metrics (`totalMealsShared`, `totalKgSaved`, `totalHandovers`, `activeRecipientOrgs`) for the home page (`FR-52`). |
| `GET` | `/api/v1/impact/me` | Donor / Recipient | Return authenticated user's personal impact totals (`totalMeals`, `totalKg`, `totalHandovers`, monthly breakdown chart data, and paginated handover history) (`FR-48`, `FR-49`). |
| `GET` | `/api/v1/impact/me/receipt.pdf` | Donor | Generate and stream a downloadable PDF donation summary/receipt for `?from=YYYY-MM-DD&to=YYYY-MM-DD` listing each verified handover, Recipient NGO name & registration number, quantity, and estimated meals (`FR-51`). |

---

## 5. Frontend Pages & Components (`apps/web`)

- **Public Home Page Impact Counter (`/`):**
  - Live impact cards displaying Total Meals Shared, Kilograms of Food Saved, Completed Handovers, and Verified Partner NGOs (`FR-52`).
- **User Impact Dashboard (`/donor/impact` and `/recipient/impact`) (`FR-49`):**
  - Summary KPI cards: Total Meals Shared/Received, Total Food Weight (kg), Completed Handovers.
  - Monthly bar chart of meals shared/received over time.
  - Filterable table of completed handovers (Date, Food Title, Category, Counterparty Organization, Quantity, Estimated Meals).
  - **Download Donation Summary (PDF)** date-range picker and button for Donors (`FR-51`).

---

## 6. Implementation Todo Checklist

### Database
- [x] Write migration `0008_impact_ledger.sql` creating `handover_ledger` and `get_public_impact_stats()` RPC.
  - _`handover_ledger` (with its RLS) already exists from Spec 06's `0006_pickup_and_handover.sql`, and `ImpactService.recordCompletedHandover` writes it on every confirmed handover. This migration only needs the RPC._
  - _Shipped as `0009_impact_tracking.sql` (`0008` is the Spec 08 reports migration). `get_public_impact_stats()` is security definer and granted to `anon`; "verified organizations" counts approved recipient organizations. A trigger keeps recorded ledger values immutable; only a party reference may become `NULL` (`ON DELETE SET NULL`, Sec 6.2)._
- [x] Seed `measurement_units` with default conversion rates (`kg`, `portions`, `trays`, `boxes`, `packets`, `liters`). _Adds `packets` (Food Packets, 0.5 meals / 0.2 kg) and renames `boxes` to "Meal Boxes"; existing rates are never overwritten (`loaves` stays)._

### Backend (`apps/api`)
- [x] Create `ImpactModule` and `ImpactService`.
- [x] Hook `ImpactService.recordHandover(claim)` into `ClaimsService.confirmHandover` (`Spec 06`) so every confirmed handover atomically computes:
  - `estimated_meals = ROUND(claim.quantity * unit.meals_per_unit, 2)`
  - `estimated_kg = ROUND(claim.quantity * unit.kg_per_unit, 2)`
  - Inserts row into `handover_ledger` (`FR-48`, `FR-50`).
  - _The rates are read inside the transaction and the estimates computed with `calculateImpactMetrics` on scaled integers, matching Postgres `ROUND(numeric, 2)` exactly._
- [x] Implement `GET /api/v1/impact/public` with 5-minute in-memory/Redis caching (`FR-52`). _In-memory, plus `Cache-Control: public, max-age=300`._
- [x] Implement `GET /api/v1/impact/me` with date range filters and pagination (`FR-49`). _`?from&to` are inclusive Dhaka-time dates (all time by default) and apply to the totals, chart and history. The monthly chart covers the range, or the last 12 months, capped at 36. Donors see the Recipient organization and its registration number; Recipients see the Donor's business or name._
- [x] Implement `GET /api/v1/impact/me/receipt.pdf` using `pdfkit` or `@react-pdf/renderer` to generate a clean, branded Shareplat Donation Summary PDF (`FR-51`). _`pdfkit`; Donors only; up to 366 days per summary; throttled to 10 per minute. The built-in PDF fonts are Latin-only, so non-Latin text (e.g. a Bangla organization name) prints as `?`. Embedding a Bangla font is a follow-up._

### Frontend (`apps/web`)
- [x] Build `<PublicImpactBanner />` on the landing page (`FR-52`).
- [x] Build `/donor/impact` and `/recipient/impact` dashboard pages with KPI cards, monthly chart, and handover ledger table (`FR-49`). _One role-aware `/impact` page, matching the app's existing role-neutral routes (`/listings`, `/claims`) and the existing nav item. The chart has keyboard-reachable months with tooltips and a table view. The donor and recipient dashboards now link their impact cards to it with real totals._
- [x] Build PDF receipt date-range selector and download button for Donors (`FR-51`).

---

## 7. Testing & Acceptance Criteria

### Unit & Integration Tests
- [x] **Meal Conversion Calculation (`FR-48`, `FR-50`):** Confirming a handover of `10 kg` where `kg.meals_per_unit = 2.5` and `kg.kg_per_unit = 1.0` creates a `handover_ledger` row with `estimated_meals = 25.00` and `estimated_kg = 10.00`.
- [x] **Configurable Conversion Rates (`FR-50`, `NFR-19`):** When an Admin updates `meals_per_unit` for `trays` from `10` to `12`, subsequent handovers use `12` without code changes, while historical ledger rows retain their recorded values.
- [x] **User Dashboard & Public Totals (`FR-49`, `FR-52`):** `GET /api/v1/impact/me` returns accurate sums for the user's completed handovers, and `GET /api/v1/impact/public` reflects the updated platform-wide totals.
- [x] **PDF Receipt Generation (`FR-51`):** `GET /api/v1/impact/me/receipt.pdf?from=2026-01-01&to=2026-12-31` returns `200 OK` with `Content-Type: application/pdf` and non-empty PDF buffer.

### E2E Tests (Playwright)
- [x] Complete a handover -> navigate to `/donor/impact` -> verify total handovers incremented by 1 and estimated meals match the conversion table -> click "Download PDF Summary" and verify file download succeeds.
  - _`e2e/uc-09-impact-tracking.spec.ts` (on `/impact`), plus a check that the home page shows the live totals._
