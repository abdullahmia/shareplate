# Spec 11: Content, Public Pages and Localization

**SRS Reference:** Section 3.10 (FR-58), Section 2.3 (Guest User Class), Section 3.8 (FR-52), Section 4.1 (UI-1, UI-5), NFR-01, NFR-16, NFR-21, NFR-22  
**Status:** Not Started  
**Dependencies:** [01-foundation-and-architecture.md](./01-foundation-and-architecture.md), [09-impact-tracking-and-reporting.md](./09-impact-tracking-and-reporting.md)

---

## 1. Overview & Scope

Deliver fast, mobile-first, accessible (`WCAG 2.2 Level AA`), bilingual (`English` and `Bangla`) public pages so Guests, Donors, and Recipient Organizations can understand Shareplat's mission, food-safety rules, legal terms, and live community impact before or after signing in.

---

## 2. Requirements Traceability

| ID | Requirement | Priority | Release |
| --- | --- | --- | --- |
| FR-58 | The system shall provide public pages for About, How it works, Food-safety guidelines, FAQ, Terms of Use, Privacy Policy and Contact. | Must | v1.0 |
| FR-52 | The system shall show public aggregate statistics on the home page. | Should | v1.0 |
| UI-1 | The interface shall be responsive from 360 px phone screens to wide desktop screens, designed mobile-first. | Must | v1.0 |
| UI-5 | The interface shall be available in English and Bangla, switchable at any time, and shall use a consistent colour and icon system with visible status badges. | Must | v1.0 |
| NFR-01 | Pages shall load in under 3 seconds on a 3G-class connection (95th percentile) for the main flows. | Must | v1.0 |
| NFR-16 | The web interface shall meet WCAG 2.2 Level AA (keyboard use, contrast, labels, screen-reader support). | Should | v1.0 |
| NFR-21 | All user-facing text shall live in language files so languages can be added without code changes; dates and times shall display in the user's local time zone. | Must | v1.0 |
| NFR-22 | Display food-safety guidelines at listing creation and require donors to confirm that the food is safe and fresh. | Must | v1.0 |

---

## 3. Public Routes & Content Specifications (`apps/web`)

| Route | Page Title | Key Content & Features |
| --- | --- | --- |
| `/` | Home | Hero section with dual CTA ("Donate Surplus Food" / "Register as Recipient NGO"), Live Impact Statistics counter (`FR-52` — Meals Shared, Kg Saved, Completed Handovers, Verified NGOs), 3-step visual summary of how Shareplat works, and partner trust badges. Server-rendered (SSR/ISR) for `< 3s` load on 3G (`NFR-01`). |
| `/about` | About Shareplat | Mission statement, problem of urban food waste vs. hunger, who Shareplat serves (Donors & Verified Recipient Organizations). |
| `/how-it-works` | How It Works | Dedicated step-by-step walkthrough tabs for **Donors** (List -> Accept Claim -> Confirm Handover Code) and **Recipient Organizations** (Verify Org -> Discover & Claim -> Collect with Handover Code). |
| `/food-safety` | Food-Safety Guidelines | Mandatory rules for eligible food (unopened/untouched surplus, safe holding temperatures, clear prepared-at & expiry timestamps, allergen labeling, prohibited items such as visibly spoiled or already-served plate waste). Reused inside the Donor Listing Wizard (`NFR-22`). |
| `/faq` | Frequently Asked Questions | Searchable/accordion FAQ organized by General, Donors, Recipients, Food Safety, and Verification. |
| `/terms` | Terms of Use | Legal terms including explicit statement from `Sec 2.6` & `Sec 9.2`: *"Shareplat facilitates donation coordination but does not itself inspect or guarantee food; donors remain responsible for food safety."* Versioned for registration consent (`NFR-13`). |
| `/privacy` | Privacy Policy | Explanation of data collection, location privacy (exact address hidden until claim accepted `FR-17`), document retention (`1 year`), and account deletion/anonymization rights (`NFR-14`). |
| `/contact` | Contact Us | Contact form (`name`, `email`, `phone`, `subject`, `message`) backed by `POST /api/v1/public/contact` (rate-limited) + support email and emergency food-safety reporting instructions. |

---

## 4. Database & API for Contact Inquiries

### 4.1 Table `public.contact_inquiries`
```sql
CREATE TABLE public.contact_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 100),
  email TEXT NOT NULL,
  phone TEXT,
  subject TEXT NOT NULL CHECK (char_length(subject) BETWEEN 3 AND 200),
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 10 AND 2000),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'replied', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 4.2 API Endpoint
- `POST /api/v1/public/contact` (Public, rate-limited to 3 requests / 15 min per IP): Saves inquiry to `contact_inquiries` and forwards email notification to Shareplat support (`FR-58`).

---

## 5. Localization (`en` & `bn`) Architecture (`UI-5`, `NFR-21`)

- All strings reside in structured JSON files:
  - `apps/web/src/messages/en.json`
  - `apps/web/src/messages/bn.json`
- No hardcoded English strings allowed in JSX components.
- Number, distance (`km`), weight (`kg`), and date/time formatting use `Intl.DateTimeFormat` and `Intl.NumberFormat` respecting the active locale (`en-BD` / `bn-BD`) and the user's local timezone (`NFR-21`).

---

## 6. Implementation Todo Checklist

### Database & Backend
- [ ] Write migration `0010_contact_inquiries.sql` creating `public.contact_inquiries` with RLS (Admin read-only, API insert).
- [ ] Implement `POST /api/v1/public/contact` with Zod validation and `@Throttle()` rate limiting.

### Frontend & Content (`apps/web`)
- [ ] Author complete English (`en.json`) and Bangla (`bn.json`) translation dictionaries for all public pages, navigation, forms, and status badges (`UI-5`, `NFR-21`).
- [ ] Build public header & footer with persistent `EN | বাংলা` language toggle, mobile hamburger drawer (`360px` responsive `UI-1`), and links to all `FR-58` pages.
- [ ] Build Home page (`/`) integrating `<PublicImpactBanner />` (`FR-52`).
- [ ] Build `/about`, `/how-it-works`, `/food-safety`, `/faq`, `/terms`, `/privacy`, and `/contact` pages (`FR-58`).
- [ ] Extract a reusable `<FoodSafetyChecklist />` component from `/food-safety` to embed in Step 2 of `/donor/listings/new` (`NFR-22`).
- [ ] Audit all pages for WCAG 2.2 Level AA compliance: semantic headings (`h1`–`h3`), skip-to-content link, focus rings, >= 4.5:1 text contrast, and form label associations (`NFR-16`).

---

## 7. Testing & Acceptance Criteria

### Unit & Integration Tests
- [ ] **Translation Parity Test (`NFR-21`):** Automated unit test verifies that `en.json` and `bn.json` have identical nested key structures with zero missing keys.
- [ ] **Contact Endpoint (`FR-58`, `NFR-11`):** `POST /api/v1/public/contact` saves valid inquiries (`201 Created`), rejects invalid emails (`400 Bad Request`), and rate-limits after 3 rapid submissions (`429 Too Many Requests`).

### E2E, Performance & Accessibility Tests (Playwright)
- [ ] **All Public Pages Reachable (`FR-58`):** Navigating to `/`, `/about`, `/how-it-works`, `/food-safety`, `/faq`, `/terms`, `/privacy`, and `/contact` renders `200 OK` at both `360px` mobile viewport and `1440px` desktop viewport (`UI-1`).
- [ ] **Bilingual Switching (`UI-5`, `NFR-21`):** Clicking the `বাংলা` toggle switches all page headings, navigation links, and body copy to Bangla immediately.
- [ ] **Accessibility (`NFR-16`):** Playwright + `@axe-core/playwright` scan passes with zero critical/serious WCAG 2.2 AA violations across all public pages.
