# FILES_CHANGED

## Flutter (shared Web/Android)
- `lib/core/firebase/app_check_bootstrap.dart` — localhost debug token only; no reCAPTCHA when token present
- `lib/screens/auth_wrapper.dart` — skip `staffRouteResolutionProvider` on non-CRM routes
- `lib/core/routing/staff_routing.dart` — reduce customer-path StaffRouting console noise
- `lib/screens/account_settings_screen.dart` — remove `crmStaffAccessProvider` watch + CRM tile
- `lib/features/job_create/services/job_media_upload_service.dart` — single log line per event
- `lib/features/job_create/job_intake_wizard_screen.dart` — `_activeSubmitOperationId` duplicate guard

## Functions
- `functions/src/test_accounts/approved_sandbox_test_policy.ts` (new)
- `functions/src/test_accounts/approved_sandbox_test_policy.test.ts` (new)
- `functions/src/test_accounts/reset_sandbox_customer_job_test_state.ts` (new)
- `functions/src/test_accounts/reset_sandbox_customer_job_test_state.test.ts` (new)
- `functions/src/marketplace/customer_open_jobs_policy.ts` — per-user elevated cap via server markers
- `functions/src/marketplace/create_customer_job_request.ts` — rate limit after user doc; sandbox limits
- `functions/src/index.ts` — export `resetSandboxCustomerJobTestState`

## Tests
- `test/unit/customer_path_no_staff_query_test.dart` (new)
- `test/unit/duplicate_media_upload_test.dart` (new)
- `test/unit/app_check_production_bootstrap_test.dart` (updated)

## Tools
- `tool/customer-live-runtime-cleanup/run_callable_probe.js` (new)
- `tool/customer-live-runtime-cleanup/run_single_sineklik_acceptance.js` (new)
