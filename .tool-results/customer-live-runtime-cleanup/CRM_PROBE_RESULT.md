# CRM_PROBE_RESULT

| Check | Result |
| --- | --- |
| `resolveAccess` calls `runDiagnostics` | **NO** |
| `auth_wrapper` watches staff provider on customer routes | **NO** (CRM routes only) |
| `account_settings` watches `crmStaffAccessProvider` | **NO** |
| Customer home triggers staff collection `limit(10)` | **NO** (current source) |
| CRM diagnostics only on CRM denied/dev paths | **YES** |
| Unit contract tests | **PASS** (`customer_path_no_staff_query_test.dart`) |

**Prior live console CRM noise:** served from **stale web bundle** where old `resolveAccess` still ran diagnostics on deny.
