# APP_CHECK_RESULT

| Check | Result |
| --- | --- |
| `localhost-debug-only` in source | **ABSENT** |
| `localhost-debug-only` in `build/web` | **ABSENT** |
| Localhost uses debug token path first | **YES** — returns before reCAPTCHA when `cleanza_app_check_debug_token` set |
| Production uses `ReCaptchaEnterpriseProvider` | **YES** |
| Debug token logged/committed | **NO** |
| Unit tests | **PASS** (`app_check_production_bootstrap_test.dart`) |

**Runtime note:** Stale browser tabs/processes must be cleared (stop Flutter, hard refresh, clear site data) to drop old JS that still referenced `localhost-debug-only`.
