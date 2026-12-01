# Cleanza Architecture Index

Always-loaded summary. This file is canonical-paths-and-ownership only — no explanations, flow chains, or rationale repeated here. Before touching any area below, **read the matching detailed file** (`.claude/architecture/CLEANZA_BACKBONE.md`, `FEATURE_OWNERSHIP.md`, `CANONICAL_FLOWS.md`, `DO_NOT_DUPLICATE.md`, `.claude/testing/TEST_ACTORS.md`, `TEST_DATA_POLICY.md`) — this index is a lookup table to tell you *which* detailed file to open, not a substitute for opening it.

- Canonical worktree: `C:\Cleanza\cleanza_phase2_clean`
- Canonical branch: `phase2-clean-rebuild-20260718`
- `C:\Cleanza\cleanza` is a separate, read-only reference tree — never merge its state into this one.

## Major Flutter paths

| Path | What's there |
|---|---|
| `lib/main.dart` | Single live entrypoint (Firebase/App Check/routing bootstrap) |
| `lib/core/` | Shared infrastructure — auth, roles, routing, marketplace (52 files), crm, services, catalog, discovery, firebase |
| `lib/features/` | Feature-first modules — `auth`, `job_create` (canonical intake wizard), `discovery`, `customer`, `dashboard`, `notifications` |
| `lib/screens/` | Screen layer, 139 files — includes CRM/admin UI and provider onboarding; has known overlap with `lib/features/` (see `CLEANZA_BACKBONE.md`) |
| `lib/widgets/customer/` | Customer-facing shared widgets (cancel sheet, job cards, etc.) |
| `lib/services/firestore_service.dart` | Single client-side callable gateway |
| `lib/models/` | 24 data-entity files |

## Functions path

| Path | What's there |
|---|---|
| `functions/src/index.ts` | Single export/registration surface for every callable, trigger, and scheduled function |
| `functions/src/marketplace/` | Job creation, cancellation, discovery, offers, teams, scheduling, disputes, trust — 73 files |
| `functions/src/admin/` | Staff/provider approval, market locations, CRM workspace |
| `functions/src/payments/`, `pricing/`, `security/`, `notifications/`, `ai/`, `test_accounts/` | One domain each — see `CLEANZA_BACKBONE.md` for file-level detail |

## Firebase rules/config paths

| Path | Role |
|---|---|
| `firestore.rules` | Firestore security rules (144 match blocks) — grep the specific collection, don't read whole file |
| `firestore.indexes.json` | Composite indexes |
| `storage.rules` | Storage security rules (6 match blocks) |
| `firebase.json`, `.firebaserc` | Project/hosting/functions config; project ID `cleanza-d4662` |

## Canonical owners (lookup table — see `FEATURE_OWNERSHIP.md` / `DO_NOT_DUPLICATE.md` for allowed callers and forbidden-duplicate detail)

| Concept | Canonical owner |
|---|---|
| Firebase initialization | `lib/main.dart` (`Firebase.initializeApp`) |
| App Check | `lib/core/firebase/app_check_bootstrap.dart`, `app_check_config.dart`, debug stubs; `functions/src/security/app_check_policy.ts` |
| Auth + role resolution | `lib/core/routing/auth_route_guard.dart` (gate), `lib/features/auth/controller/auth_provider.dart` (state), `lib/core/roles/role_resolution_service.dart` (role); backend claim sync `syncAdminClaims` |
| Customer job intake state | `lib/features/job_create/job_intake_state.dart`, `job_intake_flow.dart` (watch for the `lib/screens/create_request_screen.dart` overlap) |
| Transition guard (status transitions) | `functions/src/marketplace/customer_job_cancellation.ts` (`CUSTOMER_CANCELLABLE`/`CUSTOMER_CANCEL_REVIEW`), client mirror `lib/core/marketplace/customer_cancellation_policy.dart` — must stay in sync |
| Service routing | `lib/core/services/service_routing_engine.dart` (client), `functions/src/marketplace/resolve_service_availability.ts` (backend) |
| Title resolution | `lib/core/marketplace/project_title_resolver.dart` |
| Availability | `lib/core/marketplace/category_availability_service.dart`; backend `resolve_service_availability.ts` / `check_customer_service_availability_callable.ts` |
| Media upload | `lib/features/job_create/services/job_media_upload_service.dart`; backend validation `discovery_media_validation.ts` |
| Job creation | `functions/src/marketplace/create_customer_job_request.ts` (`createCustomerJobRequest`) — idempotent on `jobId`, never bypass with a direct client write |
| Lifecycle status mapping | `functions/src/marketplace/customer_open_jobs_policy.ts` (`CUSTOMER_JOB_TERMINAL_STATUSES`) |
| Customer cancellation | Backend `customer_job_cancellation.ts` (`cancelCustomerJob`); client `customer_cancellation_policy.dart` |
| Active-flow reconciliation | `customer_job_cancellation.ts` (`reconcileCustomerActiveFlow`), `customer_active_flow.ts` (`releaseCustomerActiveFlow`) |
| Provider eligibility | `functions/src/marketplace/provider_eligibility.ts` (verify exact filename), `regulated_credentials.ts` |
| Regulated-category document gate (usta belge sistemi) | `functions/src/marketplace/regulated_work_gate.ts` (`assertRegulatedWorkEligible`, catalog-driven, excludes pest_control/periodic_maintenance which use `regulated_credentials.ts` instead); category→belge matrix + optional `regulatedSubcategories` branching (e.g. klima → Klima / Kombi-Doğalgaz) live in `lib/core/services/service_catalog.dart` (canonical) mirrored in `functions/src/services/service_catalog.ts`; admin approval `functions/src/admin/provider_capability_admin.ts` (`setProviderCapabilityStatus`, `listProviderCapabilityRequests`, `setRegulatedWorkGateMode`); rollout toggle doc `system_settings/regulatedWorkGate` (`mode: 'grandfather'\|'strict'`, default grandfather = gate no-op) |
| Usta sign-up (ad lead -> account) | `lib/screens/provider_quick_signup_screen.dart` (phone + SMS only, no email/password; reached from `provider_quick_lead_screen.dart` success screen and the provider `LoginScreen` "Kayıt Ol"), backend `functions/src/identity/phone_otp.ts` (`provisionProviderSession`, `evaluateProviderPhoneAccount` — grants no approval; refuses staff/customer/approved/suspended accounts), next-steps text single source `lib/core/services/provider_onboarding_guide.dart` (also the CRM WhatsApp follow-up) |
| Müşteri ad lead ("Cleanza Halletsin", SMS-free, no job) | Screen `lib/screens/guest_job_start_screen.dart` (`#/guest-job-start`; old wizard path is its secondary button), client `lib/services/customer_quick_lead_service.dart`, backend `functions/src/marketplace/customer_quick_lead.ts` (`submitCustomerQuickLead` -> `customer_quick_leads`; alert recipient shared via `resolveLeadAlertRecipient` in `provider_quick_lead.ts`), CRM `lib/screens/crm/widgets/crm_halletsin_leads_card.dart` (top of Müşteriler tab); analytics `logCustomerQuickLeadSubmitted` (GA4 + Meta job-intent, never Meta `Lead`) |
| Provider job visibility (browse vs bid) | `lib/core/marketplace/job_visibility_service.dart`: strict `checkProviderJob`/`canProviderOffer` (bidding, unchanged) + `filterBrowsableJobsForProvider` (every open job in the usta's city, own-area flagged orange in `job_listing_card.dart`) + `previewJobsForPendingProvider` (read-only, unapproved usta); server-side bid gate stays `functions/src/marketplace/provider_offer_eligibility.ts` |
| Address privacy | `fullAddressHidden` / `addressHiddenUntilPayment`, enforced in `create_customer_job_request.ts` + `firestore.rules` job private-data block |
| CRM authorization | `functions/src/admin/staff_permissions.ts` (backend), `lib/core/crm/crm_permission_guard.dart` + `staff_authority_service.dart` (client) |
| CRM growth/conversion dashboard (GA4 + Meta Ads snapshot, daily trend, customer/provider funnel) | `functions/src/growth/growth_dashboard.ts` (`getGrowthDashboardSnapshot`, `growth.analytics.read` permission); client standalone CRM section `lib/screens/crm/crm_conversion_analysis_screen.dart` (`CrmSection.conversionAnalysis`); funnel event names are the pre-existing `lib/services/analytics_service.dart` guest→auth→job events, not reinvented |
| Owner daily activity report | `functions/src/admin/agent_activity_report.ts` (`sendDailyAgentActivityReport` scheduled 21:00 Europe/Istanbul, `sendAgentActivityReportNow` manual/owner-only) — aggregates `adminAuditEvents` (provider approve/reject/suspend, capability + document review), emails via `sendEmailNotification` and always also writes `ownerReports/{date}` as a non-email fallback; recipient overridable via `system_settings/ownerReports.recipientEmail` |
| Web deploy (all three hosting sites together) + build stamp | `tools/deploy_web.ps1` (one `flutter build web` with `--dart-define=CLEANZA_BUILD_ID=<hash date>`, then `firebase deploy --only hosting:landing,hosting:app,hosting:admin`, then hash-verifies each site); stamp read from `lib/config/build_info.dart` (`kBuildId`) and shown at the bottom of the CRM drawer. `cleanza.com.tr` serves the Flutter bundle (landing/app sites), **not** `web-landing/` (Next.js, has no deploy target — edits there are not live) |
| Local launcher | `tools/start_cleanza_local.ps1` / `stop_cleanza_local.ps1` — **not** anything under `tool/` (legacy scratch scripts) |

## Detailed files — read before relevant code changes

Do not read all of these for every task — read the ones the task actually touches:

- `.claude/architecture/CLEANZA_BACKBONE.md` — full directory/file map, status (active/legacy/generated), Web/Android ownership
- `.claude/architecture/FEATURE_OWNERSHIP.md` — canonical owner + allowed callers + forbidden duplicate locations, by topic (auth, customer job intake, job lifecycle, provider, CRM/admin, backend, runtime)
- `.claude/architecture/CANONICAL_FLOWS.md` — the 14 canonical flow chains (entrypoint → backend → Firestore docs → terminal state → test locations)
- `.claude/architecture/DO_NOT_DUPLICATE.md` — single-source-of-truth concept list + the no-duplication rules
- `.claude/testing/TEST_ACTORS.md` — the 14 sandbox actors (email + role only, never passwords)
- `.claude/testing/TEST_DATA_POLICY.md` — sandbox marker rules (`isTestData`, `testRunId`, `isTestAccount`), cleanup scope, password-file policy

**Mandatory before any code change**: identify which of the above covers the area you're touching, open it, confirm the canonical owner, and search for existing implementations before adding a new service/provider/model/policy/status map/lifecycle handler/Firebase initializer/launcher/callable. This index alone is not sufficient grounds to state a canonical owner in your scope statement — cite the detailed file you actually opened.
