# Shareplat – Food Donation Coordination: Software Requirements Specification

Nov 18, 2026 · Abdullah Mia · Revised Dec 10, 2026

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
- Public information pages, public impact statistics and a contact form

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
| Handover | Physical transfer of food from Donor to Recipient, confirmed when the Donor enters the Recipient's six-digit, single-use handover code |
| Area | An administrator-managed neighbourhood, such as Dhanmondi, that each listing belongs to; used to filter analytics and as a fallback map pin |
| Approximate location | The centre of the roughly 500 m grid cell that contains a pickup point; search and the map use it, so the exact address stays private until a claim is accepted |
| Handover ledger | The permanent record of each completed handover, with its estimated meals and kilograms |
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
- Shareplat module specifications: [specs/00-index.md](../specs/00-index.md) and the eleven module specs it lists, which trace these requirements to each module's design and acceptance criteria

### 1.6 Document Conventions

Requirements use unique IDs (FR-xx, NFR-xx) and priority labels: **Must** (needed for launch), **Should** (important, can slip) and **Could** (nice to have). Requirements marked v1.1 are deferred. "The system shall" marks a binding requirement. Section 9.1 lists the requirements the current build does not yet fully meet.

### 1.7 Revision History

| Revision | Date | Changes |
| --- | --- | --- |
| 1 | Nov 18, 2026 | First version, written before development |
| 2 | Dec 10, 2026 | Brought in line with the v1.0 build: requirements and business rules refined to match it, data model and status lifecycles corrected, technology and deployment choices recorded, build status and known gaps added (Section 9.1), answered questions closed |

## 2. Overall Description

Shareplat is a standalone, cloud-hosted web application with two user-facing portals (Donor and Recipient) and one admin console, all built on one shared API and database.

### 2.1 Product Perspective

Shareplat is a new, self-contained system. It is a Next.js web app backed by a NestJS API and Supabase (Postgres, Auth, Realtime and Storage), and relies on external services for map tiles (OpenStreetMap), email (Resend) and SMS (gateway not yet chosen), but does not replace or extend any existing system. Its core loop is: a donor lists food, a recipient claims it and collects it, and both sides confirm the handover.

### 2.2 Product Functions (summary)

- Registration, login, profile and role management
- Organization verification by administrators
- Food listing creation, editing, pausing, expiry and cancellation, with templates and recurring listings
- Search, filter and map view of available food, with saved search alerts
- Claim, approval and scheduling of pickup
- Pickup arrangement and handover confirmation with a one-time code
- Real-time and scheduled notifications (in-app, email, SMS)
- In-app messaging between matched parties
- Ratings, reviews, public profiles and issue or complaint reporting
- Impact dashboards, public statistics and a downloadable donation summary (PDF)
- Administrator moderation, user management, reference data and audit logs
- Public information pages and a contact form
### 2.3 User Classes and Characteristics

| User class | Typical users | Technical skill | Main goals |
| --- | --- | --- | --- |
| Donor | Restaurants, caterers, hotels, groceries, households, event hosts | Low to medium | Post surplus food quickly, hand it off safely, see impact |
| Recipient | NGOs, orphanages, shelters, community kitchens | Low to medium | Find and claim suitable food, plan pickup, report issues |
| Administrator | Shareplat staff | Medium to high | Verify users, moderate content, resolve disputes, monitor impact |
| Guest | Anyone not signed in | Low | Learn about Shareplat, browse public statistics, register or contact the team |

### 2.4 Operating Environment

- Client: current and previous major versions of Chrome, Edge, Firefox and Safari; Android and iOS mobile browsers
- Backend: NestJS API (Fastify) and Next.js web app, each shipped as a Docker image that runs on Bun. In production both run on one AWS EC2 host behind a Traefik reverse proxy, which serves them on one domain over HTTPS with Let's Encrypt certificates. Supabase provides managed Postgres, Auth, Realtime and Storage, preferably in the Singapore region
- Network: works on 3G-class mobile connections; core pages stay usable on low bandwidth

### 2.5 Design and Implementation Constraints

- Food safety rules limit what may be listed: no opened or visibly spoiled food, and every listing must show a prepared-at or expiry time.
- Personal data must be protected under applicable data-protection law; exact donor addresses are visible only to the matched recipient.
- The product is web-only, with no native mobile app, so every page must work well in phone browsers. The interface must support English and Bangla, with room to add languages.
- The system shall be a TypeScript monorepo (Next.js frontend, NestJS API), managed with Bun and Turborepo, that uses Supabase for Postgres, Auth, Realtime and Storage, and shall keep data in standard Postgres to limit vendor lock-in.

### 2.6 Assumptions and Dependencies

- Donors and recipients have a smartphone or computer with internet access.
- Recipient organizations can supply documents for verification (registration certificate or equivalent).
- Supabase and third-party services (map tiles, SMS gateway, email provider) stay available and affordable within the chosen plan limits.
- Supabase Auth sends the sign-up and password-reset codes, so the Supabase project needs a production email sender (custom SMTP) and, for phone numbers, an SMS provider.
- Recipients arrange their own transport to collect food; Shareplat provides no vehicles or couriers in v1.0.
- Shareplat facilitates donation but does not itself inspect or guarantee food; donors remain responsible for food safety, stated in the Terms of Use.
- The build is set up for a single-city pilot in Dhaka: the seeded areas are Dhaka neighbourhoods, new areas must lie in Bangladesh, phone fields default to the +880 country code, impact reports and admin analytics count Dhaka calendar days, and recurring listings default to Dhaka time. The launch city is still to be confirmed (Section 9.3).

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
| FR-13 | The system shall let business Donors (restaurants, hotels, caterers, groceries and companies) optionally verify their business to earn a badge. | S |

### 3.3 Food Listing (Donor)

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-14 | The system shall let a Donor create a listing with title, food category, quantity and unit, description and photos (up to 5). | M |
| FR-15 | Each listing shall include prepared-at time, expiry or best-before time, and a pickup window. | M |
| FR-16 | Each listing shall include dietary and allergen tags (vegetarian, halal, contains nuts, and so on) and storage notes. | M |
| FR-17 | The system shall capture the pickup location as an exact address, an area and a location pin (from the device, the saved profile address or the area's centre), show only an approximate location (about 500 m) in search and maps, and hide the exact address until a claim is accepted. | M |
| FR-18 | The system shall let a Donor edit, pause or cancel a listing that has not been picked up. | M |
| FR-19 | The system shall automatically mark a listing Expired when its expiry time passes, remove it from search, and expire its open claims, notifying the Donor and the claimants. | M |
| FR-20 | The system shall let a Donor repeat a past listing as a template. | S |
| FR-21 | The system shall support recurring listings on chosen weekdays at a set time (for example daily from a restaurant). | C |

### 3.4 Discovery and Claiming (Recipient)

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-22 | The system shall show available listings in list and map views, sorted by distance or by expiry time. | M |
| FR-23 | The system shall let Recipients filter by category, dietary tags, quantity, distance and pickup time, and hide listings that contain chosen allergens. | M |
| FR-24 | A verified Recipient shall be able to submit a claim for part or all of a listing's remaining quantity, naming the collector, their phone number and a pickup time within the pickup window. | M |
| FR-25 | The system shall let the Donor accept or decline each claim, or auto-accept the first eligible claim if enabled. | M |
| FR-26 | The system shall reduce a listing's remaining quantity as claims are accepted, mark it Fully claimed when the quantity reaches zero (declining any other pending claims), and close it once its whole quantity has been collected. | M |
| FR-27 | The system shall let a Recipient, or the listing's Donor, cancel a claim before pickup; cancelling an accepted claim releases its quantity back to the listing. | M |
| FR-28 | The system shall let Recipients save search alerts and notify them of new matching listings. | S |

### 3.5 Pickup and Handover Coordination

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-29 | The system shall let a Recipient arrange collection of a claim within the pickup window, naming the person who will collect it, their phone number and the arrival time, and change these until pickup. | M |
| FR-33 | The system shall track each claim through the statuses Listed, Claimed, Accepted, Collected and Closed, with Declined, Cancelled and Expired as end states; Collected and Closed are recorded together when the handover code is confirmed. | M |
| FR-34 | The system shall confirm collection with a six-digit, single-use handover code that the Recipient shows and the Donor enters at pickup, and shall lock confirmation for a claim after 5 wrong codes. | M |
| FR-35 | The system shall reveal the exact pickup address only to the matched Recipient once the claim is accepted. | M |
| FR-30 | The system shall show open delivery tasks to nearby Volunteers, with pickup point, drop-off area, time window and food details. | v1.1 |
| FR-31 | A Volunteer shall be able to accept a task, and the system shall assign it to the first Volunteer who accepts. | v1.1 |
| FR-32 | The system shall let a Volunteer release an accepted task and re-open it for others. | v1.1 |
| FR-36 | The system shall let a Volunteer share live location during an active task. | v1.1 |

### 3.6 Notifications and Messaging

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-37 | The system shall send in-app notifications for every status change affecting a user. | M |
| FR-38 | The system shall send email notifications for key events (such as claim received, claim accepted, handover completed and verification decisions). | M |
| FR-39 | The system shall send SMS for time-critical events (pickup reminder, claim accepted). | S |
| FR-40 | The system shall send a reminder to the Donor and Recipient 1 hour before a pickup window opens. | S |
| FR-41 | The system shall provide in-app messaging between parties of an accepted claim, available until 24 hours after closure. | S |
| FR-42 | The system shall let users set which channels they receive per event type; in-app notifications are always on. | S |

### 3.7 Ratings, Feedback and Issue Reporting

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-43 | The system shall let parties of a completed handover rate each other from 1 to 5 and leave a short comment. | S |
| FR-44 | The system shall let a Recipient report a food-quality or safety problem with at least one photo, for food from one of their accepted or completed claims. | M |
| FR-45 | The system shall let any user report a no-show, misconduct, an inappropriate listing, a suspected fake organization or another problem. | M |
| FR-46 | The system shall let administrators review reports and dismiss them or act on them (warn, remove a listing, suspend or ban a user), recording the outcome and notifying the reporter. | M |
| FR-47 | The system shall show an average rating and completed-handover count on public profiles. | S |

### 3.8 Impact Tracking and Reporting

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-48 | The system shall record each completed handover with quantity, category, date, donor and recipient. | M |
| FR-49 | The system shall give each user a dashboard of their own history and totals (meals or kilograms shared, handovers completed). | S |
| FR-50 | The system shall estimate meals served from quantity and unit using a configurable conversion table. | S |
| FR-51 | The system shall let Donors download a donation receipt or summary (PDF) for a chosen period of up to 366 days. | C |
| FR-52 | The system shall show public aggregate statistics on the home page. | S |

### 3.9 Administration

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-53 | The system shall give administrators a console to search, view, suspend, ban and reactivate users, with a recorded reason for each action. | M |
| FR-54 | The system shall let administrators view, edit or remove any listing; a removal needs a reason, which the Donor is told. | M |
| FR-55 | The system shall give administrators an analytics dashboard with listings, claims, completion rate, average time-to-claim and active users, filterable by date and area. | S |
| FR-56 | The system shall keep an audit log of administrator actions and verification decisions. | M |
| FR-57 | The system shall let administrators manage configurable lists (food categories, allergen tags, units with their conversion rates, areas), deactivating items rather than deleting them. | S |

### 3.10 Content and Public Pages

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-58 | The system shall provide public pages for About, How it works, Food-safety guidelines, FAQ, Terms of Use, Privacy Policy and Contact, with a contact form that saves each message and emails it to the support inbox. | M |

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

Shareplat has no direct hardware interfaces. It uses the device camera (photo upload) and location sensor (nearby listings and the pickup pin) through browser permissions, and shall keep working when the user denies them: a saved address or an area's centre stands in for the device location, and photos can be chosen as files.

### 4.3 Software Interfaces

| Service | Purpose | Notes |
| --- | --- | --- |
| Supabase Auth | Registration, login, email and phone OTP, Google sign-in, sessions | Called by the NestJS API, which also checks each access token with it; OTP delivery needs an email sender (custom SMTP) and an SMS provider configured in Supabase |
| Supabase Postgres (with PostGIS) | All application data and nearby-listing queries | Written by the NestJS API with plain SQL (node-postgres); protected by Row Level Security |
| Supabase Realtime | Live claim, listing and notification updates, chat | Browser subscribes with the user's access token; Row Level Security limits what each user receives |
| Supabase Storage | Listing photos, verification documents and report evidence | Listing photos are public; documents and evidence are private, opened through signed links that expire after 15 and 10 minutes respectively |
| Maps | Map view of nearby listings | Leaflet with OpenStreetMap tiles; no address search; PostGIS computes distances; directions open in Google Maps |
| Email service | Notifications and contact-form messages | Resend, called by the NestJS API |
| SMS gateway | OTP and time-critical alerts | Not chosen yet; until then the API only logs SMS alerts. A local gateway is recommended for delivery rates and cost |
| Web push service | Browser push notifications | Standard Web Push protocol; deferred, not built yet |

### 4.4 Communication Interfaces

- All traffic shall use HTTPS with TLS 1.2 or higher.
- The frontend shall call a versioned REST API (JSON over HTTPS under /api/v1) served by NestJS for all business actions, including sign-in and file uploads, documented with OpenAPI (Swagger UI at /api/docs); the browser shall use the Supabase client only to subscribe to real-time updates (and, once enabled, to start Google sign-in).
- In production the API is served on the web app's own domain under /api, so the browser makes no cross-origin API calls.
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
| NFR-09 | Security | Sessions shall use Supabase Auth JWTs with short-lived access tokens and refresh-token rotation. The NestJS API shall verify every token with Supabase Auth and read the user's role and account status from the database, never from token metadata, refusing suspended, banned and deactivated accounts; the interface shall sign users out after 30 minutes of inactivity. | M |
| NFR-10 | Security | Uploaded files shall be limited to approved types (JPEG, PNG or WebP images; PDF, JPEG or PNG documents) and a maximum size of 5 MB per image and 10 MB per document, and validated by their file signature before storage; photos shall be stripped of location and other metadata. | M |
| NFR-11 | Security | Requests shall be rate-limited per user and IP address to limit abuse, spam listings and OTP flooding (for example, per client: 100 requests a minute to each endpoint, 3 OTP resends or password-reset requests per 10 minutes and 3 contact messages per 15 minutes; and 10 reports an hour per user). | S |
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
| User | id (same as the Supabase Auth user), name, email, phone, role, donor type, status, language, consent times, created at | One role per user (Donor, Recipient or Admin); creates listings or claims; address, area and location pin are kept in a separate private record |
| Organization | id, owner, role (recipient or donor), name, type, registration number, contact person and phone, address, area, verification status, verified badge, review reason | Belongs to one or more Users; has verification documents; verified by an Administrator |
| Verification document | id, organization, document type, file, size, retention date | Belongs to an Organization; stored in a private bucket |
| Listing | id, donor, title, category, quantity, unit, remaining quantity, dietary and allergen tags, storage notes, prepared at, expires at, pickup window, auto-accept, area, approximate location, photos, safety confirmation, status | Belongs to a Donor; has many Claims; its exact address, pin, pickup instructions and contact phone are kept in a separate private record |
| Recurring schedule | id, donor, template listing, weekdays, publish time, time zone, active | Belongs to a Donor; publishes a copy of its template listing on each chosen day |
| Claim | id, listing, recipient, organization, quantity, status, collector name and phone, planned arrival, note to donor, handover code hash, created, accepted, collected, closed and cancelled times | Belongs to a Listing and a Recipient; the plain handover code is kept in a separate record only the Recipient can read |
| Saved search alert | id, recipient, name, categories, dietary tags, minimum quantity, distance, centre point | Belongs to a Recipient |
| Handover ledger entry | id, claim, listing, donor and recipient (and their organizations), category, area, quantity, unit, estimated meals, estimated kilograms, completed at | One per closed claim; never changed once written |
| Notification | id, user, event type, title and body in English and Bangla, linked item, channels, read, sent at | Belongs to a User; channel preferences are kept per user and event type |
| Message | id, claim, sender, text, read, sent at | Belongs to a Claim |
| Rating | id, claim, rater, rated user, score, comment | Belongs to a Claim |
| Report | id, reporter, target (user, listing or claim), category, description, evidence photos, status, action, outcome notes | Handled by an Administrator |
| Audit Log | id, actor, action, target, reason, details (such as before and after values), time | Written by the system |
| Contact inquiry | id, name, email, phone, subject, message, status, created at | Sent from the public Contact page; readable by Administrators |
| Reference data | food categories, allergen tags, measurement units (with meal and kilogram conversion rates), areas (with a centre point); names in English and Bangla | Managed by Administrators |
| Volunteer task (v1.1) | id, claim, volunteer, status, last known location | Reserved for courier delivery; not used in v1.0 |

### 6.2 Data Rules

- A Listing's remaining quantity shall never go below zero or exceed the posted quantity.
- A Listing's expiry time shall be after its prepared-at time, and its pickup window shall end on or before the expiry time.
- A Listing shall not accept claims after its expiry time or the end of its pickup window, or once it is paused, cancelled or fully claimed.
- A Recipient may hold only one open (claimed or accepted) claim per listing.
- A claim's pickup time shall fall within the listing's pickup window, or up to 15 minutes before it opens.
- Each Claim shall have exactly one handover code, usable once. The claim stores it as a salted hash, the plain code is kept in a separate record only the Recipient can read, and confirmation locks after 5 wrong codes.
- Ratings are allowed only for closed handovers, one per party per handover.
- Handover ledger entries keep the conversion rates in force when the handover was confirmed; rate changes apply only to later handovers.
- Deleting a user shall anonymise personal fields but keep handover records needed for statistics and dispute history.
- Audit log entries cannot be changed, and cannot be deleted until they are a year old.
- Reference data items are deactivated, never deleted, because listings and the ledger refer to them.
- Phone numbers are stored in international format (for example +8801711000000).

### 6.3 Retention

| Data | Retention |
| --- | --- |
| Account and profile data | While the account is active, then per the deletion policy (NFR-14) |
| Verification documents | 1 year after approval or rejection, then deleted |
| Listings and claims | 3 years for reporting, then anonymised |
| Messages | 90 days after the claim closes or is cancelled |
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
2. The system publishes the listing and notifies Recipients whose saved search alerts match it (FR-28, FR-37).
3. A Recipient opens the listing, chooses a quantity, names the collector and a pickup time, and submits a claim (FR-24, FR-29).
4. The Donor accepts the claim, or the system accepts it at once if the listing auto-accepts its first claim. The system reduces the remaining quantity, shares the exact address with the Recipient and gives them a six-digit handover code (FR-25, FR-26, FR-34, FR-35).
5. The Recipient arrives within the pickup window and shows the handover code; the Donor hands over the food and enters the code (FR-29, FR-34).
6. When the code matches, the system marks the claim Collected and Closed in one step, and closes the listing once all of its food has been collected (FR-26, FR-33).
7. The system records the handover, updates impact totals and invites both sides to rate (FR-43, FR-48).

**Alternative flows**

- **Food reaches its expiry time:** the listing expires automatically, any open claims on it expire, and the Donor and claimants are notified (FR-19).
- **Donor declines the claim:** the quantity stays available and the Recipient is notified, with the reason if one is given (FR-25).
- **Listing fully claimed:** when accepted claims use up the quantity, the remaining pending claims are declined and their Recipients notified (FR-26).
- **Recipient or Donor cancels before pickup:** an accepted claim's quantity returns to the listing and the other party is notified (FR-27).
- **Donor cancels the listing:** open claims on it are cancelled and their Recipients notified (FR-18).
- **Recipient misses the pickup window:** 30 minutes after the window closes, the claim is cancelled, its quantity returns to the listing if the listing has not expired, and both parties are notified.
- **Wrong handover code:** each wrong code is counted; after 5, confirmation for that claim locks and the Donor is asked to contact support (FR-34).
- **Food unsuitable on collection:** the Recipient reports it with photos and an Administrator reviews it (FR-44, FR-46).

### 7.3 Handover and Listing Lifecycles

The first diagram shows the allowed statuses of a claim and what moves it forward.

```mermaid
flowchart LR
    A["Listed<br/>by Donor"] --> B["Claimed<br/>by Recipient"]
    B -- "Donor accepts, or auto-accept" --> C["Accepted"]
    C -- "Donor enters the correct code" --> D["Collected and Closed<br/>recorded together"]
    B -- "Donor declines, or food runs out" --> N["Declined"]
    B -- "cancelled" --> Y["Cancelled"]
    C -- "cancelled before pickup, or pickup window missed" --> Y
    B -- "listing expires" --> X["Expired"]
    C -- "listing expires" --> X
```

A claim moves left to right as each party confirms its step. It can be declined or cancelled before collection, expires with its listing, and is cancelled automatically 30 minutes after a missed pickup window (FR-19, FR-25 to FR-27, FR-33).

The second diagram shows the statuses of a listing.

```mermaid
flowchart LR
    L["Listed"] -- "Donor pauses" --> P["Paused"]
    P -- "Donor resumes" --> L
    L -- "accepted claims use up the quantity" --> F["Fully claimed"]
    F -- "quantity returned before expiry" --> L
    F -- "all accepted claims collected" --> C["Closed"]
    L -- "expiry time passes" --> E["Expired"]
    P -- "expiry time passes" --> E
    L -- "Donor cancels or admin removes" --> X["Cancelled"]
    P -- "cancelled" --> X
    F -- "cancelled" --> X
```

Only Listed food can be claimed. A listing can no longer be edited or cancelled once food from it has been collected (FR-18, FR-19, FR-26).

## 8. Technology Stack and Architecture

The stack is TypeScript end to end: Next.js, Tailwind CSS, Zustand and TanStack Query on the frontend; NestJS on Fastify with Supabase (Postgres, Auth, Realtime, Storage) on the backend; Bun, Turborepo and Docker for tooling. The map provider (Leaflet with OpenStreetMap tiles) and the data-access layer (plain SQL through node-postgres) are decided; the SMS gateway and error tracking are still open.

### 8.1 Architecture Overview

Shareplat is a TypeScript monorepo managed with Bun and Turborepo, holding two apps: a Next.js web app and a NestJS API running on Fastify. The browser calls the API for every business action, such as signing in, posting a listing or claiming food. Supabase supplies the managed Postgres database, Auth, Realtime and Storage. The browser talks to Supabase directly only to receive live updates, which Row Level Security protects, and loads map tiles from OpenStreetMap. The API holds the business rules, the scheduled jobs and the secret keys, and calls outside services for email and SMS. Both apps ship as Docker images; in production a Traefik reverse proxy on an AWS EC2 host serves them on one domain and routes /api to the API.

```mermaid
flowchart TD
    B["Browsers: Donor, Recipient and Admin"] -->|HTTPS| T["Traefik reverse proxy on AWS EC2"]
    T -->|"/"| W["Next.js web app: Tailwind CSS, Zustand, TanStack Query"]
    T -->|"/api"| API
    W -->|"home page statistics"| API
    B -->|"live updates"| SB
    B -->|"map tiles"| OSM["OpenStreetMap tiles"]
    subgraph API["NestJS API (Fastify)"]
        A1["Business rules and role checks<br/>Claim transactions, scheduled jobs<br/>Holds the Supabase secret key"]
    end
    subgraph SB["Supabase (RLS on every table)"]
        S1["Auth"]
        S2["Postgres"]
        S3["Realtime"]
        S4["Storage"]
    end
    API -->|"reads and writes"| SB
    API --> X["External services: email (Resend), SMS gateway"]
```

The browser reaches both apps through Traefik on one domain and uses Supabase directly only for live updates; the API reads and writes Supabase and calls outside services.

### 8.2 Selected Technologies

| Layer | Choice | Notes |
| --- | --- | --- |
| Frontend | Next.js 15 (App Router) with React 19, TypeScript and Tailwind CSS 4 | Responsive web app with server rendering for a fast first load |
| Client state and data | Zustand for UI and session state, TanStack Query for server data, React Hook Form with Zod for forms | Simple UI state; cached and refetched API data; the same validation schemas as the API |
| Backend API | NestJS 11 on Fastify, TypeScript | Structured modules, guards for roles, fast HTTP layer; OpenAPI docs, Helmet headers and rate limiting |
| Data access | Plain SQL through node-postgres (pg); supabase-js for Auth and Storage | Full control of transactions and row locks; no ORM, so the database stays standard Postgres |
| Database | Supabase Postgres with PostGIS and pg_trgm | Relational integrity, distance queries for nearby listings, text search in the admin console, Row Level Security |
| Authentication | Supabase Auth | Email and phone OTP; Google sign-in prepared in the API; the NestJS API checks each token with it |
| Real-time | Supabase Realtime | Live claims, listings, notifications and chat, subscribed to from the browser, with polling as a fallback |
| File storage | Supabase Storage | Public bucket for listing photos; private buckets with signed links for verification documents and report evidence |
| Scheduled jobs | NestJS scheduler (@nestjs/schedule) | Listing expiry every minute; recurring listings, missed pickups and pickup reminders every 5 minutes; email and SMS sending every 10 seconds; data retention daily |
| Maps | Leaflet with OpenStreetMap tiles | No licence cost; distances come from PostGIS |
| PDF | pdfkit | Donation summary (FR-51); its built-in fonts cover Latin script only |
| Notifications | Resend for email; SMS gateway to be chosen; Web Push deferred | Email and SMS are sent from an outbox after the change commits |
| Runtime and packages | Bun | Package manager for the monorepo; runs both apps in the Docker images, and the API in development |
| Monorepo and builds | Turborepo | Shared packages for types, enums and validation schemas, cached builds, one CI pipeline |
| Testing | Vitest; Playwright with axe-core | Unit and component tests; end-to-end journeys per use case and accessibility checks |
| Code quality | TypeScript strict mode, Prettier, Husky and commitlint | Pre-commit hook runs typecheck, build, lint and tests; commit messages follow Conventional Commits |
| Containers and delivery | Docker, Traefik 3.6 with Let's Encrypt, AWS EC2, GitHub Actions, GitHub Container Registry, AWS Secrets Manager | Each push to main is checked, built into images and deployed; a rollback redeploys an earlier image; database migrations are applied separately |
| Monitoring | Health endpoint, Docker health checks and a post-deploy smoke test; Sentry planned | Error tracking and outage alerts (NFR-23) are not set up yet |

### 8.3 Key Design Decisions

- **Business rules in the API:** NestJS checks every action against the user's role and the data; claim acceptance and handover confirmation lock the listing row in one database transaction, so two Recipients cannot claim the same remaining quantity.
- **Row Level Security as a second lock:** every table has policies per role, so a bug in one layer does not expose data; exact addresses sit in a separate table readable only by the Donor, administrators and the matched Recipient after acceptance (FR-17, FR-35), and the plain handover code only by the Recipient.
- **Location privacy:** listings store an approximate point (the centre of a roughly 500 m grid cell) for search and maps, and photos are stripped of location metadata before storage (FR-17, NFR-10).
- **Keys stay server-side:** the Supabase secret (service-role) key lives only in the NestJS API, never in the browser.
- **Shared types:** shared Turborepo packages (@shareplate/common and @shareplate/validations) hold enums, constants, request and response types and the Zod validation schemas used by both apps.
- **Notifications through an outbox:** each notification is written in the same transaction as the change that causes it, and email and SMS are sent afterwards, so a rolled-back change never sends a message.
- **Migrations in version control:** schema and policies live in numbered SQL migrations (supabase/migrations) applied with the Supabase CLI. The deploy pipeline does not apply them, so each migration must be applied before the code that needs it is deployed; testing them in a staging project first is recommended.
- **Configuration over code:** categories, units, allergen tags, areas and meal conversion rates live in the database; keys and service settings come from environment variables, held in AWS Secrets Manager in production.
- **Portability:** use standard Postgres features so the database can move to self-hosted Postgres later if needed.

## 9. Release Plan, Risks and Open Questions

The v1.0 build implements the Must requirements and many Should and Could ones, with the gaps listed in Section 9.1. Close those gaps, pilot in one city, then plan the rest from real feedback.

### 9.1 Release Plan and Build Status

| Release | Scope | Exit criteria |
| --- | --- | --- |
| MVP (v1.0) | All Must requirements for Donor, Recipient and Admin: accounts, verification, listings, claims, self-pickup with handover codes, in-app and email notifications, reports, admin console. Also built in v1.0: account lockout and deletion (FR-06, FR-07), verified badges and business verification (FR-12, FR-13), listing templates and recurring listings (FR-20, FR-21), search alerts (FR-28), pickup reminders, messaging and notification settings (FR-40 to FR-42), ratings and public profiles (FR-43, FR-47), impact dashboards, meal estimates, donation summary and public statistics (FR-49 to FR-52), analytics and reference data (FR-55, FR-57) | A pilot with real donors and recipient organizations completes 50 handovers with no critical defects |
| v1.1 | Remaining Should requirements: SMS through a local gateway (FR-39) and web push notifications (FR-42); the Volunteer role with courier delivery (FR-30, FR-31, FR-32, FR-36) | Targets from Section 1.3 are measured; the pilot shows demand for courier delivery |
| v2.0 | Remaining Could requirement: Google sign-in in the web app (FR-08); growth: more cities and languages | Decided from pilot results |

**Status of the v1.0 build (Dec 10, 2026).** All functional requirements except the deferred Volunteer ones (FR-30, FR-31, FR-32, FR-36) are built, with the gaps below. Gaps against Must requirements should be closed before the pilot.

| Requirement | Priority | Gap in the current build |
| --- | --- | --- |
| FR-04 | M | Pages meant for another role are not blocked in the browser; the API still refuses data the role may not see. |
| FR-08 | C | Google sign-in exists in the API only; the web app does not offer it yet. |
| FR-19 | M | A listing that is Fully claimed when its expiry time passes is not marked Expired, and keeps that status even after its accepted claims are cancelled or missed. |
| FR-39 | S | SMS messages are written to the API log instead of being sent; no gateway is connected. |
| FR-42 | S | Users choose email and SMS per event; web push is not built. |
| FR-51 | C | The PDF fonts cover Latin script only, so Bangla text prints as "?". |
| UI-5, NFR-21 | M | Public pages, navigation, dashboard headings, status labels, notifications and reference data switch language; most other signed-in screens and forms are English only. |
| NFR-09 | M | The web app never uses its refresh token, so users must sign in again when the access token expires (1 hour by default). |
| NFR-11 | S | Request limits are counted per IP address only, and behind the production proxy the API sees every request as coming from the proxy, so all users share each limit. |
| NFR-14 | S | Anonymisation runs in a daily job once a request is 30 days old, so it can finish up to a day late. |
| NFR-16 | S | Automated accessibility checks (axe-core) cover only the public pages. |
| NFR-18 | S | Test coverage is not measured; CI checks run on pushes to main only, and end-to-end tests are not run in CI. |
| NFR-19 | S | Business thresholds (for example the 30-minute missed-pickup grace and the 5-attempt limits) are constants in the code. |
| NFR-20 | M | Administrator actions are kept in the audit log, but security events such as failed sign-ins and lockouts are not: they appear only as HTTP responses in the API's container logs, which do not name the user and are rotated after 50 MB. |
| NFR-23 | S | Only health checks and a post-deploy smoke test exist; error tracking (Sentry) and alerts are not set up. |
| NFR-01, NFR-02, NFR-04, NFR-05, NFR-15, NFR-17 | M | Not verified yet: there are no load, page-speed or usability tests, and end-to-end tests run in desktop Chrome only. |
| Section 6.3 | – | Listings and claims are not yet anonymised after 3 years, and messages on claims that end as Expired are never deleted. |
| Section 7.2 | – | No administrator action can unlock a handover locked after 5 wrong codes; the claim is cancelled as a missed pickup 30 minutes after its window closes. |

### 9.2 Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Unsafe or spoiled food reaches recipients | Harm to people, loss of trust | Mandatory safety confirmation, expiry rules, photo evidence, reports, quick suspension of offenders |
| Too few donors or recipients at launch | Listings expire unclaimed | Launch in one dense area, recruit partner NGOs and restaurants first |
| Recipients without transport cannot collect food | Some recipients are excluded and listings expire | Onboard NGOs and kitchens with their own vehicles or staff first; add Volunteer couriers in v1.1 |
| Fake organizations or donors | Misuse of food, scams | Document verification, admin review, ratings, fake-organization reports, rate limits |
| Privacy leak of addresses or phones | Safety and legal exposure | Reveal details only after acceptance, approximate locations, photos stripped of location data, access control, audit logs |
| Row Level Security mistake exposes data | Privacy breach | Policies for every table, tests per role, separate address table, review before each release |
| No-shows by recipients | Wasted food | Reminders, ratings, release the quantity back to the listing after a missed pickup window, warnings and suspensions |
| Sign-up codes are not delivered | New users cannot activate their accounts | Configure a production email sender and SMS provider in Supabase Auth before launch; keep the fixed development code (AUTH_DEV_OTP_CODE) off in production, since anyone who knows it can activate unverified accounts |
| Supabase plan limits or outage | Slowdowns or downtime | Choose the Singapore region, monitor usage, upgrade before launch, keep standard Postgres so migration stays possible |
| One EC2 host runs the whole site | A host failure takes Shareplat offline; scaling out needs more hosts and a load balancer | Health checks and quick redeploys from stored images and secrets; plan a second host before demand grows (NFR-04, NFR-05) |
| API or container outage | Service unavailable | Health checks, a post-deploy smoke test and rollback to an earlier image through GitHub Actions; add monitoring and alerts (NFR-23) |
| SMS or maps costs exceed budget | Feature cuts | Start with email and OpenStreetMap tiles (the public tile servers are meant for light use, so plan a tile provider as traffic grows); use SMS for critical events only |
| Unclear legal liability for donated food | Legal claims | Terms of Use and legal review before launch, with donor responsibility for food safety |

### 9.3 Open Questions

- [ ] Which city or region is the launch area, and which languages are required beyond English and Bangla? The build is set up for Dhaka (Section 2.6).
- [ ] Will individual households be allowed to donate, or only businesses and events at first? The build accepts individual donors.
- [ ] Are recipients limited to verified organizations, or may individuals in need claim directly? The build lets only verified organizations claim (FR-11).
- [ ] What food-safety and liability rules apply, and who reviews the Terms of Use? Version 1.0 of the Terms of Use and Privacy Policy is published on the site, effective Nov 21, 2026.
- [ ] Will Volunteer couriers be added in v1.1, and if so, what vetting (ID or background check) is needed?
- [ ] Which Supabase plan and region fit the budget, and which SMS gateway works well locally?
- [x] Which data-access layer, map provider and email provider? Plain SQL through node-postgres, Leaflet with OpenStreetMap tiles, and Resend.
- [ ] Is the project a student, NGO or commercial effort, and what are the budget and deadline? Hosting is decided: Docker containers on AWS EC2.
- [ ] How long should contact-form messages and notifications be kept? Section 6.3 sets no period for them.

### 9.4 Approvals

| Role | Name | Date | Signature |
| --- | --- | --- | --- |
| Product owner | | | |
| Technical lead | | | |
| Stakeholder representative | | | |

## 10. Appendix: Test Sign-ins

For development and testing only, not for production. Create or reset these accounts with `bun run seed:test-users` from `apps/api`.

| Portal | Email | Password |
| --- | --- | --- |
| Admin | `admin@shareplate.test` | `Shareplate@2026` |
| Donor | `donor@shareplate.test` | `Shareplate@2026` |
| Recipient | `shelter@shareplate.test` | `Shareplate@2026` |
