# Do Not Duplicate

Canonical concepts that must have exactly one source of truth. Before adding a new service/provider/helper: search this file, then search the repository for the concept name. Extend the canonical owner when appropriate; do not create a second implementation to fix one screen.

| Concept | Canonical source | Notes |
|---|---|---|
| Firebase initialization | `lib/main.dart` (`Firebase.initializeApp`) | Single call site. Do not initialize Firebase in a feature or test bootstrap outside the documented test harness. |
| App Check initialization | `lib/core/firebase/app_check_bootstrap.dart`, `app_check_config.dart`, `app_check_debug_stub.dart` / `app_check_debug_web.dart` | Local debug token enabled via `enableLocalWebAppCheckDebugToken()` in `main.dart`, before `Firebase.initializeApp`. Never disable production App Check to make a test pass. |
| Role resolution | `lib/core/roles/role_resolution_service.dart` (`RoleResolutionService` → `ResolvedRoleProfile`) | Backend claim sync: `syncAdminClaims` (`functions/src/index.ts`). Don't infer role from raw Firestore fields in a screen. |
| Customer job intake state | `lib/features/job_create/job_intake_state.dart`, `job_intake_flow.dart` | `lib/screens/create_request_screen.dart` is a possible parallel path — verify which is live before extending either (see `CLEANZA_BACKBONE.md` overlap note). |
| Transition guard (job status transitions) | Backend: `functions/src/marketplace/customer_job_cancellation.ts` (`CUSTOMER_CANCELLABLE`, `CUSTOMER_CANCEL_REVIEW`), `provider_workflow_order.ts`-equivalent ordering enforced in `advance_provider_workflow.ts` (existence of `provider_workflow_order.test.ts` implies a dedicated guard — locate it before adding a new one) | Client mirror: `lib/core/marketplace/customer_cancellation_policy.dart` (`directCancelStatuses`, `reviewCancelStatuses`). The two sides must stay in sync. |
| Service routing | `lib/core/services/service_routing_engine.dart` (client), `functions/src/marketplace/resolve_service_availability.ts` (backend) | — |
| Project title resolution | `lib/core/marketplace/project_title_resolver.dart` (`ProjectTitleResolver`, `_tradeOnlyTitles`) | Derives parent project title from customer result, not trade name — don't re-derive this in a widget. |
| Service availability | Client: `lib/core/marketplace/category_availability_service.dart`, `service_coverage_service.dart`. Backend: `functions/src/marketplace/resolve_service_availability.ts`, callable `check_customer_service_availability_callable.ts` | — |
| Category catalog | Client: `lib/core/marketplace/category_id_registry.dart`, `lib/core/catalog/canonical_category_registry.dart`, `lib/core/services/master_category_catalog.dart`. Backend: `functions/src/marketplace/category_id_registry.ts` | Client and backend registries must stay in sync — this is the same category/id mapping expressed twice by necessity (client bundle + backend), not a duplicate to collapse. |
| Job creation | Backend: `functions/src/marketplace/create_customer_job_request.ts` (`createCustomerJobRequest`). Client callable wrapper: `lib/services/firestore_service.dart` | Idempotent on `jobId` — do not remove that check. Never bypass with a direct client Firestore write to `jobs/{jobId}`. |
| Media upload | `lib/features/job_create/services/job_media_upload_service.dart`, `job_media_limits.dart`; backend validation `functions/src/marketplace/discovery_media_validation.ts` | — |
| Job status mapping | `functions/src/marketplace/customer_open_jobs_policy.ts` (`CUSTOMER_JOB_TERMINAL_STATUSES`) | Single source for terminal-vs-active classification server-side. |
| Active/terminal lifecycle classification | Same as above — `customer_open_jobs_policy.ts` | Client `customer_cancellation_policy.dart` reads status but does not redefine the terminal set. |
| Customer cancellation policy | `lib/core/marketplace/customer_cancellation_policy.dart` (client), `functions/src/marketplace/customer_job_cancellation.ts` (backend enforcement) | Do not add screen-local cancellation visibility logic — route through the policy. |
| Active-flow reconciliation | `functions/src/marketplace/customer_job_cancellation.ts` (`reconcileCustomerActiveFlow`), `functions/src/marketplace/customer_active_flow.ts` (`releaseCustomerActiveFlow`) | Never clear a customer's active-flow pointer via a direct client Firestore write. |
| Address privacy | `fullAddressHidden` / `addressHiddenUntilPayment` fields, enforced in `create_customer_job_request.ts` and `firestore.rules` job private-data block | Full address must not appear in the DOM/network payload before the lifecycle stage that unlocks it (already required by `testing-acceptance.md`). |
| Provider eligibility | `functions/src/marketplace/provider_eligibility.ts` (existence implied by `provider_eligibility.test.ts` — confirm exact filename before citing), `functions/src/marketplace/regulated_credentials.ts` (`evaluateRegulatedProviderEligibility`) | — |
| Staff authorization | `functions/src/admin/staff_permissions.ts` (backend), `lib/core/crm/crm_permission_guard.dart`, `staff_authority_service.dart` (client) | — |
| Local launcher | `tools/start_cleanza_local.ps1`, `tools/stop_cleanza_local.ps1` | `tool/` (singular) holds legacy per-phase scratch scripts, including an old `tool/cleanza.ps1` — do not resurrect it for start/stop (already stated in `local-runtime.md`). |
| Legal document content | **Three parallel systems, not one** — content edits must be mirrored across all that apply: (1) `lib/core/legal/legal_template_catalog.dart` (`LegalTemplateCatalog`) — client-side catalog, drives `PublicLegalDocumentsScreen`/generic viewer and workspace-activation gate checks; (2) `lib/core/legal/release/legal_release_registry.dart` (`LegalReleaseRegistry`) + `release/content/*_content.dart` — registration-flow documents (`/legal/*` routes); (3) `functions/src/legal/contract_engine.ts` (`seedTemplates()` → Firestore `legalDocumentTemplates`, keyed by `REAL_CONTENT[documentType]`) — the **actual content shown at any acceptance gate that calls `generateLegalDocumentInstance`** (see `lib/core/legal/legal_document_prepare.dart`), independent of the Dart catalogs. Editing only the Dart catalog does NOT change what a user sees at `LegalAcceptContinueScreen`/`legal_accept_continue_screen.dart` — that renders `legalDocumentInstances.renderedContentSnapshot`, sourced from (3). | Confirmed 2026-08-03: fixing (1)/(2) alone left the KVKK/Constitution/framework-agreement gate screens showing skeleton "hukukçu incelemesinden geçmemiştir" text because (3) was untouched. When promoting a document to real/production content, update all three, then redeploy `functions` and re-invoke `seedLegalTestTemplates` to overwrite the already-seeded stale Firestore docs (`merge: true`, so re-running it does refresh existing docs — no separate seed-skip bug here, unlike Academy). |

## Rules

- Before adding a new service/provider/helper, search this file and the repository.
- Extend the canonical owner when appropriate.
- Do not create a second implementation merely to fix one screen.
- Do not move canonical ownership without reporting the architectural reason.
- Do not create parallel models with overlapping responsibilities.
- Do not add screen-local lifecycle/security logic when a shared policy exists.
- Do not bypass backend lifecycle operations with direct client Firestore writes.

## Entries needing a follow-up verification pass

A few rows above cite a file by the existence of its `.test.ts` sibling rather than a direct read of the implementation (`provider_workflow_order`, `provider_eligibility`). Confirm the exact filename and exported symbol before treating those rows as fully verified — flagged here rather than silently presented as certain.
