# Spec 03: Organization Verification

**SRS Reference:** Section 3.2 (FR-09 to FR-13), Section 6.1 (Organization), Section 6.3 (Retention), UC-01  
**Status:** In Progress  
**Dependencies:** [01-foundation-and-architecture.md](./01-foundation-and-architecture.md), [02-user-management-and-auth.md](./02-user-management-and-auth.md)

---

## 1. Overview & Scope

Ensure food safety and trust by requiring all Recipient organizations (NGOs, charities, orphanages, shelters, community kitchens) to submit registration details and supporting documents before they can claim food. Administrators review submissions and approve, reject, or request more information with recorded reasons. Business Donors (restaurants, hotels, caterers, groceries) may also optionally verify their business to earn a "Verified" badge.

---

## 2. Requirements Traceability

| ID | Requirement | Priority | Release |
| --- | --- | --- | --- |
| FR-09 | The system shall require Recipient organizations to submit registration details and supporting documents. | Must | v1.0 |
| FR-10 | The system shall let administrators approve, reject or request more information, with a recorded reason. | Must | v1.0 |
| FR-11 | The system shall block unverified Recipients from claiming food. | Must | v1.0 |
| FR-12 | The system shall show a "Verified" badge on approved organizations. | Should | v1.0 |
| FR-13 | The system shall let business Donors (restaurants, hotels, groceries) optionally verify their business to earn a badge. | Should | v1.1 |
| NFR-10 | Document uploads limited to approved types (`application/pdf`, `image/jpeg`, `image/png`) and max 10 MB per document. | Must | v1.0 |
| NFR-12 | Verification documents stored in private bucket (`verification-docs`), visible only to the submitting organization and Administrators. | Must | v1.0 |
| Sec 6.3 | Verification documents retained for 1 year after approval or rejection, then automatically deleted. | Must | v1.0 |

---

## 3. Database Schema & RLS Policies

### 3.1 Tables

#### `public.organizations`
```sql
CREATE TABLE public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  org_role user_role NOT NULL CHECK (org_role IN ('recipient', 'donor')),
  name TEXT NOT NULL,
  org_type TEXT NOT NULL CHECK (org_type IN (
    'ngo', 'charity', 'orphanage', 'shelter', 'community_kitchen',
    'restaurant', 'hotel', 'caterer', 'grocery', 'company'
  )),
  registration_number TEXT NOT NULL,
  contact_person_name TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  address_line TEXT NOT NULL,
  area_id UUID REFERENCES public.areas(id),
  location GEOGRAPHY(POINT, 4326),
  estimated_beneficiaries INT,
  verification_status verification_status NOT NULL DEFAULT 'pending',
  verified_badge BOOLEAN NOT NULL DEFAULT FALSE,
  admin_review_reason TEXT,
  reviewed_by UUID REFERENCES public.users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `public.organization_documents`
```sql
CREATE TABLE public.organization_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL CHECK (document_type IN ('registration_certificate', 'tax_id', 'trade_license', 'authorization_letter', 'other')),
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes INT NOT NULL CHECK (file_size_bytes <= 10485760),
  expires_retention_at TIMESTAMPTZ, -- Set to reviewed_at + INTERVAL '1 year' upon approval/rejection
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `public.organization_members`
Allows an organization to belong to one or more users (`Sec 6.1`).
```sql
CREATE TABLE public.organization_members (
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  member_role TEXT NOT NULL DEFAULT 'owner' CHECK (member_role IN ('owner', 'staff')),
  PRIMARY KEY (organization_id, user_id)
);
```

### 3.2 Row Level Security (RLS)
- **`public.organizations`**:
  - `SELECT`: Public/authenticated users can see `id`, `name`, `org_type`, `verified_badge`, `verification_status` (for approved orgs); owning members and `admin` can see all columns including `registration_number` and `admin_review_reason`.
  - `INSERT` / `UPDATE`: Only owning user (when status is `pending` or `info_requested`) via NestJS API, or `admin` for verification status updates.
- **`public.organization_documents`**:
  - `SELECT` / `INSERT` / `DELETE`: Strictly restricted to owning organization members and `admin` role (`NFR-12`).

---

## 4. API Endpoints & Contracts (`apps/api`)

| Method | Endpoint | Auth / Role | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/organizations` | Donor / Recipient | Submit organization details (`FR-09`, `FR-13`). |
| `POST` | `/api/v1/organizations/:id/documents` | Owner (Donor/Recipient) | Upload supporting document (PDF/JPG/PNG <= 10 MB) to private `verification-docs` bucket (`FR-09`, `NFR-10`). |
| `GET` | `/api/v1/organizations/me` | Donor / Recipient | Get current user's organization profile, verification status, admin feedback, and document metadata. |
| `PATCH` | `/api/v1/organizations/:id` | Owner (Donor/Recipient) | Update organization details and resubmit when status is `info_requested` or `rejected` (`FR-09`). |
| `GET` | `/api/v1/admin/verifications` | Admin | List verification queue filterable by `status` (`pending`, `info_requested`, `approved`, `rejected`) and `org_role` (`FR-10`). |
| `GET` | `/api/v1/admin/verifications/:id` | Admin | View full organization details and generate short-lived (15 min) signed URLs to inspect documents (`FR-10`, `NFR-12`). |
| `POST` | `/api/v1/admin/verifications/:id/decision` | Admin | Approve, Reject, or Request More Info with a mandatory `reason` field; writes to `audit_logs` and sends notification (`FR-10`, `FR-12`, `FR-56`). |

---

## 5. Frontend Pages & Components (`apps/web`)

- `/recipient/onboarding` — Multi-step onboarding wizard for Recipient Organizations:
  1. Organization Details (Name, NGO/Charity/Orphanage/Shelter/Kitchen type, Registration Number, Beneficiaries count, Address & Map Pin).
  2. Document Upload (Drag-and-drop PDF/Image uploader up to 10 MB with document type selector).
  3. Review & Submit (`FR-09`).
- `/recipient/verification-status` — Status banner showing `Pending Review`, `More Information Requested` (with Admin's exact note and a "Update & Resubmit" button), `Rejected`, or `Approved`.
- `/donor/verification` — Optional Business Verification form for restaurants, hotels, caterers, and groceries (`FR-13`).
- `<VerifiedBadge />` — Reusable badge component displayed next to approved Recipient Organizations and verified Business Donors across listings, claims, and profiles (`FR-12`, `FR-13`).
- `/admin/verifications` — Admin review queue and split-pane document viewer with "Approve", "Request Info", and "Reject" decision modal requiring a reason (`FR-10`).

---

## 6. Implementation Todo Checklist

### Database & Storage
- [x] Write migration `0003_organizations_and_verification.sql` creating `organizations`, `organization_documents`, and `organization_members`.
- [x] Configure RLS policies on `organizations`, `organization_documents`, and `verification-docs` Storage bucket.

### Backend (`apps/api`)
- [x] Create `OrganizationsModule` with DTO validation for submission and document upload.
- [x] Implement MIME-type magic-byte validation (`application/pdf`, `image/jpeg`, `image/png`) and 10 MB size limit enforcement (`NFR-10`).
- [x] Create `VerifiedRecipientGuard` to block any Recipient whose organization `verification_status !== 'approved'` from claiming food (`FR-11`).
- [x] Implement Admin verification decision endpoint (`POST /api/v1/admin/verifications/:id/decision`) in a DB transaction that:
  - Updates `verification_status`, `verified_badge = (decision === 'approved')`, `admin_review_reason`, `reviewed_by`, `reviewed_at`.
  - Sets `expires_retention_at = NOW() + INTERVAL '1 year'` on associated documents (`Sec 6.3`).
  - Inserts an immutable record into `audit_logs` (`FR-56`).
  - Emits an in-app and email notification to the organization owner (`FR-37`, `FR-38`). _In-app only for now; email needs the transactional email provider from Spec 07._
- [x] Create daily scheduled cron job to purge files from `verification-docs` bucket and mark document rows purged when `expires_retention_at < NOW()` (`Sec 6.3`).

### Frontend (`apps/web`)
- [x] Build Recipient Organization onboarding wizard (`/recipient/onboarding`). _Implemented at the role-aware `/verification` route, following the flat routes established in Spec 02._
- [x] Build Verification Status banner on Recipient dashboard that disables the "Claim Food" button with a clear explanation while unverified (`FR-11`, `UI-4`).
- [x] Build optional Business Donor verification page (`/donor/verification`) (`FR-13`). _Implemented at `/verification` (Donor view)._
- [x] Build `<VerifiedBadge />` component with accessible tooltip (`FR-12`).
- [x] Build Admin Verification Queue and Review Detail Drawer (`/admin/verifications/[id]`) with embedded PDF/image preview and decision form (`FR-10`).

---

## 7. Testing & Acceptance Criteria

### Unit & Integration Tests
- [x] **Document Validation (`FR-09`, `NFR-10`):** Uploading an `.exe` or a 12 MB PDF returns `400 Bad Request`. Uploading a valid 2 MB PDF succeeds and stores the file in the private bucket.
- [x] **Unverified Recipient Block (`FR-11`):** A Recipient with `verification_status = 'pending'`, `'rejected'`, or `'info_requested'` calling `POST /api/v1/claims` receives `403 Forbidden` with error code `RECIPIENT_NOT_VERIFIED`.
- [x] **Admin Decision & Audit (`FR-10`, `FR-12`, `FR-56`):** Admin submitting a decision without a `reason` (for `rejected` or `info_requested`) returns `400 Bad Request`. Approving sets `verified_badge = true`, writes an `audit_logs` entry, and unlocks claiming for that Recipient.
- [x] **Privacy / RLS (`NFR-12`):** User A attempting to fetch signed URLs for Organization B's verification documents receives `403 Forbidden`.

### E2E Tests (Playwright)
- [x] **UC-01 Full Flow:** Recipient registers -> completes Org Onboarding -> uploads registration certificate -> tries to claim food (blocked) -> Admin logs in -> reviews document -> approves Org -> Recipient refreshes -> sees "Verified" badge and can now submit a claim. _`apps/web/e2e/uc-01-organization-verification.spec.ts`, run with `bun run e2e` in `apps/web`. Needs `apps/api/.env`. Uses the development OTP when `AUTH_DEV_OTP_CODE` is set, otherwise a real OTP (the Supabase project's Email OTP Length must be 6)._
