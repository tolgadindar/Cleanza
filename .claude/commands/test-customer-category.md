---
description: Run one live customer job-creation flow for a given category/service and verify acceptance criteria
argument-hint: <category> <service>
---

Category: $1
Service: $2

If either argument is missing, ask the user for it rather than guessing a category.

Follow `.claude/rules/customer-job-flow.md` and `.claude/instructions/testing-acceptance.md`. Architecture context: `.claude/architecture/CANONICAL_FLOWS.md` flows 3–5 and `.claude/architecture/FEATURE_OWNERSHIP.md`'s Customer job intake section only — not the full architecture set.

Use a sandbox actor from `.claude/testing/TEST_ACTORS.md` (General customer, or whichever role fits) by email/role only — never its password; ask the human operator to sign in if a session is needed.

Run exactly one customer flow through the intake wizard for the given category/service, using the canonical local runtime (`/start-local` if it isn't already up):

1. Exercise Back/Next through the wizard and confirm earlier selections persist and there's no step bounce.
2. Perform one real media upload where the category requires photos/video.
3. Submit once.
4. Verify: exactly one `createCustomerJobRequest` callable call, one resulting job ID, correct canonical title/category/service, job shows as active for the customer.
5. Refresh the page and confirm the job's state matches Firestore, not stale client state.
6. Confirm full address is not exposed before the allowed lifecycle stage.
7. Check the browser console for blockers vs. noise per `/inspect-console`'s classification.

Report actual evidence (job ID, screenshots/console state) — not an inference from source — using the root `CLAUDE.md` Reporting Format. Do not commit, push, or deploy.
