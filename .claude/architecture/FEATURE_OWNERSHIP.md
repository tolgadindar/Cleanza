# Feature Ownership

Which layer owns each responsibility. "Allowed callers" means the layers that may invoke the canonical owner; "forbidden duplicate locations" are places a second implementation must not be created. Verified by direct repository inspection — re-check with grep before relying on a claim here for anything security- or money-affecting.

## Authentication

| Topic | Canonical owner | Allowed callers | Forbidden duplicate locations |
|---|---|---|---|
| Firebase Auth initialization | `lib/main.dart` (`Firebase.initializeApp`) | app bootstrap only | any screen/widget calling `Firebase.initializeApp` itself |
| Auth wrapper / gate | `lib/core/routing/auth_route_guard.dart` → `AuthGateScreen` (screen defined under `lib/screens/auth_wrapper.dart`) | `lib/main.dart` routing table | feature-local auth checks that bypass the guard |
| Auth state / current user | `lib/features/auth/controller/auth_provider.dart` (`currentUserProvider`, Riverpod) | any widget needing auth state | ad hoc `FirebaseAuth.instance` reads scattered in screens instead of watching the provider |
| Post-auth routing | `lib/core/routing/canonical_post_auth_resolver.dart`, `post_login_route_resolver.dart`, `post_auth_navigation.dart`, `staff_routing.dart` | `auth_route_guard.dart` | screen-local "if role == X navigate to Y" logic |
| Role resolution (customer/provider/staff mode) | `lib/core/roles/role_resolution_service.dart` (`RoleResolutionService` → `ResolvedRoleProfile{roles, primaryRole, providerRole, staffRole}`), backend claim sync via `syncAdminClaims` (`functions/src/index.ts`) | routing layer, CRM permission guard | any feature computing its own "is this user a provider" check from raw Firestore fields |

## Customer job intake

| Topic | Canonical owner | Allowed callers | Forbidden duplicate locations |
|---|---|---|---|
| Wizard state | `lib/features/job_create/job_intake_state.dart`, `job_intake_flow.dart` | `job_intake_wizard_screen.dart` | `lib/screens/create_request_screen.dart` — verify before touching, this may be a legacy parallel path (flagged in `CLEANZA_BACKBONE.md`) |
| Question schemas | `lib/features/job_create/job_intake_config.dart`, `job_intake_registry.dart`, `pest_control_intake_schema.dart`; category-specific schemas in `lib/core/services/intake_form_schemas.dart` | wizard screen only | per-screen inline question lists |
| Service/category routing | `lib/core/services/service_routing_engine.dart`, `lib/core/marketplace/category_id_registry.dart` (client), `functions/src/marketplace/category_id_registry.ts` (backend — must stay in sync with the Dart version) | intake wizard, availability check | new category maps created inside a single feature |
| Availability checks | Client: `lib/core/marketplace/category_availability_service.dart`, `service_coverage_service.dart`. Backend: `functions/src/marketplace/resolve_service_availability.ts`, callable wrapper `functions/src/marketplace/check_customer_service_availability_callable.ts` (`checkCustomerServiceAvailability`) | intake wizard before final submit | client-only availability guesses without the backend callable |
| Media upload | `lib/features/job_create/services/job_media_upload_service.dart`, `job_media_limits.dart`; backend validation `functions/src/marketplace/discovery_media_validation.ts` for discovery-required media | intake wizard media step | ad hoc `FirebaseStorage` calls outside the upload service |
| Final request creation | Backend: `functions/src/marketplace/create_customer_job_request.ts` (`createCustomerJobRequest`). Client: `lib/services/firestore_service.dart` callable wrapper | intake wizard submit step only | direct client Firestore writes to create a job document |

## Job lifecycle

| Topic | Canonical owner | Allowed callers | Forbidden duplicate locations |
|---|---|---|---|
| Active statuses | `functions/src/marketplace/customer_open_jobs_policy.ts` (open-job caps), `functions/src/marketplace/customer_job_cancellation.ts` (`CUSTOMER_CANCELLABLE`) | job-status UI, cancellation policy | screen-local status lists |
| Terminal statuses | `functions/src/marketplace/customer_open_jobs_policy.ts` (`CUSTOMER_JOB_TERMINAL_STATUSES`) | history/archive views | re-deriving "is terminal" from ad hoc string comparisons |
| Customer cancellation | Backend: `functions/src/marketplace/customer_job_cancellation.ts` (`cancelCustomerJob`). Client policy: `lib/core/marketplace/customer_cancellation_policy.dart` (`directCancelStatuses`, `reviewCancelStatuses`) — **these two status sets must stay in sync** (already required by `customer-job-flow.md` / `.claude/rules/customer-job-flow.md`) | `lib/widgets/customer/customer_job_cancel_sheet.dart`, `customer_universal_cancel_section.dart` | any screen hardcoding cancel-button visibility instead of routing through the policy |
| Provider cancellation | `functions/src/marketplace/advance_provider_workflow.ts`, `functions/src/marketplace/phase10_closure.ts` (`markJobCancellationMockState`) | provider job-action UI | not independently verified for a dedicated client-side provider cancellation policy file — grep `lib/core/marketplace/` before assuming symmetry with the customer policy |
| Completion | `functions/src/marketplace/phase10_closure.ts` (evidence stage, quality review, correction, incident) | provider workflow UI | screen-local completion-state guesses |
| Active-flow pointer reconciliation | `functions/src/marketplace/customer_job_cancellation.ts` (`reconcileCustomerActiveFlow`), `functions/src/marketplace/customer_active_flow.ts` (`releaseCustomerActiveFlow`, internal) | called after cancel/complete | any code clearing the active-flow pointer via a direct Firestore write |
| History/archive | Terminal-status set above drives what the customer job-list UI treats as historical — no separate archive collection found in this pass | job-listing screens | — |

## Provider

| Topic | Canonical owner | Allowed callers | Forbidden duplicate locations |
|---|---|---|---|
| Onboarding | `lib/screens/provider_interview_screen.dart` (2-step: uzmanlık/bölge + tek onay, `interviewCompleted` flag) | post-signup provider flow | — |
| General verification documents (kimlik/adres/adli sicil/şirket) | `lib/core/services/provider_document_status.dart` (`ProviderDocumentType`, `computeProviderDocumentStatus` — missing-doc calc), `lib/screens/provider_documents_screen.dart` ("Belgelerim", real upload via `FirestoreService.uploadVerificationDocument`), `UserModel.verificationDocuments` (`{docType: {url, uploadedAt, status}}`), `storage.rules` `users/{userId}/verificationDocuments/{docId}` (owner+staff read only, PII) | provider profile menu, `provider_home_screen.dart` dismissible reminder banner | self-declaration checkboxes in the interview wizard (removed) |
| Category-specific badge documents (Rozetli Usta) | `functions/src/marketplace/regulated_work_gate.ts` (`submitProviderCapabilityRequest`, unchanged signature) called from `provider_documents_screen.dart`; required doc keys per category from `ServiceTypeConfig.requiredProviderDocuments` (`lib/core/services/service_catalog.dart`) | `provider_documents_screen.dart`, CRM "Usta Belge Onayı" | — |
| Sign-up (usta, from ad lead) | `lib/screens/provider_quick_signup_screen.dart` + `phone_otp.ts` `provisionProviderSession` (role=provider branch of `verifyPhoneOtp`); lead -> account link sets `provider_quick_leads.status='registered'`; shared next-steps copy `lib/core/services/provider_onboarding_guide.dart` | provider landing, provider login "Kayıt Ol", CRM "Ustalar" WhatsApp button | a second provider sign-up path, or granting approval/roles from an OTP-only path |
| Job browse vs bid | `job_visibility_service.dart` (`checkProviderJobForBrowse`, `filterBrowsableJobsForProvider`, `previewJobsForPendingProvider`) | `provider_home_screen.dart` feed + pending screen | loosening `canProviderOffer` or the server `provider_offer_eligibility.ts` to widen who can bid |
| Approval | `functions/src/admin/admin_operations.ts` (`listAdminApprovedProviders`), `functions/src/admin/staff_management.ts` | CRM/admin provider-approval screens | — |
| Badges | `lib/services/provider_trust_service.dart` (client, `getCustomerProviderTrustBadges`), `functions/src/marketplace/provider_trust_system.ts` (backend: `getProviderTrustProfile`, `recalculateProviderTrust`, `applyProviderQualityAction`) | provider profile UI, customer-facing trust badges | recomputing trust/badge state client-side |
| Discovery eligibility | `functions/src/marketplace/discovery_rules.ts` (`requiresDiscoveryForJob`, `deriveServiceId`), `functions/src/marketplace/regulated_credentials.ts` (`evaluateRegulatedProviderEligibility`) | availability resolution, discovery routing | client-side discovery-requirement heuristics |
| Offers | `functions/src/marketplace/submit_provider_offer.ts` (`submitProviderOffer`), `functions/src/marketplace/accept_offer_for_job.ts` (`acceptOfferForJob`) | provider offer UI, customer offer-review UI | — |
| Job projection (what a provider sees) | `functions/src/marketplace/marketplace_search.ts` (`searchMarketplaceProviders`), `functions/src/marketplace/resolve_service_availability.ts` | discovery/marketplace screens | — |
| Address visibility | `fullAddressHidden` / `addressHiddenUntilPayment` fields enforced server-side in job creation/read paths (`create_customer_job_request.ts`, `firestore.rules` `jobs/{jobId}` private-data block) and client policy in `customer-job-flow.md` acceptance criteria | job detail screens (provider + customer) | client-only address masking without a server-enforced hidden field |

## CRM/admin

| Topic | Canonical owner | Allowed callers | Forbidden duplicate locations |
|---|---|---|---|
| Staff authorization | `functions/src/admin/staff_permissions.ts`, `lib/core/crm/staff_authority_service.dart`, `lib/core/crm/crm_permission_guard.dart` | all `lib/screens/crm/*` screens | screen-local permission checks bypassing the guard |
| Provider approval | `functions/src/admin/admin_operations.ts`, `functions/src/admin/staff_management.ts` | admin approval screens | — |
| Job supervision | `functions/src/admin/crm_workspace.ts` (`getAgentCrmDashboard`, `getAdminCustomer360`, CRM case CRUD) | `lib/screens/crm/*` | — |
| Finance/operational actions | `functions/src/payments/provider_finance_profile.ts`, `functions/src/payments/expense_voucher.ts`, `functions/src/admin/admin_control_center.ts` (`executeAdminControlAction`) | admin finance screens | direct Firestore writes to payment/finance collections from the client |
| Usta account suspend / close / delete | `functions/src/admin/provider_capability_admin.ts` (`setProviderAccountStatus`, `closeProviderAccount`, pure guard `evaluateProviderClosure`); UI `lib/screens/crm/widgets/crm_provider_account_actions.dart` on `crm_provider_360_screen.dart`. Close keeps all history; permanent delete only for super_admin and only with no jobs/offers/payments/vouchers/sub-merchant | CRM "Usta 360" | direct client writes to `users/{uid}.providerStatus`, a second delete path |
| CRM payments list + re-verify | `functions/src/payments/reconcile_iyzico_payment.ts` (`listStaffPayments`, `reconcileIyzicoPayment`), settle logic `settleIyzicoCheckoutByToken` in `iyzico_callback.ts` (shared by the iyzico callback and staff re-verify); UI `lib/screens/crm/crm_payments_screen.dart`. `payments/{id}` stays unreadable from the client (rules unchanged) | CRM "Ödemeler" | reading `payments` directly from Flutter, a second token-settle path |
| Payment-received notifications | `notifyPaymentReceived` in `functions/src/notifications/notification_triggers_helpers.ts` (customer + usta + staff, per-payment dedup ids), called from `settleIyzicoCheckoutByToken` | iyzico callback only | the old `onPaymentStatusUpdated` trigger (watches `status`, payments use `state` — dormant) |
| Usta company-formation nudge | `notifyProviderCompanyNudge` (event key `providerBusinessTip`, in-app only) called from `reviewProviderFinanceProfile` (intro, once) and `advanceExpenseVoucher` (monthly, on `issued`) | provider finance approval, expense voucher issue | SMS/e-mail variants without the usta's opt-in |
| Cleanza Ekibi payout split (bookkeeping only, moves no money) | `functions/src/admin/team_payout_shares.ts` (`listTeamPayoutOverview`, `setTeamPayoutShares`, `markTeamPayoutSharePaid`, pure `evaluateTeamPayoutShares`), collection `teamPayoutShares/{jobId}` (no client rules — callable access only); UI `lib/screens/crm/crm_team_payouts_screen.dart` opened from `crm_internal_team_screen.dart`. Permission `vouchers.manage` | CRM "Cleanza Ekibi" | writing shares from the client, automated transfers to members |
| Customer T.C. kimlik storage | `functions/src/payments/customer_identity_private.ts` (`customerPaymentPrivate/{uid}`, no client rules; `users.hasPaymentIdentity` flag only; legacy `users.identityNumber` migrated on first checkout read). Written by `setMyPaymentIdentity` and the admin stopgap `correctAdminCustomerIdentity`; read by `iyzico_checkout.ts` / `change_order_checkout.ts` | customer checkout | putting the number back on `users/{uid}` or in any projection |
| Step-up sign-in for irreversible staff actions | `assertRecentSignIn` / `isRecentSignIn` in `functions/src/admin/staff_permissions.ts` (15 min `auth_time`), used by permanent usta delete and `purgeTestAccounts` | destructive callables | trusting a long-lived session for deletion |
| Voice AI (0850) call → CRM case | `functions/src/support/voice_call_webhook.ts` (`elevenlabsPostCallWebhook`, public HTTPS, HMAC `ElevenLabs-Signature` verified with secret `ELEVENLABS_WEBHOOK_SECRET`; pure `verifyElevenLabsSignature`, `classifyVoiceCall`, `buildVoiceCase`). Creates `crm_cases/voice_<conversationId>` (idempotent, tags `voice_ai`, `emergency`), emergency → `notifyStaffAlert`. ElevenLabs workspace post-call webhook (Transcript event) points at it; analysis language `tr`. The agent never transfers calls — it takes notes and says the team will call back | ElevenLabs only | creating voice cases from the client, a second webhook path, human-transfer in the agent prompt |
| System health watchdog | `functions/src/admin/system_health_monitor.ts` (`systemHealthMonitor`, every 30 min; pure `evaluateSystemHealth`): stuck payments, paid-but-unmarked jobs, dead e-mail/SMS channels; alerts via `notifyStaffAlert` (once per problem per day, marker docs `systemHealthAlerts`) | staff alerts | per-feature ad-hoc "is it working" checks |

## Backend

| Topic | Canonical owner | Allowed callers | Forbidden duplicate locations |
|---|---|---|---|
| Callable ownership | `functions/src/index.ts` is the single export/registration surface for every callable — see `CLEANZA_BACKBONE.md` for the domain-folder breakdown | Flutter client via `lib/services/firestore_service.dart` | a callable implemented and exported anywhere other than through `index.ts` |
| Firestore-trigger ownership | Defined inline in `functions/src/index.ts`: `onJobCreated`, `onOfferCreated`, `onJobStatusUpdated`, `onUserProviderStatusUpdated`, `onPaymentStatusUpdated`, `onMessageCreated` | Firestore write events only | a second trigger listening on the same document path for the same purpose |
| Scheduled function ownership | `pricingStatsCron` (`onSchedule`, in `index.ts`); reminder/notification scheduling in `functions/src/notifications/reminder_scheduler.ts` + `reminder_worker.ts` (`processNotificationReminders`) | Cloud Scheduler only | ad hoc client-triggered "cron-like" polling |
| Security rules | `firestore.rules` (144 match blocks), `storage.rules` (6 match blocks) | evaluated by Firebase, not called directly | any code path relying on client-side-only enforcement of a rule that also needs a server rule |
| Indexes | `firestore.indexes.json` | — | ad hoc composite queries that require an index not declared here (deploy will fail loudly, but don't assume an index exists without checking this file) |

## Runtime

| Topic | Canonical owner | Allowed callers | Forbidden duplicate locations |
|---|---|---|---|
| Localhost launcher | `tools/start_cleanza_local.ps1`, `tools/stop_cleanza_local.ps1` (see `local-runtime.md`) | human operator / Claude via the documented invocation | anything under `tool/` (legacy scratch scripts — see `CLEANZA_BACKBONE.md`) |
| App Check bootstrap | `lib/core/firebase/app_check_bootstrap.dart`, `app_check_config.dart`, `app_check_debug_stub.dart` / `app_check_debug_web.dart`; local debug token enabled via `enableLocalWebAppCheckDebugToken()` in `lib/main.dart` before Firebase init | `lib/main.dart` only | a second App Check init path in a feature or screen |
| Port 5000 lifecycle | Owned by `tools/start_cleanza_local.ps1` / `stop_cleanza_local.ps1`, which identify "their own" process by command line (see `local-runtime.md`) | — | manually killing arbitrary Dart/Chrome processes instead of using the stop script |
| Service-worker policy | No checked-in service worker; `web/` has no `flutter_service_worker.js` — it's build-generated | build tooling only | hand-editing a generated service worker file |
| DDC readiness | Verified by the launcher's own HTTP+DDC-entrypoint check (see `local-runtime.md` / `start-local` command) — not a separate module | `/start-local` command | assuming HTTP 200 on `index.html` means the app is ready (explicitly wrong per `testing-acceptance.md`) |

## Notes on verification confidence

Everything above was derived from a live repository scan (file lists, grep for exported symbols/status-set names, and targeted reads of the files named). Where a claim could not be independently confirmed (e.g. a dedicated provider-side cancellation policy file), that is stated explicitly rather than assumed. Re-verify anything security- or money-affecting against current source before relying on it for a production change.
