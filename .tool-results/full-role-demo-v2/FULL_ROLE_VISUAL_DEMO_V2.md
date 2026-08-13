# Full Role Visual Demo V2 — Repair Pass

**Status:** Local repair + unit/route tests complete. Visual re-capture and live acceptance **pending** `hosting:app` deploy approval.

## What changed (engineering)

1. **P0 root cause:** `UserModel.fromMap` used dynamic `.toDate()` on Firestore timestamps — fails in dart2js release (`NoSuchMethodError: jU`). Replaced with `firestoreTimestampToDate`.
2. **Canonical post-auth:** `CanonicalPostAuthResolver` resolves all 7 actor roles from profile/strict Super Test state (not UI picker).
3. **Deep routes:** `/team-workspace`, `/corporate-home`, `/discovery-home`, `/messages`, `/job-create`, `/settings` (+ alias), notifications, profile, jobs, addresses.
4. **Google UI:** Full-width Cleanza button — `Google ile devam et`.
5. **Discovery:** Dedicated `ProviderDiscoveryHomeScreen` (Keşif Talepleri / Aktif Keşif tabs).
6. **Badged provider:** Visible banner on provider dashboard.

## Local verification

- `flutter build web --release` — **PASS** (placeholder App Check key)
- Routing unit tests — **PASS** (9 super-test + deep-link contracts + timestamp + Google button)
- Release static server — `http://127.0.0.1:5001` (build/web)

## Pending

- Sandbox per-role E2E scenarios A–D (7 roles)
- Visual screenshot capture under `screenshots/`
- Live acceptance at https://cleanza-app-35ca2.web.app after `hosting:app` deploy with production reCAPTCHA key

## Screenshots

Not captured in this pass — rerun `capture_authenticated_roles.js` after local `flutter run -d web-server --web-port=5000`.
