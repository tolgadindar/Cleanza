# iyzico Sandbox Setup (Cleanza)

This guide explains how to configure **server-side only** iyzico sandbox credentials for Cleanza Cloud Functions.

> **Never** put `IYZICO_API_KEY`, `IYZICO_SECRET_KEY`, or signing logic in the Flutter app (`lib/`).

## Required environment / secret names

| Name | Description | Example (sandbox) |
|------|-------------|-------------------|
| `IYZICO_API_KEY` | iyzico sandbox API key | `sandbox-...` from [sandbox-iyzipay.com](https://sandbox-iyzipay.com) |
| `IYZICO_SECRET_KEY` | iyzico sandbox secret key | `sandbox-...` |
| `IYZICO_BASE_URL` | API base URL | `https://sandbox-api.iyzipay.com` |
| `IYZICO_CALLBACK_URL` | Public HTTPS callback for Checkout Form | `https://us-central1-<PROJECT_ID>.cloudfunctions.net/iyzicoPaymentCallback` |

## Where values are read

Cloud Functions load config in:

- `functions/src/payments/iyzico_config.ts`

```typescript
process.env.IYZICO_API_KEY
process.env.IYZICO_SECRET_KEY
process.env.IYZICO_BASE_URL
process.env.IYZICO_CALLBACK_URL
```

If any required value is missing, callable functions return:

> **Ödeme servisi henüz yapılandırılmadı.**

## Configure locally (emulator)

Create `functions/.env.local` (do **not** commit):

```env
IYZICO_API_KEY=sandbox-your-api-key
IYZICO_SECRET_KEY=sandbox-your-secret-key
IYZICO_BASE_URL=https://sandbox-api.iyzipay.com
IYZICO_CALLBACK_URL=https://us-central1-your-project.cloudfunctions.net/iyzicoPaymentCallback
```

Then run the Functions emulator with env loaded by your shell or Firebase config.

## Configure in Firebase (production / staging)

### Option A — Firebase secrets (recommended)

```bash
firebase functions:secrets:set IYZICO_API_KEY
firebase functions:secrets:set IYZICO_SECRET_KEY
firebase functions:secrets:set IYZICO_BASE_URL
firebase functions:secrets:set IYZICO_CALLBACK_URL
```

Then wire secrets into the function definitions (TODO in deploy pipeline if not yet bound).

### Option B — Firebase Functions environment

```bash
firebase functions:config:set \
  iyzico.api_key="sandbox-..." \
  iyzico.secret_key="sandbox-..." \
  iyzico.base_url="https://sandbox-api.iyzipay.com" \
  iyzico.callback_url="https://us-central1-<PROJECT>.cloudfunctions.net/iyzicoPaymentCallback"
```

Map these to `process.env` in your deploy setup if using legacy config.

## Deploy

```bash
cd functions
npm install
npm run build
firebase deploy --only functions:createIyzicoCheckoutSession,functions:iyzicoPaymentCallback,functions:retrieveIyzicoPaymentStatus,firestore:rules
```

## Sandbox test cards

Use iyzico sandbox documentation for test cards and 3D Secure flows. Buyer `identityNumber` `11111111111` is used as sandbox placeholder in checkout initialization.

## Endpoints

| Function | Type | Purpose |
|----------|------|---------|
| `createIyzicoCheckoutSession` | Callable | Creates `payments/{paymentId}`, starts Checkout Form, returns `paymentPageUrl` |
| `iyzicoPaymentCallback` | HTTP (public) | Receives iyzico token, verifies server-side, marks payment/job paid |
| `retrieveIyzicoPaymentStatus` | Callable | Customer reads own payment status (poll after returning from browser) |

## Firestore

Payments are stored at `payments/{paymentId}`.

- Customers may read/create their own **pending** payment docs (rules enforced).
- **Paid** status is written only by Cloud Functions (Admin SDK) or active admins.

## TODO before go-live

- [ ] Replace sandbox keys with production keys in Secret Manager only
- [ ] Update `IYZICO_BASE_URL` to `https://api.iyzipay.com`
- [ ] Register production callback URL in iyzico merchant panel
- [ ] Enable marketplace / sub-merchant split if releasing escrow to providers
