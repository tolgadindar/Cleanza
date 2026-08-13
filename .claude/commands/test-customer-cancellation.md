---
description: Live-verify the customer job cancellation flow end to end
argument-hint: [optional job ID to use; otherwise create one first]
---

Job ID (optional): $ARGUMENTS

Follow `.claude/rules/customer-job-flow.md` and `.claude/instructions/testing-acceptance.md`. Architecture context: `.claude/architecture/CANONICAL_FLOWS.md` flow 8 and `.claude/architecture/FEATURE_OWNERSHIP.md`'s Job lifecycle → Customer cancellation section only.

Use a sandbox actor from `.claude/testing/TEST_ACTORS.md` by email/role only — never its password.

Using the canonical local runtime, verify all of the following for a real job (create one with `/test-customer-category` first if none was given):

1. Cancellation entry point is visible in both the active-job screen and the job detail screen, matching what `CustomerCancellationPolicy` says for that job's current status (direct-cancel / review-request / contact-support / hidden — verify the mode shown, don't assume direct-cancel).
2. Confirmation sheet requires a reason selection (or a >=5-character "other" reason) before the confirm button is enabled.
3. Duplicate-tap protection: rapidly tapping confirm does not fire more than one `cancelCustomerJob` callable call.
4. Exactly one callable call for the actual cancel action.
5. Job reaches a terminal status (or `customer_cancel_requested` if the review path applies).
6. Job disappears from "active" and appears in history/past jobs.
7. Customer's active-flow pointer is cleared (a new job request can be started afterward).
8. Refresh the page and confirm the cancelled state persists.
9. Confirm a new job request is allowed after cancellation.

Report actual evidence per job/action (job ID, callable call count, before/after status) using the root `CLAUDE.md` Reporting Format. Do not commit, push, or deploy.
