# ROOT_CAUSE — customer live runtime cleanup

## Phase context
- **Phase 03** — Customer job intake / discovery request open
- **Direct blockers:** `rate_limit_exceeded` (10/hour) + `max_open_customer_jobs` (10/10) on `customer.test@cleanza.com.tr`

## A. Active runtime source audit

| Symptom | Source classification | Evidence |
| --- | --- | --- |
| `localhost-debug-only` | **Stale browser cache / old Flutter web process** | Not in current `lib/` or fresh `build/web` (grep zero matches). Present only in `.tool-results/provider-corporate-presentation/.chrome-capture-profile/` cache from prior capture. |
| `CrmStaffDiagnostics` / `TEMP DEV DEBUG` | **Stale generated bundle** (old `resolveAccess` path) | Current `resolveAccess` reads only `staff/{uid}` — no `runDiagnostics`. Diagnostics class remains for CRM denied panel / dev-only paths only. |
| Staff `limit(10)` probe | **Stale bundle** | `_probeStaffCollection()` exists in source but is **not** called from `resolveAccess` or customer routes after this cleanup. |
| `recaptchaKey undefined` / reCAPTCHA 400 | **Stale bundle + localhost activating reCAPTCHA alongside debug token** | Fixed: debug token path returns before any `ReCaptchaV3Provider` activate. |
| MIME `text/html` | **Stale service worker / SPA fallback for missing asset** | Fresh `build/web` has valid asset hashes; error occurs when browser serves cached `index.html` for a stale JS chunk URL. Cleared by stop + rebuild + hard refresh. |
| Duplicate `[JobMediaUpload] start` | **Double logging in source** | `_uploadLog` called both `debugPrint` and `print` on web — looked like two uploads, one sequence. |

## Service availability (preserved)
Invariant holds: `available=true`, `reasonCode=available`, `matchedProviderCount=0` for sandbox Sineklik probe.
