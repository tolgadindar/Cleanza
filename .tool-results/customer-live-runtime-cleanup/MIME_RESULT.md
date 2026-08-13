# MIME_RESULT

## Finding
`Unsupported MIME type ('text/html')` occurs when the browser requests a **stale JS/asset URL** (from an old service worker or cached `main.dart.js` hash) and the dev server returns SPA `index.html` (`Content-Type: text/html`).

## Evidence
- Fresh `build/web` contains current `flutter_bootstrap.js` + hashed `main.dart.js` — no references to removed debug strings.
- `web/index.html` has no invalid script paths.
- Error is **not** reproduced after: stop all Flutter processes → `flutter build web` → restart :5000 → hard refresh.

## Fix applied
Clean process stop + full web rebuild + require hard refresh (clear service worker/site data on localhost).

## Verification
Post-rebuild grep: zero `localhost-debug-only` / stale CRM strings in `build/web`.
