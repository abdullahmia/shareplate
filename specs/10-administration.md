# Spec 10: Administration Console

**SRS Reference:** Section 3.9 (FR-53 to FR-57), Section 6.1 (Audit Log, Reference data), NFR-19, NFR-20, UC-07  
**Status:** Completed  
**Dependencies:** [02-user-management-and-auth.md](./02-user-management-and-auth.md), [03-organization-verification.md](./03-organization-verification.md), [04-food-listing.md](./04-food-listing.md), [08-ratings-feedback-and-reporting.md](./08-ratings-feedback-and-reporting.md), [09-impact-tracking-and-reporting.md](./09-impact-tracking-and-reporting.md)

---

## 1. Overview & Scope

Provide Shareplat Administrators with a comprehensive management console to:
1. Search, inspect, suspend, and reactivate users (`FR-53`).
2. View, edit, or remove any listing (`FR-54`).
3. Monitor platform health via an analytics dashboard showing listings, claims, completion rate, average time-to-claim (targeting `< 30 minutes` from Section 1.3), and active users, filterable by date range and geographic area (`FR-55`).
4. Maintain an immutable, searchable audit log of all administrator actions and verification decisions retained for at least 1 year (`FR-56`, `NFR-20`).
5. Manage configurable reference data (food categories, allergen tags, measurement units & meal conversion rates, and city areas) without code changes (`FR-57`, `NFR-19`).

---

## 2. Requirements Traceability

| ID | Requirement | Priority | Release |
| --- | --- | --- | --- |
| FR-53 | The system shall give administrators a console to search, view, suspend and reactivate users. | Must | v1.0 |
| FR-54 | The system shall let administrators view, edit or remove any listing. | Must | v1.0 |
| FR-55 | The system shall give administrators an analytics dashboard with listings, claims, completion rate, average time-to-claim and active users, filterable by date and area. | Should | v1.0 |
| FR-56 | The system shall keep an audit log of administrator actions and verification decisions. | Must | v1.0 |
| FR-57 | The system shall let administrators manage configurable lists (food categories, allergen tags, units, areas). | Should | v1.0 |
| NFR-19 | Configuration (thresholds, units, categories) shall be changeable without code changes. | Should | v1.0 |
| NFR-20 | Security-relevant and administrative events shall be logged with user, time and action, and retained for at least 1 year. | Must | v1.0 |

---

## 3. Database Schema & RLS Policies

### 3.1 Tables

#### `public.audit_logs` (`FR-56`, `NFR-20`)
Append-only table recording every admin and security-sensitive action.
```sql
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  action TEXT NOT NULL, -- e.g. 'org.verify.approve', 'org.verify.reject', 'user.suspend', 'user.reactivate', 'listing.remove', 'report.resolve', 'refdata.update'
  target_type TEXT NOT NULL CHECK (target_type IN ('user', 'organization', 'listing', 'claim', 'report', 'reference_data')),
  target_id UUID NOT NULL,
  reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}', -- before/after snapshot
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX idx_audit_logs_actor_action ON public.audit_logs(actor_id, action);
CREATE INDEX idx_audit_logs_target ON public.audit_logs(target_type, target_id);
```

#### Reference Data Tables (`FR-57`, `NFR-19`)
```sql
CREATE TABLE public.food_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  icon TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.allergen_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL DEFAULT 'Dhaka',
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  center_location GEOGRAPHY(POINT, 4326) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Note: public.measurement_units is defined in Spec 09.
```

### 3.2 Row Level Security (RLS)
- **`public.audit_logs`**:
  - `SELECT`: `admin` role only.
  - `INSERT`: NestJS service role only.
  - `UPDATE` / `DELETE`: **Revoked for all roles** via Postgres trigger preventing mutation or deletion of audit rows younger than 1 year (`NFR-20`).
- **Reference Data Tables (`food_categories`, `allergen_tags`, `areas`, `measurement_units`)**:
  - `SELECT`: Public / Everyone.
  - `INSERT` / `UPDATE`: `admin` role only.

---

## 4. API Endpoints & Contracts (`apps/api`)

| Method | Endpoint | Auth / Role | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/admin/users` | Admin | Search & filter users by `q` (name/email/phone), `role`, `status`, `page`, `limit` (`FR-53`). |
| `GET` | `/api/v1/admin/users/:id` | Admin | Inspect full user profile, organization, listings/claims count, and reports history (`FR-53`). |
| `POST` | `/api/v1/admin/users/:id/suspend` | Admin | Suspend or ban a user with mandatory `reason`; revokes session, cancels active listings/claims, writes to `audit_logs` (`FR-53`, `FR-56`). |
| `POST` | `/api/v1/admin/users/:id/reactivate` | Admin | Reactivate a suspended user with mandatory `reason`; writes to `audit_logs` (`FR-53`, `FR-56`). |
| `GET` | `/api/v1/admin/listings` | Admin | Search & filter all listings across all statuses and areas (`FR-54`). |
| `PATCH` | `/api/v1/admin/listings/:id` | Admin | Edit any listing and log the change in `audit_logs` (`FR-54`, `FR-56`). |
| `DELETE` | `/api/v1/admin/listings/:id` | Admin | Remove/cancel any listing with mandatory `reason`, notify Donor & active claimants, and write to `audit_logs` (`FR-54`, `FR-56`). |
| `GET` | `/api/v1/admin/analytics` | Admin | Return analytics metrics (`totalListings`, `totalClaims`, `completedHandovers`, `expiredListings`, `completionRatePct`, `avgTimeToClaimMinutes`, `activeDonors`, `activeRecipients`, `totalMealsShared`, time-series chart data) filtered by `?from=&to=&areaId=` (`FR-55`). |
| `GET` | `/api/v1/admin/audit-logs` | Admin | Paginated, filterable view of `audit_logs` (`actorId`, `action`, `targetType`, `from`, `to`) (`FR-56`). |
| `GET` | `/api/v1/reference-data` | Public | Return active categories, allergen tags, measurement units, and areas (`FR-57`). |
| `POST` / `PATCH` | `/api/v1/admin/reference-data/:type` | Admin | Create or update items in `categories`, `allergens`, `units`, or `areas`; writes to `audit_logs` (`FR-57`, `NFR-19`). |

---

## 5. Frontend Pages & Components (`apps/web`)

- `/admin/dashboard` — Admin Home & Analytics Dashboard (`UI-2`, `FR-55`):
  - Date Range Picker (`Last 7d`, `Last 30d`, `Custom`) and Area Filter dropdown (`All Areas`, `Dhanmondi`, `Gulshan`, `Mirpur`, etc.).
  - KPI Cards: Total Listings, Claims Submitted, Completion Rate (`%`), **Avg. Time-to-Claim (`minutes`, highlighted against `< 30m` target)**, Active Users, Total Meals Shared.
  - Pending Action Queues quick-links: Pending Organization Verifications (`Spec 03`), Open Issue Reports (`Spec 08`).
- `/admin/users` — User Directory & Moderation Drawer (`FR-53`):
  - Search input, Role/Status filters, Suspend / Reactivate modal requiring a reason (`UI-6`).
- `/admin/listings` — Listing Moderation Table (`FR-54`):
  - View, Edit, or Remove any listing with confirmation dialog (`UI-6`).
- `/admin/reference-data` — Reference Lists Manager (`FR-57`):
  - Tabbed editor for **Food Categories**, **Allergen Tags**, **Measurement Units & Meal Conversion Rates**, and **Areas** (with bilingual `name_en` and `name_bn` fields).
- `/admin/audit-logs` — Immutable Audit Log Explorer (`FR-56`):
  - Filterable table displaying Timestamp, Admin Actor, Action Badge, Target Entity link, Reason, and JSON diff viewer.

---

## 6. Implementation Todo Checklist

### Database
- [x] Write migration `0009_admin_audit_and_refdata.sql` creating `audit_logs`, `food_categories`, `allergen_tags`, and `areas`.
  - *Implemented as `0010_admin_console.sql` (0009 was taken by Spec 09). The tables already existed (0001 reference data, 0003 `audit_logs`), so 0010 completes them: admin write policies, `measurement_units.created_at`, and trigram/analytics/audit indexes.*
- [x] Add database trigger `prevent_audit_log_modification()` blocking `UPDATE` and `DELETE` on `public.audit_logs` (`NFR-20`).
  - *Created in 0003; 0010 also blocks `TRUNCATE` and revokes insert/update/delete/truncate from `anon` and `authenticated`. Deletes are allowed only for rows older than 1 year (retention).*
- [x] Configure RLS policies for `audit_logs` and reference data tables.

### Backend (`apps/api`)
- [x] Create `AuditLogService` and inject it across all Admin endpoints (`verifications`, `users`, `listings`, `reports`, `reference-data`) (`FR-56`).
  - *One writer, `recordAuditLog(client, entry)` (`modules/audit/audit-log.ts`), runs inside each action's transaction; `AuditLogService` (global `AuditModule`) wraps it and serves the explorer. Existing services call the function directly (like `insertNotifications`) to avoid constructor churn. Each entry stores the target's name in `metadata.label`, so the trail stays readable after a user or listing is deleted.*
- [x] Implement Admin User management endpoints (`GET /api/v1/admin/users`, `suspend`, `reactivate`) (`FR-53`).
  - *Also `GET /admin/users/:id`. Suspend takes `status: 'suspended' | 'banned'` (default suspended). Suspension logic is shared with report resolutions (`modules/moderation/user-moderation.ts`): open listings, schedules and claims are cancelled with notices, accepted quantities return to listings, and the Supabase Auth ban revokes sessions. Reactivation lifts the ban. Admins cannot be sanctioned.*
- [x] Implement Admin Listing moderation endpoints (`GET`, `PATCH`, `DELETE /api/v1/admin/listings/:id`) (`FR-54`).
  - *`PATCH` and `DELETE` go through `ListingsService`, so donor and admin rules match. Admin edits are audited with a before/after diff of changed fields only; removal requires a reason, notifies the Donor and claimants ("removed by Shareplate moderation") and is audited as `listing.remove`.*
- [x] Implement Admin Analytics SQL aggregation query (`GET /api/v1/admin/analytics`) computing:
  - `completion_rate = COUNT(closed handovers) / NULLIF(COUNT(listings), 0)`
  - `avg_time_to_claim_minutes = AVG(EXTRACT(EPOCH FROM (first_claim.created_at - listing.created_at)) / 60)` (`FR-55`, `Sec 1.3`).
  - *Completion rate is the share of listings posted in the period that had at least one completed handover (the formula above can exceed 100% when one listing has several handovers). Listing metrics follow the listings posted in the period; claims, handovers and meals count what happened in it. Dates are Dhaka calendar days (default last 30); the series is daily up to 62 days, weekly beyond; max 366 days. The response also carries `claimedWithinTargetPct` and the verification/report queue counts.*
- [x] Implement Reference Data public (`GET /api/v1/reference-data`) and admin CRUD endpoints (`FR-57`, `NFR-19`).
  - *`GET /admin/reference-data` (all items incl. inactive, with usage counts), `POST /admin/reference-data/:type`, `PATCH /admin/reference-data/:type/:id`. No delete: items are deactivated because listings and the ledger reference them. Duplicate slug/code → 409 field error; areas are validated inside Bangladesh.*

### Frontend (`apps/web`)
- [x] Build Admin Console layout shell with sidebar navigation (`Dashboard`, `Verifications`, `Reports`, `Users`, `Listings`, `Reference Data`, `Audit Logs`) (`UI-2`).
  - *The admin nav already existed; `/admin/dashboard` redirects to the role-aware `/dashboard`, where admins get the analytics view. Fixed the shell's content column (`min-w-0`) so wide tables scroll instead of widening the page on phones.*
- [x] Build `/admin/dashboard` Analytics view with date and area filters (`FR-55`).
  - *KPIs, time-to-claim against the 30-minute target (icon + words), queue quick-links and an activity chart (one metric at a time, table view). The chart is a shared `ColumnChart` component, also used by the Spec 09 impact chart.*
- [x] Build `/admin/users` and `/admin/listings` management tables and action modals (`FR-53`, `FR-54`, `UI-6`).
- [x] Build `/admin/reference-data` bilingual CRUD editor (`FR-57`).
- [x] Build `/admin/audit-logs` viewer (`FR-56`).

---

## 7. Testing & Acceptance Criteria

### Unit & Integration Tests
- [x] **User Suspension & Reactivation (`FR-53`, `FR-56`):** Suspending a user sets `status = 'suspended'`, cancels their active listings/claims, prevents them from calling authenticated endpoints, and writes an `audit_logs` entry. Reactivating restores `status = 'active'`.
- [x] **Listing Moderation (`FR-54`, `FR-56`):** Admin removing a listing sets its status to `'cancelled'`, notifies the Donor, and records an `audit_logs` entry with the Admin's reason.
- [x] **Analytics Accuracy (`FR-55`):** `GET /api/v1/admin/analytics?from=...&to=...&areaId=...` accurately calculates completion rate and average time-to-claim in minutes for the specified area and date window.
- [x] **Audit Log Immutability (`FR-56`, `NFR-20`):** Attempting to `UPDATE` or `DELETE` a row in `public.audit_logs` throws a Postgres exception.
- [x] **Reference Data Management (`FR-57`, `NFR-19`):** Adding a new food category via `POST /api/v1/admin/reference-data/categories` makes it immediately selectable in the Donor listing wizard without redeploying code.

### E2E Tests (Playwright)
- [x] **UC-07 Full Flow:** Admin logs in -> filters Analytics Dashboard by area -> navigates to Reference Data and adds a new category -> suspends a flagged user -> verifies both actions appear in `/admin/audit-logs`.
  - *`apps/web/e2e/uc-07-administration.spec.ts`. Unit tests: `apps/api/test/admin.spec.ts`, `apps/web/src/lib/components/admin/admin-console.component.spec.tsx`.*
