# Spec 04: Food Listing (Donor)

**SRS Reference:** Section 3.3 (FR-14 to FR-21), Section 6.1 (Listing), Section 6.2 (Data Rules), Section 8.3 (Address separation), UI-3, NFR-15, NFR-22, UC-02  
**Status:** Not Started  
**Dependencies:** [01-foundation-and-architecture.md](./01-foundation-and-architecture.md), [02-user-management-and-auth.md](./02-user-management-and-auth.md)

---

## 1. Overview & Scope

Enable Donors to quickly create, manage, pause, cancel, and repeat surplus food listings in <= 3 steps and under 3 minutes. Enforce strict food-safety rules (prepared-at time, future expiry time, storage notes, dietary/allergen tags, mandatory safety checklist confirmation) and location privacy (public approximate map area vs. private exact pickup address revealed only after claim acceptance). Automatically expire listings when their expiry timestamp passes.

---

## 2. Requirements Traceability

| ID | Requirement | Priority | Release |
| --- | --- | --- | --- |
| FR-14 | The system shall let a Donor create a listing with title, food category, quantity and unit, description and photos (up to 5). | Must | v1.0 |
| FR-15 | Each listing shall include prepared-at time, expiry or best-before time, and a pickup window. | Must | v1.0 |
| FR-16 | Each listing shall include dietary and allergen tags (vegetarian, halal, contains nuts, etc.) and storage notes. | Must | v1.0 |
| FR-17 | The system shall capture pickup location through map pin or address, and hide the exact address until a claim is approved. | Must | v1.0 |
| FR-18 | The system shall let a Donor edit, pause or cancel a listing that has not been picked up. | Must | v1.0 |
| FR-19 | The system shall automatically mark a listing Expired when its expiry time passes and remove it from search. | Must | v1.0 |
| FR-20 | The system shall let a Donor repeat a past listing as a template. | Should | v1.1 |
| FR-21 | The system shall support recurring listings (for example daily from a restaurant). | Could | v2.0 |
| UI-3 | A donor shall be able to post a listing in no more than 3 screens or steps. | Must | v1.0 |
| NFR-15 | A first-time donor shall be able to post a listing without training in under 3 minutes. | Must | v1.0 |
| NFR-22 | Display food-safety guidelines at listing creation and require donors to confirm that the food is safe and fresh. | Must | v1.0 |

---

## 3. Database Schema & RLS Policies

### 3.1 Tables

#### `public.listings`
Holds publicly searchable listing data and approximate coordinates (jittered/area center) so PostGIS distance queries work without leaking the exact building/apartment address (`FR-17`, `Sec 8.3`).
```sql
CREATE TABLE public.listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  description TEXT CHECK (char_length(description) <= 1000),
  category_id UUID NOT NULL REFERENCES public.food_categories(id),
  quantity NUMERIC(10, 2) NOT NULL CHECK (quantity > 0),
  remaining_quantity NUMERIC(10, 2) NOT NULL CHECK (remaining_quantity >= 0 AND remaining_quantity <= quantity),
  unit_id UUID NOT NULL REFERENCES public.measurement_units(id),
  dietary_tags TEXT[] NOT NULL DEFAULT '{}',
  allergen_tags UUID[] NOT NULL DEFAULT '{}',
  storage_notes TEXT NOT NULL,
  prepared_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  pickup_window_start TIMESTAMPTZ NOT NULL,
  pickup_window_end TIMESTAMPTZ NOT NULL,
  auto_accept_first_claim BOOLEAN NOT NULL DEFAULT FALSE,
  area_id UUID NOT NULL REFERENCES public.areas(id),
  approx_location GEOGRAPHY(POINT, 4326) NOT NULL, -- Jittered ~300m or neighborhood centroid for public map
  photos TEXT[] NOT NULL DEFAULT '{}' CHECK (array_length(photos, 1) IS NULL OR array_length(photos, 1) <= 5),
  safety_confirmed BOOLEAN NOT NULL CHECK (safety_confirmed = TRUE),
  status listing_status NOT NULL DEFAULT 'listed',
  template_source_id UUID REFERENCES public.listings(id) ON DELETE SET NULL,
  recurring_schedule_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_expiry_time CHECK (expires_at > prepared_at),
  CONSTRAINT valid_pickup_window CHECK (pickup_window_end > pickup_window_start AND pickup_window_end <= expires_at)
);

CREATE INDEX idx_listings_status_expires ON public.listings(status, expires_at);
CREATE INDEX idx_listings_approx_location ON public.listings USING GIST(approx_location);
CREATE INDEX idx_listings_donor_id ON public.listings(donor_id);
```

#### `public.listing_private_locations`
Stores the exact street address, map pin, and pickup instructions in a separate table (`Sec 8.3`, `FR-17`, `FR-35`).
```sql
CREATE TABLE public.listing_private_locations (
  listing_id UUID PRIMARY KEY REFERENCES public.listings(id) ON DELETE CASCADE,
  exact_address TEXT NOT NULL,
  exact_location GEOGRAPHY(POINT, 4326) NOT NULL,
  pickup_instructions TEXT,
  contact_phone TEXT NOT NULL
);
```

#### `public.recurring_listing_schedules` (v2.0 — `FR-21`)
```sql
CREATE TABLE public.recurring_listing_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  template_listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  cron_days INT[] NOT NULL, -- e.g. {1,2,3,4,5} for Mon-Fri
  publish_time TIME NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Dhaka',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 3.2 Row Level Security (RLS)
- **`public.listings`**:
  - `SELECT`: Anyone authenticated can read listings where `status = 'listed'`; the owning Donor (`donor_id = auth.uid()`), matched Recipients, and `admin` can read listings in any status.
  - `INSERT` / `UPDATE`: Restricted to owning Donor (via NestJS API) and `admin`.
- **`public.listing_private_locations`** (`Sec 8.3`, `FR-17`, `FR-35`):
  - `SELECT`: Strictly restricted to:
    1. Owning Donor (`EXISTS (SELECT 1 FROM listings l WHERE l.id = listing_id AND l.donor_id = auth.uid())`)
    2. Recipient with an **accepted** or **collected** claim (`EXISTS (SELECT 1 FROM claims c WHERE c.listing_id = listing_id AND c.recipient_id = auth.uid() AND c.status IN ('accepted', 'collected', 'closed'))`)
    3. `admin` role.

---

## 4. API Endpoints & Contracts (`apps/api`)

| Method | Endpoint | Auth / Role | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/listings/photos` | Donor | Upload 1–5 listing photos (`<= 5 MB` each) and return storage URLs (`FR-14`, `NFR-10`). |
| `POST` | `/api/v1/listings` | Donor | Create a new food listing + private location in a single transaction; triggers nearby saved search alerts (`FR-14` to `FR-17`, `NFR-22`). |
| `GET` | `/api/v1/listings/my` | Donor | List the authenticated Donor's active, paused, expired, and past listings (`UI-2`). |
| `GET` | `/api/v1/listings/:id` | Authenticated | Get listing details. Includes `exact_address` only if requester is the Donor, an Admin, or a Recipient with an `accepted` claim (`FR-17`, `FR-35`). |
| `PATCH` | `/api/v1/listings/:id` | Donor / Admin | Edit listing details (`FR-18`). Quantity cannot be reduced below already-accepted claims. |
| `POST` | `/api/v1/listings/:id/pause` | Donor | Toggle listing between `listed` and `paused` (`FR-18`). |
| `POST` | `/api/v1/listings/:id/cancel` | Donor / Admin | Cancel a listing that has not been collected; notifies any Recipients with pending/accepted claims (`FR-18`). |
| `GET` | `/api/v1/listings/:id/template` | Donor | Fetch pre-filled payload from a past listing to repeat as a new listing (`FR-20`). |
| `POST` | `/api/v1/listings/recurring` | Donor | Create/manage recurring listing schedule (`FR-21`). |

---

## 5. Frontend Pages & Components (`apps/web`)

### 3-Step Listing Creation Wizard (`/donor/listings/new`) — `UI-3`, `NFR-15`
Designed to be completed in under 3 minutes on mobile:
- **Step 1: Food Details & Photos (`FR-14`, `FR-16`)**
  - Title, Category dropdown, Quantity + Unit, Dietary & Allergen tag chips, Storage notes, Photo uploader (camera capture or gallery, up to 5 photos), and "Repeat from past listing" quick-fill dropdown (`FR-20`).
- **Step 2: Safety & Timing (`FR-15`, `NFR-22`)**
  - Prepared-at time picker, Expiry / Best-before time picker, Pickup window start & end, Auto-accept first verified claim toggle (`FR-25`), and mandatory **Food Safety Guidelines confirmation checkbox** (`NFR-22` — no opened or visibly spoiled food).
- **Step 3: Pickup Location & Publish (`FR-17`)**
  - Pre-filled from Donor's default profile address (`FR-05`) with interactive map pin or manual address fallback if geolocation permission is denied (`Sec 4.2`), pickup instructions, and privacy notice ("Exact address is hidden until you accept a claim").

### Donor My Listings View (`/donor/listings`) — `UI-2`, `FR-18`
- Tabs: `Active`, `Paused`, `Completed`, `Expired / Cancelled`.
- Quick actions per card: View Claims, Edit, Pause/Resume, Cancel (with `ConfirmDialog` `UI-6`), and "Repeat Listing" (`FR-20`).

---

## 6. Implementation Todo Checklist

### Database
- [ ] Write migration `0004_listings_and_locations.sql` creating `listings`, `listing_private_locations`, and `recurring_listing_schedules` with PostGIS indexes and check constraints.
- [ ] Write and verify RLS policies ensuring `listing_private_locations` cannot be read by general users or unaccepted claimants.

### Backend (`apps/api`)
- [ ] Create `ListingsModule` with DTO validation:
  - `expires_at > NOW()` and `expires_at > prepared_at`.
  - `pickup_window_end <= expires_at`.
  - `safety_confirmed === true` (`NFR-22`).
  - `photos.length <= 5` (`FR-14`).
- [ ] Implement coordinate jittering helper (`computeApproxLocation`) that offsets exact coordinates by ~250m or snaps to area centroid for `listings.approx_location` while saving exact coordinates in `listing_private_locations` (`FR-17`).
- [ ] Implement `PATCH /api/v1/listings/:id`, `POST /api/v1/listings/:id/pause`, and `POST /api/v1/listings/:id/cancel` (`FR-18`), rejecting edits/cancellations if a claim is already `collected` or `closed`.
- [ ] Implement scheduled cron job (`@Cron('*/1 * * * *')` every minute) to mark listings `expired` where `status IN ('listed', 'paused') AND expires_at <= NOW()`, cancel any uncollected `claimed` requests on those listings, and notify the Donor (`FR-19`).
- [ ] Implement template prefill endpoint (`FR-20`) and recurring schedule generator cron job (`FR-21`).

### Frontend (`apps/web`)
- [ ] Build 3-step `/donor/listings/new` wizard with mobile camera upload support and manual address fallback (`UI-3`, `Sec 4.2`).
- [ ] Build Food Safety Guidelines modal/checklist inside Step 2 (`NFR-22`).
- [ ] Build Donor Dashboard & `/donor/listings` management view with Edit, Pause, Cancel (`UI-6`), and Repeat Template (`FR-20`) actions.

---

## 7. Testing & Acceptance Criteria

### Unit & Integration Tests
- [ ] **Safety & Timing Validation (`FR-15`, `NFR-22`):** Creating a listing with `safety_confirmed: false`, `expires_at` in the past, or `pickup_window_end > expires_at` returns `400 Bad Request`.
- [ ] **Location Privacy (`FR-17`, `Sec 8.3`):** Calling `GET /api/v1/listings/:id` as an un-matched Recipient returns `approx_location` and `area_name`, and `exact_address` is `null` / omitted. Direct Supabase query by Recipient on `listing_private_locations` returns 0 rows.
- [ ] **Edit & Cancel Rules (`FR-18`, `Sec 6.2`):** Donor can edit/pause/cancel a listing while uncollected. Attempting to cancel a listing that already has a `collected` claim returns `409 Conflict`.
- [ ] **Auto-Expiry Job (`FR-19`):** When `expires_at <= NOW()`, running the expiry processor transitions `status` to `'expired'` and removes the listing from `GET /api/v1/listings/discover`.

### E2E Tests (Playwright)
- [ ] **UC-02 Full Flow:** Donor completes the 3-step wizard -> uploads 2 photos -> confirms food safety -> submits -> listing appears in Donor's "Active Listings" -> Donor pauses and resumes the listing -> Donor repeats the listing as a template.
