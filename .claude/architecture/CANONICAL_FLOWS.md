# Canonical Flows

Actual flow chains as found in source. No secrets or real customer data below. Where a step wasn't independently confirmed in this pass, it's marked **unverified** rather than guessed — grep the named files before relying on that step.

## 1. Customer authentication → customer home

- Entrypoint: `lib/features/auth/view/login_view.dart` → `lib/features/auth/controller/auth_provider.dart` (`currentUserProvider`)
- Canonical state: `currentUserProvider` (Riverpod)
- Primary services: `lib/core/routing/auth_route_guard.dart` (`AuthGateScreen`), `lib/core/roles/role_resolution_service.dart`
- Backend: Firebase Auth (no custom callable for login itself); `syncAdminClaims` (`functions/src/index.ts`) syncs custom claims
- Firestore docs: `users/{uid}`
- Success state: routed to `lib/features/dashboard/view/home_view.dart`
- Terminal state: n/a (session-based)
- Privacy/security boundary: role/claims resolved server-side via custom claims + `users/{uid}` doc, not trusted from client alone
- Focused test locations: `test/unit/` (grep for `auth`, `role_resolution`)

## 2. Provider authentication → provider state/onboarding/panel

- Entrypoint: same auth gate as flow 1; role resolution routes to provider surface
- Canonical state: `ResolvedRoleProfile.providerRole` (`role_resolution_service.dart`)
- Primary services: `lib/screens/provider_interview_screen.dart` (onboarding), `lib/services/provider_trust_service.dart` (badges)
- Backend: `functions/src/admin/admin_operations.ts` (`listAdminApprovedProviders`), `functions/src/marketplace/provider_trust_system.ts`
- Firestore docs: `providers/{uid}` (or equivalent — **unverified exact collection name in this pass**, confirm against `firestore.rules` provider match block before relying on it)
- Success state: routed to provider panel/dashboard (screen not individually confirmed — grep `lib/screens/provider/`)
- Terminal state: n/a
- Privacy/security boundary: approval status must be read from server-verified fields, not a client flag
- Focused test locations: `test/unit/` provider-role tests; `functions/src/admin/staff_management.test.ts` and admin test files

## 3. Customer category selection → intake wizard

- Entrypoint: `lib/features/dashboard/view/home_view.dart` → category picker → `lib/features/job_create/job_intake_wizard_screen.dart`
- Canonical state: `lib/features/job_create/job_intake_state.dart`
- Primary services: `lib/core/services/service_routing_engine.dart`, `lib/core/marketplace/category_id_registry.dart`
- Backend: none yet at this step (routing is client-side catalog lookup)
- Firestore docs: reads `serviceTypes` (per `firestore.rules` top-level collections)
- Success state: wizard opened with correct schema for the selected category (`job_intake_config.dart` / `job_intake_registry.dart`)
- Terminal state: n/a
- Privacy/security boundary: none yet — no job data written
- Focused test locations: `.claude/rules/customer-job-flow.md` acceptance criteria; `test/unit/` job_create tests

## 4. Intake wizard → availability → media → create request

- Entrypoint: `lib/features/job_create/job_intake_wizard_screen.dart`
- Canonical state: `job_intake_state.dart`, `job_intake_flow.dart`
- Primary services: `lib/core/marketplace/category_availability_service.dart`, `lib/features/job_create/services/job_media_upload_service.dart`
- Backend: `checkCustomerServiceAvailability` (`functions/src/marketplace/check_customer_service_availability_callable.ts`) → `createCustomerJobRequest` (`functions/src/marketplace/create_customer_job_request.ts`)
- Firestore docs: writes `jobs/{jobId}` (+ `jobs/{jobId}/proof_media` if applicable)
- Success state: exactly one job document created, one job ID returned (idempotent on re-submit with the same `jobId` — see `customer-job-flow.md`)
- Terminal state: n/a (job now active)
- Privacy/security boundary: `fullAddressHidden` / `addressHiddenUntilPayment` must be true until policy allows reveal
- Focused test locations: `/test-customer-category` command; `functions/src/marketplace/customer_job_create_sandbox_context.test.ts`, `job_create_errors.test.ts`

## 5. Direct-service request

- Entrypoint: same as flow 4, for categories where `functions/src/marketplace/discovery_rules.ts` → `requiresDiscoveryForJob()` returns false
- Canonical state: `job_intake_state.dart`
- Primary services: `resolve_service_availability.ts`
- Backend: `createCustomerJobRequest`
- Firestore docs: `jobs/{jobId}` with no discovery sub-flow
- Success state: job created directly to provider-matching state
- Terminal state: standard job lifecycle terminal statuses (see `FEATURE_OWNERSHIP.md`)
- Privacy/security boundary: same as flow 4
- Focused test locations: `resolve_service_availability.test.ts`

## 6. Discovery-required request

- Entrypoint: `lib/features/discovery/presentation/discovery_wizard_screen.dart`
- Canonical state: `lib/features/discovery/models/discovery_form_model.dart`, `lib/features/discovery/providers/discovery_provider.dart`
- Primary services: `lib/core/discovery/` (form/inspection schema), `discovery_media_validation.ts` (backend media manifest check)
- Backend: `functions/src/marketplace/discovery_operator_requests.ts` (`submitDiscoveryOperatorRequest`, `selectDiscoveryOperator`, `advanceDiscoveryWorkflow`)
- Firestore docs: `discovery_forms`
- Success state: discovery report submitted and routed to an operator
- Terminal state: discovery workflow reaches a publishable state (`discovery_workplan.ts` → `approveWorkPlanJobsForPublishing`)
- Privacy/security boundary: media manifest required groups enforced server-side (`discovery_media_validation.ts`)
- Focused test locations: `discovery_media_validation.test.ts`, `discovery_workflow_order.test.ts`, `discovery_workplan_trade_selection.test.ts`

## 7. Project/renovation request

- Entrypoint: **unverified precise screen** — evidence points to `functions/src/marketplace/project_desk_system.ts` ("Project Desk") as the backend owner; confirm the client entrypoint (likely under `lib/screens/` or a corporate/renovation-specific flow) before relying on this
- Canonical state: `functions/src/marketplace/project_desk_core.ts`
- Primary services: strategic field advisor assignment, staged payment plans
- Backend: `assignStrategicFieldAdvisor`, `decideProjectDeskCase`, `getCustomerProjectDeskStatus`, `getProjectDeskCard`, `listProjectDeskQueue`, `proposeProjectStagedPaymentPlan`, `publishProjectDeskJob`, `submitAdvisorRecommendation` (all `project_desk_system.ts`)
- Firestore docs: `project_desk_audit_events` (confirmed top-level collection in `firestore.rules`)
- Success state: project desk case published as a job
- Terminal state: case decided/closed (`decideProjectDeskCase`)
- Privacy/security boundary: advisor assignment and case decisions are staff-gated (verify against `staff_permissions.ts`)
- Focused test locations: `project_desk_core.test.ts`

## 8. Customer request cancellation

- Entrypoint: `lib/widgets/customer/customer_job_cancel_sheet.dart` / `customer_universal_cancel_section.dart`, gated by `lib/core/marketplace/customer_cancellation_policy.dart`
- Canonical state: `CustomerCancellationDecision` (policy file)
- Primary services: policy decides direct-cancel vs review-request vs contact-support vs hidden
- Backend: `cancelCustomerJob` (direct) or a status transition to `customer_cancel_requested` (review path) — both in `functions/src/marketplace/customer_job_cancellation.ts`
- Firestore docs: `jobs/{jobId}` status update, active-flow pointer on `users/{uid}` cleared via `reconcileCustomerActiveFlow`
- Success state: job reaches terminal status (direct) or `customer_cancel_requested` (review), pending offers closed
- Terminal state: see `customer_open_jobs_policy.ts` `CUSTOMER_JOB_TERMINAL_STATUSES`
- Privacy/security boundary: cancellation reason preserved across refresh, not lost
- Focused test locations: `/test-customer-cancellation` command; `customer_job_cancellation.test.ts`, `customer_open_jobs_policy.test.ts`

## 9. Provider offer flow

- Entrypoint: provider-side job listing (marketplace search) → offer submission UI
- Canonical state: **unverified** dedicated client-side offer-draft state file — grep `lib/screens/provider/` or `lib/core/marketplace/` before assuming one
- Primary services: `functions/src/marketplace/marketplace_search.ts` (`searchMarketplaceProviders`)
- Backend: `submitProviderOffer` (`submit_provider_offer.ts`) → `acceptOfferForJob` (`accept_offer_for_job.ts`)
- Firestore docs: `offers/{offerId}` (+ `offers/{offerId}/admin_financials` per `firestore.rules`), `offer_history`
- Success state: offer accepted, job assigned to provider
- Terminal state: offer accepted/rejected/withdrawn
- Privacy/security boundary: offer pricing breakdown visible per role (see `lib/widgets/customer/offer_pricing_breakdown.dart`)
- Focused test locations: `accept_offer_scheduling.test.ts`

## 10. Job assignment and work lifecycle

- Entrypoint: offer acceptance (flow 9) → provider workflow screens
- Canonical state: `job_workflow.dart` (`lib/models/`)
- Primary services: provider job-action widgets (grep `lib/screens/provider/`)
- Backend: `advanceProviderWorkflow` (`functions/src/marketplace/advance_provider_workflow.ts`), scheduling via `functions/src/marketplace/scheduling_system.ts`
- Firestore docs: `jobs/{jobId}`, `provider_calendars`
- Success state: job progresses through active statuses to completion-ready
- Terminal state: see flow 11
- Privacy/security boundary: workflow-order validity enforced server-side (`provider_workflow_order.test.ts` exists — implies an ordering guard)
- Focused test locations: `provider_workflow_order.test.ts`, `scheduling_system.test.ts`

## 11. Completion and active-pointer release

- Entrypoint: provider marks work complete → evidence/quality-review step
- Canonical state: `functions/src/marketplace/phase10_closure.ts` (`recordJobEvidenceStage`, `approveJobQualityReview`)
- Primary services: dispute/correction path if quality review fails (`phase10_closure.ts` — `requestJobCorrection`, `createJobIncident`)
- Backend: `phase10_closure.ts`, then `reconcileCustomerActiveFlow` / `releaseCustomerActiveFlow` (`customer_active_flow.ts`) to clear the customer's active-flow pointer
- Firestore docs: `jobs/{jobId}` → terminal status, `users/{uid}` active-flow pointer cleared
- Success state: customer can open a new job request immediately after (explicit acceptance criterion in `customer-job-flow.md`)
- Terminal state: job in terminal status, visible in history
- Privacy/security boundary: n/a beyond standard job-doc rules
- Focused test locations: `phase10_closure.test.ts`

## 12. CRM/staff route authorization

- Entrypoint: `lib/screens/crm/*` screens
- Canonical state: `lib/core/crm/crm_permission_guard.dart`, `staff_authority_service.dart`
- Primary services: `lib/core/routing/staff_routing.dart`
- Backend: `functions/src/admin/staff_permissions.ts`, `functions/src/admin/crm_workspace.ts`
- Firestore docs: `staff`, `admins` (top-level collections per `firestore.rules`)
- Success state: staff member reaches only the CRM surfaces their permission scope allows
- Terminal state: n/a
- Privacy/security boundary: permission scope must be enforced server-side (rules + callable-level checks), not just hidden client-side
- Focused test locations: `staff_management.test.ts`, `crm_workspace.test.ts`

## 13. Local App Check initialization

- Entrypoint: `lib/main.dart` — `enableLocalWebAppCheckDebugToken()` runs before `Firebase.initializeApp`, web+debug only
- Canonical state: n/a (bootstrap, not app state)
- Primary services: `lib/core/firebase/app_check_bootstrap.dart`, `app_check_config.dart`, `app_check_debug_stub.dart` / `app_check_debug_web.dart`
- Backend: `functions/src/security/app_check_policy.ts`
- Firestore docs: n/a
- Success state: `configureFirebaseAppCheck()` succeeds; in release mode a failure rethrows `AppCheckConfigurationException`, in non-release it logs and continues
- Terminal state: n/a
- Privacy/security boundary: **production App Check must never be disabled to make a test pass** (already stated in `firebase-security.md`); the local debug token stays local, stable, unlogged, uncommitted
- Focused test locations: `callable_app_check_matrix.test.ts`

## 14. Local launcher and browser readiness

- Entrypoint: `tools/start_cleanza_local.ps1` (see `local-runtime.md` and the `/start-local` command)
- Canonical state: n/a
- Primary services: port-5000 ownership check, `flutter run -d web-server` process
- Backend: n/a
- Firestore docs: n/a
- Success state: port 5000 LISTENING + launcher's HTTP+DDC-entrypoint check passes + the app actually renders in-browser (not just `index.html` HTTP 200)
- Terminal state: `tools/stop_cleanza_local.ps1` stops only the positively-identified Cleanza process
- Privacy/security boundary: n/a
- Focused test locations: `/start-local`, `/stop-local` commands

## Verification note

Flows 1, 3, 4, 5, 8, 13, 14 are backed by direct reads of the named files. Flows 2, 6, 7, 9, 10, 11, 12 combine confirmed backend callables/collections with client-side pieces that were inferred from directory structure rather than individually opened — each unverified step is marked inline. Confirm before treating an unverified step as ground truth for a production change.
