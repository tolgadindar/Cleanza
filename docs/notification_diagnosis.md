# Cleanza Notification Engine — Diagnosis & Implementation Report

Last updated: 2026-07-05 (notificationSettings auto-repair)

## Executive summary

| Area | Status |
|------|--------|
| `jobCreated` in-app | Working (client fallback + CF trigger) |
| `offerReceived` | Fixed (customerId on offer + dispatch callable + CF trigger fallback) |
| Reminders | Implemented (`notification_reminders` + scheduler + 5‑min worker) |
| **Missing `notificationSettings`** | **Auto-repaired on login + before every notification send** |
| Email | SMTP env checked with presence logs; `sent` or `failed` when configured |
| SMS | `skipped` if phone not verified/missing; `config_missing` without provider secrets |
| Payment/iyzico | Untouched |

---

## Missing `notificationSettings` issue

### Symptom

Firestore notifications showed `email.enabled = false` and `email.status = config_missing` even with SMTP secrets deployed. Some users also lacked `notificationSettings`.

### Root cause

1. **Client-side writer bypassed the engine:** Flutter `InAppNotificationWriter` hardcoded `email.enabled: false` and `status: config_missing` for every `jobCreated` notification — SMTP never ran.
2. **Missing settings:** Legacy users never received default `notificationSettings` until opening settings screen.
3. **SMTP secrets not bound:** Functions v2 requires `secrets: [...]` on callables/triggers for `process.env.SMTP_*` to populate.

### Fix (2026-07-05)

- Job creation calls `createInAppNotification` Cloud Function (full engine with email/SMS).
- `resolveChannelEnabled()` — missing settings use operational defaults; only explicit `false` disables.
- SMTP/SMS secrets bound via `NOTIFICATION_CHANNEL_SECRETS` on all notification functions.
- Client fallback writes in-app only with correct `email.enabled` defaults.

### Automatic repair

| Trigger | Implementation |
|---------|----------------|
| **Login / session hydration** | `userNotificationSettingsBootstrapProvider` in `AuthWrapper` |
| **Before every notification** | `ensureUserNotificationSettings()` in Cloud Functions engine |
| **Settings screen open** | `ensureUserNotificationSettings()` on load |
| **Admin bulk repair (dev)** | Callable `repairAllUserNotificationSettings` (active admin only); button visible in debug + admin |

### Merge rules

- Missing entire map → write full defaults
- Missing event key → add that event with defaults
- Missing channel key under an event → add only missing channel default
- **Existing `true`/`false` choices are never overwritten**

### Default map

| Event | inApp | email | sms |
|-------|-------|-------|-----|
| jobCreated | true | true | false |
| offerReceived | true | true | true |
| offerAccepted | true | true | true |
| jobStatusChanged | true | true | true |
| messageReceived | true | false | false |
| providerApplicationStatus | true | true | true |
| paymentStatus | true | true | true |
| marketing | false | false | false |

### Debug logs

- `NOTIFICATION_SETTINGS_ENSURE_STARTED`
- `NOTIFICATION_SETTINGS_MISSING_DEFAULTS_WRITTEN`
- `NOTIFICATION_SETTINGS_PARTIAL_DEFAULTS_MERGED`
- `NOTIFICATION_SETTINGS_EXISTING_PRESERVED`
- `NOTIFICATION_SETTINGS_ENSURE_FAILED`

---

## Email / SMS status rules

### Email

1. Resolve `email.enabled` from merged settings (defaults above).
2. Log `EMAIL_ENABLED_RESOLVED`.
3. If disabled → `skipped`.
4. If enabled but no `user.email` → `skipped` (`email_missing`).
5. If enabled and email exists → log `EMAIL_SECRET_CHECK_STARTED` + `SMTP_*_PRESENT` (no secret values).
6. If SMTP configured → attempt send → `sent` or `failed` (never `config_missing`).
7. If SMTP not configured → `config_missing` + `EMAIL_CONFIG_MISSING_REASON`.

### SMS

1. Resolve `sms.enabled` from merged settings.
2. Log `SMS_ENABLED_RESOLVED`.
3. If disabled → `skipped`.
4. If enabled but `phoneVerified != true` → `skipped` (`phone_not_verified`).
5. If enabled but no `phoneNumber` → `skipped` (`phone_missing`).
6. If enabled + verified + phone present but no SMS secrets → `config_missing`.
7. Never fake `sent`.

---

## PART 1 — Root cause analysis

### 1. Why `jobCreated` works

- `InAppNotificationWriter` runs inside `_persistJobDocument` after a successful job write.
- Writes directly to `notifications` with `userId == auth.uid`.
- Firestore rules allow signed-in users to create their own notification docs.

### 2. Why `offerReceived` did not work

1. **`submitOffer` omitted `customerId`** on the offer document.
2. **`onOfferCreated` exited early** when `offer.customerId` was missing.
3. **Client cannot notify the customer** — Firestore rules only allow creating notifications where `userId == auth.uid`; the provider cannot write the customer's notification.
4. **No callable dispatch** was wired from Flutter after offer submit.
5. **Cloud Functions must be deployed** for triggers/callables to run in production.

### 3. Where offers are created

- `lib/services/firestore_service.dart` → `submitOffer()`
- Collection: `offers/{offerId}`

### 4. Does offer creation call the notification engine?

**Now yes (dual path):**

| Path | Mechanism |
|------|-----------|
| Primary | `NotificationDispatchService.dispatchOfferReceived()` → `dispatchNotification` callable |
| Backup | `onOfferCreated` Firestore trigger (resolves `customerId` from job if missing) |

### 5. Does the engine support reminders?

**Yes**, after this implementation:

- Collection: `notification_reminders/{reminderId}`
- Scheduler: `functions/src/notifications/reminder_scheduler.ts`
- Worker: `functions/src/notifications/reminder_worker.ts` (`processNotificationReminders`, every 5 min)
- Flutter read/cancel helper: `lib/services/notification_reminder_service.dart`

### 6. Email provider

- File: `functions/src/notifications/email_provider.ts`
- Sender default: `info@cleanza.com.tr`
- Env: `EMAIL_PROVIDER`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`
- Optional: `SMTP_TLS_SERVERNAME` — SNI hostname when the server cert does not match `SMTP_HOST` (e.g. host `mail.cleanza.com.tr`, cert `*.trwww.com` → set `SMTP_TLS_SERVERNAME=trwww.com`)
- Optional dev-only: `SMTP_ALLOW_INSECURE_TLS=true` disables cert verification (logs a warning; do not use in production)
- Port 587: `secure: false`, `requireTLS: true`; port 465: `secure: true`; both pass `tls.servername`
- Without config → `channelResults.email.status = config_missing` (no fake success)

### 7. SMS provider

- File: `functions/src/notifications/sms_provider.ts`
- Env: `SMS_PROVIDER`, `SMS_API_KEY`, `SMS_API_SECRET`, `SMS_SENDER`
- Without config → `config_missing`
- With config but no HTTP adapter → `failed` (no fake success)
- Requires `phoneVerified == true` → otherwise `skipped`

### 8. Firestore notification rules

**`notifications`**

- Read: own docs only
- Create: own docs, `read == false`, required fields
- Update: only `read`, `readAt`, `updatedAt`
- Delete: denied

**`notification_reminders`**

- Read: own docs only
- Create/update/delete: denied (Admin SDK / Cloud Functions only)

User profile updates validate `communicationConsent` shape.

### 9. Are `notificationSettings` respected?

**Yes** — backend `notification_engine.ts` loads `users/{uid}.notificationSettings.{eventKey}.{inApp|email|sms}` with operational defaults.

Marketing channels additionally require `communicationConsent.marketingEmail` / `marketingSms`.

Operational SMS requires `communicationConsent.transactionalSms == true`.

### 10. Files modified

| Layer | Files |
|-------|-------|
| Backend engine | `notification_engine.ts`, `event_catalog.ts`, `notification_types.ts`, `dispatch_notification_callable.ts`, `reminder_scheduler.ts`, `reminder_worker.ts`, `email_provider.ts`, `sms_provider.ts`, `notification_triggers_helpers.ts`, `index.ts` |
| Flutter | `firestore_service.dart`, `notification_dispatch_service.dart`, `notification_reminder_service.dart`, `communication_consent.dart`, `notification_settings_service.dart`, `notification_settings_screen.dart`, `app_notification.dart`, `notifications_list_screen.dart`, `job_detail_screen.dart` |
| Firestore | `firestore.rules`, `firestore.indexes.json` |
| Docs | `docs/notification_diagnosis.md` |

---

## Architecture

### `notifications/{notificationId}`

Standard fields: `userId`, `eventKey`, `title`, `body`, `read`, `readAt`, `channelResults`, related IDs, `reminderGroupId`, `reminderStep`, `scheduledFor`, `deliveredAt`, `source: notification_engine`.

### Event coverage

| Event | Trigger |
|-------|---------|
| `jobCreated` | Job persist + `onJobCreated` |
| `offerReceived` | Offer submit + `onOfferCreated` |
| `offerAccepted` | Accept offer + job status trigger |
| `messageReceived` | `onMessageCreated` |
| `paymentStatus` | `onPaymentStatusUpdated` |
| `providerApplicationStatus` | `onUserProviderStatusUpdated` |
| `jobStatusChanged` | `onJobStatusUpdated` |

Turkish copy is centralized in `functions/src/notifications/event_catalog.ts`.

### Reminder sequences

- **Offer received:** 15 min, 2 h, next day (cancelled on view/accept)
- **Job created, no offer:** 2 h, next day
- Welcome / provider job reminders: scheduler hooks prepared; extend in `reminder_scheduler.ts` as needed

Cancellation via `cancelNotificationReminders` callable + worker guards (`viewedByCustomerAt`, accepted offer).

---

## What still needs provider credentials

Set Firebase Functions secrets / env before email/SMS will show `sent`:

```bash
EMAIL_PROVIDER=smtp
SMTP_HOST=...
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
EMAIL_FROM=info@cleanza.com.tr

SMS_PROVIDER=...
SMS_API_KEY=...
SMS_API_SECRET=...
SMS_SENDER=Cleanza
```

Deploy:

```bash
cd cleanza
firebase deploy --only firestore:rules,firestore:indexes,functions
```

---

## Manual test plan (acceptance)

1. Pick a user **without** `notificationSettings` in Firestore.
2. Log in → confirm field is written with full defaults (`NOTIFICATION_SETTINGS_MISSING_DEFAULTS_WRITTEN` in client logs).
3. Trigger `offerReceived` → `channelResults.email.enabled == true`.
4. With SMTP secrets deployed → `email.status` is `sent` or `failed`, **not** `config_missing`.
5. With `phoneVerified == false` → `sms.status == skipped`.
6. Toggle one channel off in settings → re-login → that choice remains (not reset).
7. Admin (debug build) → **Bildirim Ayarlarını Onar** repairs all users via callable.
8. In-app notifications still appear for `jobCreated`.

### Legacy acceptance tests

1. **Customer creates job** → `notifications` doc with `eventKey=jobCreated`; visible in app.
2. **Provider submits offer** → customer gets `offerReceived` ("Yeni teklif aldınız").
3. **Offer not viewed** → `notification_reminders` docs with `status=scheduled`.
4. **Customer opens job detail (offers visible)** → reminders cancelled; `viewedByCustomerAt` set.
5. **Customer accepts offer** → provider gets `offerAccepted`.
6. **Email enabled, SMTP missing** → `channelResults.email.status=config_missing`.
7. **SMS enabled, phone not verified** → `channelResults.sms.status=skipped`.
8. **SMS enabled, verified, SMS env missing** → `channelResults.sms.status=config_missing`.
9. **UI** → Turkish strings only; no raw Firebase errors to user.
10. **`flutter analyze`** passes; payment code unchanged.

---

## Debug log tokens

- `NOTIFICATION_ENGINE_STARTED`
- `NOTIFICATION_IN_APP_CREATE_SUCCESS`
- `NOTIFICATION_CONFIG_MISSING`
- `NOTIFICATION_SKIPPED_PHONE_NOT_VERIFIED`
- `REMINDER_SCHEDULED` / `REMINDER_CANCELLED` / `REMINDER_SENT` / `REMINDER_FAILED`
- `REMINDER_SKIPPED_ALREADY_VIEWED` / `REMINDER_SKIPPED_ALREADY_ACCEPTED`
