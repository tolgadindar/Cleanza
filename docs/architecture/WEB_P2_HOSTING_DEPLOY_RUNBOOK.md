# Web P2 — Hosting & Deploy Runbook

Authoritative project: `cleanza-d4662`
Worktree: `C:\Cleanza\cleanza_phase2_clean`

## Canonical surfaces

| Hostname | Firebase target | Artifact | Purpose |
|----------|-----------------|----------|---------|
| `cleanza.com.tr`, `www.cleanza.com.tr` | `landing` | `web-landing` (Next.js) | Public marketing & legal |
| `app.cleanza.com.tr` | `admin` | `build/web` (Flutter) | Customer web app |
| `cleanza-app-35ca2.web.app` | `app` | `build/web` (Flutter, same build) | Usta only (`app_host_context.dart`) |
| `admin.cleanza.com.tr` | `admin` | `build/web` (Flutter, same build) | Staff CRM (`#/crm/*`) |

**Shared Flutter artifact:** `app` and `admin` deploy the same `build/web` output. Admin hostname bootstraps `#/crm/dashboard` via `web/index.html` and receives `X-Robots-Tag: noindex, nofollow` from hosting headers.

**Legacy (do not deploy):** `web-app/`, `web-admin/`

## Pre-deploy checklist

1. Confirm project: `firebase use` → `cleanza-d4662`
2. Confirm branch/checkpoint per release notes
3. Run builds (below)
4. Verify `firebase.json` targets: `landing` → Next.js, `app`/`admin` → `build/web`
5. Never deploy all functions/hosting in one command unless explicitly approved

## Build commands

### Landing

```powershell
cd web-landing
npm ci
npm run build
cd ..
```

Firebase Web Frameworks builds during deploy if using `source: web-landing`.

### Flutter app (customer + admin)

```powershell
flutter build web --release
```

Expected artifacts in `build/web`:

- `index.html`
- `flutter_bootstrap.js`
- `main.dart.js`
- `version.json`
- `assets/`, `canvaskit/`, `icons/`

## Deploy commands (targeted)

```powershell
# Landing only
firebase deploy --only hosting:landing --project cleanza-d4662

# Flutter customer app
firebase deploy --only hosting:app --project cleanza-d4662

# Flutter CRM (same artifact, different headers + domain)
firebase deploy --only hosting:admin --project cleanza-d4662
```

Deploy app and admin together after a single Flutter build:

```powershell
firebase deploy --only hosting:app,hosting:admin --project cleanza-d4662
```

## Domain mapping (Firebase Console)

Connect custom domains to hosting **sites** (`.firebaserc` mapping):

| Target | Site ID (current) | Custom domain |
|--------|-------------------|---------------|
| `landing` | `cleanza-landing` | `cleanza.com.tr`, `www.cleanza.com.tr` |
| `app` | `cleanza-app-35ca2` | none (usta only) |
| `admin` | `cleanza-d4662` | `app.cleanza.com.tr` (customers), `admin.cleanza.com.tr` |

Never connect `app.cleanza.com.tr` to `cleanza-app-35ca2`: SMS links and customer
sessions live on `cleanza-d4662`. Before customers are sent to the new address it
must be in Firebase Auth authorized domains, the Web OAuth client's JavaScript
origins, the reCAPTCHA key's domains and, if the browser API key is restricted,
its website list, and in the live CORS list of the Storage bucket
(`storage.cors.json`, applied 26 Dec 2026; without it photos may not load there). Then change the address in `firebase.json` (3 redirects) and
`web-landing/lib/site.ts` together.

Create a dedicated admin site in Console if the default project site must remain unused.

## Cache policy

| Asset | Policy |
|-------|--------|
| `index.html`, `flutter_bootstrap.js`, `version.json`, `main.dart.js`, `flutter_service_worker.js` | `no-cache, no-store, must-revalidate` |
| `assets/**`, `canvaskit/**`, `icons/**` | `public, max-age=31536000, immutable` |

After deploy, hard-refresh twice or clear site data if a stale `main.dart.js` is suspected.

## Staging verification

1. **Three hard refreshes** on each surface — no white screen
2. **Customer route:** `https://app.cleanza.com.tr/#/customer-home` (after auth)
3. **Provider route:** `https://cleanza-app-35ca2.web.app/#/provider-home`
4. **CRM route:** `https://admin.cleanza.com.tr/` → auto `#/crm/dashboard`; staff gate enforced
5. **Direct-route refresh:** reload on hash routes preserves session
6. Browser console: no fatal errors on boot
7. Landing legal links resolve

Local static preview (Flutter):

```powershell
cd build/web
python -m http.server 8765
# http://localhost:8765/#/login
# http://localhost:8765/#/crm/dashboard
```

## Rollback

1. Identify last known-good hosting release in Firebase Console → Hosting → Release history
2. Roll back **per site** (`landing`, `app`, `admin`) independently
3. Re-run three-refresh smoke on rolled-back site
4. If Flutter regression: redeploy prior `build/web` artifact from CI archive (do not rebuild from dirty tree)

## Security headers

Configured in `firebase.json` for `app` and `admin`:

- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy` (camera, microphone, geolocation, payment disabled)
- `X-Frame-Options: SAMEORIGIN` (app) / `DENY` (admin)
- `X-Robots-Tag: noindex, nofollow` (admin only)

### HSTS

Enable **HTTP Strict Transport Security** in Firebase Console custom domain settings after TLS is stable on all three hostnames. Not enforced in `firebase.json` (platform-managed).

### CSP (staged)

Flutter web currently requires `unsafe-eval` and `wasm-unsafe-eval` (CanvasKit). Meta CSP lives in `web/index.html`. Tightening CSP requires renderer migration or nonce-based policy testing — track as Web P2 follow-up.

## App Check (Web P2 Step 3)

Production web App Check uses reCAPTCHA Enterprise via `RECAPTCHA_SITE_KEY` (`.env.prod` or `--dart-define`). Release builds fail fast if missing. Debug provider is localhost + `kDebugMode` only.

See [WEB_P2_APP_CHECK_SECURITY.md](./WEB_P2_APP_CHECK_SECURITY.md) for Console setup, callable rollout matrix, CSP/HSTS staging, and auth domains.

## Canonical contact emails

- `info@cleanza.com.tr`
- `destek@cleanza.com.tr`

Registered legal entity: **Tdi Bilişim Ticaret Limited Şirketi** (public brand: Cleanza Company; product: Cleanza).

## Secrets

Never commit `.env`, service account keys, iyzico credentials, or test passwords. Use Firebase/GCP secret managers for server-side values only.

## Production Flutter web build (manual key paste)

```powershell
cd C:\Cleanza\cleanza_phase2_clean
flutter build web --release --dart-define=RECAPTCHA_SITE_KEY=<PASTE_LOCALLY>
```

Paste the reCAPTCHA Enterprise site key from Firebase Console only in the terminal. Do not commit the value. App Check enforcement remains OFF until monitor phase completes.

## Controlled hosting deploy (execute only after local gates pass)

```powershell
cd C:\Cleanza\cleanza_phase2_clean\web-landing
npm run build
cd ..
firebase deploy --only hosting:landing --project cleanza-d4662
firebase deploy --only hosting:app --project cleanza-d4662
firebase deploy --only hosting:admin --project cleanza-d4662
```

Deploy landing first, then app, then admin. Do not deploy Functions rules enforcement changes for App Check in this step.
