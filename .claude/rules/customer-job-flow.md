---
paths:
  - "functions/src/marketplace/create_customer_job_request.ts"
  - "functions/src/marketplace/customer_job_cancellation.ts"
  - "lib/features/job_create/**"
  - "lib/core/marketplace/customer_cancellation_policy.dart"
  - "lib/widgets/customer/customer_job_cancel_sheet.dart"
  - "lib/widgets/customer/customer_universal_cancel_section.dart"
  - "lib/services/firestore_service.dart"
---

# Customer Job Creation & Cancellation Acceptance

These are the concrete pass/fail criteria for the customer job flow. Use them whenever you touch job creation, the intake wizard, job status, or cancellation — as manual acceptance criteria, and as a checklist when writing or reviewing focused tests.

## Job creation

- One tap produces one transition (no double-fire on submit or on wizard navigation).
- Wizard selections persist across Back/Next; no step bounce.
- One submit → one media upload sequence → one `createCustomerJobRequest` callable call → one job ID (idempotent re-submit with the same `jobId` must return the existing job, not create a duplicate — this is already how the backend behaves; don't remove that idempotency check).
- The created job shows the correct canonical title/category/service (not a placeholder or the raw category ID).
- Full address must remain private (`fullAddressHidden` / `addressHiddenUntilPayment`) until the lifecycle stage where policy allows revealing it.

## Cancellation

- Cancellation entry point is visible exactly where `CustomerCancellationPolicy` (`lib/core/marketplace/customer_cancellation_policy.dart`) says it should be — direct-cancel, review-request, contact-support, or hidden. Don't hardcode visibility in a screen; route through the policy.
- Direct cancel → one `cancelCustomerJob` callable call, job reaches a terminal status, pending offers are closed, the customer's active-flow pointer clears.
- Review-request path (once work/discovery has started) creates a `customer_cancel_requested` status instead of an immediate cancel — don't let a screen skip straight to terminal status once the provider route has started.
- Terminal jobs must not remain in "active"; they must be visible in history.
- Refresh must not resurrect a cancelled job as active, and must not lose the cancellation reason.
- After cancellation, the customer must be able to open a new job request.

## Where the logic lives

- Backend: `functions/src/marketplace/create_customer_job_request.ts`, `functions/src/marketplace/customer_job_cancellation.ts` (exports `cancelCustomerJob`, `reconcileCustomerActiveFlow`, both registered in `functions/src/index.ts`).
- Client: `lib/features/job_create/**` (intake wizard), `lib/core/marketplace/customer_cancellation_policy.dart`, `lib/widgets/customer/customer_job_cancel_sheet.dart`, `lib/widgets/customer/customer_universal_cancel_section.dart`, wired through `lib/services/firestore_service.dart` (`cancelCustomerJob`, `createCustomerJobRequest` callables).
- Before changing either side, check the other side's status-set (`CUSTOMER_CANCELLABLE` / `CUSTOMER_CANCEL_REVIEW` in the backend vs `directCancelStatuses` / `reviewCancelStatuses` in the Dart policy) — they must stay in sync, since the client only offers what the server will actually accept.
