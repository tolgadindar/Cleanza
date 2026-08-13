# Cleanza Test Data Policy

## Confirmed sandbox markers (verified by reading `functions/src/test_accounts/seed_test_accounts_core.ts` and `super_test_account.ts`)

- `isTestData = true`
- `testRunId` (a manual-flow run-id; canonical form referenced elsewhere in this repo as `manual_flow_role_testing` — confirm the live value in `super_test_account.ts` / `approved_sandbox_test_policy.ts` rather than assuming it never changes)
- `isTestAccount = true`
- `isSuperTestAccount` (referenced in `super_test_account.ts` for elevated sandbox handling)

## Markers to verify before relying on them

The request that generated this doc asked about additional markers (`createdFor`, a sandbox-ownership marker, an approved Super Test marker, fixture origin, test-actor UID binding). These were **not independently confirmed by field name** in this pass — `functions/src/test_accounts/approved_sandbox_test_policy.ts` and `manual_flow_account_specs.ts` are the files most likely to define them; grep those before citing a specific field name in a test or a PR description.

Do not assume an email address alone grants sandbox privileges — authority is the server-verified marker set above, checked in Cloud Functions / Firestore rules, plus (per `firebase-security.md`) an authorized `actorKey` and `users.activeSuperTestRunId` as the source of truth for the active super-test run. Never invent a client-side `testRunId`.

## Required rules

- Server-side verification is mandatory. A client-supplied `isTestData` is never sufficient on its own.
- Production rate limits remain unchanged (`functions/src/security/abuse_rate_limit.ts` applies uniformly; elevated sandbox limits, if any, must come from the approved marker set, not a bypass).
- Elevated sandbox limits apply only to approved test actors and markers — not to any account that merely has a `*.test@cleanza.com.tr`-shaped email.
- Cleanup must be scoped by `isTestData=true` and the approved `testRunId` — never a broader query.
- Never alter real users, jobs, payments, offers, provider records, or media.
- Test jobs must retain auditability (don't delete audit trail fields as part of cleanup).
- Never fabricate a PASS by directly editing Firestore into the expected state — use the real UI/callable flow for acceptance unless the test explicitly targets a lower layer (e.g. a focused unit test of a pure function).
- Clearly distinguish fixture setup (seeding via `seed_test_accounts_callable.ts` / `seed_test_accounts_core.ts`) from live acceptance (exercising the actual UI/callable flow and recording real evidence — job IDs, screenshots, console state).

## Password policy

- Passwords remain only in the local gitignored files:
  - `.tool-results/manual-flow-testing/TEST_ACCOUNTS.local.txt`
  - `.tool-results/release-role-audit/TEST_ACCOUNT_CREDENTIALS.local.txt`
- Both are confirmed present in `.gitignore` (lines protecting these exact paths) — they are genuinely local-only/untracked, and both are also blocked from `Read` at the tool-permission level in `.claude/settings.json`.
- Password values must not appear in:
  - `CLAUDE.md`
  - `.claude/**`
  - `.cursor/**`
  - source code
  - tests
  - logs
  - reports
  - commits
