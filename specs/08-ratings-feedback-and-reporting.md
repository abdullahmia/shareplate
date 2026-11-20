# Spec 08: Ratings, Feedback and Issue Reporting

**SRS Reference:** Section 3.7 (FR-43 to FR-47), Section 6.1 (Rating, Report), Section 6.2 (Data Rules), UC-06  
**Status:** Completed  
**Dependencies:** [02-user-management-and-auth.md](./02-user-management-and-auth.md), [06-pickup-and-handover.md](./06-pickup-and-handover.md)

---

## 1. Overview & Scope

Build trust and safety across Shareplat by:
1. Allowing both the Donor and Recipient of a **closed** handover to rate each other (1 to 5 stars) and leave a short comment (`FR-43`), displaying average ratings and completed handover counts on public profiles (`FR-47`).
2. Allowing Recipients to report food-quality or food-safety problems with photo evidence (`FR-44`), and any user to report a no-show, misconduct, or inappropriate listing (`FR-45`).
3. Providing Administrators with a moderation workflow to review reports, warn, suspend, or ban offending users, remove listings, and record the outcome in the audit log (`FR-46`).

---

## 2. Requirements Traceability

| ID | Requirement | Priority | Release |
| --- | --- | --- | --- |
| FR-43 | The system shall let parties of a completed handover rate each other from 1 to 5 and leave a short comment. | Should | v1.1 |
| FR-44 | The system shall let a Recipient report a food-quality or safety problem with photos. | Must | v1.0 |
| FR-45 | The system shall let any user report a no-show, misconduct or inappropriate listing. | Must | v1.0 |
| FR-46 | The system shall let administrators review reports, warn, suspend or ban users and record the outcome. | Must | v1.0 |
| FR-47 | The system shall show an average rating and completed-handover count on public profiles. | Should | v1.1 |
| Sec 6.2 | Ratings are allowed only for closed handovers, one per party per handover. | Must | v1.1 |

---

## 3. Database Schema & RLS Policies

### 3.1 Tables

#### `public.ratings` (`FR-43`, `Sec 6.2`)
```sql
CREATE TABLE public.ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
  rater_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  rated_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  score INT NOT NULL CHECK (score BETWEEN 1 AND 5),
  comment TEXT CHECK (char_length(comment) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT one_rating_per_party_per_claim UNIQUE (claim_id, rater_id),
  CONSTRAINT cannot_rate_self CHECK (rater_id <> rated_user_id)
);

CREATE INDEX idx_ratings_rated_user ON public.ratings(rated_user_id);
```

#### `public.reports` (`FR-44`, `FR-45`, `FR-46`)
```sql
CREATE TABLE public.reports (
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
  evidence_photos TEXT[] NOT NULL DEFAULT '{}' CHECK (array_length(evidence_photos, 1) IS NULL OR array_length(evidence_photos, 1) <= 5),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'resolved', 'dismissed')),
  resolution_action TEXT CHECK (resolution_action IN ('none', 'warning', 'listing_removed', 'user_suspended', 'user_banned')),
  outcome_notes TEXT,
  reviewed_by UUID REFERENCES public.users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_reports_status_created ON public.reports(status, created_at DESC);
```

### 3.2 Row Level Security (RLS)
- **`public.ratings`**:
  - `SELECT`: Authenticated users can read ratings and aggregate scores (`FR-47`).
  - `INSERT`: Only via NestJS API after verifying `claim.status === 'closed'`.
- **`public.reports`**:
  - `SELECT`: Restricted to `reporter_id = auth.uid()` and `admin` role.
  - `INSERT`: Authenticated users via NestJS API.
  - `UPDATE`: `admin` role only.

---

## 4. API Endpoints & Contracts (`apps/api`)

| Method | Endpoint | Auth / Role | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/claims/:id/ratings` | Matched Donor or Recipient | Submit 1–5 star rating and optional comment for the counterparty of a `closed` claim (`FR-43`, `Sec 6.2`). |
| `GET` | `/api/v1/users/:id/public-profile` | Authenticated | Return user/organization public profile, `<VerifiedBadge />`, `averageRating`, `ratingCount`, `completedHandoversCount`, and recent ratings (`FR-47`). |
| `POST` | `/api/v1/reports/evidence` | Authenticated | Upload 1–5 evidence photos (`<= 5 MB` each) to private `report-evidence` bucket (`FR-44`, `NFR-10`). |
| `POST` | `/api/v1/reports` | Authenticated | Submit an issue report (`food_safety_or_quality`, `no_show`, `misconduct`, `inappropriate_listing`) (`FR-44`, `FR-45`). |
| `GET` | `/api/v1/reports/my` | Authenticated | List reports submitted by the current user and their resolution status. |
| `GET` | `/api/v1/admin/reports` | Admin | List all reports filterable by `status` and `category` (`FR-46`). |
| `GET` | `/api/v1/admin/reports/:id` | Admin | One report with signed evidence URLs (10 min), reporter and target context (`FR-46`). |
| `POST` | `/api/v1/admin/reports/:id/review` | Admin | Mark an open report `under_review` by this admin (`FR-46`). |
| `POST` | `/api/v1/admin/reports/:id/resolve` | Admin | Resolve or dismiss a report, optionally executing an atomic moderation action (`warning`, `listing_removed`, `user_suspended`, `user_banned`), recording `outcome_notes` and an `audit_logs` entry (`FR-46`, `FR-56`). |

---

## 5. Frontend Pages & Components (`apps/web`)

- `<RatingModal claimId={id} />`:
  - Triggered after a handover is marked `Closed` (`FR-43`).
  - Interactive 1–5 star selector, optional comment textarea (`<= 500` chars), and Submit button.
- `<PublicProfileCard userId={id} />` (`/users/[id]`):
  - Displays User / Organization name, `<VerifiedBadge />`, star rating average (`e.g. 4.8 ★ (24)`), total completed handovers badge (`FR-47`), and "Report User" action.
- `<ReportIssueModal />` (`FR-44`, `FR-45`):
  - Accessible from any Listing page, Claim detail page, or User profile.
  - When category is `Food Quality or Safety Problem` (`FR-44`), prompts Recipient to upload photo evidence (`1–5 photos`).
- `/admin/reports` — Admin Moderation Queue, with each report reviewed on `/admin/reports/[id]` (a page rather than a drawer, like verification reviews) (`FR-46`):
  - Priority badge for `food_safety_or_quality` reports.
  - Displays reporter details, target user/listing/claim context, signed URLs for evidence photos, and resolution form (`Dismiss`, `Issue Official Warning`, `Remove Listing`, `Suspend User`, `Ban User`) with mandatory outcome notes (`UI-6`).

---

## 6. Implementation Todo Checklist

### Database
- [x] Write migration `0008_reports_and_moderation.sql` creating `reports`, plus the `get_public_profile_stats(user_id)` function for `average_rating`, `rating_count` and `completed_handovers` (security definer, totals only).
  - _`ratings` (with its RLS) and `POST /api/v1/claims/:id/ratings` already exist from Spec 06 (`0006_pickup_and_handover.sql`, `RatingsService.createRating`). This spec still adds `reports`, the profile aggregates (FR-47) and the report evidence bucket._
- [x] Configure RLS policies for `ratings`, `reports`, and the `report-evidence` Storage bucket.

### Backend (`apps/api`)
- [x] Implement `POST /api/v1/claims/:id/ratings` verifying:
  - `claim.status === 'closed'` (`Sec 6.2`).
  - `req.user.id` is either `claim.recipient_id` or `listing.donor_id`.
  - No existing rating exists for `(claim_id, req.user.id)` (`Sec 6.2`).
- [x] Implement `GET /api/v1/users/:id/public-profile` returning aggregated rating average and completed handover count (`FR-47`).
- [x] Implement `POST /api/v1/reports` and evidence upload endpoint (`FR-44`, `FR-45`). _Food safety reports need ≥1 photo and come from a recipient who received the food; categories must fit the target; at most 10 reports per reporter per hour._
- [x] Implement `POST /api/v1/admin/reports/:id/resolve` in a transaction (`FR-46`):
  - Update `reports` status, `resolution_action`, `outcome_notes`, `reviewed_by`, `reviewed_at`.
  - If action is `user_suspended` or `user_banned`, update `users.status`, revoke active sessions, and cancel open listings/claims. _Sessions are revoked with a Supabase Auth ban; the API also refuses the account on every request with `403 ACCOUNT_RESTRICTED`, which signs the web app out. Accepted quantities of a restricted recipient go back to the listings._
  - If action is `listing_removed`, set `listings.status = 'cancelled'`.
  - Write to `audit_logs` (`FR-56`) and notify the reporter and affected user (`FR-37`).

### Frontend (`apps/web`)
- [x] Build `<RatingModal />` and integrate it into the post-handover flow (`FR-43`). _Delivered in Spec 06 as the inline `<RatingPrompt />` both parties see on the closed claim._
- [x] Build `<PublicProfileCard />` displaying rating stars and completed handover count on listing cards and claim requests (`FR-47`).
- [x] Build `<ReportIssueModal />` with photo upload support for food-safety reports (`FR-44`, `FR-45`).
- [x] Build `/admin/reports` queue and resolution drawer with confirmation dialog (`FR-46`, `UI-6`).

---

## 7. Testing & Acceptance Criteria

### Unit & Integration Tests
- [x] **Rating Rules (`FR-43`, `Sec 6.2`):**
  - Submitting a rating when `claim.status = 'accepted'` (not yet `closed`) returns `400 Bad Request`.
  - Submitting a valid 1–5 rating on a `closed` claim succeeds and updates the target user's average rating (`FR-47`).
  - Submitting a second rating by the same user on the same claim returns `409 Conflict`.
- [x] **Food Safety & General Reporting (`FR-44`, `FR-45`):**
  - Recipient can submit a `food_safety_or_quality` report with uploaded photo URLs.
  - Any authenticated user can submit a `no_show`, `misconduct`, or `inappropriate_listing` report.
- [x] **Admin Moderation (`FR-46`):**
  - Admin resolving a report with `resolution_action = 'user_suspended'` updates the target user's status to `'suspended'`, blocks the suspended user from API actions (`403 Forbidden`), and logs the action in `audit_logs`.

### E2E Tests (Playwright)
- [x] **UC-06 Full Flow:** Recipient reports a food safety issue with a photo on a claim -> Admin opens `/admin/reports` -> views photo evidence -> issues a suspension to the offending Donor with outcome notes -> Donor is immediately blocked from posting new listings.
