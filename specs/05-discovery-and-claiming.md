# Spec 05: Discovery and Claiming (Recipient)

**SRS Reference:** Section 3.4 (FR-22 to FR-28), Section 6.1 (Claim), Section 6.2 (Data Rules), Section 8.3 (Claim transaction), NFR-02, UC-03, UC-04  
**Status:** Not Started  
**Dependencies:** [03-organization-verification.md](./03-organization-verification.md), [04-food-listing.md](./04-food-listing.md)

---

## 1. Overview & Scope

Allow Recipients to discover available surplus food via list and interactive map views sorted by distance (PostGIS) and expiry time, filter by food criteria, and submit partial or full quantity claims (if verified). Enable Donors to accept or decline claims—or auto-accept the first eligible claim—within an atomic database transaction that prevents over-claiming, deducts remaining quantity, and transitions the listing to `fully_claimed` when remaining quantity reaches zero. Support claim cancellation before pickup and saved search alerts.

---

## 2. Requirements Traceability

| ID | Requirement | Priority | Release |
| --- | --- | --- | --- |
| FR-22 | The system shall show available listings in list and map views, sorted by distance and expiry time. | Must | v1.0 |
| FR-23 | The system shall let Recipients filter by category, dietary tags, quantity, distance and pickup time. | Must | v1.0 |
| FR-24 | A verified Recipient shall be able to submit a claim for part or all of a listing's quantity. | Must | v1.0 |
| FR-25 | The system shall let the Donor accept or decline each claim, or auto-accept the first eligible claim if enabled. | Must | v1.0 |
| FR-26 | The system shall reduce a listing's remaining quantity as claims are accepted and close it when quantity reaches zero. | Must | v1.0 |
| FR-27 | The system shall let a Recipient cancel a claim before pickup and release the quantity back to the listing. | Must | v1.0 |
| FR-28 | The system shall let Recipients save search alerts and notify them of new matching listings. | Should | v1.1 |
| NFR-02 | API responses for search and listing actions shall return within 500 ms at the 95th percentile. | Must | v1.0 |
| Sec 6.2 | Remaining quantity shall never go below zero or exceed posted quantity; no claims accepted after expiry or when paused/cancelled/fully claimed. | Must | v1.0 |

---

## 3. Database Schema & RLS Policies

### 3.1 Tables

#### `public.claims`
```sql
CREATE TABLE public.claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE RESTRICT,
  recipient_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  quantity NUMERIC(10, 2) NOT NULL CHECK (quantity > 0),
  status claim_status NOT NULL DEFAULT 'claimed',
  handover_code_hash TEXT, -- Hashed 6-digit OTP; plaintext shown only to matched Recipient
  handover_code_plain TEXT, -- Encrypted or RLS-restricted to matched Recipient
  handover_code_used_at TIMESTAMPTZ,
  collector_name TEXT,
  collector_phone TEXT,
  estimated_arrival_at TIMESTAMPTZ,
  note_to_donor TEXT CHECK (char_length(note_to_donor) <= 500),
  decline_or_cancel_reason TEXT,
  accepted_at TIMESTAMPTZ,
  collected_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_claims_listing_status ON public.claims(listing_id, status);
CREATE INDEX idx_claims_recipient_status ON public.claims(recipient_id, status);
```

#### `public.saved_search_alerts` (v1.1 — `FR-28`)
```sql
CREATE TABLE public.saved_search_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category_ids UUID[] DEFAULT '{}',
  dietary_tags TEXT[] DEFAULT '{}',
  min_quantity NUMERIC(10, 2),
  max_distance_km NUMERIC(5, 2) DEFAULT 10,
  center_location GEOGRAPHY(POINT, 4326),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 3.2 Row Level Security (RLS)
- **`public.claims`**:
  - `SELECT`: Visible only to the claiming Recipient (`recipient_id = auth.uid()`), the listing's Donor (`EXISTS (SELECT 1 FROM listings l WHERE l.id = listing_id AND l.donor_id = auth.uid())`), and `admin`.
  - **Column/View security for `handover_code_plain`**: The Donor **must never** be able to read `handover_code_plain` (otherwise the Donor could self-confirm handover without the Recipient physically arriving — `FR-34`). Store `handover_code_plain` in a recipient-only table `public.claim_handover_secrets(claim_id, recipient_id, code_plain, used_at)` where RLS `SELECT` is strictly `recipient_id = auth.uid()`.
- **`public.saved_search_alerts`**:
  - `SELECT` / `INSERT` / `UPDATE` / `DELETE`: Strictly `recipient_id = auth.uid()`.

---

## 4. API Endpoints & Contracts (`apps/api`)

| Method | Endpoint | Auth / Role | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/listings/discover` | Public / Recipient | Search & filter available listings (`status = 'listed' AND expires_at > NOW() AND remaining_quantity > 0`). Query params: `lat`, `lng`, `radiusKm`, `categoryId`, `dietaryTags`, `excludeAllergens`, `minQuantity`, `pickupBefore`, `sortBy` (`distance` \| `expires_at`), `page`, `limit` (`FR-22`, `FR-23`, `NFR-02`). |
| `POST` | `/api/v1/claims` | Verified Recipient | Submit a claim for `quantity <= listing.remaining_quantity` (`FR-11`, `FR-24`). If listing has `auto_accept_first_claim = true`, immediately executes acceptance transaction (`FR-25`). |
| `GET` | `/api/v1/claims/my` | Recipient | List Recipient's claims filtered by status (`FR-33`). |
| `GET` | `/api/v1/listings/:id/claims` | Donor (Owner) / Admin | List all claims submitted on a specific listing (`FR-25`). |
| `POST` | `/api/v1/claims/:id/accept` | Donor (Owner) | Accept a claim inside a `SELECT ... FOR UPDATE` transaction (`FR-25`, `FR-26`, `Sec 8.3`). |
| `POST` | `/api/v1/claims/:id/decline` | Donor (Owner) | Decline a pending claim with optional reason (`FR-25`). |
| `POST` | `/api/v1/claims/:id/cancel` | Recipient (Owner) / Donor | Cancel a claim (`status IN ('claimed', 'accepted')`). If it was `accepted`, atomically restores `quantity` back to `listing.remaining_quantity` and re-opens listing to `'listed'` if `expires_at > NOW()` (`FR-27`). |
| `GET` / `POST` / `DELETE` | `/api/v1/search-alerts` | Recipient | CRUD for saved search alerts (`FR-28`). |

### Transactional Claim Acceptance Algorithm (`Sec 8.3`, `FR-25`, `FR-26`)
```sql
BEGIN;
-- 1. Lock the listing row to prevent race conditions between concurrent claims
SELECT id, status, remaining_quantity, expires_at
FROM public.listings
WHERE id = $listing_id
FOR UPDATE;

-- 2. Verify listing is still 'listed', not expired, and remaining_quantity >= claim.quantity
-- 3. Deduct remaining_quantity = remaining_quantity - claim.quantity
-- 4. If new remaining_quantity == 0, set listing.status = 'fully_claimed'
--    and automatically decline any other pending ('claimed') claims that exceed remaining_quantity (0)
-- 5. Generate 6-digit handover OTP, store hash on claim and plaintext in claim_handover_secrets
-- 6. Update claim.status = 'accepted', accepted_at = NOW()
COMMIT;
```

---

## 5. Frontend Pages & Components (`apps/web`)

- `/recipient/discover` — Split or toggleable **List View** and **Interactive Map View** (Leaflet/OpenStreetMap or Google Maps) (`FR-22`, `UI-2`):
  - Filter bar (`FR-23`): Category, Dietary tags (`Halal`, `Vegetarian`, etc.), Allergen exclusions, Min Quantity, Distance slider (`1 km` – `25 km`), Pickup Window time, Sort selector (`Nearest first` vs `Expiring soonest`).
  - "Save Search Alert" button (`FR-28`).
  - Manual location selector fallback when browser geolocation is denied (`Sec 4.2`).
- `/recipient/listings/[id]` — Listing Detail & Claim Drawer:
  - Displays photos, dietary/allergen tags, storage notes, prepared/expiry countdown badge, donor rating & `<VerifiedBadge />`, approximate area map.
  - **Claim Form (`FR-24`):** Quantity input (defaults to full `remaining_quantity`, allows partial), Collector Name & Phone (`FR-29`), Estimated Pickup Time within window, Note to Donor.
- `/donor/listings/[id]/claims` — Donor Claim Review Drawer (`FR-25`):
  - Shows each claiming Recipient Organization's name, `<VerifiedBadge />`, rating, requested quantity, and proposed pickup time, with **Accept** and **Decline** buttons.

---

## 6. Implementation Todo Checklist

### Database
- [ ] Write migration `0005_claims_and_search_alerts.sql` creating `claims`, `claim_handover_secrets`, and `saved_search_alerts`.
- [ ] Create PostGIS RPC or indexed SQL query using `ST_DWithin` and `ST_Distance` on `listings.approx_location` for `< 500ms` discovery searches (`NFR-02`).
- [ ] Configure RLS policies for `claims`, `claim_handover_secrets`, and `saved_search_alerts`.

### Backend (`apps/api`)
- [ ] Implement `GET /api/v1/listings/discover` with PostGIS distance calculation, filters, and pagination (`FR-22`, `FR-23`).
- [ ] Implement `POST /api/v1/claims` guarded by `VerifiedRecipientGuard` (`FR-11`, `FR-24`).
- [ ] Implement `acceptClaim` service method using a database transaction (`SELECT ... FOR UPDATE` on `listings`) (`FR-25`, `FR-26`, `Sec 8.3`).
- [ ] Support `auto_accept_first_claim` inside `POST /api/v1/claims` by invoking `acceptClaim` immediately within the same transaction (`FR-25`).
- [ ] Implement `POST /api/v1/claims/:id/decline` and `POST /api/v1/claims/:id/cancel` with atomic quantity restoration when an `accepted` claim is cancelled before pickup (`FR-27`, `Sec 6.2`).
- [ ] Implement saved search matching worker (`FR-28`): when a new listing is published, match against active `saved_search_alerts` (category, dietary tags, `ST_DWithin`) and dispatch notifications.

### Frontend (`apps/web`)
- [ ] Build `/recipient/discover` page with List/Map toggle, filter drawer, and distance/expiry sorting (`FR-22`, `FR-23`).
- [ ] Build Claim Submission modal supporting partial or full quantity selection (`FR-24`).
- [ ] Build Donor Claim Management panel on `/donor/listings/[id]` with Accept/Decline actions (`FR-25`).
- [ ] Build Recipient My Claims page (`/recipient/claims`) with Cancel Claim button and confirmation dialog (`FR-27`, `UI-6`).
- [ ] Build Saved Search Alerts management modal (`FR-28`).

---

## 7. Testing & Acceptance Criteria

### Unit & Integration Tests
- [ ] **Discovery & Filtering (`FR-22`, `FR-23`, `NFR-02`):** Querying `/api/v1/listings/discover` with `lat/lng`, `radiusKm=5`, and `dietaryTags=halal` returns only active, non-expired listings matching criteria sorted by distance or expiry in `< 500ms`.
- [ ] **Partial & Full Claiming (`FR-24`, `FR-26`):** Listing has `quantity = 20`. Recipient A claims `8` -> Donor accepts -> `remaining_quantity` becomes `12` and listing stays `'listed'`. Recipient B claims `12` -> Donor accepts -> `remaining_quantity` becomes `0` and listing transitions to `'fully_claimed'`.
- [ ] **Concurrency / Race Condition Test (`Sec 8.3`, `Sec 6.2`):** Two Recipients claim `10` each on a listing with `remaining_quantity = 10`. Firing two concurrent `POST /api/v1/claims/:id/accept` requests results in exactly one `200 OK` (`remaining_quantity = 0`) and one `409 Conflict` (`INSUFFICIENT_REMAINING_QUANTITY`). `remaining_quantity` never drops below `0`.
- [ ] **Auto-Accept (`FR-25`):** Submitting a valid claim on a listing with `auto_accept_first_claim = true` immediately returns claim status `'accepted'` and deducts `remaining_quantity`.
- [ ] **Cancellation Restores Quantity (`FR-27`):** Cancelling an `'accepted'` claim of `10` units on a `'fully_claimed'` (non-expired) listing restores `remaining_quantity` to `10` and sets listing status back to `'listed'`.

### E2E Tests (Playwright)
- [ ] **UC-03 & UC-04 Full Flow:** Verified Recipient filters map for nearby food -> submits partial claim -> Donor receives real-time update -> Donor accepts claim -> listing remaining quantity updates on both screens.
