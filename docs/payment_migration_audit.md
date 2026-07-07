# Cleanza Payment Infrastructure Audit (PayTR → iyzico)

**Audit date:** 2026-07-05  
**Scope:** Map existing PayTR and payment-related code only. No migration performed.  
**Repo root:** `c:\Cleanza\cleanza`

---

## Executive summary

Cleanza currently runs a **split-brain payment stack**:

| Layer | What exists | What actually runs in the Flutter app |
|-------|-------------|--------------------------------------|
| **Flutter checkout** | PayTR iframe via `PaytrService` + `PaymentWebviewScreen` | **Active** (offer accept, discovery fee, `PaymentCheckoutScreen` inner flow) |
| **Cloud Functions** | `getPaytrToken` (PayTR) + `initializePayment` / `verifyPayment` / `approvePayment` / `createSubMerchant` (iyzico) | **Mixed:** `getPaytrToken` + `createSubMerchant` + `approvePayment` only |
| **Marketing / legal copy** | web-app, web-landing, profile legal text | Says **iyzico** everywhere |
| **Admin** | `web-admin/app/payments` | Expects **`payments`** docs with `iyzicoPaymentId` — but app PayTR path **never writes** that collection |

The live customer payment path **trusts WebView redirect URLs** and then updates Firestore from the client (`acceptOffer`, `markPaymentReceived`). There is **no PayTR server callback** and the iyzico **`verifyPayment` path is not wired** from Flutter.

---

## 1. All PayTR / payment references (path + purpose)

### 1.1 Flutter — active PayTR path

| File | Symbol / area | Purpose | Status |
|------|---------------|---------|--------|
| `lib/services/paytr_service.dart` | `PaytrService.getPaymentToken` | Calls Cloud Function `getPaytrToken`; returns iframe token | **Active** |
| `lib/screens/payment_webview_screen.dart` | `PaymentWebviewScreen` | Loads `https://www.paytr.com/odeme/guvenli/{token}`; pops `true/false` on success/fail URL match | **Active** |
| `lib/config/payment_config.dart` | `successUrl`, `failUrl`, `currency` | WebView redirect detection (`cleanza.com/payment/success\|fail`) | **Active** (generic URLs; PayTR-specific comment) |
| `lib/screens/job_detail_screen.dart` | Offer accept flow (~L609–676) | PayTR token → WebView → `acceptOffer(paymentReceived: true)` | **Active** |
| `lib/screens/job_detail_screen.dart` | `_handleDiscoveryPayment` (~L854–907) | PayTR token → WebView → `updatePaymentStage(dispute)` | **Active** |
| `lib/screens/job_detail_screen.dart` | `PaymentCheckoutScreen` (~L911+) | Alternate checkout UI with PayTR + `markPaymentReceived` | **Dead code** (class exists; **no navigation** to it found) |
| `lib/screens/emergency_payment_screen.dart` | `_startPaymentProcess` | PayTR emergency checkout | **Dead code** (screen **never referenced** elsewhere) |

### 1.2 Flutter — generic payment domain (provider-agnostic)

| File | Symbol / area | Purpose | Status |
|------|---------------|---------|--------|
| `lib/models/job_card.dart` | `PaymentStatus`, `PaymentStage` | Job-level payment state machine | **Active** (core model) |
| `lib/services/firestore_service.dart` | `markPaymentReceived`, `updatePaymentStage`, `acceptOffer`, `releasePayment`, `openDispute`, `markWorkFinished` | Client-side job/payment state updates | **Active** |
| `lib/screens/job_detail_screen.dart` | `_buildPaymentStage`, discovery UI | Customer payment stage display | **Active** |
| `lib/screens/provider_job_detail_screen.dart` | `_buildPaymentStage`, payment gating | Provider payment stage display | **Active** |
| `lib/core/marketplace/customer_job_status_banner.dart` | `paymentStageLabel` | Turkish labels for stages | **Active** |
| `lib/core/marketplace/address_visibility_policy.dart` | Uses `paymentStatus` | Address unlock after payment | **Active** |
| `lib/core/marketplace/job_status_mapper.dart` | Payment-aware status mapping | Job lifecycle | **Active** |
| `lib/widgets/customer/customer_job_actions_bar.dart` | `releasePayment` | Customer releases escrow | **Active** (calls iyzico `approvePayment`) |
| `lib/widgets/customer/customer_job_listing_card.dart` | `paymentStatus == odemeAlindi` | Track button visibility | **Active** |
| `lib/screens/home_screen.dart` | Payment status filters | Customer job lists | **Active** |
| `lib/screens/payment_methods_screen.dart` | Mock card form | Placeholder “saved cards” UI | **Dead / stub** (no backend) |
| `lib/screens/tax_settings_screen.dart` | `createSubMerchant` call | Provider tax/IBAN → iyzico sub-merchant registration | **Active** (iyzico backend) |

### 1.3 Flutter — broken / unused iyzico client

| File | Symbol | Purpose | Status |
|------|--------|---------|--------|
| `lib/services/iyzico_service.dart` | `IyzicoService.getPaymentUrl` | Calls **`getIyzicoPaymentUrl`** Cloud Function | **Dead / broken** — **function does not exist** in `functions/src` |

### 1.4 Cloud Functions (`functions/src/payment_functions.ts`)

| Export | Provider | Purpose | Called from Flutter? |
|--------|----------|---------|----------------------|
| `getPaytrToken` | PayTR | HMAC token + POST `paytr.com/odeme/api/get-token` | **Yes** (`PaytrService`) |
| `createSubMerchant` | iyzico | Register provider sub-merchant; writes `users/{uid}.paymentInfo` | **Yes** (`tax_settings_screen.dart`) |
| `initializePayment` | iyzico | Checkout form init; commission split; returns HTML/token/URL | **No** |
| `verifyPayment` | iyzico | Retrieves checkout result; updates `jobs` + creates `payments` doc | **No** |
| `approvePayment` | iyzico | Escrow release (`iyzipay.approval.create`); updates job + payment doc | **Yes** (`releasePayment`) |
| `getIyzicoPaymentUrl` | — | — | **Does not exist** (client expects it) |

Compiled mirrors: `functions/lib/payment_functions.js`, `functions/lib/index.js` (build output).

Re-export: `functions/src/index.ts` exports all five payment functions.

### 1.5 Firestore rules (`firestore.rules`)

Payment-related helpers (not a dedicated `payments` collection rule block found):

- `isJobPaid(jobData)` — checks `paymentStatus` in `odemeAlindi`, `paid`, `isTamamlandi`, `authorized`, `succeeded`
- Customer payment update allow-list includes `paymentStatus`, `paymentStage`
- Job status transitions reference `payment_pending`, `offer_accepted`, `active`

**Gap:** No `match /payments/{id}` rules found in current rules file.

### 1.6 Firestore fields (runtime)

**On `jobs/{jobId}` (Flutter model + writes):**

| Field | Values / notes |
|-------|----------------|
| `paymentStatus` | `odemeAlinmadi`, `odemeAlindi`, `isTamamlandi`, legacy `not_paid`, aliases `paid`, etc. |
| `paymentStage` | `cleanzaEscrow`, `inProgress`, `releaseable`, `released`, `dispute` |
| `status` | Includes `payment_pending`, `offer_accepted`, `active`, `completed` |
| `agreedPrice` | Set on offer accept |
| Address privacy flags | `addressLocked`, `fullAddressHidden`, `addressHiddenUntilPayment` tied to payment |

**On `payments/{id}` (iyzico `verifyPayment` only — not used by PayTR app flow):**

```ts
{ jobId, customerId, paymentId, amount, status: 'pending_approval', token, createdAt }
```

**On `users/{uid}` (iyzico sub-merchant):**

```ts
paymentInfo: { subMerchantKey, isVerified, updatedAt }
```

**Admin-adjacent collections (read by web-admin, not written by current PayTR flow):**

- `payments` — admin list expects `iyzicoPaymentId`, `fee`, `netAmount`
- `payout_requests`, `provider_balances`, `balance_ledger`
- `system_settings/config` — `commissionRate`, `commissionRanges`, `locationRates` (used by `initializePayment`)

### 1.7 Web admin

| File | Purpose |
|------|---------|
| `web-admin/app/payments/page.tsx` | Lists `payments` collection; CSV export with Iyzico ID column |
| `web-admin/lib/firestore.ts` | `fetchPayments`, `fetchPayoutRequests`, payout status updates |
| `web-admin/lib/types.ts` | `PaymentDto`, `PayoutRequestDto`, commission settings types |
| `web-admin/app/settings/page.tsx` | Commission rate / range configuration |

### 1.8 Marketing / legal (iyzico copy only — no PayTR)

| Area | Files |
|------|-------|
| Flutter legal | `lib/screens/profile_screen.dart` (privacy mentions iyzico) |
| web-app | `src/app/*/page.tsx` (terms, privacy, welcome, etc.) |
| web-landing | `app/page.tsx`, footer, legal pages |

### 1.9 Tests touching payment fields

| File | Notes |
|------|-------|
| `test/unit/address_visibility_policy_test.dart` | `paymentStatus` gating |
| `test/unit/provider_job_privacy_view_model_test.dart` | Paid vs unpaid |
| `test/unit/job_creation_flow_test.dart` | Initial `not_paid` |
| `test/unit/customer_job_status_banner_test.dart` | Stage labels |
| Others | `job_status_mapper`, `job_lifecycle`, `job_cancellation`, `safe_job_mapper` |

---

## 2. Active vs dead code

### Active payment code (production path today)

```
Customer accepts offer (job_detail_screen)
  → PaytrService.getPaymentToken()
  → Cloud Function getPaytrToken
  → PaymentWebviewScreen (PayTR iframe)
  → on success URL → acceptOffer(paymentReceived: true)  [client-trust]

Discovery fee (job_detail_screen._handleDiscoveryPayment)
  → same PayTR path → updatePaymentStage(dispute)

Customer completes job (customer_job_actions_bar / job_detail)
  → firestore_service.releasePayment()
  → Cloud Function approvePayment (iyzico approval API)

Provider tax onboarding (tax_settings_screen)
  → Cloud Function createSubMerchant (iyzico)
```

### Dead / stub / broken code

| Item | Reason |
|------|--------|
| `lib/services/iyzico_service.dart` | Calls missing `getIyzicoPaymentUrl` |
| `initializePayment` / `verifyPayment` (backend) | Implemented but **never invoked** from Flutter |
| `PaymentCheckoutScreen` | Defined in `job_detail_screen.dart`; **never pushed** |
| `EmergencyPaymentScreen` | **No imports / navigation** anywhere |
| `PaymentMethodsScreen` | UI mock only; fake “card saved” snackbar |
| PayTR server callback handler | **Does not exist** in Cloud Functions |
| `payments` Firestore writes from app | Only `verifyPayment` would write; PayTR path skips it |

### Hybrid (keep logic, replace provider)

| Item | Notes |
|------|-------|
| `PaymentWebviewScreen` | Provider-specific URL today; structure reusable for iyzico HTML checkout |
| `payment_config.dart` | Success/fail URLs are provider-agnostic |
| `firestore_service` payment stage methods | Keep; wire to verified backend events |
| `approvePayment` | Already iyzico — keep after checkout migration |

---

## 3. Current architecture map

### Screens

| Screen | Route registered? | Payment provider |
|--------|-------------------|------------------|
| `PaymentWebviewScreen` | Imperative `Navigator.push` | PayTR iframe |
| `PaymentMethodsScreen` | From dead `PaymentCheckoutScreen` only | None (stub) |
| `PaymentCheckoutScreen` | Not used | Would use PayTR |
| `EmergencyPaymentScreen` | Not used | Would use PayTR |
| `job_detail_screen` (embedded flows) | Main app | PayTR |
| `tax_settings_screen` | Provider settings | iyzico sub-merchant |

**Note:** No payment routes in `lib/core/routing/` — all payment navigation is imperative.

### Services

| Service | Role |
|---------|------|
| `PaytrService` | Active checkout token client |
| `IyzicoService` | Broken stub |
| `FirestoreService` | Job payment state + `releasePayment` → `approvePayment` |

### Models

| Model | Location | Role |
|-------|----------|------|
| `PaymentStatus` / `PaymentStage` | `lib/models/job_card.dart` | Canonical job payment enums |
| `PaymentDto` | `web-admin/lib/types.ts` | Admin payment list (iyzico-oriented) |
| `users.paymentInfo` | Firestore (implicit) | Sub-merchant key from `createSubMerchant` |

### Active Cloud Functions (payment)

See section 1.4. Non-payment functions in `index.ts` (FCM, pricing cron, admin sync) are out of scope.

---

## 4. API keys / secrets in frontend?

| Location | Finding |
|----------|---------|
| `lib/config/payment_config.dart` | Merchant ID/key/salt **commented out**; comment says moved to backend ✓ |
| `lib/services/paytr_service.dart` | No secrets; only calls callable ✓ |
| `lib/services/iyzico_service.dart` | No secrets ✓ |
| `.env.dev` / `.env.prod` (referenced in pubspec) | **Not scanned for values** — ensure no `PAYTR_*` / `IYZICO_*` keys are loaded into Flutter |
| `functions/src/payment_functions.ts` | **Secrets in source (backend only, still a risk):** |
| | • `IYZICO_CONFIG.apiKey` / `secretKey` = `'sandbox-....'` placeholders |
| | • PayTR `merchantId` / `merchantKey` / `merchantSalt` = `'REPLACE_WITH_REAL_*'` |

**Verdict:** Flutter frontend does **not** embed live PayTR/iyzico secrets today. Backend **does** embed placeholder credentials in git — move to Firebase Secret Manager / `functions.config()` before production.

---

## 5. PayTR files safe to remove later (post-iyzico cutover)

Remove **only after** iyzico checkout + verification is live and tested:

| File / symbol | Action |
|---------------|--------|
| `lib/services/paytr_service.dart` | Delete |
| `getPaytrToken` in `functions/src/payment_functions.ts` | Delete function + export |
| PayTR block inside `payment_webview_screen.dart` (lines loading `paytr.com/odeme/guvenli/`) | Remove; keep WebView shell |
| PayTR comments in `payment_config.dart` | Clean up |
| `lib/screens/emergency_payment_screen.dart` | Delete or rewrite to iyzico (currently dead) |
| PayTR-specific copy in `emergency_payment_screen.dart` (“PayTR güvencesiyle”) | Update if screen kept |
| `functions/lib/payment_functions.js` PayTR section | Regenerate via `npm run build` after TS change |

**Do not remove yet:** anything in section 6 until replacement exists.

---

## 6. Generic payment files to keep (rename/refactor later)

| Current path | Recommended future name / role |
|--------------|--------------------------------|
| `lib/services/iyzico_service.dart` | `lib/services/payment_service.dart` — single checkout client |
| `lib/screens/payment_webview_screen.dart` | Keep name — host checkout HTML or redirect URL |
| `lib/config/payment_config.dart` | Keep — success/fail/deep-link URLs, currency |
| `lib/models/job_card.dart` (`PaymentStatus`, `PaymentStage`) | Keep enums; document canonical string values |
| `lib/services/firestore_service.dart` (payment methods) | Keep; stop trusting WebView alone — call `verifyPayment` |
| `functions/src/payment_functions.ts` | Split optional: `iyzico_functions.ts` + shared commission helper |
| `web-admin/app/payments/page.tsx` | Keep; align columns with unified `payments` schema |
| Payment stage UI in `job_detail_screen`, `provider_job_detail_screen`, banners | Keep UI; swap checkout backend |

---

## 7. Safe iyzico migration plan (phased)

### Phase 0 — Checkpoint (current)

- Commit identity/job/privacy work separately (already planned).
- Do **not** start PayTR deletion until iyzico checkout works end-to-end in sandbox.

### Phase 1 — Backend hardening (no Flutter cutover yet)

1. Move `IYZICO_CONFIG` and any PayTR remnants to **Firebase secrets** (`defineSecret`).
2. Implement missing callable: either rename client to use existing `initializePayment` or add thin `getIyzicoPaymentUrl` wrapper.
3. Replace dummy `callbackUrl: 'https://google.com'` with:
   - HTTPS **iyzico callback** Cloud Function (`onRequest`) **or**
   - App deep link + server-side `checkoutForm.retrieve` via `verifyPayment`.
4. Add **idempotent** payment logging: every successful charge writes `payments/{id}` with stable schema.
5. Add Firestore **security rules** for `payments` (admin read; client deny writes).

### Phase 2 — Flutter checkout swap

1. Replace `PaytrService` usage in `job_detail_screen` (3 call sites) with unified `PaymentService`:
   - `initializePayment` → receive `token` / `paymentPageUrl` / `html`
   - Open `PaymentWebviewScreen` with `htmlContent` or URL
2. On checkout completion, call **`verifyPayment`** (not raw `acceptOffer` / `markPaymentReceived` alone).
3. Move `acceptOffer(paymentReceived: true)` **into** `verifyPayment` success handler (server-authoritative) or call it only after verified CF response.
4. Discovery payment flow: same pattern.

### Phase 3 — Escrow alignment

1. Confirm `approvePayment` matches iyzico marketplace / approval API for your merchant model.
2. Ensure `releasePayment` UI errors surface iyzico failures clearly (Turkish).
3. Reconcile admin `payments` list with actual writes.

### Phase 4 — PayTR removal

1. Delete items in section 5.
2. Update marketing only if needed (already says iyzico).
3. Run regression: offer accept → pay → chat → complete → release.

### Phase 5 — Optional cleanups

- Remove `PaymentCheckoutScreen` dead class or wire it properly.
- Remove or implement `PaymentMethodsScreen` (iyzico card storage if product requires it).
- Wire or delete `EmergencyPaymentScreen`.

---

## 8. Backend / Cloud Functions needed for iyzico

| Function | Status | Migration action |
|----------|--------|------------------|
| `createSubMerchant` | Exists | Keep; secrets externalized; validate provider approval gate |
| `initializePayment` | Exists | **Wire to Flutter**; fix buyer/sub-merchant fields from real user/job data |
| `verifyPayment` | Exists | **Wire after checkout**; make sole writer of paid job state + `payments` doc |
| `approvePayment` | Exists, used | Keep; audit commission + sub-merchant split |
| `getIyzicoPaymentUrl` | Missing | Add wrapper **or** point Flutter at `initializePayment` |
| **New:** `iyzicoCallback` (`onRequest`) | Missing | Recommended for webhook / 3DS return verification |
| **New:** `paytrCallback` | N/A | Not needed after PayTR removal |

**Dependencies:** `functions/package.json` already includes `iyzipay@^2.0.64`.

**Commission logic:** Already in `initializePayment` reading `system_settings/config` (`commissionRate`, `commissionRanges`, `locationRates`).

---

## 9. Firestore payment model recommendation

### Unified `payments/{paymentId}` document

```json
{
  "jobId": "string",
  "customerId": "string",
  "providerId": "string | null",
  "amount": 1500.00,
  "currency": "TRY",
  "fee": 150.00,
  "netAmount": 1350.00,
  "commissionRate": 10,
  "status": "pending_approval | authorized | captured | released | failed | refunded",
  "provider": "iyzico",
  "iyzicoPaymentId": "string",
  "iyzicoPaymentTransactionId": "string",
  "conversationId": "jobId",
  "checkoutToken": "string",
  "merchantOid": "string",
  "createdAt": "timestamp",
  "paidAt": "timestamp | null",
  "releasedAt": "timestamp | null",
  "updatedAt": "timestamp"
}
```

### Job document (keep, normalize strings)

| Field | Recommended canonical values |
|-------|---------------------------|
| `paymentStatus` | `odemeAlinmadi` → `odemeAlindi` → `isTamamlandi` (keep Turkish enums for app compatibility) |
| `paymentStage` | `cleanzaEscrow` → `inProgress` → `releaseable` → `released` / `dispute` |
| `paidAt` | Add when payment verified (admin reporting) |
| `lastPaymentId` | Reference to `payments/{id}` |

### User document

Keep `paymentInfo.subMerchantKey` (required before `initializePayment`).

### Rules (future — not changed in this audit)

- Clients: **read own** payment status via job; **no direct** `payments` writes.
- Cloud Functions Admin SDK: sole writer for `payments` and payment fields on `jobs`.
- Admin: read all `payments`.

---

## 10. Security warnings

| # | Severity | Issue |
|---|----------|-------|
| 1 | **Critical** | **Client-trust checkout:** PayTR success is determined by WebView URL match, then Flutter writes `paymentStatus: odemeAlindi` without server verification of PayTR callback. A user could potentially bypass payment. |
| 2 | **Critical** | **No PayTR callback endpoint** in Cloud Functions — no HMAC validation of PayTR `merchant_oid` / amount. |
| 3 | **High** | **Split stacks:** Escrow release uses **iyzico** `approvePayment`, but capture uses **PayTR** — funds flow is inconsistent; release may fail or approve wrong transaction. |
| 4 | **High** | **Placeholder credentials** in `payment_functions.ts` (both PayTR and iyzico sandbox strings) committed to git. |
| 5 | **High** | **`verifyPayment` unused** — `payments` collection and admin dashboard may not reflect real charges. |
| 6 | **Medium** | **`callbackUrl: 'https://google.com'`** in `initializePayment` — invalid for production iyzico. |
| 7 | **Medium** | **Hardcoded buyer TCKN / phone** (`11111111111`, `+905555555555`) in `initializePayment`. |
| 8 | **Medium** | **No Firestore rules** for `payments`, `payout_requests`, `provider_balances` found — verify separately before exposing admin client. |
| 9 | **Low** | `PaymentMethodsScreen` collects card numbers in a local TextField (not PCI-compliant; stub only, but misleading UX). |
| 10 | **Low** | Marketing claims iyzico while app charges via PayTR — legal/compliance mismatch. |

---

## Appendix A — Search term hit summary

| Term | Primary locations |
|------|-------------------|
| `paytr` / `PayTR` | `paytr_service.dart`, `payment_webview_screen.dart`, `job_detail_screen.dart`, `emergency_payment_screen.dart`, `payment_functions.ts` |
| `merchant_id/key/salt/oid` | `payment_functions.ts` (`getPaytrToken` only) |
| `paytr_token` | `payment_functions.ts` HMAC payload |
| `payment` / `payments` | Widespread job model, firestore_service, rules, admin, functions |
| `checkout` | `initializePayment` (iyzico checkout form), `PaymentCheckoutScreen` (dead) |
| `iframe` | PayTR secure iframe URL in WebView |
| `callback` | iyzico `callbackUrl` (dummy); WebView URL intercept (success/fail) |
| `paymentStatus` / `paymentStage` | `job_card.dart`, firestore_service, rules, UI |
| `isPaid` | Local booleans in `job_detail_screen`, `create_request_screen` |
| `paidAt` | web-admin payout types; not on Flutter `JobCard` today |
| `transaction` / `paymentId` | iyzico `verifyPayment` / `approvePayment` |
| `orderId` | Not used; PayTR uses `merchantOid` instead |
| `amount` | All checkout flows |
| `commission` | `initializePayment`, web-admin settings, web-app earnings page |

---

## Appendix B — Suggested pre-migration commit boundary

Keep payment migration **out** of the identity/job checkpoint commit. This audit file (`docs/payment_migration_audit.md`) is documentation-only and safe to commit alongside or after the checkpoint.

**Suggested commit message for this doc:**

```
docs: add PayTR/iyzico payment infrastructure audit before migration
```

---

## Phase 2 PayTR Removal Result

**Completed:** 2026-07-05

### Removed files

| Path | Notes |
|------|-------|
| `lib/services/paytr_service.dart` | PayTR Cloud Function client |
| `lib/services/iyzico_service.dart` | Broken stub calling non-existent `getIyzicoPaymentUrl` |
| `lib/screens/payment_webview_screen.dart` | PayTR iframe WebView |
| `lib/config/payment_config.dart` | PayTR-oriented config/comments |

### Removed backend symbols

| Symbol | Location |
|--------|----------|
| `getPaytrToken` | `functions/src/payment_functions.ts`, `functions/src/index.ts`, compiled `functions/lib/*` |

### Modified files

| Path | Change |
|------|--------|
| `lib/services/payment_service.dart` | **Added** — provider-neutral checkout placeholder |
| `lib/core/payment/payment_messages.dart` | **Added** — Turkish UI strings |
| `lib/core/payment/payment_status.dart` | **Added** — `PaymentCheckoutStatus` enum |
| `lib/core/payment/payment_transaction.dart` | **Added** — `PaymentTransaction` model |
| `lib/core/payment/payment_repository.dart` | **Added** — returns `unavailable` until iyzico |
| `lib/screens/job_detail_screen.dart` | Offer accept, discovery, checkout → placeholder message |
| `lib/screens/emergency_payment_screen.dart` | PayTR flow → `PaymentService` placeholder |
| `lib/core/marketplace/customer_job_status_banner.dart` | Neutral Turkish payment stage labels |

### Remaining generic payment placeholders

- **`PaymentService`** / **`PaymentRepository`** — checkout disabled; shows: *"Ödeme altyapısı güncelleniyor. Lütfen daha sonra tekrar deneyin."*
- **`PaymentMessages`** — shared Turkish copy (`Ödeme Yap`, `Ödeme Bekleniyor`, `Ödeme Alındı`, etc.)
- **`PaymentCheckoutStatus`** / **`PaymentTransaction`** — data shapes for next phase
- **`PaymentMethodsScreen`** — stub UI (unchanged; no provider)
- **Job model** — `PaymentStatus` / `PaymentStage` on `JobCard` unchanged
- **Cloud Functions (iyzico, not wired from Flutter checkout yet):** `createSubMerchant`, `initializePayment`, `verifyPayment`, `approvePayment`
- **`releasePayment`** in `firestore_service.dart` — still calls `approvePayment` for escrow release

### Known next step: iyzico backend integration

1. Wire `PaymentRepository.startCheckout` → Cloud Function `initializePayment`
2. Add checkout host screen (HTML/URL) and call `verifyPayment` server-side
3. Move job `paymentStatus` updates into verified backend flow
4. Externalize iyzico secrets to Firebase Secret Manager
5. Deploy updated Cloud Functions (without `getPaytrToken`)

### Verification

- `grep -ri paytr lib/ functions/src/` → **no matches** (audit doc only)
- Flutter analyzer → **no compile errors** on payment module
- Job creation / identity / privacy flows → **untouched**
- Firestore rules → **untouched**

---

*End of audit. Phase 2 PayTR removal applied to Flutter app and Cloud Functions source.*

---

## Phase 3 iyzico Skeleton Result

**Applied:** Provider-neutral payment model, Flutter client → backend callable skeleton, Firestore `payments` rules, Turkish UI strings. Real iyzico checkout **not** activated.

### Created files

| Path | Purpose |
|------|---------|
| `lib/models/payment_transaction.dart` | Firestore/callable payment document model (`provider: iyzico`, status enum, iyzico fields) |
| `functions/src/payments/iyzico_checkout.ts` | `createIyzicoCheckoutSession` — env-based config, `failed-precondition` placeholder |
| `functions/src/payments/iyzico_callback.ts` | `iyzicoPaymentCallback` HTTP — `verifyIyzicoCallback` TODO, returns 501 |
| `functions/src/payments/payment_status.ts` | `retrieveIyzicoPaymentStatus` — status read placeholder |

### Modified files

| Path | Change |
|------|--------|
| `lib/services/payment_service.dart` | `createCheckoutSession`, `getPaymentStatus`, `openPaymentPage`, `tryStartCheckout` (no direct iyzico API) |
| `lib/core/payment/payment_repository.dart` | Calls `createIyzicoCheckoutSession` / `retrieveIyzicoPaymentStatus`; debug logs |
| `lib/core/payment/payment_messages.dart` | Turkish payment states (Ödeme Bekleniyor, Ödeme Yap, …) |
| `lib/screens/job_detail_screen.dart` | PayTR-free checkout via `PaymentService.tryStartCheckout` |
| `lib/screens/emergency_payment_screen.dart` | Same; `PaymentMessages.payButton` |
| `lib/core/marketplace/customer_job_status_banner.dart` | Uses `PaymentMessages.waiting` / `received` |
| `firestore.rules` | `payments/{paymentId}` — customer create/read own pending; **admin-only** update (paid status) |
| `functions/src/index.ts` | Exports new payment skeleton functions |

### Removed (superseded)

| Path | Reason |
|------|--------|
| `lib/core/payment/payment_transaction.dart` | Replaced by `lib/models/payment_transaction.dart` |
| `lib/core/payment/payment_status.dart` | Status enum moved into model |

### Firestore model plan — `payments/{paymentId}`

| Field | Notes |
|-------|--------|
| `userId`, `customerId` | Owner (signed-in customer) |
| `jobId`, `providerId?` | Job linkage |
| `amount`, `currency` (`TRY`), `provider` (`iyzico`) | Checkout amount |
| `status` | `pending` \| `paid` \| `failed` \| `cancelled` \| `refunded` |
| `iyzicoToken`, `iyzicoPaymentId`, `iyzicoConversationId`, `paymentPageUrl` | iyzico session fields |
| `createdAt`, `updatedAt`, `paidAt?` | Timestamps |
| `source` | `customer_app` |

**Rules:** Customers may create/read own documents with `status == pending` and no `paidAt` / `iyzicoPaymentId` on create. Only `admins/{uid}.isActive == true` may update (including marking paid). Users collection and provider/admin approval rules unchanged.

### Still placeholder (Phase 4)

- No real iyzico `checkoutFormInitialize` or signed requests in Cloud Functions
- `IYZICO_API_KEY` / `IYZICO_SECRET_KEY` read from env only — **not set** in repo
- `iyzicoPaymentCallback` returns HTTP 501
- Flutter shows **“Ödeme servisi henüz yapılandırılmadı.”** when backend throws `failed-precondition`
- Legacy `initializePayment` / `verifyPayment` / `approvePayment` in `payment_functions.ts` remain for escrow release path; not wired to new checkout UI yet
- Run `npm run build` in `functions/` before deploy so `functions/lib/*` matches new TS

### Debug logs (Flutter)

- `IYZICO_CHECKOUT_CREATE_STARTED` / `_PLACEHOLDER` / `_FAILED`
- `PAYMENT_STATUS_READ_STARTED` / `_FAILED`

### Verification

- `grep -ri paytr lib/` → no PayTR references in app code
- No iyzico secret keys in `lib/`
- Payment button copy: **Ödeme Yap** (not PayTR)

### Next step

1. Configure iyzico sandbox credentials in Firebase Secret Manager / function env
2. Implement `createIyzicoCheckoutSession` (Firestore write + `paymentPageUrl`)
3. Implement `verifyIyzicoCallback` + `retrieveIyzicoPaymentStatus`
4. Deploy: `firebase deploy --only functions,firestore:rules`
5. Wire post-payment job updates server-side (replace client-trust flows)

*End of audit. Phase 3 iyzico skeleton applied.*

---

## Phase 4 iyzico Sandbox Integration Result

**Applied:** Real server-side iyzico Checkout Form flow via Cloud Functions; Flutter opens `paymentPageUrl` only; secrets from env only.

### Created files

| Path | Purpose |
|------|---------|
| `functions/src/payments/iyzico_config.ts` | Env-based config loader (`IYZICO_*`) |
| `functions/src/payments/iyzico_client.ts` | iyzipay SDK wrapper (promisified) |
| `functions/src/payments/payment_helpers.ts` | Job/offer side-effects, Turkish status labels, token lookup |
| `docs/iyzico_sandbox_setup.md` | Sandbox secret names + deploy steps |

### Implemented functions

| Function | Behavior |
|----------|----------|
| `createIyzicoCheckoutSession` | Auth + job ownership check → `payments/{id}` → iyzico checkoutFormInitialize → returns `paymentPageUrl` |
| `iyzicoPaymentCallback` | Public HTTP → checkoutForm.retrieve → marks payment/job paid (server-side) |
| `retrieveIyzicoPaymentStatus` | Customer reads own payment; optional iyzico retrieve while pending |

### Flutter updates

- `PaymentRepository` passes `offerId` / `purpose`; sandbox debug logs
- `PaymentService` shows **Ödeme sayfası açılıyor...** before browser launch
- Turkish error mapping: only `failed-precondition` → servis yapılandırılmadı; other errors → controlled Turkish

### Deploy checklist

1. Set `IYZICO_API_KEY`, `IYZICO_SECRET_KEY`, `IYZICO_BASE_URL`, `IYZICO_CALLBACK_URL`
2. `npm run build` in `functions/`
3. `firebase deploy --only functions:createIyzicoCheckoutSession,functions:iyzicoPaymentCallback,functions:retrieveIyzicoPaymentStatus`

*End of audit. Phase 4 iyzico sandbox integration applied.*
