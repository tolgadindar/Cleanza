# Cleanza Backbone

Generated from direct repository inspection (not assumptions). If a path listed here no longer exists, treat this file as stale for that entry and re-verify before relying on it — do not delete application files based on this doc alone.

Web and Android share one Flutter codebase (`lib/`) and one Firebase backend (`functions/`). Platform ownership is "shared" everywhere unless stated otherwise.

## App entrypoint

| Path | Responsibility | Status |
|---|---|---|
| `lib/main.dart` | Single live entrypoint. Init order: Flutter binding → startup-route capture → `.env` load → local App Check debug token (web+debug only) → `Firebase.initializeApp` → `configureFirebaseAppCheck()` → `LocalityService.ensureLoaded()` → web reCAPTCHA/phone-auth config → `FirestoreBootstrap.initialize()` → global error handlers → `runApp(ProviderScope(CleanzaApp()))` → post-run `PushNotificationService.initialize()`. | Active — do not duplicate |
| `lib/main.backup.*.dart` (3 files) | Old entrypoint snapshots. | **Local-only scratch — not wired into any build target.** Do not treat as canonical; do not delete without confirming why they were kept. |

## `lib/core/` — shared infrastructure

Canonical path for anything more than one feature needs. Subfolders (from direct listing): `auth, authorization, catalog, conduct, constants, corporate, crm, customer, debug, discovery, error, errors, execution, firebase, firestore, guide, jobs, layout, legal, locality, maps, marketplace, media, orchestration, payment, pricing, roles, routing, search, services, shell, super_test, teams, test_accounts, test_center, theme, time, trust, users, utils, workspace`.

| Subfolder | Responsibility | Key files |
|---|---|---|
| `core/firebase/` | Firebase + App Check bootstrap | `firestore_bootstrap.dart`, `auth_session_cleanup.dart`, `app_check_bootstrap.dart`, `app_check_config.dart`, `app_check_debug_stub.dart` / `app_check_debug_web.dart` |
| `core/roles/` | Role resolution | `role_resolution_service.dart` (`RoleResolutionService` → `ResolvedRoleProfile`), `cleanza_roles.dart` |
| `core/routing/` | Central navigation/auth-gating | `app_routes.dart`, `auth_route_guard.dart` (→ `AuthGateScreen`), `staff_routing.dart`, `canonical_post_auth_resolver.dart`, `post_login_route_resolver.dart`, `post_auth_navigation.dart`, `route_sanitizer.dart` |
| `core/marketplace/` | Job lifecycle, cancellation policy, category/service catalog, matching — 52 files | `customer_cancellation_policy.dart`, `category_id_registry.dart`, `project_title_resolver.dart`, `service_availability_response.dart`, `category_availability_service.dart`, `service_coverage_service.dart` |
| `core/crm/` | CRM data models/permissions | `crm_permission_guard.dart`, `staff_authority_service.dart`, `staff_permission_catalog.dart` |
| `core/services/` | Category/service catalog logic | `service_catalog.dart`, `master_category_catalog.dart`, `service_routing_engine.dart`, `workplan_generator.dart`, `intake_form_schemas.dart` |
| `core/discovery/` | Discovery inspection/form schemas | (schema + inspection logic for the "keşif" site-visit flow) |
| `core/catalog/` | Canonical category registry | `canonical_category_registry.dart`, `catalog_models.dart`, `schema_key_registry.dart` |
| `core/test_accounts/` | Client-side sandbox-account helpers | **Never read files whose content may include credentials; content not inspected in this pass.** |
| rest (`authorization, conduct, corporate, debug, error, errors, execution, guide, jobs, layout, legal, locality, maps, media, orchestration, payment, pricing, search, shell, super_test, teams, test_center, theme, time, trust, users, utils, workspace`) | One concern each, scoped to their name | Not individually inventoried in this pass — grep before assuming a concept lives elsewhere |

Status: active, shared Web/Android. Files here must not be duplicated inside `lib/features/` or `lib/screens/`.

## `lib/features/` — feature-first modules

| Feature | Responsibility | Key files |
|---|---|---|
| `features/auth/` | Auth state, login/splash | `controller/auth_provider.dart` (`currentUserProvider`, Riverpod), `controller/firestore_provider.dart`, `view/login_view.dart`, `view/splash_view.dart` |
| `features/job_create/` | **Canonical intake wizard** | `job_intake_wizard_screen.dart`, `job_intake_flow.dart`, `job_intake_config.dart`, `job_intake_registry.dart`, `job_intake_state.dart`, `pest_control_intake_schema.dart`, `models/job_intake_models.dart`, `models/job_media_models.dart`, `services/job_media_upload_service.dart`, `services/job_media_limits.dart`, `view/create_job_view.dart`, `widgets/intake_media_step.dart` |
| `features/discovery/` | Discovery ("keşif") wizard UI | `models/discovery_form_model.dart`, `presentation/discovery_wizard_screen.dart`, `providers/discovery_provider.dart`, `widgets/discovery_option_tile.dart`, `dynamic_question_widget.dart` |
| `features/customer/` | Small customer-scoped providers | `category_availability_provider.dart` |
| `features/dashboard/` | **Orphaned** — `view/home_view.dart` (`HomeView`) is never referenced by any router/screen (`grep -r "HomeView" lib/` returns nothing). Do not add code here assuming it's live. | `view/home_view.dart` |
| `features/notifications/` | Notification state | `notification_providers.dart` |

Status: active, shared Web/Android.

## `lib/screens/` — screen layer (139 files)

**Not clearly legacy.** `auth_wrapper.dart`, `app_startup_router.dart`, and `onboarding_screen.dart` here are actively imported by `main.dart` / `auth_route_guard.dart`. Subfolders: `account, corporate, crm, customer, legal, provider, teams` plus 55 files at root.

- CRM/admin UI lives here, not in `lib/features/`: `lib/screens/crm/` (~30 screens — dashboard, cases, disputes, staff management, pricing, AI copilot).
- Provider onboarding/badges: `lib/screens/provider_interview_screen.dart` + `lib/services/provider_trust_service.dart`.

**Overlap to watch (verify before adding new code, don't assume which one wins):**
- `lib/screens/create_request_screen.dart` vs `lib/features/job_create/*`
- `lib/screens/onboarding_screen.dart` vs `lib/features/auth/view/splash_view.dart`
- `lib/screens/*` dashboard/job screens vs `lib/features/discovery/presentation/discovery_wizard_screen.dart`

**Resolved (2026-10-02):** `lib/screens/home_screen.dart` (`HomeScreen`) is the canonical, live customer home — confirmed via `post_login_route_resolver.dart`, `auth_route_guard.dart`, `onboarding_screen.dart`, `super_test_persona_service.dart`. `lib/features/dashboard/view/home_view.dart` (`HomeView`) is orphaned dead code, never instantiated anywhere in `lib/`. Customer-home changes belong in `home_screen.dart` + `lib/widgets/customer/customer_home_sections.dart`.

Status: active, shared Web/Android. The remaining overlaps above were found by inspection, not resolved — do not silently pick a side; if a task requires touching one of these pairs, name the ambiguity in your scope statement.

## `lib/widgets/`, `lib/services/`, `lib/models/`

| Path | Responsibility | Key files |
|---|---|---|
| `lib/widgets/customer/` | Customer-facing shared widgets | `customer_job_cancel_sheet.dart`, `customer_universal_cancel_section.dart`, `customer_job_cancel_button.dart`, `customer_job_actions_bar.dart`, `customer_job_status_panel.dart`, `customer_job_timeline.dart`, `customer_job_listing_card.dart`, `customer_offer_total_display.dart`, `customer_workplan_approval_section.dart`, `customer_team_project_section.dart`, `customer_appointment_card.dart`, `customer_execution_model_section.dart` |
| `lib/services/` (41 files) | Callable gateway to the backend | `firestore_service.dart` — wraps `cancelCustomerJob`, `reconcileCustomerActiveFlow`, `submitProviderOffer`, `advanceProviderWorkflow`, `confirmJobOtp`, `sendPlatformMessage`, `markPlatformMessagesRead`, and more via `httpsCallable(...)` |
| `lib/models/` (24 files) | Data entities | `user_model.dart`, `job_card.dart`, `job_workflow.dart`, `payment_transaction.dart`, `team_model.dart`, `team_project_model.dart`, `organization_model.dart`, `staff_model.dart`, `review_model.dart`, `message_model.dart`, `notification_settings.dart`, `admin_audit_log_model.dart`, etc. |

Status: active, shared Web/Android. `firestore_service.dart` is the single client-side callable gateway — new callable wrappers belong there, not screen-local.

## `functions/src/` — Cloud Functions backend (TypeScript)

Backend has no platform split — one function serves both Web and Android clients. Organized by domain folder; `functions/src/index.ts` is the single export surface (~30 source modules re-exported, plus 12 functions defined inline: `pricingStatsCron`, `pricingStatsManual`, `syncAdminClaims`, `sendNotificationToUser`, `sendNotificationToSegment`, `onJobCreated`, `onOfferCreated`, `onJobStatusUpdated`, `onUserProviderStatusUpdated`, `onPaymentStatusUpdated`, `onMessageCreated`).

| Domain folder | Responsibility | Key files |
|---|---|---|
| `marketplace/` (73 files incl. tests) | Job creation, cancellation, discovery, offers, teams, scheduling, disputes, trust, academy | `create_customer_job_request.ts`, `customer_job_cancellation.ts` (`cancelCustomerJob`, `reconcileCustomerActiveFlow`), `discovery_rules.ts`, `resolve_service_availability.ts`, `customer_open_jobs_policy.ts`, `category_id_registry.ts` |
| `admin/` | Staff/provider approval, market locations, CRM workspace | `admin_operations.ts`, `staff_management.ts`, `staff_permissions.ts`, `market_location_management.ts`, `market_location_policy.ts`, `crm_workspace.ts`, `admin_control_center.ts` |
| `ai/` | Deterministic AI governance + callable layer | `ai_core.ts` (sanitization/moderation/risk, no external ML calls in sandbox path), `ai_system.ts`, `pilot_core.ts` |
| `payments/` | İyzico checkout/payments, finance profiles | `iyzico_checkout.ts`, `iyzico_callback.ts`, `iyzico_config.ts` (secrets — not inspected), `payment_verification.ts`, `provider_finance_profile.ts`, `expense_voucher.ts` |
| `pricing/` | Pricing engine, campaigns, referrals | `pricing_core.ts`, `pricing_system.ts`, `cleanza_pricing.ts`, `finance_config.ts`, `offer_admin_financials.ts` |
| `security/` | Rate limiting, App Check policy | `abuse_rate_limit.ts` (`assertUserRateLimit`, Firestore-transaction backed), `app_check_policy.ts` |
| `test_accounts/` | Sandbox account seeding/reset | `seed_test_accounts_callable.ts`, `seed_test_accounts_core.ts` (stamps `isTestAccount`, `isTestData`, `testRunId`), `super_test_account.ts`, `panel_admin_auth.ts` — **never read for values, only structure** |
| `notifications/` | Email/SMS/in-app dispatch | `notification_engine.ts`, `dispatch_notification_callable.ts`, `reminder_worker.ts`, `notification_secrets.ts` (secrets — not inspected) |
| `legal/`, `identity/`, `customer/`, `messaging/`, `support/` | Contracts/legal release, phone identity, saved addresses/price history, platform messaging, support cases | `contract_engine.ts`, `phone_identity_registry.ts`, `customer_address_system.ts`, `platform_message_system.ts`, `customer_support_case.ts` |

Status: active, backend-shared. `functions/src/index.ts` is the only place a new callable/trigger should be registered.

## Firebase configuration (repo root)

| Path | Responsibility | Notes |
|---|---|---|
| `firestore.rules` | Firestore security rules | 2,222 lines, 144 `match` blocks — do not read the whole file to answer a narrow question; grep the specific collection |
| `firestore.indexes.json` | Composite indexes | 482 lines |
| `storage.rules` | Storage security rules | 149 lines, 6 `match` blocks: `jobs/{jobId}/workflow/{step}/{providerId}/{fileName}`, `job_media/{customerId}/{jobId}/{fileName}`, `jobs/{jobId}/images/{imageId}`, `users/{userId}/profile/{imageId}`, `users/{userId}/portfolio/{imageId}` |
| `firebase.json` | Project/hosting/functions config | 341 lines |
| `.firebaserc` | Project alias | `cleanza-d4662`, hosting targets `landing`/`app`/`admin` |

Status: active, security-critical — see `firebase-security.md` and `DO_NOT_DUPLICATE.md` before touching.

## Media / storage upload

No dedicated `functions/src/storage/` or `functions/src/media/` folder — upload validation is domain-specific:

- `functions/src/marketplace/discovery_media_validation.ts` — validates discovery media manifests (`general_area`, `problem_area`, `measurement_proof`, conditional `risk_area`), mirrors Dart-side `DiscoveryCanonicalValidator`.
- `functions/src/marketplace/create_customer_job_request.ts` — job-creation media handling.
- Actual file storage governed by `storage.rules` (paths above), client upload via `lib/features/job_create/services/job_media_upload_service.dart`.

## Tests

| Path | Responsibility | Status |
|---|---|---|
| `test/unit/` (138 files), `test/widget/` (14), `test/screens/` (1), `test/services/` (1), `test/widgets/` (1), `test/widget_test.dart` (1) | Flutter unit/widget tests — 156 files total | Active |
| `integration_test/app_harness_test.dart` | Single integration-test harness | Active, minimal |
| `functions/src/**/*.test.ts` (48 files) | Backend tests, spread across every domain folder | Active — **but `functions/package.json`'s `test` script is a hand-maintained list of ~29 compiled `.js` test files, and it is stale/incomplete relative to the 48 `.test.ts` sources.** A new `*.test.ts` will not run under `npm test` until its compiled `.js` is added to that list (already called out in `testing-acceptance.md`). |

## Runtime / launcher tools

| Path | Responsibility | Status |
|---|---|---|
| `tools/start_cleanza_local.ps1`, `tools/stop_cleanza_local.ps1` | **Canonical** local runtime launcher/stopper (see `local-runtime.md`) | Active — this is the only pair to use |
| `tool/` (dozens of files: `app_check_*.js`, `iyzico_*.js`, `cleanza.ps1`, `cleanza_test_manifest.json`, `generate_brand_assets.mjs`, `validate_web_p2_step*.mjs`, per-phase subfolders `phase03_e2e`…`phase20_e2e`, and more) | Ad-hoc diagnostic/one-off scripts, organized per implementation phase | **Legacy by convention, not by explicit label** — no README/comment marks it deprecated, but its structure (per-phase probe scripts) contrasts with `tools/`'s two-file canonical pair. Do not treat anything under `tool/` as the canonical launcher. `local-runtime.md` already tells you not to resurrect `tool/cleanza.ps1` for start/stop. |

## Platform shells

| Path | Responsibility | Status |
|---|---|---|
| `web/` | `index.html`, `manifest.json`, `favicon.png`, `app_check_local_setup.html`, `icons/` | Active, web-only. No checked-in service worker (`flutter_service_worker.js` is build-generated, not committed). |
| `android/` | `app/` (`build.gradle.kts`, `google-services.json`, `src/`), `build.gradle.kts`, `settings.gradle.kts`, `gradle.properties`, `gradlew`(.bat), `key.properties.example` | Active, android-only. Build artifacts present (`.gradle/`, `.kotlin/`, `local.properties`, `hs_err_pid*.log`, `signing_output*.txt`) — generated/local, not canonical source. |

## Cross-tool instruction files

| Path | Responsibility | Status |
|---|---|---|
| `.cursor/rules/cleanza-canonical.mdc` | Cursor-native mirror of this project's rules (3,028 bytes) | Active — describes the same rules as `CLAUDE.md` for a different tool; if they conflict, ask rather than guessing (already stated in root `CLAUDE.md`) |
| `.claude/instructions/*.md` | Claude Code always-loaded rule imports (firebase-security, customer-job-flow — now moved to `.claude/rules/`, local-runtime, testing-acceptance, deployment-control) | Active |
| `.claude/rules/customer-job-flow.md` | Path-scoped customer job flow acceptance criteria | Active, loads only for job-flow-related paths |
| `.claude/commands/*.md` | Project slash-command workflows | Active |
| `.claude/architecture/`, `.claude/testing/` | This architecture map and test-actor/test-data docs | Active — generated by this task |

## Generated / local-only artifacts — do not treat as source of truth, do not commit secrets from here

| Path | Responsibility | Status |
|---|---|---|
| `.tool-results/` (phase folders `phase03-live`…`phase20-live`, `runtime/`, `manual-flow-testing/`, `legal-release/`, `firebase-cli-config/`, `full-role-demo*/`, `release-role-audit/`, `reset/`, `price-research-system/`, `provider-corporate-presentation/`, various `customer-*` audit folders, loose `result-*.json` / `phase*.log` / `iyzico-*` files) | Test-run output, logs, and evidence archives | **Local/generated** — informative for debugging, never canonical architecture. Contains two gitignored credential files (never read): `.tool-results/manual-flow-testing/TEST_ACCOUNTS.local.txt`, `.tool-results/release-role-audit/TEST_ACCOUNT_CREDENTIALS.local.txt` |
| `docs/architecture/CLEANZA_CURSOR_MASTER_SPEC.md` (37,642 bytes), `CLEANZA_IMPLEMENTATION_PHASES.md` (9,181 bytes), `docs/architecture/phases/PHASE_01.txt`…`PHASE_18.txt` (18 files) + `PHASE_12_IYZICO_SANDBOX_BLOCKER.md`, `docs/architecture/CLEANZA_CANONICAL_IDS.md` (3,972 bytes) | Phase-governed spec system | Active, checked-in — read the relevant phase file before non-trivial work under its scope (already required by root `CLAUDE.md`) |

## Files that must not be duplicated

See `.claude/architecture/DO_NOT_DUPLICATE.md` for the full list with source locations. The short version: Firebase/App Check init, role resolution, cancellation policy, category/service catalog, job-creation/cancellation callables, active-flow reconciliation, and the local launcher scripts each have exactly one owner named above — do not create a second implementation to fix one screen.
