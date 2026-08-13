# Full 12-Category Live Sandbox Acceptance

**Date:** 2026-07-29  
**Worktree:** `C:\Cleanza\cleanza_phase2_clean`  
**Branch:** `phase2-clean-rebuild-20260718`  
**Super Test run:** `uJsGlQ0dYhyvt642FkNI`  
**Harness:** `tool/customer_wizard_e2e/live_12_category_acceptance.js`

## CLOUD_RUN_ROOT_CAUSE

Revision `createcustomerjobrequest-00053-dez` failed healthcheck because `functions/lib/index.js` loads `legal_company_config.js`, which required `../../../config/legal_company_config.json` **outside** the Functions deploy bundle. Fix: bundle copy at `functions/config/legal_company_config.json` + `require('../../config/legal_company_config.json')`.

## Deploy

| Target | Result |
|--------|--------|
| `functions:createCustomerJobRequest` | **PASS** (redeploy 2026-07-29 after legal config fix) |
| `firestore:rules` | **PASS** (prior session) |

## Sandbox fixtures (required for market gate)

Sandbox `createCustomerJobRequest` uses `environment: sandbox` + `testRunId`; Konak district requires `market_locations/district_izmir_konak` with `isTestData: true`, `normalJobs: true`, matching `testRunId`. Seeded via `tool/customer_wizard_e2e/sandbox_fixtures.js` (Firebase CLI admin, production impact: NONE).

## Rate limit recovery

| Field | Value |
|-------|-------|
| Record path | `abuse_rate_limits/createCustomerJobRequest:VjOazWgiUbXWSvNXZRiLdr8gZIG2` |
| Action | CLI delete of isolated Super Test UID doc between batches |
| Production rate limit policy | **UNCHANGED** (10/hour) |

## Live results: **12 / 12 PASS**

| # | Category | Job | Active flow | Provider projection | Cancel |
|---|----------|-----|-------------|---------------------|--------|
| 1 | Temizlik | PASS | PASS | PASS | PASS |
| 2 | Su Tesisatı | PASS | PASS | PASS | PASS |
| 3 | Elektrik | PASS | PASS | PASS | PASS |
| 4 | Boya / Badana | PASS | PASS | PASS | PASS |
| 5 | Montaj | PASS | PASS | PASS | PASS |
| 6 | Tadilat (discovery) | PASS | PASS | PASS | PASS |
| 7 | Beyaz Eşya | PASS | PASS | PASS | PASS |
| 8 | Kombi ve Klima | PASS | PASS | PASS | PASS |
| 9 | Peyzaj | PASS | PASS | PASS | PASS |
| 10 | Kapı / Pencere | PASS | PASS | PASS | PASS |
| 11 | İlaçlama / Haşere | PASS | PASS | PASS | PASS |
| 12 | Periyodik Bakım | PASS | PASS | PASS | PASS |

Location: İzmir / Konak / Alsancak. Evidence: `.tool-results/customer-wizard-live-acceptance/live-12-category-results.json`, `smoke-active-flow.json`.

## Smoke active flow

**PASS** — job `Ft4Sz90nyGKm8swDhQud`, `hasActiveCustomerFlow: true`, `activeCustomerJobId` matches, `categoryId: temizlik`.

## Overall

**CUSTOMER REQUEST SYSTEM LIVE SANDBOX: PASS**  
**READY FOR PRODUCT OWNER REVIEW: YES** (Temizlik first on http://localhost:5000)
