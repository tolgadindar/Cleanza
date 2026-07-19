# Pre-launch transactional reset inventory

**Worktree:** `C:\Cleanza\cleanza_phase2_clean`  
**Created:** 2026-07-18  
**Callable:** `resetPrelaunchTransactionalData`

## Root cause (why project survived prior reset)

`cleanupSuperTestData` / `cleanAllTestDataCore`:

1. Scanned `jobs` / related collections with bare `limit(800)` — no pagination.
2. Deleted only docs matching `isTestDoc` markers; unmarked jobs owned by Super Test UID could be skipped.
3. Deleted `teamProjects` only when `isTestData == true`.
4. Did **not** delete: `payments`, legal instances/acceptances, `jobs/*/private`, many cascades, Storage media.
5. CRM UI called cleanup only — did not clear client `SuperTestSession`.
6. Customer UI rehydrated active project via `SuperTestSession.activeSuperTestParentJobId`, `users.activeSuperTestParentJobId`, and `getCustomerJobs(customerId)` streams even after pointer clears.

## Classification rules

| Class | Rule |
|-------|------|
| SAFE TO DELETE | `isTestData`, non-empty `testRunId`, `createdFor` in super/simple test, test emails on doc, `supertest:*` actor keys, owned by Super Test UID set |
| PRESERVE | Auth users, `users`/`providers`/`staff`/`admins` identity, reusable Super Test team shell, orgs shell, catalogs, legal **templates**, config |
| BLOCKED | `isProduction` / production markers, real iyzico/PayTR payments, unclassified docs |

## Transactional collections (server allowlist)

| Collection | Action | Child subcollections |
|------------|--------|----------------------|
| `jobs` | delete SAFE | `discoveryOperatorRequests`, `private` |
| `offers` | delete SAFE | `admin_financials` |
| `payments` | delete SAFE (mock/test only) | — |
| `notifications` | delete SAFE | — |
| `notification_reminders` | delete SAFE | — |
| `tasks` | delete SAFE | — |
| `testRuns` | delete SAFE test runs | — |
| `accountingEntries` | delete SAFE | — |
| `auditLogs` | delete SAFE | — |
| `teamProjectPackages` | delete SAFE | — |
| `teamProjectOffers` | delete SAFE | — |
| `teamProjectIssues` | delete SAFE | — |
| `teamProjectRatings` | delete SAFE | — |
| `teamInvitations` | delete SAFE | — |
| `teamProjects` | delete SAFE | `milestones`, `assignments`, `evidence`, `auditLogs` |
| `job_task_logs` | delete SAFE | — |
| `job_locations` | delete SAFE | — |
| `messages` / `chats` | delete SAFE | — |
| `reviews` | delete SAFE | — |
| `legalDocumentInstances` | delete SAFE (instances only) | — |
| `legalAcceptances` | delete SAFE | — |
| `legalAuditEvents` | delete SAFE | — |
| `contractChangeOrders` | delete SAFE | — |
| `legalDisputeCases` | delete SAFE | — |
| `protectedPendingActions` | delete SAFE | — |
| `projectExecutionModelChangeRequests` | delete SAFE | — |

Live **document counts** (dry-run 2026-07-18):

| Collection | scanned | safe | blocked |
|------------|--------:|-----:|--------:|
| jobs | 128 | 18 | 110 |
| offers | 54 | 0 | 54 |
| notifications | 268 | 33 | 235 |
| notification_reminders | 177 | 9 | 168 |
| testRuns | 1 | 1 | 0 |
| legalDocumentInstances | 40 | 40 | 0 |
| legalAcceptances | 40 | 40 | 0 |
| (other allowlist cols) | see `.tool-results/reset/latest-dry-run.json` | | |

After execute: Super Test `customerId` jobs = **0**; identity counts unchanged.

## Preserved (must not change counts)

| Path | Notes |
|------|-------|
| Firebase Auth users | never delete |
| `users` | clear transactional pointers only |
| `providers` | clear locks only; keep verification/approval |
| `staff` / `admins` | preserve |
| `legalDocumentTemplates` | preserve |
| Catalog / pricing / config | preserve |
| Reusable Super Test team (`isSuperTestTeam`) | preserve team shell |
| Super Test org shell | preserve identity docs |

## User pointers cleared (not deleted)

`activeSuperTestRunId`, `activeSuperTestParentJobId`, `activeCustomerJobId`, `activeCustomerProjectId`, `hasActiveCustomerFlow`, `activeJobId`, lock fields, `superTestState.*`, pending action/payment ids, etc.

## Storage prefixes deleted (job-scoped only)

`jobs/{jobId}/`, `job_media/{jobId}/`, `evidence/{jobId}/`, `discovery/{jobId}/`  
Never: `profile/`, `providers/`, `provider_docs/`, `legal_templates/`, `system/`, `catalog/`

## Confirmation

Execution requires `confirmationToken: "CONFIRM_PRELAUNCH_RESET"` and `dryRun: false`.
