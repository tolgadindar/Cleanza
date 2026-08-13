# Root cause

## Primary defect

Client/server sandbox legal context mismatch for simple test accounts (`customer.test`, etc.).

- Flutter legal gate stores acceptances with `isTestData=true` and `testRunId=legal_gate_{uid}`.
- `createCustomerJobRequest` previously enforced Super Test isolation for any test account and called `assertLegalRequirements` with `isTestData=false` for simple test accounts.
- Result: final submit reached backend but failed with `LEGAL_ACCEPTANCE_REQUIRED` (silent in UI when error mapping was weak).

## Secondary UX defect

Job intake wizard returned early after `LegalGateOutcome.justAccepted`, requiring a second button press.

## Fix

- Added `resolveCustomerJobCreateSandboxContext` separating Super Test isolation from sandbox legal lookup.
- Integrated into `create_customer_job_request.ts` and deployed `createCustomerJobRequest`.
- Wizard continues submission after legal acceptance on the same press.
