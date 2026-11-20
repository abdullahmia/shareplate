# Spec 06: Pickup and Handover Coordination

**SRS Reference:** Section 3.5 (FR-29 to FR-36), Section 6.2 (Data Rules), Section 7.2 & 7.3 (Handover Lifecycle), UC-05  
**Status:** Completed  
**Dependencies:** [04-food-listing.md](./04-food-listing.md), [05-discovery-and-claiming.md](./05-discovery-and-claiming.md)

---

## 1. Overview & Scope

Coordinate the physical collection of food between the matched Recipient and Donor. Once a claim is accepted:
1. Reveal the Donor's exact pickup address, map pin, and contact phone to the matched Recipient (`FR-35`).
2. Allow the Recipient to specify/update the collection time and the collector's name and phone (`FR-29`).
3. Provide the Recipient with a unique, single-use 6-digit **Handover Code** (`FR-34`).
4. When the collector arrives, the Recipient shows the Handover Code and the Donor enters it in the app to confirm physical handover, transitioning the claim through `Collected` -> `Closed`, updating impact statistics, and unlocking mutual ratings (`FR-33`, `FR-34`).
5. Handle missed pickup windows automatically (`Sec 7.2`).
6. Document the deferred **v1.1 Volunteer Courier** specifications (`FR-30`, `FR-31`, `FR-32`, `FR-36`) so the schema and API remain forward-compatible.

---

## 2. Requirements Traceability

| ID | Requirement | Priority | Release |
| --- | --- | --- | --- |
| FR-29 | The system shall let a Recipient arrange collection of an accepted claim within the pickup window and name the person who will collect it. | Must | v1.0 |
| FR-33 | The system shall track each claim through the statuses Listed, Claimed, Accepted, Collected and Closed, with Cancelled and Expired as end states. | Must | v1.0 |
| FR-34 | The system shall confirm collection with a handover code that the Recipient shows and the Donor enters at pickup. | Must | v1.0 |
| FR-35 | The system shall reveal the exact pickup address only to the matched Recipient once the claim is accepted. | Must | v1.0 |
| FR-30 | The system shall show open delivery tasks to nearby Volunteers, with pickup point, drop-off area, time window and food details. | Deferred | v1.1 |
| FR-31 | A Volunteer shall be able to accept a task, and the system shall assign it to the first Volunteer who accepts. | Deferred | v1.1 |
| FR-32 | The system shall let a Volunteer release an accepted task and re-open it for others. | Deferred | v1.1 |
| FR-36 | The system shall let a Volunteer share live location during an active task. | Deferred | v1.1 |
| Sec 6.2 | Each Claim shall have exactly one handover code, usable once. | Must | v1.0 |
| Sec 7.2 | If Recipient misses the pickup window, the claim is cancelled and the quantity returns to the listing if it has not expired. | Must | v1.0 |

---

## 3. State Machine & Handover Lifecycle (`FR-33`, `Sec 7.3`)

```mermaid
stateDiagram-v2
    [*] --> Listed : Donor publishes listing
    Listed --> Claimed : Recipient submits claim
    Listed --> Expired : Expiry time reached (no claims)
    Claimed --> Accepted : Donor accepts (or auto-accept)
    Claimed --> Declined : Donor declines
    Claimed --> Cancelled : Recipient cancels
    Accepted --> Collected : Donor verifies 6-digit Handover Code
    Accepted --> Cancelled : Recipient/Donor cancels OR Pickup window missed
    Collected --> Closed : System records impact ledger & closes claim
```

### Valid State Transitions Enforced by API
- `claimed` -> `accepted` (Donor) | `declined` (Donor) | `cancelled` (Recipient/System)
- `accepted` -> `collected` -> `closed` (Donor submitting valid `handoverCode`)
- `accepted` -> `cancelled` (Recipient before pickup, Donor before pickup, or System missed-pickup job)
- Terminal states (`declined`, `cancelled`, `expired`, `closed`) **cannot** transition to any other state.

---

## 4. Database Schema & RLS Policies

### 4.1 Handover Secrets Table (`Sec 6.2`, `FR-34`)
Created in Spec 05 to isolate the plaintext handover code from the Donor:
```sql
CREATE TABLE public.claim_handover_secrets (
  claim_id UUID PRIMARY KEY REFERENCES public.claims(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  code_plain CHAR(6) NOT NULL,
  failed_attempts INT NOT NULL DEFAULT 0,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```
- **RLS on `public.claim_handover_secrets`**:
  - `SELECT`: Strictly `recipient_id = auth.uid()` (Donor cannot read `code_plain`).

### 4.2 v1.1 Volunteer Delivery Tasks Table (`FR-30`, `FR-31`, `FR-32`, `FR-36`)
Prepared for v1.1 courier expansion:
```sql
CREATE TABLE public.volunteer_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL UNIQUE REFERENCES public.claims(id) ON DELETE CASCADE,
  volunteer_id UUID REFERENCES public.users(id),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'assigned', 'picked_up', 'delivered', 'cancelled')),
  last_known_location GEOGRAPHY(POINT, 4326),
  location_updated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 5. API Endpoints & Contracts (`apps/api`)

| Method | Endpoint | Auth / Role | Description |
| --- | --- | --- | --- |
| `PATCH` | `/api/v1/claims/:id/pickup-arrangement` | Recipient (Owner) | Set or update `collector_name`, `collector_phone`, and `estimated_arrival_at` (must fall within `listing.pickup_window_start` and `listing.pickup_window_end`) (`FR-29`). |
| `GET` | `/api/v1/claims/:id/handover-details` | Recipient (Owner) or Donor (Owner) | Returns exact pickup address & contact phone (`listing_private_locations`) once `status IN ('accepted', 'collected', 'closed')` (`FR-35`). Also returns `code_plain` **only** when requester is the Recipient (`FR-34`). |
| `POST` | `/api/v1/claims/:id/confirm-handover` | Donor (Owner) | Donor submits `{ handoverCode: "123456" }`. Verifies code against `claims.handover_code_hash` & `used_at IS NULL`, marks code used, transitions claim `accepted` -> `collected` -> `closed`, creates `impact_records` entry (`FR-48`), and emits completion notifications (`FR-33`, `FR-34`). |
| `GET` | `/api/v1/claims/:id` | Recipient (Owner), Donor (Owner) or Admin | One claim with its listing summary, for the claim detail page (`FR-33`). |
| `POST` | `/api/v1/claims/:id/ratings` | Recipient (Owner) or Donor (Owner) | Rate the counterparty of a `closed` claim, once per party (`FR-43`, Spec 08). |
| `GET` | `/api/v1/volunteer/tasks` | Volunteer (v1.1) | List nearby open delivery tasks (`FR-30`). |
| `POST` | `/api/v1/volunteer/tasks/:id/accept` | Volunteer (v1.1) | Atomically assign task to first Volunteer (`FR-31`). |
| `POST` | `/api/v1/volunteer/tasks/:id/release` | Volunteer (v1.1) | Release accepted task back to `'open'` (`FR-32`). |
| `POST` | `/api/v1/volunteer/tasks/:id/location` | Volunteer (v1.1) | Broadcast live GPS coordinates during active task (`FR-36`). |

---

## 6. Frontend Pages & Components (`apps/web`)

Both screens live on one role-aware route, `/claims/[id]` (the app has no role-prefixed routes).

- **Recipient Active Pickup Screen (`/claims/[id]`):**
  - **Status Timeline Stepper (`FR-33`):** `Listed` -> `Claimed` -> `Accepted` -> `Collected` -> `Closed`.
  - **Unlocked Pickup Location Card (`FR-35`):** Exact street address, pickup instructions, Donor phone button (`tel:`), and "Open in Maps" directions link.
  - **Collector Arrangement Form (`FR-29`):** Edit Collector Name, Collector Phone, and Estimated Arrival Time.
  - **Prominent Handover Code Card (`FR-34`):** Large 6-digit OTP display (e.g., `4 8 2 9 1 0`) with instructions: *"Show this code to the Donor when collecting the food."*
- **Donor Handover Confirmation Modal (`/claims/[id]`, also from the listing's claims panel):**
  - Shows expected Collector Name, Collector Phone, and Estimated Arrival Time (`FR-29`).
  - 6-digit OTP input keypad where Donor enters the code shown by the Recipient to complete handover (`FR-34`).

---

## 7. Implementation Todo Checklist

### Database
- [x] Verify `claim_handover_secrets` and `listing_private_locations` RLS policies ensure exact address is hidden before `accepted` and handover code is hidden from Donor.
- [x] Add migration stub for `volunteer_tasks` (v1.1 readiness).

### Backend (`apps/api`)
- [x] Implement `PATCH /api/v1/claims/:id/pickup-arrangement` validating that `estimated_arrival_at` is within `[pickup_window_start, pickup_window_end]` (`FR-29`).
- [x] Implement `GET /api/v1/claims/:id/handover-details` enforcing `FR-35` (exact address returned only if claim is `accepted`, `collected`, or `closed`) and `FR-34` (`code_plain` returned only to Recipient).
- [x] Implement `POST /api/v1/claims/:id/confirm-handover` in a database transaction:
  - Lock claim row (`FOR UPDATE`).
  - Verify requester is the listing's Donor and `claim.status === 'accepted'`.
  - Rate-limit / block after 5 failed code attempts on the same claim.
  - Verify `handoverCode` matches `handover_code_hash` and `used_at IS NULL` (`Sec 6.2`).
  - Set `used_at = NOW()`, `collected_at = NOW()`, `closed_at = NOW()`, `status = 'closed'`.
  - If all listing quantity has now been collected/closed, set `listing.status = 'closed'`.
  - Trigger `ImpactService.recordCompletedHandover(claim)` (`FR-48`) and `NotificationsService.notifyHandoverCompleted(claim)` (`FR-37`, `FR-38`).
  - _Implemented in `0006_pickup_and_handover.sql`: `handover_ledger` (Spec 09 schema) is written in the same transaction; completion notifications are in-app until Spec 07 adds email/SMS._
- [x] Implement missed-pickup cron job (`@Cron('*/5 * * * *')`): find claims where `status = 'accepted'` and `listing.pickup_window_end + grace_period < NOW()`, cancel the claim (`decline_or_cancel_reason = 'missed_pickup_window'`), restore quantity to listing if `listing.expires_at > NOW()`, and notify both parties (`Sec 7.2`). Grace period: `MISSED_PICKUP_GRACE_MINUTES` (30).

### Deferred to v1.1
- [ ] Volunteer task endpoints (`FR-30`, `FR-31`, `FR-32`, `FR-36`): only the `volunteer_tasks` table exists so far.

### Frontend (`apps/web`)
- [x] Build `<ClaimStatusStepper />` component visualizing `FR-33` lifecycle states.
- [x] Build Recipient Pickup Arrangement form (`FR-29`) and Unlocked Exact Address + Directions card (`FR-35`).
- [x] Build Recipient 6-digit Handover Code display card (`FR-34`).
- [x] Build Donor 6-digit Handover Code verification modal (`FR-34`) with instant success state and prompt to rate the Recipient (`FR-43`).

---

## 8. Testing & Acceptance Criteria

### Unit & Integration Tests
- [x] **Address Reveal Security (`FR-35`):** Calling `GET /api/v1/claims/:id/handover-details` while `claim.status === 'claimed'` returns `403 Forbidden`. Once `claim.status === 'accepted'`, it returns `exact_address`, `exact_location`, and `contact_phone`.
- [x] **Collector Arrangement (`FR-29`):** Submitting `estimated_arrival_at` outside the listing's `pickup_window_start`..`pickup_window_end` returns `400 Bad Request`.
- [x] **Handover Code Verification (`FR-34`, `Sec 6.2`):**
  - Donor submitting wrong 6-digit code receives `400 Bad Request` (`INVALID_HANDOVER_CODE`) and claim stays `'accepted'`.
  - Donor submitting the correct 6-digit code transitions claim to `'closed'` (`collected_at` and `closed_at` populated) and marks `used_at`.
  - Submitting the same code a second time returns `409 Conflict` (`HANDOVER_CODE_ALREADY_USED`).
- [x] **Missed Pickup Window (`Sec 7.2`):** When `pickup_window_end` passes without collection, the cron job cancels the claim and restores `quantity` to `listing.remaining_quantity` (if listing is not yet expired).

### E2E Tests (Playwright)
- [x] **UC-05 Full Flow:** Recipient views accepted claim -> sees exact pickup address and 6-digit handover code -> updates collector name -> Donor opens claim -> enters the 6-digit code -> both screens update via Realtime to `Closed` and prompt for a 1–5 star rating.
