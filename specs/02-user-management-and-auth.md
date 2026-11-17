# Spec 02: User Management and Authentication

**SRS Reference:** Section 3.1 (FR-01 to FR-08), Section 6.1 (User), NFR-07, NFR-09, NFR-12, NFR-13, NFR-14  
**Status:** Not Started  
**Dependencies:** [01-foundation-and-architecture.md](./01-foundation-and-architecture.md)

---

## 1. Overview & Scope

Manage user registration (Donor or Recipient), email/phone OTP verification, authentication sessions, password reset, brute-force lockout protection, role-based access control (RBAC), user profile and notification preferences, account deactivation/deletion with data anonymization, and optional Google OAuth sign-in.

---

## 2. Requirements Traceability

| ID | Requirement | Priority | Release |
| --- | --- | --- | --- |
| FR-01 | The system shall let users register as a Donor or Recipient with name, email or phone, and password. | Must | v1.0 |
| FR-02 | The system shall verify email or phone through a one-time password (OTP) before activating an account. | Must | v1.0 |
| FR-03 | The system shall support login, logout and password reset. | Must | v1.0 |
| FR-04 | The system shall enforce role-based access control so each role sees only its permitted pages and data. | Must | v1.0 |
| FR-05 | The system shall let users edit their profile, contact details, address and notification preferences. | Must | v1.0 |
| FR-06 | The system shall lock an account for 15 minutes after 5 failed login attempts. | Should | v1.1 |
| FR-07 | The system shall let users deactivate their account and request deletion of personal data. | Should | v1.1 |
| FR-08 | The system shall support sign-in with a Google account. | Could | v2.0 |
| NFR-13 | Record consent to Terms of Use and Privacy Policy with timestamp at registration. | Must | v1.0 |
| NFR-14 | Personal data deleted or anonymised within 30 days of a confirmed deletion request, preserving handover statistics. | Should | v1.1 |

---

## 3. Database Schema & RLS Policies

### 3.1 Tables

#### `public.users`
Links 1:1 with `auth.users(id)`.
```sql
CREATE TABLE public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT UNIQUE,
  phone TEXT UNIQUE,
  role user_role NOT NULL DEFAULT 'donor',
  donor_type TEXT CHECK (donor_type IN ('individual', 'restaurant', 'hotel', 'caterer', 'grocery', 'event', 'company')),
  status user_status NOT NULL DEFAULT 'pending_verification',
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'bn')),
  avatar_url TEXT,
  terms_accepted_at TIMESTAMPTZ NOT NULL,
  privacy_accepted_at TIMESTAMPTZ NOT NULL,
  failed_login_attempts INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  deletion_requested_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT email_or_phone_required CHECK (email IS NOT NULL OR phone IS NOT NULL)
);
```

#### `public.user_private_details`
Stores sensitive address and contact details separate from public profile rows (`NFR-12`).
```sql
CREATE TABLE public.user_private_details (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  address_line TEXT,
  area_id UUID REFERENCES public.areas(id),
  location GEOGRAPHY(POINT, 4326),
  secondary_phone TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 3.2 Row Level Security (RLS)
- **`public.users`**:
  - `SELECT`: Authenticated users can read their own full row; public/authenticated users can read basic public fields (`id`, `name`, `role`, `donor_type`, `avatar_url`) via a view `public.public_profiles`; Admins can read all rows.
  - `UPDATE`: Users can update their own non-privileged columns (`name`, `language`, `avatar_url`), or via NestJS API. `role` and `status` can only be modified by the NestJS service role / Admin.
- **`public.user_private_details`**:
  - `SELECT` / `UPDATE`: Strictly restricted to `auth.uid() = user_id` and `admin` role.

---

## 4. API Endpoints & Contracts (`apps/api`)

| Method | Endpoint | Auth / Role | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/register` | Public | Register Donor or Recipient, record Terms/Privacy consent (`NFR-13`), trigger Supabase Email/Phone OTP (`FR-01`, `FR-02`). |
| `POST` | `/api/v1/auth/verify-otp` | Public | Verify 6-digit OTP and transition user status from `pending_verification` to `active` (`FR-02`). |
| `POST` | `/api/v1/auth/resend-otp` | Public (Rate-limited) | Resend verification OTP (`NFR-11`). |
| `POST` | `/api/v1/auth/login` | Public | Authenticate via email/phone + password; enforce 5-strike / 15-minute lockout check (`FR-03`, `FR-06`). |
| `POST` | `/api/v1/auth/logout` | Authenticated | Revoke session (`FR-03`). |
| `POST` | `/api/v1/auth/password-reset/request` | Public (Rate-limited) | Send password reset OTP/link (`FR-03`). |
| `POST` | `/api/v1/auth/password-reset/confirm` | Public | Confirm password reset with token/OTP + new password (`FR-03`). |
| `GET` | `/api/v1/users/me` | Authenticated | Get current user profile, private details, organization status, and notification preferences (`FR-04`, `FR-05`). |
| `PATCH` | `/api/v1/users/me` | Authenticated | Update name, contact details, default pickup/org address, language, and avatar (`FR-05`). |
| `POST` | `/api/v1/users/me/deactivate` | Authenticated | Deactivate account immediately (`status = 'deactivated'`), cancel active listings/claims, and optionally schedule 30-day PII anonymization (`FR-07`, `NFR-14`). |

---

## 5. Frontend Pages & Components (`apps/web`)

- `/register` — Role selector tab (`Donor` vs `Recipient Organization`), name, email/phone, password, donor type selector (if Donor), mandatory Terms & Privacy checkbox (`NFR-13`), Google Sign-In button (`FR-08`).
- `/verify-otp` — 6-digit OTP input with countdown timer and resend button (`FR-02`).
- `/login` — Email/phone + password login form, lockout error banner with remaining minutes (`FR-06`), "Forgot password?" link.
- `/forgot-password` & `/reset-password` — Password recovery flows (`FR-03`).
- `/settings/profile` — Edit personal/business info, default address with map pin, language preference (`en`/`bn`), and notification channels (`FR-05`).
- `/settings/account` — Change password, Deactivate Account & Request Data Deletion with confirmation modal (`FR-07`, `UI-6`).
- **Next.js Middleware (`middleware.ts`)**: Enforces route protection and role redirects (`/donor/*` for Donors, `/recipient/*` for Recipients, `/admin/*` for Admins) (`FR-04`, `UI-2`).

---

## 6. Implementation Todo Checklist

### Database
- [ ] Write migration `0002_users_and_profiles.sql` creating `public.users`, `public.user_private_details`, and `public.public_profiles` view.
- [ ] Write RLS policies for `users` and `user_private_details`.
- [ ] Create Postgres trigger or API transaction to sync `auth.users` creation with `public.users`.

### Backend (`apps/api`)
- [ ] Create `AuthModule` and `UsersModule`.
- [ ] Implement registration endpoint with Zod validation (password strength >= 8 chars, email or valid E.164 phone, `termsAccepted: true`).
- [ ] Implement OTP verification and resend endpoints with strict rate limiting (max 3 OTP requests per 10 mins per IP/identifier).
- [ ] Implement login wrapper that checks `locked_until`, increments `failed_login_attempts` on failure, locks for 15 minutes on the 5th failure (`FR-06`), and resets counter on success.
- [ ] Implement `GET /api/v1/users/me` and `PATCH /api/v1/users/me`.
- [ ] Implement account deactivation and PII deletion/anonymization job (`FR-07`, `NFR-14`, `Sec 6.2`): anonymize `name = 'Deleted User'`, `email = null`, `phone = null`, delete `user_private_details`, while preserving completed `listings` and `claims` for historical impact records.
- [ ] Implement Google OAuth callback profile provisioning (`FR-08`).

### Frontend (`apps/web`)
- [ ] Build registration page with role selection (`Donor` / `Recipient`) and inline validation (`UI-4`).
- [ ] Build OTP verification screen.
- [ ] Build login and password reset screens.
- [ ] Implement Next.js RBAC route middleware (`FR-04`): redirect unauthenticated users to `/login` and redirect cross-role access attempts to the user's role home dashboard (`UI-2`).
- [ ] Build Profile & Account Settings pages, including the destructive confirmation dialog for account deactivation (`UI-6`).

---

## 7. Testing & Acceptance Criteria

### Unit & Integration Tests
- [ ] **Registration (`FR-01`, `NFR-13`):** Registering without `termsAccepted: true` returns `400 Bad Request`. Registering with valid email or phone creates a `pending_verification` user and sends an OTP.
- [ ] **OTP Verification (`FR-02`):** Unverified user attempting to create a listing or claim receives `403 Forbidden`. Submitting valid OTP transitions user to `active`.
- [ ] **Login & Lockout (`FR-03`, `FR-06`):** 5 consecutive wrong passwords set `locked_until = now() + 15m` and return `423 Locked` (even if the 6th attempt has the correct password) until 15 minutes pass.
- [ ] **RBAC (`FR-04`):** Donor token calling `/api/v1/admin/*` or `/api/v1/claims` (create claim) receives `403 Forbidden`. Recipient token calling `POST /api/v1/listings` receives `403 Forbidden`.
- [ ] **Deactivation & Deletion (`FR-07`, `NFR-14`):** Deactivating an account immediately revokes login access, cancels open listings/claims, and anonymizes PII while keeping historical closed handover rows intact.

### E2E Tests (Playwright)
- [ ] User registers as a Donor -> verifies OTP -> lands on Donor Home Screen (`/donor/dashboard`).
- [ ] User updates profile name, address, and switches language to Bangla -> UI and profile reflect changes immediately.
