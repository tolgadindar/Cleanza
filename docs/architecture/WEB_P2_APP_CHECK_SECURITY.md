# Web P2 Step 3 — App Check & Web Security Baseline

Worktree: `C:\Cleanza\cleanza_phase2_clean`
Project: `cleanza-d4662`

## A. Production web App Check

### Client bootstrap

| Mode | Provider | Config |
|------|----------|--------|
| Web debug (localhost) | reCAPTCHA debug + optional `localStorage.cleanza_app_check_debug_token` | Never in release |
| Web release | `ReCaptchaEnterpriseProvider` | `RECAPTCHA_SITE_KEY` in `.env.prod` or `--dart-define=RECAPTCHA_SITE_KEY=...` |
| Android debug | `AndroidProvider.debug` | Firebase Console debug token |
| Android release | `AndroidProvider.playIntegrity` | Play Integrity API linked |
| iOS debug | `AppleProvider.debug` | Firebase Console debug token |
| iOS release | `AppleProvider.deviceCheck` | DeviceCheck enabled |

**Missing production site key:** release web throws `AppCheckConfigurationException` before `runApp` — no silent debug fallback.

**Token logging:** never log App Check tokens (client or Functions).

### Firebase Console setup (required before enforcement)

1. **Firebase Console → App Check → Apps**
   - Register **Web** app (`cleanza-web-admin`) with **reCAPTCHA Enterprise** site key (public; not a server secret).
   - Register **Android** with Play Integrity.
   - Register **iOS** with Device Check / App Attest.
2. **Authorized domains** (Authentication → Settings → Authorized domains):
   - `cleanza-d4662.firebaseapp.com`
   - `app.cleanza.com.tr`
   - `admin.cleanza.com.tr`
   - `localhost` (development only)
3. **Enforcement** (App Check → APIs): enable for Cloud Functions **after** monitor phase shows >95% token presence on sensitive callables.
4. **Debug tokens** (development): register device/browser debug tokens; never ship in production bundles.

### Build injection

```powershell
flutter build web --release --dart-define=RECAPTCHA_SITE_KEY=<enterprise-site-key-from-console>
```

Do not commit real keys. `.env.prod` is asset-bundled for release builds in CI.

---

## B. Callable App Check rollout matrix

### Enforce now (`enforceAppCheck: true` in code today)

Payment lifecycle, provider finance, expense vouchers, staff management, admin control center, admin operations (CRM search/map/emergency).

### Monitor then enforce (Phase 20 P0/P1 — `enforceAppCheck: false` + `observeAppCheckToken`)

| Callable | Rate limit | Rollback |
|----------|------------|----------|
| `sendPlatformMessage` | 30/min | Set `enforceAppCheck: false`; redeploy function |
| `reportPlatformMessage` | 10/5min | same |
| `blockPlatformParticipant` | 20/5min | same |
| `createCustomerJobRequest` | 10/hour | same |
| `submitProviderOffer` | 30/hour | same |
| `claimVerifiedPhone` | 5/hour | same |
| `saveCustomerPriceEstimate` | 20/5min | same |
| `searchMarketplaceProviders` | 40/min | same |
| `getProviderAcademyStatus` | academy cooldown (server) | same |
| Address + estimate list/get | auth-scoped | same |

**Test plan before enforce:**

1. Web release build with valid `RECAPTCHA_SITE_KEY` on staging domain.
2. Android/iOS internal builds with Play Integrity / DeviceCheck.
3. Super Test sandbox: debug App Check tokens registered.
4. Cloud Logging: `APP_CHECK_TOKEN_MISSING` rate <5% for 48h.
5. Flip `enforceAppCheck: true` per callable group; smoke customer job, message, offer, CRM.

**Affected clients:** Flutter web (`app` + `admin` hosts), Android, iOS. Legacy `web-app` / `web-admin` not deployed.

### Public / rate-limited

Password reset: Firebase Auth client SDK (not callable). Neutral enumeration response in `AuthService.resetPassword`.

### Excluded

`reviewStrictSandboxCompany`, `repairStrictSandboxFinanceIsolation` — internal sandbox repair; staff-gated.

---

## C. Rate limiting

Server-side Firestore counters in `abuse_rate_limits` with audit rows in `abuse_audit_events`.

Password reset: client debounce + Firebase Auth quotas (no custom callable).

---

## D. Hosting security headers

Configured in `firebase.json`:

| Header | `app` | `admin` |
|--------|-------|---------|
| `X-Content-Type-Options: nosniff` | ✓ | ✓ |
| `Referrer-Policy: strict-origin-when-cross-origin` | ✓ | ✓ |
| `Permissions-Policy` (camera, mic, geo, payment off) | ✓ | ✓ |
| `X-Frame-Options` | SAMEORIGIN | DENY |
| `X-Robots-Tag: noindex, nofollow` | — | ✓ |
| `Cache-Control` | split immutable vs no-cache | same + noindex |

### HSTS readiness (not enabled in this step)

Prerequisites before HSTS preload:

1. All three custom domains on HTTPS with valid certs for 30+ days.
2. No mixed-content on Flutter web, landing, Auth redirects, iyzico return URLs.
3. `www` → apex redirect consistent.
4. Enable HSTS in Firebase Console custom domain settings (max-age 31536000; preload only after legal/ops sign-off).

---

## E. CSP staged plan

### Current (meta in `web/index.html`)

```
default-src 'self' https: data: blob:;
script-src 'self' 'unsafe-eval' 'unsafe-inline' 'wasm-unsafe-eval' https: blob:;
style-src 'self' 'unsafe-inline' https:;
connect-src 'self' https: wss: blob:;
frame-src https:;
```

Required for Flutter CanvasKit + Firebase Auth + reCAPTCHA + iyzico checkout iframes/redirects.

### Report-only target (future)

Deploy via hosting header `Content-Security-Policy-Report-Only` with `report-uri` / `report-to` endpoint. Tighten `script-src` after renderer migration or nonce pipeline.

### Hardened target (future)

Remove `unsafe-eval` when Wasm renderer stable; restrict `connect-src` to Firebase/Google/iyzico allowlists.

**Do not** deploy enforcing stricter CSP until three-refresh smoke passes on staging.

---

## F. Admin security

- `admin.cleanza.com.tr` → same Flutter `build/web` → `#/crm/dashboard` bootstrap in `web/index.html`.
- `web-admin` test tools: `canShowTestToolsNav()` → `false`; not in hosting targets.
- No test passwords in client bundles (`lib/core/test_accounts/test_account_constants.dart`).
- CRM authorization: server-side staff permissions on callables; route visibility ≠ authorization.

---

## G. Public landing security

- No contact form Firestore writes; email links only.
- No third-party analytics/marketing scripts.
- No secrets in Next.js client bundle.
- External app CTAs use `rel="noopener noreferrer"`.

---

## H. Password reset & auth domains

| Item | Value |
|------|--------|
| Firebase `authDomain` | `cleanza-d4662.firebaseapp.com` |
| Production app host | `app.cleanza.com.tr` |
| Admin host | `admin.cleanza.com.tr` |
| Reset email link | Firebase-managed; lands on authorized domain configured in Console |
| Google sign-in | OAuth client authorized origins must include `https://app.cleanza.com.tr` |
| Neutral reset response | `AuthService.resetPassword` — no account enumeration |

**Console changes:** not performed in Step 3 — document only.

---

## I. Validation commands

```powershell
cd functions && npm run build && npm test -- --test-path-pattern=security
flutter test test/unit/app_check_production_bootstrap_test.dart test/unit/web_security_headers_contract_test.dart
flutter build web --release
cd web-landing && npm run build
node tool/validate_web_p2_step3_security.mjs
```

Do not deploy in Step 3.
