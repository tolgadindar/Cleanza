# Cleanza Test Exit Gate — Pre-iyzico (Step 6)

Architecture / milestone exit requires evidence, not code inspection.

**Generated:** 2026-07-16 (Step 6 validation run)  
**Project:** `cleanza-d4662`  
**App:** http://localhost:5000  

---

## Exit values

| Key | Value |
|-----|-------|
| **PRE_IYZIYO_EXIT_GATE** | **FAIL** |
| **IYZIYO_MAY_START** | **NO** |

Gate fails because required **live Cursor Browser acceptance** of the 12 critical flows was **not fully executed**, and **Firestore/Storage Rules emulator suites remain NOT_CONFIGURED** (contract tests only). Automated unit/widget/build evidence is otherwise strong after P0/P1 repairs.

---

## Severity legend

| Level | Meaning |
|-------|---------|
| P0 | Security, data loss, real-payment risk |
| P1 | Critical flow cannot continue |
| P2 | Incorrect secondary behavior |
| P3 | Visual / cosmetic |

---

## Commands executed

| Command | Result |
|---------|--------|
| `flutter pub get` | PASS |
| `dart format` (changed files) | PASS |
| `flutter analyze` | PASS (0 errors; 804 info/warning) |
| Focused gate tests (legal/conduct/address/justice/storage/smoke) | PASS (49) |
| Location/category/same-UID matrix (`super_test_freedom_foundation_test`, etc.) | PASS (67) |
| `flutter test` (full) | **PASS** — `+747 ~3` |
| `flutter test integration_test/app_harness_test.dart -d flutter-tester` | PASS (1) |
| `cd functions && npm run build` | PASS |
| `cd functions && npm test` | PASS (17) |
| `flutter build web --release` | PASS → `build/web` |
| `flutter build apk --debug` | PASS → `build/app/outputs/flutter-apk/app-debug.apk` |
| HTTP `http://localhost:5000` | **200** |
| Firestore Rules **emulator** suite | **NOT_CONFIGURED** |
| Storage Rules **emulator** suite | **NOT_CONFIGURED** |
| Cursor Browser live 12-flow matrix | **NOT_EXECUTED** (shell HTTP only) |

Evidence logs: `.tool-results/full_flutter_test_step6c.txt`, `.tool-results/web_build_step6.txt`.

---

## Pass / fail / skipped counts

| Suite | Pass | Fail | Skipped | Notes |
|-------|------|------|---------|-------|
| Full `flutter test` | 747 | 0 | 3 | Intake SearchableDropdown ×2; `createJob` Auth harness ×1 |
| Focused legal/conduct/justice/storage | 49+ | 0 | 0 | |
| Location/category/same-UID foundation | 67 | 0 | 0 | Includes all-81 provinces |
| Functions `npm test` | 17 | 0 | 0 | |
| Integration harness (`flutter-tester`) | 1 | 0 | 0 | Minimal MaterialApp boot — not full E2E Firebase |
| Rules emulator (Firestore/Storage) | — | — | — | **NOT_CONFIGURED** |
| Live browser critical flows | 0 | — | 12 | **Required → blocks gate** |

### Skipped test reasons (full suite)

1. `job_intake_address_test` — selecting İl loads İlçeler — needs SearchableDropdownField interaction harness  
2. `job_intake_address_test` — selecting İlçe loads Mahalleler — same  
3. `firestore_service_test` — `createJob` — requires Firebase Auth harness (FakeFirestore alone insufficient)

These three are **P2 harness gaps**, not product P0/P1. They do **not** alone fail the gate; live flows + rules emulator do.

---

## P0 / P1 / P2 / P3

### P0 — repaired this run (count now **0**)

| Issue | Fix |
|-------|-----|
| `JobCard.copyWith` could not clear privacy fields (`null` kept prior value) → SafeJobMapper redaction leaked street/phone | Sentinel `_copyKeep` for `fullAddress`, `privateLocation`, `customerPhone`, `floor`, `addressNote`, `coordinates` |
| Provider auth ignored `serviceCategories` → marketplace match `capability_not_approved` for legacy providers | `ProviderAuthContextFactory` merges `serviceCategories` + prefers `serviceCity` |
| Test password exposure risk in release CRM/client | `TestAccountConstants.password` throws in `kReleaseMode`; Super Test constants no longer embed password |
| Coordinates not cleared on provider redaction | `SafeJobMapper.redactForProvider` clears `coordinates` |

### P1 — repaired this run (count now **0**)

| Issue | Fix |
|-------|-----|
| Address unlock used raw `firestoreStatus` so `payment_pending` + paid stayed locked | `canProviderSeeCustomerCard` uses `JobStatusMapper.resolveStatus` |
| Cancel-after-route / address unlock test drift vs payment policy | Product kept payment-gated unlock; tests aligned |
| Stale suite (~48) blocking “full flutter test PASS” | Product + test alignment; suite green |

### P2 — remaining

| Issue |
|-------|
| Firestore/Storage **Rules emulator** unit suites not configured (Dart **contract** tests exist and pass) |
| Integration harness is smoke-only (not full Firebase E2E) |
| Justice Engine **auto-enforcement writer** intentionally not configured (disclosure + human-review gates only) |
| Intake SearchableDropdown interaction tests skipped |
| `createJob` unit test skipped without Auth mock |
| Analyze: ~800 info/warning (deprecations, prints, unused imports) — no errors |
| Empty stub file `Akış Test Merkezi` in repo root |
| Legacy `functions/src/payment_functions.ts` still contains iyzico SDK wiring (not invoked by mock payment path) |

### P3 — remaining

| Issue |
|-------|
| NetworkImage 400 noise in widget tests using fake Storage URLs |
| Title-case vs sentence-case Turkish label drift historically fixed in tests |
| `withOpacity` / Dropdown `value` deprecations across UI |

---

## Complete test matrix (Step 6)

### 1 — Repository / tooling audit

| Check | Status |
|-------|--------|
| Git dirty tree / backups `.bak` | Present under `_backups/` — retained |
| Accidental secrets in Super Test client | Mitigated (release throw; password not in SuperTestConstants) |
| Flutter / Functions deps | Resolved; Functions build OK |
| Firebase config | `cleanza-d4662` |
| Duplicate automation | No parallel Super Test invented |
| integration_test/ | CONFIGURED (harness) |

### 2 — Static / build

| Check | Status |
|-------|--------|
| analyze (errors) | PASS |
| full flutter test | PASS |
| Functions build + test | PASS |
| Web release | PASS |
| Android debug APK | PASS |
| Integration harness | PASS on `-d flutter-tester` |
| Rules emulator | NOT_CONFIGURED |

### 3 — Location / category

| Check | Evidence | Status |
|-------|----------|--------|
| 81 provinces | `super_test_freedom_foundation_test` | PASS (unit) |
| District / neighborhood hierarchy | Locality catalog + freedom tests | PASS (unit) |
| Canonical categories / pest / periodic | Freedom + category registry tests | PASS (unit) |
| Request types / eligibility / regulated | Freedom + auth tests | PASS (unit) |
| Production location restriction + Super Test freedom | Same | PASS (unit) |
| Live UI matrix all 81×categories | Browser | **NOT_EXECUTED** |

### 4–6 — Individual / provider-team / corporate flows

Covered by unit/widget/super-test foundation + prior milestone wiring. **Live E2E browser matrix: NOT_EXECUTED.**

### 7 — Legal acceptance matrix

| Check | Status |
|-------|--------|
| Every protected action has blocking docs | PASS (`legal_acceptance_matrix_report_test`) |
| Templates `approved_for_test` only | PASS |
| Hidden Constitution not disclosed | PASS |
| Payment blocks without `payment_terms` | PASS |
| Production templates blocked when `useProductionTemplates: false` | PASS |
| CF `assertLegalRequirements` on mock pay / accept offer | Present in source |

### 8 — Justice Engine matrix

| Check | Status |
|-------|--------|
| Catalog IDs for defective work, theft, fake evidence, no-show, regulated, etc. | PASS |
| No irreversible AI-only permanent sanction | PASS |
| Enforcement denied without accepted policy | PASS |
| Auto-sanction engine configured | **false** (intentional disclosure boundary) |
| Live incident → appeal UI | **NOT_EXECUTED** |

### 9 — Same-UID Super Test

| Check | Status |
|-------|--------|
| Unit: allow when actor keys differ + testRunId match | PASS |
| Unit: deny identical actor keys / mismatched run | PASS |
| Unit: production self-offer blocked | PASS |
| Live individual + corporate full execution | **NOT_EXECUTED** |

### 10 — Security matrix

| Check | Status |
|-------|--------|
| Pre-payment address mask / post-payment unlock | PASS (unit + P0/P1 repairs) |
| No unauthorized coordinates after redact | PASS |
| Mock payment isolation / no iyzico in `markMockPaymentReceived` | PASS (source review) |
| OTP / org isolation / contract immutability | Contract + prior milestones (partial live) |
| Secret scan of Super Test password in release getter | PASS (throws) |

### 11 — UX / navigation

| Check | Status |
|-------|--------|
| Widget/unit Turkish labels, cancel copy, team review | PASS |
| Live shell / persona / refresh recovery | **PARTIAL** (app HTTP 200 only) |

### 12 — Live acceptance (required)

| # | Flow | Result |
|---|------|--------|
| 1 | Individual direct service | NOT_EXECUTED |
| 2 | Discovery → step-by-step | NOT_EXECUTED |
| 3 | Discovery → team project | NOT_EXECUTED |
| 4 | Pest-control | NOT_EXECUTED |
| 5 | Individual periodic-maintenance | NOT_EXECUTED |
| 6 | Corporate one-time | NOT_EXECUTED |
| 7 | Corporate recurring maintenance | NOT_EXECUTED |
| 8 | Regulated provider authorization | NOT_EXECUTED (unit PASS) |
| 9 | Address and navigation | NOT_EXECUTED (unit PASS) |
| 10 | Contract and acceptance gates | NOT_EXECUTED (unit PASS) |
| 11 | Justice incident and appeal | NOT_EXECUTED |
| 12 | Final OTP and completion | NOT_EXECUTED |

---

## Critical flows (architecture checklist)

1. **Direct service** — create → offer → accept → agreement → mock payment → work → OTP → complete — *code + unit evidence; live pending*  
2. **Discovery → step-by-step** — *same*  
3. **Discovery → team** — *same*  
4. **Provider/team authorization** — unit PASS  
5. **Contracts → mock payment → evidence → OTP** — mock path has no real iyzico call  

---

## What must close before IYZIYO_MAY_START = YES

1. Execute and record the **12 live Cursor Browser** critical flows against the running app (Super Test, testRunId isolation).  
2. Add and pass **Firestore Rules emulator** tests (and Storage where applicable), or formally reclassify contract-only as accepted with written exception (currently **not** accepted by this gate).  
3. Optionally deepen integration_test beyond MaterialApp smoke for one Firebase-backed happy path.  
4. Re-run this document; set `PRE_IYZIYO_EXIT_GATE=PASS` only when all required rows are PASS and P0=P1=0.

---

## Tooling note

Use `.\tool\cleanza.ps1 feature <key>` and `.\tool\cleanza.ps1 full` at gates.  
Write machine-readable status to `.tool-results/latest.json` when using that harness.

---

## Explicit declarations

```
PRE_IYZIYO_EXIT_GATE=FAIL
IYZIYO_MAY_START=NO
P0_COUNT=0
P1_COUNT=0
NO_REAL_PAYMENT_PROVIDER_CALL_IN_MOCK_PATH=YES
PRODUCTION_SELF_OFFER_BLOCKED=YES (unit)
PRODUCTION_DATA_MUTATION_IN_THIS_RUN=NO
```
