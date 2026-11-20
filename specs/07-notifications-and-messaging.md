# Spec 07: Notifications and Messaging

**SRS Reference:** Section 3.6 (FR-37 to FR-42), Section 4.3 (Realtime, Email, SMS, Web Push), Section 6.1 (Notification, Message), Section 6.3 (90-day Message Retention), NFR-03  
**Status:** Completed  
**Dependencies:** [02-user-management-and-auth.md](./02-user-management-and-auth.md), [05-discovery-and-claiming.md](./05-discovery-and-claiming.md), [06-pickup-and-handover.md](./06-pickup-and-handover.md)

---

## 1. Overview & Scope

Deliver timely multi-channel notifications (In-App Realtime, Email, SMS, and Web Push) for every lifecycle event affecting a Donor or Recipient, respecting per-event user channel preferences. Send automated reminders 1 hour before a pickup window opens. Provide real-time in-app messaging between the Donor and Recipient of an accepted claim, remaining active until 24 hours after claim closure.

---

## 2. Requirements Traceability

| ID | Requirement | Priority | Release |
| --- | --- | --- | --- |
| FR-37 | The system shall send in-app notifications for every status change affecting a user. | Must | v1.0 |
| FR-38 | The system shall send email notifications for key events (claim received, claim accepted, delivery complete). | Must | v1.0 |
| FR-39 | The system shall send SMS for time-critical events (pickup reminder, claim accepted). | Should | v1.1 |
| FR-40 | The system shall send a reminder to the Donor and Recipient 1 hour before a pickup window opens. | Should | v1.1 |
| FR-41 | The system shall provide in-app messaging between parties of an accepted claim, available until 24 hours after closure. | Should | v1.1 |
| FR-42 | The system shall let users set which channels they receive per event type. | Should | v1.1 |
| NFR-03 | New claims and status changes shall reach affected users in under 5 seconds (via Supabase Realtime with polling fallback). | Should | v1.0 |
| Sec 6.3 | Messages retained for 90 days after claim closure, then deleted. | Must | v1.0 |

---

## 3. Database Schema & RLS Policies

### 3.1 Tables

#### `public.notifications`
```sql
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'verification_decision',
    'claim_received',
    'claim_accepted',
    'claim_declined',
    'claim_cancelled',
    'listing_expired',
    'pickup_reminder_1h',
    'handover_completed',
    'new_message',
    'search_alert_match',
    'moderation_warning'
  )),
  title_en TEXT NOT NULL,
  title_bn TEXT NOT NULL,
  body_en TEXT NOT NULL,
  body_bn TEXT NOT NULL,
  reference_type TEXT CHECK (reference_type IN ('listing', 'claim', 'organization', 'report')),
  reference_id UUID,
  channels_dispatched TEXT[] NOT NULL DEFAULT '{in_app}',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id, is_read, sent_at DESC);
```

#### `public.notification_preferences` (`FR-42`)
```sql
CREATE TABLE public.notification_preferences (
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  in_app BOOLEAN NOT NULL DEFAULT TRUE,
  email BOOLEAN NOT NULL DEFAULT TRUE,
  sms BOOLEAN NOT NULL DEFAULT FALSE,
  web_push BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (user_id, event_type)
);
```

#### `public.messages` (`FR-41`)
```sql
CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  text TEXT NOT NULL CHECK (char_length(trim(text)) BETWEEN 1 AND 2000),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_messages_claim_sent ON public.messages(claim_id, sent_at ASC);
```

### 3.2 Row Level Security (RLS) & Realtime Publication
- Enable Supabase Realtime publication for `public.notifications` and `public.messages`.
- **`public.notifications` RLS**:
  - `SELECT` / `UPDATE`: `user_id = auth.uid()`.
- **`public.messages` RLS**:
  - `SELECT`: Restricted to the claiming Recipient (`c.recipient_id = auth.uid()`), the listing's Donor (`l.donor_id = auth.uid()`), and `admin`.
  - `INSERT`: Handled via NestJS API so the 24-hour post-closure cutoff (`FR-41`) and rate limits are strictly enforced.

---

## 4. API Endpoints & Contracts (`apps/api`)

| Method | Endpoint | Auth / Role | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/notifications` | Authenticated | List user's in-app notifications (paginated, filterable by `unreadOnly=true`) (`FR-37`). |
| `POST` | `/api/v1/notifications/:id/read` | Authenticated | Mark a single notification as read (`FR-37`). |
| `POST` | `/api/v1/notifications/read-all` | Authenticated | Mark all unread notifications for the user as read (`FR-37`). |
| `GET` | `/api/v1/notifications/preferences` | Authenticated | Get per-event channel matrix (`in_app`, `email`, `sms`, `web_push`) (`FR-42`). |
| `PUT` | `/api/v1/notifications/preferences` | Authenticated | Update per-event channel preferences (`FR-42`). |
| `POST` | `/api/v1/claims/:id/messages/read` | Matched Donor or Recipient | Mark the other party's messages (and their `new_message` notifications) as read (`FR-41`). |
| `GET` | `/api/v1/claims/:id/messages` | Matched Donor or Recipient (Admin read-only) | Fetch message history for an accepted/closed claim (`FR-41`). |
| `POST` | `/api/v1/claims/:id/messages` | Matched Donor or Recipient | Send a message on a claim. Allowed only when `claim.status = 'accepted'` OR (`claim.status IN ('collected', 'closed')` AND `NOW() <= claim.closed_at + INTERVAL '24 hours'`) (`FR-41`). |

---

## 5. Frontend Pages & Components (`apps/web`)

- `<NotificationBell />` (Header component):
  - Displays live unread count badge updated via Supabase Realtime subscription on `public.notifications` (with 30s polling fallback `Sec 4.4`, `NFR-03`).
  - Dropdown list showing recent notifications in the user's selected language (`en` or `bn`), clicking navigates to the linked listing/claim and marks as read.
- `/notifications` — Full notification center with filter tabs (`All`, `Unread`) and "Mark all as read".
- `/settings/notifications` — Matrix toggle table allowing users to enable/disable Email, SMS, and Web Push per event type (`FR-42`).
- `<ClaimChatBox claimId={id} />` — Embedded real-time chat inside the role-aware `/claims/[id]` page (Spec 06):
  - Subscribes to `public.messages` filtered by `claim_id=eq.${id}`.
  - Shows a countdown banner when claim is `closed` ("Chat closes in X hours") and becomes read-only once `closed_at + 24h` passes (`FR-41`).

---

## 6. Implementation Todo Checklist

### Database
- [x] Write migration `0007_notifications_and_messages.sql` creating `messages` (`notifications` and `notification_preferences` already existed from 0002/0003), a delivery outbox column and a one-reminder-per-claim index.
- [x] Configure RLS policies and add `notifications` and `messages` to `supabase_realtime` publication.

### Backend (`apps/api`)
- [x] Create `NotificationsModule` with a unified `NotificationDispatcherService` (`NotificationDeliveryService`, an outbox worker run every 10 s, so a rolled-back transaction never sends anything):
  - Looks up user's `notification_preferences` (`FR-42`) and language (`en` / `bn`).
  - Always writes in-app notification row (`FR-37`).
  - Dispatches Email via provider adapter (Resend/SendGrid/SMTP) (`FR-38`).
  - Dispatches SMS via local SMS gateway adapter for `claim_accepted` and `pickup_reminder_1h` (`FR-39`).
  - _Email: `EMAIL_DRIVER=log` (development) or `resend`. SMS: only the `log` driver until a Bangladeshi gateway is chosen._
- [x] Implement 1-hour pickup reminder cron job (`@Cron('*/5 * * * *')`): finds `accepted` claims where `listing.pickup_window_start` is between `55` and `60` minutes from `NOW()` and no `pickup_reminder_1h` notification has been sent yet, then notifies both Donor and Recipient (`FR-40`). _Implemented as "opens within the next 60 minutes" with a unique index, so a claim accepted less than an hour ahead is still reminded once._
- [x] Implement `MessagesController` & `MessagesService` enforcing the `FR-41` rule:
  - Reject messages if `claim.status === 'claimed'`, `'declined'`, or `'cancelled'`.
  - Reject messages if `claim.closed_at IS NOT NULL` and `NOW() > claim.closed_at + INTERVAL '24 hours'` with `403 Forbidden` (`CHAT_WINDOW_EXPIRED`).
- [x] Implement daily retention cleanup cron job that deletes rows from `public.messages` where the parent claim's `closed_at < NOW() - INTERVAL '90 days'` (`Sec 6.3`). _Cancelled claims count from `cancelled_at`._

### Deferred
- [ ] Web Push delivery (`FR-42` lists it as a channel): the preference column exists, but no service worker or VAPID keys yet, so the settings page offers only Email and SMS.
- [ ] Production SMS gateway adapter (`FR-39`, v1.1): plug a provider into `SMS_CHANNEL`.

### Frontend (`apps/web`)
- [x] Build `useRealtimeNotifications` hook using Supabase Realtime channel + TanStack Query cache invalidation + polling fallback (`NFR-03`, `Sec 4.4`).
- [x] Build `<NotificationBell />` and `/notifications` page (`FR-37`).
- [x] Build `/settings/notifications` preference grid (`FR-42`).
- [x] Build `<ClaimChatBox />` with real-time message streaming and read-only state after 24 hours post-closure (`FR-41`).

---

## 7. Testing & Acceptance Criteria

### Unit & Integration Tests
- [x] **In-App & Email Dispatch (`FR-37`, `FR-38`):** Accepting a claim creates a `notifications` row for the Recipient and invokes the Email and SMS provider adapters according to user preferences.
- [x] **1-Hour Pickup Reminder (`FR-40`):** A claim with `pickup_window_start = NOW() + 58 minutes` triggers exactly one `pickup_reminder_1h` notification to both Donor and Recipient (idempotent on subsequent cron runs).
- [x] **Chat Window Rules (`FR-41`):**
  - Sending a message while `claim.status = 'claimed'` (not yet accepted) returns `403 Forbidden`.
  - Sending a message while `claim.status = 'accepted'` or `12 hours` after `closed_at` returns `201 Created`.
  - Sending a message `25 hours` after `closed_at` returns `403 Forbidden` (`CHAT_WINDOW_EXPIRED`).
- [x] **90-Day Message Retention (`Sec 6.3`):** Running the retention job deletes messages for claims closed `91 days` ago while keeping messages for claims closed `30 days` ago.

### E2E Tests (Playwright)
- [x] Donor accepts a claim -> Recipient's `<NotificationBell />` badge increments within `< 5s` (`NFR-03`) -> Recipient opens claim chat and sends "Our driver Rahim is on the way" -> Donor receives message live without page reload.
