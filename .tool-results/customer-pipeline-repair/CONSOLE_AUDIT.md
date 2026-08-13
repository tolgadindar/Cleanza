# CONSOLE_AUDIT

| Item | Status |
| --- | --- |
| `reason=available` + `available=false` invariant | FIXED (parser + server) |
| CRM `[CrmStaffDiagnostics] TEMP DEV DEBUG` on customer path | REMOVED |
| Staff collection `limit(10)` on customer path | REMOVED |
| App Check reCAPTCHA 400 `localhost-debug-only` | FIXED in source (cache clear needed) |
| Callable failures → false “bölgede hizmet yok” | FIXED (`callableUnavailable`) |
| Live matrix availability logs | All 12 show `avail=true reason=available` |

Remaining environmental noise during matrix (not pipeline defects):
- `max_open_customer_jobs` (customer.test hit 10 open jobs)
- `rate_limit_exceeded` after burst creates
