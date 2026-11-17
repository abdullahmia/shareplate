# Shareplat – Food Donation Coordination: Software Requirements Specification

Nov 18, 2026 · Abdullah Mia

## 1. Introduction

Shareplat is a web platform that connects surplus-food donors with verified recipient organizations, so edible food reaches people in need before it spoils. This SRS defines what version 1.0 must do, who it serves and the limits it works within.

### 1.1 Purpose

This document specifies the functional and non-functional requirements of Shareplat. It is the shared reference for the product owner, designers, developers and testers, and the baseline for acceptance testing.

### 1.2 Scope

Shareplat will let donors post food offers and let recipients claim and collect them, with live status tracking, notifications, ratings and reporting.

**In scope (v1.0)**

- Responsive web application (desktop and mobile browsers)
- Role-based accounts: Donor, Recipient Organization, Administrator
- Food listing, claiming and pickup coordination (Recipients collect the food themselves)
- Verification of organizations, notifications, feedback and impact reports
- Admin console for moderation and analytics

**Out of scope (v1.0)**

- Native mobile apps (Shareplat is web-only)
- Monetary donations and online payments
- Volunteer couriers and delivery logistics (courier delivery is planned for v1.1), cold-chain fleets or warehousing
- Integration with government or municipal systems

### 1.3 Objectives

- Cut the time from a food listing to a confirmed claim to under 30 minutes for most listings.
- Reduce edible food waste from participating donors.
- Make every handover traceable: who gave, who received, when and where.
- Keep food safe through mandatory safety details and expiry rules.

### 1.4 Definitions, Acronyms and Abbreviations

| Term | Meaning |
| --- | --- |
| Donor | Individual, restaurant, hotel, caterer, grocery store, event host or company offering surplus food |
| Recipient | Verified NGO, charity, orphanage, shelter or community kitchen that claims and collects food |
| Administrator | Shareplat staff member who verifies organizations, moderates content and monitors impact |
| Listing | A donor's offer of food, with quantity, type, safety details, pickup window and location |
| Claim | A recipient's request to receive a listing |
| Handover | Physical transfer of food from Donor to Recipient, confirmed in the system with a one-time code |
| API | The NestJS REST service that holds Shareplat's business rules |
| SRS | Software Requirements Specification |
| OTP | One-time password |
| RBAC | Role-based access control; RLS is Postgres Row Level Security |
| FR / NFR | Functional / Non-functional requirement |

### 1.5 References

- IEEE Std 830-1998 and ISO/IEC/IEEE 29148:2018, recommended practice for requirements specifications
- OWASP Application Security Verification Standard (ASVS)
- WCAG 2.2, Level AA
- Applicable national food-safety and data-protection regulations (to be confirmed with legal counsel)

### 1.6 Document Conventions

Requirements use unique IDs (FR-xx, NFR-xx) and priority labels: **Must** (needed for launch), **Should** (important, can slip) and **Could** (nice to have). Requirements marked v1.1 are deferred. "The system shall" marks a binding requirement.

## 2. Overall Description

Shareplat is a standalone, cloud-hosted web application with two user-facing portals (Donor and Recipient) and one admin console, all built on one shared API and database.

### 2.1 Product Perspective

Shareplat is a new, self-contained system. It is a Next.js web app backed by a NestJS API and Supabase (Postgres, Auth, Realtime and Storage), and relies on external services for maps, email and SMS, but does not replace or extend any existing system. Its core loop is: a donor lists food, a recipient claims it and collects it, and both sides confirm the handover.

### 2.2 Product Functions (summary)

- Registration, login, profile and role management
- Organization verification by administrators
- Food listing creation, editing, expiry and cancellation
- Search, filter and map view of available food
- Claim, approval and scheduling of pickup
- Pickup arrangement and handover confirmation with a one-time code
- Real-time and scheduled notifications (in-app, email, SMS)
- In-app messaging between matched parties
- Ratings, reviews and issue or complaint reporting
- Impact dashboards and exportable reports
- Administrator moderation, user management and audit logs

### 2.3 User Classes and Characteristics

| User class | Typical users | Technical skill | Main goals |
| --- | --- | --- | --- |
| Donor | Restaurants, caterers, hotels, groceries, households, event hosts | Low to medium | Post surplus food quickly, hand it off safely, see impact |
| Recipient | NGOs, orphanages, shelters, community kitchens | Low to medium | Find and claim suitable food, plan pickup, report issues |
| Administrator | Shareplat staff | Medium to high | Verify users, moderate content, resolve disputes, monitor impact |
| Guest | Anyone not signed in | Low | Learn about Shareplat, browse public statistics, register |

### 2.4 Operating Environment

- Client: current and previous major versions of Chrome, Edge, Firefox and Safari; Android and iOS mobile browsers
- Backend: NestJS API (Fastify) in Docker containers, with Supabase (managed Postgres, Auth, Realtime and Storage), preferably in the Singapore region; Next.js frontend in a container or on a Node-capable host
- Network: works on 3G-class mobile connections; core pages stay usable on low bandwidth

### 2.5 Design and Implementation Constraints

- Food safety rules limit what may be listed: no opened or visibly spoiled food, and every listing must show a prepared-at or expiry time.
- Personal data must be protected under applicable data-protection law; exact donor addresses are visible only to the matched recipient.
- The product is web-only, with no native mobile app, so every page must work well in phone browsers. The interface must support English and Bangla, with room to add languages.
- The system shall be a TypeScript monorepo (Next.js frontend, NestJS API) that uses Supabase for Postgres, Auth, Realtime and Storage, and shall keep data in standard Postgres to limit vendor lock-in.

### 2.6 Assumptions and Dependencies

- Donors and recipients have a smartphone or computer with internet access.
- Recipient organizations can supply documents for verification (registration certificate or equivalent).
- Supabase and third-party services (maps, SMS gateway, email provider) stay available and affordable within the chosen plan limits.
- Recipients arrange their own transport to collect food; Shareplat provides no vehicles or couriers in v1.0.
- Shareplat facilitates donation but does not itself inspect or guarantee food; donors remain responsible for food safety, stated in the Terms of Use.
- Assumed launch context is a single city (for example Dhaka) with times in the local time zone; this is an open question (Section 9).

## 3. System Features and Functional Requirements

Shareplat v1.0 has ten feature modules and 58 functional requirements; 4 of them (FR-30, FR-31, FR-32 and FR-36) belong to the Volunteer role and are deferred to v1.1. Priority: M = Must, S = Should, C = Could.

### 3.1 User Management and Authentication

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-01 | The system shall let users register as a Donor or Recipient with name, email or phone, and password. | M |
| FR-02 | The system shall verify email or phone through a one-time password before activating an account. | M |
| FR-03 | The system shall support login, logout and password reset. | M |
| FR-04 | The system shall enforce role-based access control so each role sees only its permitted pages and data. | M |
| FR-05 | The system shall let users edit their profile, contact details, address and notification preferences. | M |
| FR-06 | The system shall lock an account for 15 minutes after 5 failed login attempts. | S |
| FR-07 | The system shall let users deactivate their account and request deletion of personal data. | S |
| FR-08 | The system shall support sign-in with a Google account. | C |

### 3.2 Organization Verification

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-09 | The system shall require Recipient organizations to submit registration details and supporting documents. | M |
| FR-10 | The system shall let administrators approve, reject or request more information, with a recorded reason. | M |
| FR-11 | The system shall block unverified Recipients from claiming food. | M |
| FR-12 | The system shall show a "Verified" badge on approved organizations. | S |
| FR-13 | The system shall let business Donors (restaurants, hotels, groceries) optionally verify their business to earn a badge. | S |

### 3.3 Food Listing (Donor)

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-14 | The system shall let a Donor create a listing with title, food category, quantity and unit, description and photos (up to 5). | M |
| FR-15 | Each listing shall include prepared-at time, expiry or best-before time, and a pickup window. | M |
| FR-16 | Each listing shall include dietary and allergen tags (vegetarian, halal, contains nuts, and so on) and storage notes. | M |
| FR-17 | The system shall capture pickup location through map pin or address, and hide the exact address until a claim is approved. | M |
| FR-18 | The system shall let a Donor edit, pause or cancel a listing that has not been picked up. | M |
| FR-19 | The system shall automatically mark a listing Expired when its expiry time passes and remove it from search. | M |
| FR-20 | The system shall let a Donor repeat a past listing as a template. | S |
| FR-21 | The system shall support recurring listings (for example daily from a restaurant). | C |

### 3.4 Discovery and Claiming (Recipient)

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-22 | The system shall show available listings in list and map views, sorted by distance and expiry time. | M |
| FR-23 | The system shall let Recipients filter by category, dietary tags, quantity, distance and pickup time. | M |
| FR-24 | A verified Recipient shall be able to submit a claim for part or all of a listing's quantity. | M |
| FR-25 | The system shall let the Donor accept or decline each claim, or auto-accept the first eligible claim if enabled. | M |
| FR-26 | The system shall reduce a listing's remaining quantity as claims are accepted and close it when quantity reaches zero. | M |
| FR-27 | The system shall let a Recipient cancel a claim before pickup and release the quantity back to the listing. | M |
| FR-28 | The system shall let Recipients save search alerts and notify them of new matching listings. | S |

### 3.5 Pickup and Handover Coordination

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-29 | The system shall let a Recipient arrange collection of an accepted claim within the pickup window and name the person who will collect it. | M |
| FR-33 | The system shall track each claim through the statuses Listed, Claimed, Accepted, Collected and Closed, with Cancelled and Expired as end states. | M |
| FR-34 | The system shall confirm collection with a handover code that the Recipient shows and the Donor enters at pickup. | M |
| FR-35 | The system shall reveal the exact pickup address only to the matched Recipient once the claim is accepted. | M |
| FR-30 | The system shall show open delivery tasks to nearby Volunteers, with pickup point, drop-off area, time window and food details. | v1.1 |
| FR-31 | A Volunteer shall be able to accept a task, and the system shall assign it to the first Volunteer who accepts. | v1.1 |
| FR-32 | The system shall let a Volunteer release an accepted task and re-open it for others. | v1.1 |
| FR-36 | The system shall let a Volunteer share live location during an active task. | v1.1 |

### 3.6 Notifications and Messaging

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-37 | The system shall send in-app notifications for every status change affecting a user. | M |
| FR-38 | The system shall send email notifications for key events (claim received, claim accepted, delivery complete). | M |
| FR-39 | The system shall send SMS for time-critical events (pickup reminder, claim accepted). | S |
| FR-40 | The system shall send a reminder to the Donor and Recipient 1 hour before a pickup window opens. | S |
| FR-41 | The system shall provide in-app messaging between parties of an accepted claim, available until 24 hours after closure. | S |
| FR-42 | The system shall let users set which channels they receive per event type. | S |

### 3.7 Ratings, Feedback and Issue Reporting

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-43 | The system shall let parties of a completed handover rate each other from 1 to 5 and leave a short comment. | S |
| FR-44 | The system shall let a Recipient report a food-quality or safety problem with photos. | M |
| FR-45 | The system shall let any user report a no-show, misconduct or inappropriate listing. | M |
| FR-46 | The system shall let administrators review reports, warn, suspend or ban users and record the outcome. | M |
| FR-47 | The system shall show an average rating and completed-handover count on public profiles. | S |

### 3.8 Impact Tracking and Reporting

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-48 | The system shall record each completed handover with quantity, category, date, donor and recipient. | M |
| FR-49 | The system shall give each user a dashboard of their own history and totals (meals or kilograms shared, handovers completed). | S |
| FR-50 | The system shall estimate meals served from quantity and unit using a configurable conversion table. | S |
| FR-51 | The system shall let Donors download a donation receipt or summary (PDF) for a chosen period. | C |
| FR-52 | The system shall show public aggregate statistics on the home page. | S |

### 3.9 Administration

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-53 | The system shall give administrators a console to search, view, suspend and reactivate users. | M |
| FR-54 | The system shall let administrators view, edit or remove any listing. | M |
| FR-55 | The system shall give administrators an analytics dashboard with listings, claims, completion rate, average time-to-claim and active users, filterable by date and area. | S |
| FR-56 | The system shall keep an audit log of administrator actions and verification decisions. | M |
| FR-57 | The system shall let administrators manage configurable lists (food categories, allergen tags, units, areas). | S |

### 3.10 Content and Public Pages

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-58 | The system shall provide public pages for About, How it works, Food-safety guidelines, FAQ, Terms of Use, Privacy Policy and Contact. | M |

## 4. External Interface Requirements

Shareplat talks to people through a responsive web interface and to four kinds of outside services through documented APIs.

### 4.1 User Interfaces

- **UI-1:** The interface shall be responsive from 360 px phone screens to wide desktop screens, designed mobile-first.
- **UI-2:** Each role shall have a clear home screen: Donor (post food, my listings), Recipient (browse, my claims), Administrator (queue, analytics).
- **UI-3:** A donor shall be able to post a listing in no more than 3 screens or steps.
- **UI-4:** Status, errors and confirmations shall appear as plain-language messages next to the action that caused them.
- **UI-5:** The interface shall be available in English and Bangla, switchable at any time, and shall use a consistent colour and icon system with visible status badges.
- **UI-6:** Destructive actions (cancel claim, delete listing) shall ask for confirmation.

### 4.2 Hardware Interfaces

Shareplat has no direct hardware interfaces. It uses the device camera (photo upload) and location sensor (nearby listings) through browser permissions, and shall keep working when the user denies them by offering manual address and file upload.

### 4.3 Software Interfaces

| Service | Purpose | Notes |
| --- | --- | --- |
| Supabase Auth | Registration, login, email and phone OTP, Google sign-in, sessions | Phone OTP needs a third-party SMS provider configured in Supabase; the NestJS API verifies its JWTs |
| Supabase Postgres (with PostGIS) | All application data and nearby-listing queries | Written by the NestJS API; protected by Row Level Security |
| Supabase Realtime | Live claim and status updates, chat | Browser subscribes; Row Level Security limits what each user receives |
| Supabase Storage | Listing photos and verification documents | Private buckets with signed, expiring links; listing photos may use a public bucket |
| Maps and geocoding API | Map view, address search, distance calculation | Provider to be chosen (Google Maps, Mapbox or OpenStreetMap-based) |
| Email service | Verification, notifications, receipts | Transactional email provider called by the NestJS API |
| SMS gateway | OTP and time-critical alerts | Local gateway recommended for delivery rates and cost |
| Web push service | Browser push notifications | Standard Web Push protocol |

### 4.4 Communication Interfaces

- All traffic shall use HTTPS with TLS 1.2 or higher.
- The frontend shall call a versioned REST API (JSON over HTTPS) served by NestJS for all business actions, documented with OpenAPI; the browser shall use the Supabase client only to sign in and to subscribe to real-time updates.
- Real-time updates (new claims, status changes, chat) shall use Supabase Realtime, with polling as a fallback.

## 5. Non-Functional Requirements

Targets below are starting values for a single-city launch; confirm them with stakeholders before sign-off.

| ID | Category | Requirement | Priority |
| --- | --- | --- | --- |
| NFR-01 | Performance | Pages shall load in under 3 seconds on a 3G-class connection (95th percentile) for the main flows. | M |
| NFR-02 | Performance | API responses for search and listing actions shall return within 500 ms at the 95th percentile under normal load. | M |
| NFR-03 | Performance | New claims and status changes shall reach affected users in under 5 seconds. | S |
| NFR-04 | Scalability | The system shall support 5,000 registered users and 500 concurrent users at launch, and scale horizontally to 10 times that. | M |
| NFR-05 | Availability | The system shall be available 99.5% of each month, excluding announced maintenance. | M |
| NFR-06 | Reliability | Automated daily database backups shall be kept for 30 days (subject to the Supabase plan), with a recovery point of 24 hours or less and a recovery time of 4 hours or less. | M |
| NFR-07 | Security | Passwords shall be handled by Supabase Auth (hashed with bcrypt); the application shall never store or log them in plain text. | M |
| NFR-08 | Security | The system shall protect against the OWASP Top 10 risks, including injection, cross-site scripting, cross-site request forgery and broken access control. | M |
| NFR-09 | Security | Sessions shall use Supabase Auth JWTs with short-lived access tokens and refresh-token rotation. The NestJS API shall verify every token and check the user's role, and the interface shall sign users out after 30 minutes of inactivity. | M |
| NFR-10 | Security | Uploaded files shall be limited to approved types and a maximum size of 5 MB per image and 10 MB per document, and scanned or validated before storage. | M |
| NFR-11 | Security | Requests shall be rate-limited per user and IP address to limit abuse, spam listings and OTP flooding. | S |
| NFR-12 | Privacy | Personal data shall be collected only as needed; exact addresses, phone numbers and verification documents shall be visible only to those who need them, enforced with Row Level Security policies on every table and private storage buckets. | M |
| NFR-13 | Privacy | The system shall record consent to the Terms of Use and Privacy Policy at registration. | M |
| NFR-14 | Privacy | Personal data shall be deleted or anonymised within 30 days of a confirmed deletion request, except records required by law or for dispute resolution. | S |
| NFR-15 | Usability | A first-time donor shall be able to post a listing without training in under 3 minutes. | M |
| NFR-16 | Accessibility | The web interface shall meet WCAG 2.2 Level AA (keyboard use, contrast, labels, screen-reader support). | S |
| NFR-17 | Compatibility | The system shall work on the two latest major versions of Chrome, Edge, Firefox and Safari, and on Android 9+ and iOS 15+ browsers. | M |
| NFR-18 | Maintainability | Code shall be TypeScript throughout in one Turborepo monorepo with shared types, follow a documented style, have at least 70% automated test coverage on core logic, and run lint, type-check and tests in a CI pipeline on every change. | S |
| NFR-19 | Maintainability | Configuration (API keys, thresholds, units, categories) shall be changeable without code changes. | S |
| NFR-20 | Auditability | Security-relevant and administrative events shall be logged with user, time and action, and retained for at least 1 year. | M |
| NFR-21 | Localization | All user-facing text shall live in language files so languages can be added without code changes; dates and times shall display in the user's local time zone. | M |
| NFR-22 | Legal and safety | The system shall display food-safety guidelines at listing creation and require donors to confirm that the food is safe and fresh. | M |
| NFR-23 | Observability | The system shall provide monitoring, error tracking and alerts for outages and failure spikes. | S |

## 6. Data Requirements

The data model centres on the Listing, which a Claim links to a Recipient.

### 6.1 Core Entities

| Entity | Key attributes | Relationships |
| --- | --- | --- |
| User | id (same as the Supabase Auth user), name, email, phone, role, status, language, created at | One role per user (Donor, Recipient or Admin); creates listings or claims |
| Organization | id, name, type, registration number, address, documents, verification status | Belongs to one or more Users; verified by an Administrator |
| Listing | id, donor, title, category, quantity, unit, remaining quantity, allergen tags, prepared at, expires at, pickup window, location, status, photos | Belongs to a Donor; has many Claims |
| Claim | id, listing, recipient, quantity, status, handover code, collection contact, created at | Belongs to a Listing and a Recipient |
| Notification | id, user, type, channel, content, read, sent at | Belongs to a User |
| Message | id, claim, sender, text, sent at | Belongs to a Claim |
| Rating | id, claim, rater, rated user, score, comment | Belongs to a Claim |
| Report | id, reporter, target (user or listing), reason, evidence, status, outcome | Handled by an Administrator |
| Audit Log | id, actor, action, target, time | Written by the system |
| Reference data | food categories, allergen tags, units, areas, meal conversion rates | Managed by Administrators |

### 6.2 Data Rules

- A Listing's remaining quantity shall never go below zero or exceed the posted quantity.
- A Listing shall not accept claims after its expiry time or once it is paused, cancelled or fully claimed.
- Each Claim shall have exactly one handover code, usable once.
- Ratings are allowed only for closed handovers, one per party per handover.
- Deleting a user shall anonymise personal fields but keep handover records needed for statistics and dispute history.

### 6.3 Retention

| Data | Retention |
| --- | --- |
| Account and profile data | While the account is active, then per the deletion policy (NFR-14) |
| Verification documents | 1 year after approval or rejection, then deleted |
| Listings and claims | 3 years for reporting, then anonymised |
| Messages | 90 days after closure |
| Audit logs | At least 1 year |
| Backups | 30 days |

## 7. Use Cases and Key Workflows

Every food donation follows one path: list, claim, accept, collect, confirm.

### 7.1 Use Case Summary

| ID | Use case | Primary actor | Related requirements |
| --- | --- | --- | --- |
| UC-01 | Register and verify an organization | Recipient, Administrator | FR-01 to FR-03, FR-09 to FR-11 |
| UC-02 | Post a food listing | Donor | FR-14 to FR-19 |
| UC-03 | Find and claim food | Recipient | FR-22 to FR-27 |
| UC-04 | Review and accept a claim | Donor | FR-25, FR-26 |
| UC-05 | Collect food and confirm handover | Recipient, Donor | FR-29, FR-33 to FR-35 |
| UC-06 | Report a problem | Recipient, any user | FR-44 to FR-46 |
| UC-07 | Moderate and review impact | Administrator | FR-53 to FR-57 |

### 7.2 Main Scenario: Donate and Collect Food (UC-02 to UC-05)

**Actors:** Donor, Recipient. **Precondition:** both are registered and signed in; the Recipient is verified.

1. The Donor creates a listing with food details, expiry time, pickup window and location, and confirms it is safe (FR-14 to FR-17, NFR-22).
2. The system publishes the listing and notifies matching Recipients nearby (FR-28, FR-37).
3. A Recipient opens the listing, chooses a quantity and submits a claim (FR-24).
4. The Donor accepts the claim; the system reduces the remaining quantity and shares the exact address with the Recipient (FR-25, FR-26, FR-35).
5. The Recipient arrives within the pickup window and shows the handover code; the Donor hands over the food and enters the code (FR-29, FR-34).
6. The system marks the claim Collected, then Closed once the code is confirmed (FR-33).
7. The system records the handover, updates impact totals and invites both sides to rate (FR-43, FR-48).

**Alternative flows**

- **No claim before expiry:** the listing expires automatically and the Donor is notified (FR-19).
- **Donor declines the claim:** the quantity stays available and the Recipient is notified (FR-25).
- **Recipient cancels:** the quantity returns to the listing and the Donor is notified (FR-27).
- **Recipient misses the pickup window:** the claim is cancelled and the quantity returns to the listing if it has not expired.
- **Food unsuitable on collection:** the Recipient reports it with photos and an Administrator reviews it (FR-44, FR-46).

### 7.3 Handover Lifecycle

The diagram below shows the allowed statuses of a claimed donation and who moves it forward.

```mermaid
flowchart LR
    A["Listed<br/>by Donor"] --> B["Claimed<br/>by Recipient"]
    B --> C["Accepted<br/>by Donor"]
    C --> D["Collected<br/>by Recipient"]
    D --> E["Closed<br/>by system, after the code is confirmed"]
    A -- "not claimed" --> X["Expired<br/>by system"]
    B -- "before collection" --> Y["Cancelled"]
    C -- "before collection" --> Y
```

A listing moves left to right as each party confirms its step; unclaimed food expires and a claim can be cancelled before pickup (FR-19, FR-27, FR-33).

## 8. Proposed Technology Stack and Architecture

The stack is TypeScript end to end: Next.js, Tailwind CSS, Zustand and TanStack Query on the frontend; NestJS on Fastify with Supabase (Postgres, Auth, Realtime, Storage) on the backend; Turborepo and Docker for tooling. Choices still open are the map provider and the data-access layer.

### 8.1 Architecture Overview

Shareplat is a TypeScript monorepo managed with Turborepo, holding two apps: a Next.js web app and a NestJS API running on Fastify. The browser calls the API for every business action, such as posting a listing or claiming food. Supabase supplies the managed Postgres database, Auth, Realtime and Storage. The browser talks to Supabase directly only to sign in and to receive live updates, which Row Level Security protects. The API holds the business rules and the secret keys, and calls outside services for maps, email and SMS. Both apps ship as Docker images.

```mermaid
flowchart TD
    B["Browsers: Donor, Recipient and Admin"] -->|HTTPS| W["Next.js web app: Tailwind CSS, Zustand, TanStack Query"]
    W -->|"REST, JSON over HTTPS"| API
    W -->|"sign-in, live updates"| SB
    subgraph API["NestJS API (Fastify)"]
        A1["Business rules and role checks<br/>Claim transactions, scheduled jobs<br/>Holds the Supabase service key"]
    end
    subgraph SB["Supabase (RLS on every table)"]
        S1["Auth"]
        S2["Postgres"]
        S3["Realtime"]
        S4["Storage"]
    end
    API -->|"reads and writes"| SB
    API --> X["External services: Maps, email, SMS, web push"]
```

The browser calls the NestJS API for business actions and uses Supabase directly only to sign in and receive live updates; the API reads and writes Supabase and calls outside services.

### 8.2 Recommended Technologies

| Layer | Option | Reason |
| --- | --- | --- |
| Frontend | Next.js with TypeScript and Tailwind CSS | Responsive web app with server rendering for a fast first load |
| Client state and data | Zustand for UI state, TanStack Query for server data | Simple UI state; cached and refetched API data |
| Backend API | NestJS on Fastify, TypeScript | Structured modules, guards for roles, fast HTTP layer |
| Database | Supabase Postgres with PostGIS | Relational integrity, distance queries for nearby listings, Row Level Security |
| Authentication | Supabase Auth | Email, phone OTP and Google sign-in; NestJS verifies its JWTs |
| Real-time | Supabase Realtime | Live claim and status updates and chat, subscribed to from the browser |
| File storage | Supabase Storage | Photos and documents with signed links and access policies |
| Scheduled jobs | NestJS scheduler (or `pg_cron`) | Expire listings, send reminders, release missed pickups |
| Maps | Leaflet with OpenStreetMap, or Google Maps | Low-cost option versus richer data |
| Notifications | Email API, local SMS gateway, Web Push | Reliable multi-channel delivery |
| Monorepo and builds | Turborepo | Shared types and config, cached builds, one CI pipeline |
| Containers and delivery | Docker, GitHub Actions CI/CD, Supabase CLI migrations | Same image locally and in production; repeatable deployments |
| Monitoring | Sentry plus Supabase logs and uptime monitoring | Error tracking and outage alerts (NFR-23) |

### 8.3 Key Design Decisions

- **Business rules in the API:** NestJS checks every action against the user's role and the data; claim acceptance runs in one database transaction so two Recipients cannot claim the same remaining quantity.
- **Row Level Security as a second lock:** every table has policies per role, so a bug in one layer does not expose data; exact addresses sit in a separate table readable only by the Donor and the matched Recipient after acceptance (FR-17, FR-35).
- **Keys stay server-side:** the Supabase service-role key lives only in the NestJS API, never in the browser.
- **Shared types:** a shared Turborepo package holds request and response types and validation schemas used by both apps.
- **Migrations in version control:** schema and policies are managed with Supabase CLI migrations and tested in a staging project before release.
- **Configuration over code:** categories, units, allergen tags and meal conversion rates live in the database.
- **Portability:** use standard Postgres features so the database can move to self-hosted Postgres later if needed.

## 9. Release Plan, Risks and Open Questions

Release the Must requirements first as an MVP, pilot in one city, then add Should and Could items from real feedback.

### 9.1 Release Plan

| Release | Scope | Exit criteria |
| --- | --- | --- |
| MVP (v1.0) | All Must requirements for Donor, Recipient and Admin: accounts, verification, listings, claims, self-pickup with handover codes, in-app and email notifications, reports, admin console | A pilot with real donors and recipient organizations completes 50 handovers with no critical defects |
| v1.1 | Should requirements (SMS, search alerts, ratings, messaging, impact dashboards, recurring listings) and the Volunteer role with courier delivery (FR-30, FR-31, FR-32, FR-36) | Targets from Section 1.3 are measured; the pilot shows demand for courier delivery |
| v2.0 | Could requirements and growth: receipts, Google sign-in, more cities and languages | Decided from pilot results |

### 9.2 Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Unsafe or spoiled food reaches recipients | Harm to people, loss of trust | Mandatory safety confirmation, expiry rules, photo evidence, reports, quick suspension of offenders |
| Too few donors or recipients at launch | Listings expire unclaimed | Launch in one dense area, recruit partner NGOs and restaurants first |
| Recipients without transport cannot collect food | Some recipients are excluded and listings expire | Onboard NGOs and kitchens with their own vehicles or staff first; add Volunteer couriers in v1.1 |
| Fake organizations or donors | Misuse of food, scams | Document verification, admin review, ratings, rate limits |
| Privacy leak of addresses or phones | Safety and legal exposure | Reveal details only after acceptance, access control, audit logs |
| Row Level Security mistake exposes data | Privacy breach | Policies for every table, tests per role, separate address table, review before each release |
| No-shows by recipients | Wasted food | Reminders, ratings, release the quantity back to the listing after a missed pickup window, warnings and suspensions |
| Supabase plan limits or outage | Slowdowns or downtime | Choose the Singapore region, monitor usage, upgrade before launch, keep standard Postgres so migration stays possible |
| API or container outage | Service unavailable | Health checks, monitoring and alerts, Docker images tested in staging, rollback through CI/CD |
| SMS or maps costs exceed budget | Feature cuts | Start with email and open maps, use SMS for critical events only |
| Unclear legal liability for donated food | Legal claims | Terms of Use and legal review before launch, with donor responsibility for food safety |

### 9.3 Open Questions

- [ ] Which city or region is the launch area, and which languages are required beyond English and Bangla?
- [ ] Will individual households be allowed to donate, or only businesses and events at first?
- [ ] Are recipients limited to verified organizations, or may individuals in need claim directly?
- [ ] What food-safety and liability rules apply, and who reviews the Terms of Use?
- [ ] Will Volunteer couriers be added in v1.1, and if so, what vetting (ID or background check) is needed?
- [ ] Which Supabase plan and region fit the budget, which data-access layer will NestJS use with Postgres (for example Prisma, Drizzle or the Supabase client), and which map and SMS providers work well locally?
- [ ] Is the project a student, NGO or commercial effort, and what are the budget, deadline and hosting for the Docker containers?

### 9.4 Approvals

| Role | Name | Date | Signature |
| --- | --- | --- | --- |
| Product owner | | | |
| Technical lead | | | |
| Stakeholder representative | | | |
