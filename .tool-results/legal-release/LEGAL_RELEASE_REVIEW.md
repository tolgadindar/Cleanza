# Legal Release Pack — Product Owner Review

**Worktree:** `C:\Cleanza\cleanza_phase2_clean`  
**Branch:** `phase2-clean-rebuild-20260718`  
**Date:** 2026-07-22  
**Status:** Operational drafts — **NOT lawyer-approved**

## Phase context (canonical)

| Item | Value |
|------|--------|
| Phase | **02 — Sözleşme ve İşlem Döngüsü Motoru** (legal acceptance) + pre-launch release pack |
| Canonical objects | `legalReleaseAcceptances`, `cancellationCaymaRequests`, `LegalReleaseRegistry` |
| Actor | Customer, provider, corporate rep, super_admin (legal publish) |
| Backend owner | Cloud Functions `recordLegalReleaseAcceptance`, `withdrawLegalReleaseConsent`; rules append-only |
| Deploy scope (if approved later) | `recordLegalReleaseAcceptance`, `withdrawLegalReleaseConsent`, `firestore.rules` (legal collections only) — **NOT performed in this session** |

## PO review URLs (Cursor Browser, port 5000)

1. Registration consent — `http://localhost:5000/#/register` (or role-selection → register)
2. Legal Center — `http://localhost:5000/#/legal`
3. Platform Agreement — `http://localhost:5000/#/legal/platform-terms`
4. KVKK Notice — `http://localhost:5000/#/legal/kvkk`
5. Cookie Preferences — `http://localhost:5000/#/legal/privacy-cookies` (scroll to panel)
6. Pre-information (payment) — complete offer flow → payment pending screen
7. Cancellation/cayma — job detail → request screen (route: `/legal/cancellation-request` with jobId arg)
8. Provider onboarding legal — **PARTIAL** (existing Phase 02 matrix; dedicated release UI pending)
9. Admin legal management — CRM → **Hukuki Yayın** (super_admin)
10. Company-data checklist — same admin screen

---

## Evidence summary

```
LEGAL_REGISTRY: PASS — 5 versioned documents with SHA-256, routes, lawyerApprovalStatus=pending_review
PLATFORM_TERMS: PASS — Turkish draft in lib/core/legal/release/content/platform_terms_v1_content.dart
KVKK_NOTICE: PASS — informational only, no mandatory acceptance checkbox
PRIVACY_COOKIE: PASS — policy + CookiePreferencesPanel (necessary / selected / reject optional)
PRE_INFORMATION: PASS — TransactionPreInformationPanel before payment; button "Ödemeyi Onayla"
CANCELLATION_CHANNEL: PASS — CancellationCaymaRequestScreen + cancellationCaymaRequests collection
MARKETING_CONSENT: PASS — optional, unchecked by default, separate checkbox
REGISTRATION_ACCEPTANCE: PASS — mandatory platform terms blocks register; KVKK link only
PROVIDER_ACCEPTANCE: PARTIAL — existing provider framework legal matrix; release-specific onboarding UI not added
CORPORATE_ACCEPTANCE: PARTIAL — not wired to release registry in this slice
ACCEPTANCE_EVIDENCE: PASS — legalReleaseAcceptances append-only schema + callables (local build)
LEGAL_CENTER: PASS — /legal/* routes refresh-safe, public + authenticated
ADMIN_LEGAL_MANAGEMENT: PARTIAL — checklist + preview; version publish/create UI deferred
COMPANY_DATA_MISSING: EXPLICIT — mersisNumber, taxOffice, taxNumber, registeredAddress, supportPhone, kepAddress, etbisConfirmed
ETBIS_STATUS: NOT_CONFIRMED — awaiting company owner manual entry
FILES_CHANGED: see git status (lib/core/legal/release/*, lib/config/legal_company_config.dart, screens, widgets, functions/src/legal/legal_release.ts, firestore.rules)
FLUTTER_TESTS: PASS — test/unit/legal_release_pack_test.dart (11/11)
FUNCTION_TESTS: PASS — functions/lib/legal/legal_release.test.js (3/3)
RULES_TESTS: NOT_RUN — no dedicated rules test file for new collections
ANALYSIS_RESULT: PASS — changed legal module compiles; web build succeeded
WEB_BUILD_RESULT: PASS — flutter build web --release (RECAPTCHA_SITE_KEY=compile-only-placeholder)
SECRET_SCAN: PASS — no secrets in lib/config legal files
PRODUCTION_DATA_AFFECTED: NO
IYZICO_CALLED: NO
COMMIT_CREATED: NO
DEPLOY_PERFORMED: NO
```

## Gates

| Gate | Result |
|------|--------|
| MINIMUM LEGAL RELEASE PACK | **PASS** (core 5 documents + registry + UI) |
| CONSENT SEPARATION | **PASS** |
| TRANSACTION PRE-INFORMATION | **PASS** |
| CANCELLATION CHANNEL | **PASS** |
| LEGAL ACCEPTANCE EVIDENCE | **PASS** (local; deploy pending) |
| READY FOR PRODUCT OWNER REVIEW | **YES** |
| READY FOR PUBLIC PAID LAUNCH | **NO** — company data placeholders + lawyer review + Functions deploy |

## Explicit release blockers (not fabricated)

- MERSIS, vergi dairesi/no, kayıtlı adres, KEP
- 0850 destek hattı (`LegalCompanyConfig.supportPhone` null)
- ETBIS onayı (`etbisConfirmed: false`)
- Şirket avukatı incelemesi (`lawyerApprovalStatus: pending_review`)

## Deploy scope (when PO approves)

Targeted only:
- `firebase deploy --only functions:recordLegalReleaseAcceptance,functions:withdrawLegalReleaseConsent`
- `firebase deploy --only firestore:rules`

**Do not** full-project deploy. **Do not** push without explicit order.
