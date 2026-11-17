# Shareplat — Spec-Driven Development (SDD) Index & Roadmap

**Source Document:** [docs/srs.md](../docs/srs.md)  
**Version:** 1.0  
**Architecture:** Turborepo Monorepo · Next.js (App Router, Tailwind CSS, Zustand, TanStack Query) · NestJS (Fastify, Modular Monolith — Controller + Service, no repository layer) · Shared Packages (`packages/validations`, `packages/common`, `packages/config`) · Supabase (Postgres + PostGIS, Auth, Realtime, Storage)

---

## 1. Project Analysis Summary

**Shareplat** is a responsive web platform connecting surplus-food **Donors** (restaurants, hotels, caterers, groceries, households) with verified **Recipient Organizations** (NGOs, orphanages, shelters, community kitchens), overseen by **Administrators**.

### Core Value Loop
1. **Verify:** Recipient organizations register and upload verification documents; Admins verify and approve them.
2. **List:** Donors post surplus food with safety details, dietary/allergen tags, prepared/expiry times, pickup window, and map location (exact address hidden initially).
3. **Discover & Claim:** Verified Recipients browse nearby listings via list/map views (PostGIS), filter by need, and claim partial or full quantities.
4. **Coordinate & Handover:** Donor accepts the claim (atomically deducting remaining quantity and revealing the exact pickup address). Recipient collects the food and presents a one-time **Handover Code**; Donor enters the code to confirm collection and close the handover.
5. **Track & Moderate:** Both sides rate the handover, impact metrics (meals/kg shared) update automatically, and Admins monitor analytics, moderate reports, and maintain audit logs.

---

## 2. Specification Modules (`/specs`)

Each specification file contains:
- **Requirements** (Functional, Non-Functional, UI, and Data Rules)
- **Data Model & RLS Policies** (Tables, fields, constraints, Postgres Row Level Security)
- **API Contracts** (NestJS REST endpoints, DTOs, business rules)
- **Frontend Views & Components** (Next.js routes, state, mobile-first UX)
- **Implementation Todo List** (Actionable step-by-step developer checklist)
- **Testing Strategy & Acceptance Criteria** (Unit, Integration, RLS, and E2E test cases)

| Spec File | Module / SRS Section | Requirements Covered | MVP Priority |
| --- | --- | --- | --- |
| [01-foundation-and-architecture.md](./01-foundation-and-architecture.md) | Sec 2, 4, 5, 6, 8 — Monorepo, DB, Auth, i18n, NFRs | NFR-01 to NFR-23, UI-1 to UI-6 | Phase 0 (Foundation) |
| [02-user-management-and-auth.md](./02-user-management-and-auth.md) | Sec 3.1 — User Management & Authentication | FR-01 to FR-08 | Phase 1 (Core Auth) |
| [03-organization-verification.md](./03-organization-verification.md) | Sec 3.2 — Organization Verification | FR-09 to FR-13 | Phase 1 (Trust & Verification) |
| [04-food-listing.md](./04-food-listing.md) | Sec 3.3 — Food Listing (Donor) | FR-14 to FR-21 | Phase 2 (Core Marketplace) |
| [05-discovery-and-claiming.md](./05-discovery-and-claiming.md) | Sec 3.4 — Discovery & Claiming (Recipient) | FR-22 to FR-28 | Phase 2 (Core Marketplace) |
| [06-pickup-and-handover.md](./06-pickup-and-handover.md) | Sec 3.5 — Pickup & Handover Coordination | FR-29 to FR-36 | Phase 2 (Core Marketplace) |
| [07-notifications-and-messaging.md](./07-notifications-and-messaging.md) | Sec 3.6 — Notifications & Messaging | FR-37 to FR-42 | Phase 3 (Communication) |
| [08-ratings-feedback-and-reporting.md](./08-ratings-feedback-and-reporting.md) | Sec 3.7 — Ratings, Feedback & Issue Reporting | FR-43 to FR-47 | Phase 3 (Trust & Safety) |
| [09-impact-tracking-and-reporting.md](./09-impact-tracking-and-reporting.md) | Sec 3.8 — Impact Tracking & Reporting | FR-48 to FR-52 | Phase 4 (Impact & Admin) |
| [10-administration.md](./10-administration.md) | Sec 3.9 — Administration | FR-53 to FR-57 | Phase 4 (Impact & Admin) |
| [11-content-and-public-pages.md](./11-content-and-public-pages.md) | Sec 3.10 — Content & Public Pages | FR-58, UI-5, NFR-16, NFR-21 | Phase 4 (Public Launch) |

---

## 3. Recommended Build Order (Phased SDD Workflow)

```mermaid
flowchart TD
    P0["01. Foundation & Architecture<br/>(Turborepo, Supabase, NestJS Modular Monolith, Next.js, packages/validations & common)"]
    P1A["02. User Management & Auth<br/>(FR-01..08)"]
    P1B["03. Organization Verification<br/>(FR-09..13)"]
    P1C["11. Public Pages & Reference Data<br/>(FR-57, FR-58)"]
    P2A["04. Food Listing (Donor)<br/>(FR-14..21)"]
    P2B["05. Discovery & Claiming (Recipient)<br/>(FR-22..28)"]
    P2C["06. Pickup & Handover<br/>(FR-29..36)"]
    P3A["07. Notifications & Messaging<br/>(FR-37..42)"]
    P3B["08. Ratings & Issue Reporting<br/>(FR-43..47)"]
    P4A["09. Impact Tracking & Reporting<br/>(FR-48..52)"]
    P4B["10. Administration Console<br/>(FR-53..57)"]

    P0 --> P1A
    P1A --> P1B
    P1A --> P1C
    P1B --> P2A
    P2A --> P2B
    P2B --> P2C
    P2C --> P3A
    P2C --> P3B
    P2C --> P4A
    P3B --> P4B
    P4A --> P4B
```

---

## 4. Release Milestones

1. **MVP (v1.0 — Must Requirements):**
   - Complete all `[Must]` items across Specs `01` through `11`.
   - Target exit criteria: 50 completed handovers in pilot city with zero critical defects, <500ms p95 API latency, and 100% RLS coverage on sensitive tables.
2. **Release v1.1 (Should + Volunteer Courier Requirements):**
   - Complete `[Should]` items (SMS alerts, saved search alerts, in-app chat, mutual ratings, recurring templates, user impact dashboards).
   - Enable Volunteer Courier workflows (`FR-30`, `FR-31`, `FR-32`, `FR-36`) in Spec `06`.
3. **Release v2.0 (Could Requirements):**
   - Google OAuth (`FR-08`), Recurring scheduled listings (`FR-21`), PDF Donation Receipts (`FR-51`), multi-city expansion.
