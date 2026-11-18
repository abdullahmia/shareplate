# Spec 01: Foundation, Architecture & Non-Functional Requirements

**SRS Reference:** Sections 2, 4, 5, 6, 8  
**Status:** Completed  
**Dependencies:** None (Base layer for all modules)

---

## 1. Overview & Objectives

Establish the TypeScript Turborepo monorepo, database foundation (Supabase Postgres + PostGIS), backend API framework (NestJS on Fastify following a clean **Modular Monolith** pattern without a repository layer), web frontend (Next.js App Router + Tailwind CSS + Zustand + TanStack Query), shared packages (`packages/validations` for Zod schemas + inferred types, `packages/common` for shared types/utils/constants), internationalization (English & Bangla), security guards, and CI/CD pipelines.

---

## 2. Requirements Traceability

### 2.1 Architecture & Design Constraints
- **ARCH-01:** TypeScript monorepo managed with Turborepo (`apps/web`, `apps/api`, `packages/validations`, `packages/common`, `packages/config`, `supabase/`).
- **ARCH-02:** Next.js calls NestJS REST API (`/api/v1/*`) for all business mutations and protected queries; browser uses Supabase client directly **only** for Auth sign-in/session and Realtime subscriptions.
- **ARCH-03:** Supabase Service Role key stays strictly inside `apps/api` (never exposed to browser).
- **ARCH-04:** Standard Postgres features + PostGIS extension used so the database remains portable.
- **ARCH-05:** All database schema changes and RLS policies are version-controlled via Supabase CLI migrations (`supabase/migrations/`).
- **ARCH-06 (Modular Monolith, No Repository Layer):** The NestJS backend (`apps/api`) follows a strict **Modular Monolith** architecture. Each domain lives in `src/modules/<feature>/` containing `<feature>.module.ts`, `<feature>.controller.ts`, and `<feature>.service.ts`. There is **no repository layer**—services interact with the database client/ORM directly to keep the codebase lean and maintainable.
- **ARCH-07 (Single Source of Truth for Validations & Common Code):**
  - `packages/validations`: Holds **all** Zod schemas and `z.infer` DTO types per domain (`auth`, `users`, `organizations`, `listings`, `claims`, `notifications`, `ratings`, `reports`, `admin`), reused directly on both Backend (`ZodValidationPipe`) and Frontend (`react-hook-form`).
  - `packages/common`: Holds shared TypeScript types, enums, constants, error codes, and pure utility functions.

### 2.2 Non-Functional Requirements (NFRs)
| ID | Category | Requirement | Priority |
| --- | --- | --- | --- |
| NFR-01 | Performance | Pages load in `< 3s` on 3G-class connection (p95) for main flows. | Must |
| NFR-02 | Performance | API responses for search and listing actions return within `< 500ms` (p95). | Must |
| NFR-03 | Performance | Realtime claims and status changes reach affected users in `< 5s`. | Should |
| NFR-04 | Scalability | Support 5,000 registered users and 500 concurrent users at launch (horizontally scalable to 10x). | Must |
| NFR-05 | Availability | 99.5% monthly uptime. | Must |
| NFR-06 | Reliability | Daily automated DB backups retained for 30 days (RPO <= 24h, RTO <= 4h). | Must |
| NFR-07 | Security | Passwords handled by Supabase Auth (bcrypt); never stored or logged in plain text. | Must |
| NFR-08 | Security | Protect against OWASP Top 10 (SQLi, XSS, CSRF, broken access control, security headers via Helmet). | Must |
| NFR-09 | Security | Supabase JWT verification in NestJS; short-lived access tokens, refresh rotation, 30-min inactivity auto-logout on frontend. | Must |
| NFR-10 | Security | Uploaded files limited to approved MIME types (`image/jpeg`, `image/png`, `image/webp` <= 5 MB; `application/pdf`, images <= 10 MB for docs) and validated before storage. | Must |
| NFR-11 | Security | Rate-limiting per user and IP address (NestJS `@nestjs/throttler`) to prevent spam listings and OTP flooding. | Should |
| NFR-12 | Privacy | RLS enabled on **every** table; exact addresses, phones, and verification docs isolated in restricted tables/buckets. | Must |
| NFR-16 | Accessibility | WCAG 2.2 Level AA compliance (keyboard navigation, color contrast, ARIA labels, screen-reader support). | Should |
| NFR-17 | Compatibility | Latest 2 major versions of Chrome, Edge, Firefox, Safari; Android 9+ and iOS 15+ browsers. | Must |
| NFR-18 | Maintainability | TypeScript strict mode across monorepo, >= 70% automated test coverage on core business logic, CI pipeline running lint, typecheck, and tests. | Should |
| NFR-19 | Maintainability | Configurable reference data (categories, units, allergen tags, meal conversion rates) stored in DB, not hardcoded. | Should |
| NFR-21 | Localization | English (`en`) and Bangla (`bn`) language files (`next-intl` or equivalent), switchable anytime; dates/times rendered in user's local timezone. | Must |
| NFR-23 | Observability | Sentry error tracking, structured JSON logging (Pino), `/health` endpoint, and uptime alerts. | Should |

### 2.3 User Interface Global Requirements
- **UI-1:** Responsive mobile-first layout (`360px` minimum width up to wide desktop).
- **UI-2:** Distinct role home dashboards: Donor, Recipient, Administrator.
- **UI-4:** Inline plain-language status, validation error, and confirmation messages adjacent to triggering actions.
- **UI-5:** Consistent design system, status badges, and instant `en` / `bn` language switcher.
- **UI-6:** Confirmation modal required for all destructive actions (cancel claim, cancel/delete listing, suspend user, deactivate account).

---

## 3. Monorepo Directory Structure

### 3.1 Workspace Layout
```text
shareplate/
├── apps/
│   ├── api/                        # NestJS (Fastify) — Modular Monolith REST API
│   │   ├── src/
│   │   │   ├── common/             # Global guards, decorators, filters, interceptors, ZodValidationPipe
│   │   │   ├── config/             # Env validation
│   │   │   ├── database/           # Database module & direct DB client/transaction helper (NO repository layer)
│   │   │   ├── jobs/               # Scheduled cron tasks (@nestjs/schedule)
│   │   │   ├── modules/            # Feature modules (Modular Monolith — Controller + Service only)
│   │   │   │   ├── auth/
│   │   │   │   │   ├── auth.module.ts
│   │   │   │   │   ├── auth.controller.ts
│   │   │   │   │   └── auth.service.ts
│   │   │   │   ├── users/
│   │   │   │   │   ├── users.module.ts
│   │   │   │   │   ├── users.controller.ts
│   │   │   │   │   └── users.service.ts
│   │   │   │   ├── organizations/
│   │   │   │   │   ├── organizations.module.ts
│   │   │   │   │   ├── organizations.controller.ts
│   │   │   │   │   └── organizations.service.ts
│   │   │   │   ├── listings/
│   │   │   │   │   ├── listings.module.ts
│   │   │   │   │   ├── listings.controller.ts
│   │   │   │   │   └── listings.service.ts
│   │   │   │   ├── claims/
│   │   │   │   │   ├── claims.module.ts
│   │   │   │   │   ├── claims.controller.ts
│   │   │   │   │   └── claims.service.ts
│   │   │   │   ├── notifications/
│   │   │   │   │   ├── notifications.module.ts
│   │   │   │   │   ├── notifications.controller.ts
│   │   │   │   │   └── notifications.service.ts
│   │   │   │   ├── ratings/
│   │   │   │   │   ├── ratings.module.ts
│   │   │   │   │   ├── ratings.controller.ts
│   │   │   │   │   └── ratings.service.ts
│   │   │   │   ├── reports/
│   │   │   │   │   ├── reports.module.ts
│   │   │   │   │   ├── reports.controller.ts
│   │   │   │   │   └── reports.service.ts
│   │   │   │   ├── impact/
│   │   │   │   │   ├── impact.module.ts
│   │   │   │   │   ├── impact.controller.ts
│   │   │   │   │   └── impact.service.ts
│   │   │   │   └── admin/
│   │   │   │       ├── admin.module.ts
│   │   │   │       ├── admin.controller.ts
│   │   │   │       └── admin.service.ts
│   │   │   ├── app.module.ts
│   │   │   └── main.ts
│   │   ├── test/
│   │   └── Dockerfile
│   └── web/                        # Next.js App Router Frontend
│       ├── src/
│       │   ├── app/                # Thin App Router pages & layouts ONLY (UI lives in src/lib/components)
│       │   │   ├── (app)/          # Authenticated role shell routes
│       │   │   │   ├── dashboard/
│       │   │   │   │   └── page.tsx
│       │   │   │   ├── listings/
│       │   │   │   │   ├── [id]/
│       │   │   │   │   │   ├── edit/
│       │   │   │   │   │   │   └── page.tsx
│       │   │   │   │   │   └── page.tsx
│       │   │   │   │   ├── new/
│       │   │   │   │   │   └── page.tsx
│       │   │   │   │   └── page.tsx
│       │   │   │   ├── discover/
│       │   │   │   │   └── page.tsx
│       │   │   │   ├── claims/
│       │   │   │   │   ├── [id]/
│       │   │   │   │   │   └── page.tsx
│       │   │   │   │   └── page.tsx
│       │   │   │   ├── verification/
│       │   │   │   │   └── page.tsx
│       │   │   │   ├── impact/
│       │   │   │   │   └── page.tsx
│       │   │   │   ├── notifications/
│       │   │   │   │   └── page.tsx
│       │   │   │   ├── profile/
│       │   │   │   │   └── page.tsx
│       │   │   │   ├── admin/
│       │   │   │   │   ├── verifications/
│       │   │   │   │   │   └── page.tsx
│       │   │   │   │   ├── users/
│       │   │   │   │   │   └── page.tsx
│       │   │   │   │   ├── listings/
│       │   │   │   │   │   └── page.tsx
│       │   │   │   │   ├── reports/
│       │   │   │   │   │   └── page.tsx
│       │   │   │   │   ├── reference-data/
│       │   │   │   │   │   └── page.tsx
│       │   │   │   │   └── audit-logs/
│       │   │   │   │       └── page.tsx
│       │   │   │   └── layout.tsx
│       │   │   ├── (auth)/         # Auth route group
│       │   │   │   ├── login/
│       │   │   │   │   └── page.tsx
│       │   │   │   ├── register/
│       │   │   │   │   └── page.tsx
│       │   │   │   ├── verify-otp/
│       │   │   │   │   └── page.tsx
│       │   │   │   └── forgot-password/
│       │   │   │       └── page.tsx
│       │   │   ├── (public)/       # Public informational pages (FR-58)
│       │   │   │   ├── about/
│       │   │   │   │   └── page.tsx
│       │   │   │   ├── how-it-works/
│       │   │   │   │   └── page.tsx
│       │   │   │   ├── food-safety/
│       │   │   │   │   └── page.tsx
│       │   │   │   ├── faq/
│       │   │   │   │   └── page.tsx
│       │   │   │   ├── terms/
│       │   │   │   │   └── page.tsx
│       │   │   │   ├── privacy/
│       │   │   │   │   └── page.tsx
│       │   │   │   ├── contact/
│       │   │   │   │   └── page.tsx
│       │   │   │   └── layout.tsx
│       │   │   ├── globals.css
│       │   │   ├── layout.tsx
│       │   │   ├── not-found.tsx
│       │   │   └── page.tsx
│       │   ├── lib/
│       │   │   ├── components/     # Feature & common components (*.component.tsx + *.component.spec.tsx, NO index.ts)
│       │   │   │   ├── auth/
│       │   │   │   │   ├── login-brand-panel.component.tsx
│       │   │   │   │   ├── login-form.component.tsx
│       │   │   │   │   ├── login-screen.component.tsx
│       │   │   │   │   ├── otp-verify-form.component.tsx
│       │   │   │   │   ├── register-form.component.tsx
│       │   │   │   │   └── role-redirect.component.tsx
│       │   │   │   ├── common/
│       │   │   │   │   ├── can.component.spec.tsx
│       │   │   │   │   ├── can.component.tsx
│       │   │   │   │   ├── data-table.component.spec.tsx
│       │   │   │   │   ├── data-table.component.tsx
│       │   │   │   │   ├── detail-list.component.tsx
│       │   │   │   │   ├── empty-state.component.tsx
│       │   │   │   │   ├── error-state.component.tsx
│       │   │   │   │   ├── filter-select.component.tsx
│       │   │   │   │   ├── form-alert.component.tsx
│       │   │   │   │   ├── form-section.component.tsx
│       │   │   │   │   ├── form-select-field.component.tsx
│       │   │   │   │   ├── form-text-field.component.tsx
│       │   │   │   │   ├── form-textarea-field.component.tsx
│       │   │   │   │   ├── loading-skeleton.component.tsx
│       │   │   │   │   ├── page-header.component.tsx
│       │   │   │   │   ├── photo-field.component.tsx
│       │   │   │   │   ├── require-permission.component.tsx
│       │   │   │   │   ├── sort-indicator.component.tsx
│       │   │   │   │   ├── table-pagination.component.tsx
│       │   │   │   │   ├── table-search.component.tsx
│       │   │   │   │   ├── tag-list.component.tsx
│       │   │   │   │   └── view-toggle.component.tsx
│       │   │   │   ├── dashboard/
│       │   │   │   │   ├── admin-dashboard.component.tsx
│       │   │   │   │   ├── dashboard-placeholder.component.tsx
│       │   │   │   │   ├── dashboard-switch.component.tsx
│       │   │   │   │   ├── donor-dashboard.component.tsx
│       │   │   │   │   └── recipient-dashboard.component.tsx
│       │   │   │   ├── listings/
│       │   │   │   │   ├── cancel-listing-dialog.component.tsx
│       │   │   │   │   ├── create-listing-form.component.tsx
│       │   │   │   │   ├── edit-listing-form.component.tsx
│       │   │   │   │   ├── edit-listing.component.tsx
│       │   │   │   │   ├── listing-actions.component.tsx
│       │   │   │   │   ├── listing-cards.component.tsx
│       │   │   │   │   ├── listing-columns.component.tsx
│       │   │   │   │   ├── listing-filters.component.tsx
│       │   │   │   │   ├── listing-form-fields.component.tsx
│       │   │   │   │   ├── listing-map.component.tsx
│       │   │   │   │   ├── listing-not-found.component.tsx
│       │   │   │   │   ├── listing-overview.component.tsx
│       │   │   │   │   ├── listing-status-badge.component.tsx
│       │   │   │   │   ├── listings-directory.component.tsx
│       │   │   │   │   └── pause-listing-dialog.component.tsx
│       │   │   │   ├── claims/
│       │   │   │   │   ├── accept-claim-dialog.component.tsx
│       │   │   │   │   ├── cancel-claim-dialog.component.tsx
│       │   │   │   │   ├── claim-cards.component.tsx
│       │   │   │   │   ├── claim-chat-box.component.tsx
│       │   │   │   │   ├── claim-detail.component.tsx
│       │   │   │   │   ├── claim-status-badge.component.tsx
│       │   │   │   │   ├── claim-status-stepper.component.tsx
│       │   │   │   │   ├── create-claim-dialog.component.tsx
│       │   │   │   │   ├── decline-claim-dialog.component.tsx
│       │   │   │   │   ├── handover-code-dialog.component.tsx
│       │   │   │   │   └── pickup-arrangement-form.component.tsx
│       │   │   │   ├── organizations/
│       │   │   │   │   ├── admin-verification-review.component.tsx
│       │   │   │   │   ├── org-verification-form.component.tsx
│       │   │   │   │   ├── verification-status-banner.component.tsx
│       │   │   │   │   └── verified-badge.component.tsx
│       │   │   │   ├── ratings/
│       │   │   │   │   └── rating-dialog.component.tsx
│       │   │   │   ├── reports/
│       │   │   │   │   ├── admin-resolve-report-dialog.component.tsx
│       │   │   │   │   └── report-issue-dialog.component.tsx
│       │   │   │   ├── impact/
│       │   │   │   │   ├── impact-overview.component.tsx
│       │   │   │   │   └── public-impact-banner.component.tsx
│       │   │   │   ├── admin/
│       │   │   │   │   ├── audit-logs-table.component.tsx
│       │   │   │   │   ├── reference-data-manager.component.tsx
│       │   │   │   │   ├── suspend-user-dialog.component.tsx
│       │   │   │   │   └── users-directory.component.tsx
│       │   │   │   ├── profile/
│       │   │   │   │   ├── my-profile-form.component.tsx
│       │   │   │   │   └── my-profile.component.tsx
│       │   │   │   ├── providers/
│       │   │   │   │   └── app-providers.component.tsx
│       │   │   │   └── shell/
│       │   │   │       ├── app-shell.component.tsx
│       │   │   │       ├── brand-mark.component.tsx
│       │   │   │       ├── language-switcher.component.tsx
│       │   │   │       ├── mobile-nav.component.tsx
│       │   │   │       ├── nav-link.component.tsx
│       │   │   │       ├── nav-list.component.tsx
│       │   │   │       ├── notifications-bell.component.tsx
│       │   │   │       ├── shell-error.component.tsx
│       │   │   │       ├── shell-skeleton.component.tsx
│       │   │   │       ├── sidebar.component.tsx
│       │   │   │       ├── topbar.component.tsx
│       │   │   │       └── user-menu.component.tsx
│       │   │   ├── config/         # App & client configuration (*.config.ts)
│       │   │   │   ├── api-error.config.ts
│       │   │   │   ├── api.config.ts
│       │   │   │   ├── env.config.ts
│       │   │   │   ├── query-client.config.ts
│       │   │   │   └── supabase.config.ts
│       │   │   ├── constants/      # App constants (*.constants.ts)
│       │   │   │   ├── endpoints.constants.ts
│       │   │   │   ├── listings.constants.ts
│       │   │   │   ├── nav.constants.ts
│       │   │   │   ├── query-keys.constants.ts
│       │   │   │   ├── roles.constants.ts
│       │   │   │   ├── routes.constants.ts
│       │   │   │   └── storage-keys.constants.ts
│       │   │   ├── hooks/          # Custom React hooks (use-*.hook.ts)
│       │   │   │   ├── use-idle-timeout.hook.ts
│       │   │   │   ├── use-listing-filters.hook.ts
│       │   │   │   ├── use-realtime-notifications.hook.ts
│       │   │   │   ├── use-sidebar.hook.ts
│       │   │   │   ├── use-table-params.hook.ts
│       │   │   │   └── use-zod-form.hook.ts
│       │   │   ├── services/       # TanStack Query mutation & query hooks (use-*.service.ts)
│       │   │   │   ├── admin/
│       │   │   │   │   ├── use-get-admin-analytics.service.ts
│       │   │   │   │   ├── use-get-admin-users.service.ts
│       │   │   │   │   ├── use-get-audit-logs.service.ts
│       │   │   │   │   ├── use-reactivate-user.service.ts
│       │   │   │   │   └── use-suspend-user.service.ts
│       │   │   │   ├── auth/
│       │   │   │   │   ├── use-get-me.service.ts
│       │   │   │   │   ├── use-login.service.ts
│       │   │   │   │   ├── use-logout.service.ts
│       │   │   │   │   ├── use-register.service.ts
│       │   │   │   │   └── use-verify-otp.service.ts
│       │   │   │   ├── claims/
│       │   │   │   │   ├── use-accept-claim.service.ts
│       │   │   │   │   ├── use-cancel-claim.service.ts
│       │   │   │   │   ├── use-confirm-handover.service.ts
│       │   │   │   │   ├── use-create-claim.service.ts
│       │   │   │   │   ├── use-decline-claim.service.ts
│       │   │   │   │   ├── use-get-claim.service.ts
│       │   │   │   │   ├── use-get-claims.service.ts
│       │   │   │   │   └── use-update-pickup-arrangement.service.ts
│       │   │   │   ├── files/
│       │   │   │   │   └── use-upload-file.service.ts
│       │   │   │   ├── impact/
│       │   │   │   │   ├── use-get-my-impact.service.ts
│       │   │   │   │   └── use-get-public-impact.service.ts
│       │   │   │   ├── listings/
│       │   │   │   │   ├── use-cancel-listing.service.ts
│       │   │   │   │   ├── use-create-listing.service.ts
│       │   │   │   │   ├── use-get-listing.service.ts
│       │   │   │   │   ├── use-get-listings.service.ts
│       │   │   │   │   ├── use-pause-listing.service.ts
│       │   │   │   │   └── use-update-listing.service.ts
│       │   │   │   ├── notifications/
│       │   │   │   │   ├── use-claim-messages.service.ts
│       │   │   │   │   ├── use-get-notifications.service.ts
│       │   │   │   │   ├── use-mark-notification-read.service.ts
│       │   │   │   │   └── use-notification-preferences.service.ts
│       │   │   │   ├── organizations/
│       │   │   │   │   ├── use-create-organization.service.ts
│       │   │   │   │   ├── use-get-my-organization.service.ts
│       │   │   │   │   ├── use-review-verification.service.ts
│       │   │   │   │   └── use-update-organization.service.ts
│       │   │   │   ├── profile/
│       │   │   │   │   ├── use-get-my-profile.service.ts
│       │   │   │   │   └── use-update-my-profile.service.ts
│       │   │   │   ├── ratings/
│       │   │   │   │   └── use-create-rating.service.ts
│       │   │   │   ├── reference-data/
│       │   │   │   │   └── use-get-reference-data.service.ts
│       │   │   │   └── reports/
│       │   │   │       ├── use-create-report.service.ts
│       │   │   │       ├── use-get-reports.service.ts
│       │   │   │       └── use-resolve-report.service.ts
│       │   │   ├── storages/       # Browser storage wrappers (*.storage.ts)
│       │   │   │   └── local.storage.ts
│       │   │   ├── stores/         # Zustand stores (*.store.ts)
│       │   │   │   ├── session.store.ts
│       │   │   │   └── ui.store.ts
│       │   │   ├── types/          # Frontend-specific types (*.types.ts)
│       │   │   │   ├── api.types.ts
│       │   │   │   ├── listings.types.ts
│       │   │   │   └── nav.types.ts
│       │   │   ├── ui/             # Shadcn/Base UI primitives (*.ui.tsx)
│       │   │   │   ├── avatar.ui.tsx
│       │   │   │   ├── badge.ui.tsx
│       │   │   │   ├── button.ui.tsx
│       │   │   │   ├── card.ui.tsx
│       │   │   │   ├── chart.ui.tsx
│       │   │   │   ├── dialog.ui.tsx
│       │   │   │   ├── dropdown-menu.ui.tsx
│       │   │   │   ├── form.ui.tsx
│       │   │   │   ├── input.ui.tsx
│       │   │   │   ├── label.ui.tsx
│       │   │   │   ├── select.ui.tsx
│       │   │   │   ├── separator.ui.tsx
│       │   │   │   ├── sheet.ui.tsx
│       │   │   │   ├── skeleton.ui.tsx
│       │   │   │   ├── sonner.ui.tsx
│       │   │   │   ├── table.ui.tsx
│       │   │   │   ├── tabs.ui.tsx
│       │   │   │   ├── textarea.ui.tsx
│       │   │   │   └── tooltip.ui.tsx
│       │   │   └── utils/          # Frontend helpers (*.utils.ts + *.utils.spec.ts)
│       │   │       ├── cn.utils.ts
│       │   │       ├── date.utils.ts
│       │   │       ├── field-text.utils.ts
│       │   │       ├── form-errors.utils.spec.ts
│       │   │       ├── form-errors.utils.ts
│       │   │       ├── initials.utils.ts
│       │   │       └── redirect.utils.ts
│       │   └── proxy.ts            # Next.js route protection & role redirection proxy
│       ├── test/
│       │   └── setup.ts
│       ├── components.json
│       ├── eslint.config.mjs
│       ├── next.config.ts
│       ├── package.json
│       ├── postcss.config.mjs
│       ├── tsconfig.json
│       ├── vitest.config.mts
│       └── Dockerfile
├── packages/
│   ├── validations/                # @shareplate/validations — All Zod schemas & inferred DTO types
│   │   ├── src/
│   │   │   ├── auth.schema.ts
│   │   │   ├── user.schema.ts
│   │   │   ├── organization.schema.ts
│   │   │   ├── listing.schema.ts
│   │   │   ├── claim.schema.ts
│   │   │   ├── notification.schema.ts
│   │   │   ├── rating.schema.ts
│   │   │   ├── report.schema.ts
│   │   │   ├── admin.schema.ts
│   │   │   └── index.ts
│   │   └── package.json
│   ├── common/                     # @shareplate/common — Shared types, enums, constants, utils, error codes
│   │   ├── src/
│   │   │   ├── constants/
│   │   │   ├── enums/
│   │   │   ├── types/
│   │   │   ├── utils/
│   │   │   └── index.ts
│   │   └── package.json
│   └── config/                     # @shareplate/config — Shared ESLint, TypeScript, Tailwind configs
├── supabase/
│   ├── config.toml
│   ├── migrations/                 # Ordered SQL migrations (tables, PostGIS, indexes, RLS)
│   └── seed.sql                    # Default reference data (categories, units, allergens, areas)
├── turbo.json
├── package.json
└── docker-compose.yml
```

### 3.2 Modular Monolith, Frontend Structure & Shared Packages Rules
1. **Backend — Flat Feature Modules (No Repository Layer):**
   - Each module under `apps/api/src/modules/<feature>` contains `<feature>.module.ts`, `<feature>.controller.ts`, and `<feature>.service.ts`.
   - Controllers handle HTTP routing, guards, and request validation via `ZodValidationPipe` using schemas from `@shareplate/validations`.
   - Services hold business logic and execute database queries/transactions directly via the injected `DatabaseService` (no `*.repository.ts` indirection).
   - Cross-module communication happens by exporting and injecting `<Feature>Service` between NestJS modules.
2. **Frontend — `src/app` + `src/lib` Suffix Convention with Direct Imports (`apps/web`):**
   - `src/app/` contains **thin Next.js route and layout files only** (`page.tsx`, `layout.tsx`, `not-found.tsx`), organized by route groups `(app)`, `(auth)`, and `(public)`.
   - `src/proxy.ts` handles route protection and role-based redirection.
   - **No barrel `index.ts` files** in `apps/web/src/lib/*` (components, services, hooks, config, constants, stores, storages, types, ui, utils); always import directly from the specific file path.
   - All frontend code lives under `src/lib/` with strict file-type suffixes:
     - `lib/components/<domain>/*.component.tsx` (with co-located `*.component.spec.tsx`)
     - `lib/services/<domain>/use-*.service.ts` (one TanStack Query query/mutation hook per file)
     - `lib/hooks/use-*.hook.ts` (reusable React hooks such as `use-zod-form.hook.ts`, `use-table-params.hook.ts`)
     - `lib/constants/*.constants.ts` (`endpoints.constants.ts`, `query-keys.constants.ts`, `routes.constants.ts`, `roles.constants.ts`)
     - `lib/config/*.config.ts` (`api.config.ts`, `api-error.config.ts`, `env.config.ts`, `query-client.config.ts`)
     - `lib/stores/*.store.ts` (`session.store.ts`, `ui.store.ts`)
     - `lib/storages/*.storage.ts` (`local.storage.ts`)
     - `lib/types/*.types.ts` (`api.types.ts`, `nav.types.ts`, etc.)
     - `lib/ui/*.ui.tsx` (shadcn/ui primitives: `button.ui.tsx`, `dialog.ui.tsx`, `table.ui.tsx`, etc.)
     - `lib/utils/*.utils.ts` (with co-located `*.utils.spec.ts`)
3. **`@shareplate/validations` (`packages/validations`):**
   - Exports both the runtime Zod schema (`registerSchema`, `createListingSchema`, etc.) and its TypeScript type (`export type RegisterInput = z.infer<typeof registerSchema>`).
   - Consumed directly by `apps/api` controllers and `apps/web` (`use-zod-form.hook.ts`) so validation rules never drift between client and server.
4. **`@shareplate/common` (`packages/common`):**
   - Exports domain enums (`UserRole`, `ListingStatus`, `ClaimStatus`, etc.), API response wrappers, pagination types, error codes, and shared formatting/date/geo utilities.

---

## 4. Database Foundation & Storage Buckets

### 4.1 Extensions & Enums
- Enable extensions: `uuid-ossp`, `postgis`, `pg_trgm`, `pg_cron` (optional).
- Core enums in `packages/common` & Postgres:
  - `user_role`: `'donor' | 'recipient' | 'admin'`
  - `user_status`: `'pending_verification' | 'active' | 'suspended' | 'banned' | 'deactivated'`
  - `verification_status`: `'pending' | 'approved' | 'rejected' | 'info_requested'`
  - `listing_status`: `'listed' | 'paused' | 'fully_claimed' | 'expired' | 'cancelled' | 'closed'`
  - `claim_status`: `'claimed' | 'accepted' | 'declined' | 'collected' | 'closed' | 'cancelled' | 'expired'`

### 4.2 Supabase Storage Buckets
1. `listing-photos` (Public read or signed read; write restricted to authenticated Donors; max 5 MB per file; `image/jpeg`, `image/png`, `image/webp`).
2. `verification-docs` (Private bucket; accessible only via short-lived signed URLs generated by NestJS for the owning Organization or Administrator; max 10 MB per file; `application/pdf`, `image/jpeg`, `image/png`).
3. `report-evidence` (Private bucket; accessible only to Reporter and Administrator; max 5 MB per image).

### 4.3 Data Retention Schedule (Automated Cleanup Jobs)
- **Verification documents:** Delete from `verification-docs` bucket 1 year after approval/rejection (`Sec 6.3`).
- **Listings & Claims:** Anonymize personal references after 3 years while keeping aggregate rows (`Sec 6.3`).
- **Messages:** Purge rows from `messages` table 90 days after claim closure (`Sec 6.3`).
- **Audit Logs:** Retain for at least 1 year (`NFR-20`).

---

## 5. Implementation Todo Checklist

### Monorepo & Shared Packages
- [x] Initialize Turborepo with `bun` workspaces (`apps/web`, `apps/api`, `packages/validations`, `packages/common`, `packages/config`).
- [x] Configure shared `tsconfig.base.json` (strict mode), ESLint, Prettier, and Husky pre-commit hooks in `packages/config`.
- [x] Create `packages/common` (`@shareplate/common`) with shared enums, constants, error codes, API response types, and utility functions.
- [x] Create `packages/validations` (`@shareplate/validations`) with domain Zod schemas and `z.infer` exported types for reuse in both `apps/api` and `apps/web`.
- [x] Create `Dockerfile` for `apps/api` and `apps/web`, plus `docker-compose.yml` for local development.
- [x] Set up Husky git hooks (`pre-commit` running typecheck, build, lint, and test; `commit-msg` enforcing Conventional Commits with commitlint).

### Supabase & Database Foundation
- [x] Initialize Supabase CLI (`supabase init`) and configure local stack.
- [x] Write initial migration `0001_extensions_and_enums.sql` enabling `postgis` and creating core enum types.
- [x] Configure Supabase Storage buckets (`listing-photos`, `verification-docs`, `report-evidence`) and storage RLS policies.
- [x] Create `supabase/seed.sql` with initial food categories, allergen tags, measurement units, meal conversion rates, and Dhaka/pilot city areas.

### Backend API Foundation (`apps/api` — Modular Monolith)
- [x] Scaffold NestJS application with `@nestjs/platform-fastify` and structure `src/modules/<feature>` with `<feature>.module.ts`, `<feature>.controller.ts`, and `<feature>.service.ts` (no repository layer).
- [x] Configure `DatabaseModule` providing direct database query & transaction access to module services.
- [x] Implement reusable `ZodValidationPipe` in `src/common/pipes/zod-validation.pipe.ts` to validate request bodies/queries against `@shareplate/validations` schemas.
- [x] Configure environment variable validation with Zod (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `PORT`, `CORS_ORIGIN`, `SENTRY_DSN`).
- [x] Configure security middleware: `@fastify/helmet`, CORS, `@nestjs/throttler` (rate limiting per IP and user ID).
- [x] Configure Swagger/OpenAPI documentation at `/api/docs` with Bearer JWT auth support and `/api/v1` global prefix.
- [x] Implement `SupabaseAuthGuard` to validate Supabase JWTs on incoming requests and attach `req.user` (`id`, `role`, `status`).
- [x] Implement `RolesGuard` and `@Roles()` decorator for RBAC enforcement.
- [x] Implement global exception filter returning standardized JSON errors (`statusCode`, `errorCode`, `message`, `details`, `timestamp`).
- [x] Add `/api/v1/health` readiness and liveness check endpoint verifying DB connectivity.

### Frontend Web Foundation (`apps/web`)
- [x] Scaffold Next.js App Router project with TypeScript, Tailwind CSS, and `vitest.config.mts`, importing `@shareplate/validations` and `@shareplate/common`.
- [x] Set up `src/lib/config/` (`api.config.ts`, `api-error.config.ts`, `env.config.ts`, `query-client.config.ts`, `supabase.config.ts`) and `src/lib/constants/` (`endpoints.constants.ts`, `query-keys.constants.ts`, `routes.constants.ts`, `roles.constants.ts`, `nav.constants.ts`, `storage-keys.constants.ts`).
- [x] Set up `src/lib/stores/` (`session.store.ts`, `ui.store.ts`) and `src/lib/storages/local.storage.ts`.
- [x] Build base UI primitives in `src/lib/ui/*.ui.tsx` (`button.ui.tsx`, `card.ui.tsx`, `dialog.ui.tsx`, `form.ui.tsx`, `input.ui.tsx`, `select.ui.tsx`, `table.ui.tsx`, `tabs.ui.tsx`, `sonner.ui.tsx`, etc.).
- [x] Build reusable common components in `src/lib/components/common/*.component.tsx` (`can.component.tsx`, `require-permission.component.tsx`, `data-table.component.tsx`, `page-header.component.tsx`, `empty-state.component.tsx`, `error-state.component.tsx`, `loading-skeleton.component.tsx`, `form-text-field.component.tsx`, `form-select-field.component.tsx`, `form-textarea-field.component.tsx`, `view-toggle.component.tsx`).
- [x] Build app shell components in `src/lib/components/shell/*.component.tsx` (`app-shell.component.tsx`, `sidebar.component.tsx`, `topbar.component.tsx`, `mobile-nav.component.tsx`, `notifications-bell.component.tsx`, `language-switcher.component.tsx`, `user-menu.component.tsx`) and role dashboard switcher in `src/lib/components/dashboard/dashboard-switch.component.tsx` (`UI-1`, `UI-2`, `UI-5`).
- [x] Implement `src/proxy.ts` for route protection and role redirection, and `src/lib/hooks/use-idle-timeout.hook.ts` for 30-minute inactivity auto-logout (`NFR-09`).
- [x] Set up English (`en`) and Bangla (`bn`) localization files and switcher (`UI-5`, `NFR-21`).

---

## 6. Testing & Acceptance Criteria

### Unit Tests
- [x] Schemas in `packages/validations` validate valid payloads, reject malformed payloads, and export accurate TypeScript types.
- [x] Utilities and constants in `packages/common` pass unit tests.
- [x] `ZodValidationPipe` in `apps/api` rejects invalid DTO payloads with `400 Bad Request` and structured field-level Zod errors.
- [x] `SupabaseAuthGuard` rejects expired, missing, or tampered JWTs with `401 Unauthorized`.
- [x] `RolesGuard` rejects users whose role does not match the route `@Roles()` with `403 Forbidden`.
- [x] File upload validator rejects files > 5 MB (images) or > 10 MB (docs) and disallowed MIME types (`NFR-10`).

### Integration & Security Tests
- [x] `GET /api/v1/health` returns `200 OK` with database status `up`.
- [x] Rate limiter returns `429 Too Many Requests` when threshold is exceeded (`NFR-11`).
- [x] Verify RLS is enabled on every public table via automated pg_tables inspection query (`rowsecurity = true`).

### Frontend & Accessibility Tests
- [x] Language switcher toggles UI copy between English (`en`) and Bangla (`bn`) without losing page state (`UI-5`).
- [x] Inactivity timer triggers sign-out after 30 minutes of simulated inactivity (`NFR-09`).
- [x] Automated `axe-core` Playwright check passes zero WCAG 2.2 AA violations on layout shells (`NFR-16`).
