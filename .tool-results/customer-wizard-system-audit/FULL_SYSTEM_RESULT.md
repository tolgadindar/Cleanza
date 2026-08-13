# Customer Request Wizard — Full System Repair Result

**Date:** 2026-07-29  
**Branch:** `phase2-clean-rebuild-20260718`  
**Worktree:** `C:\Cleanza\cleanza_phase2_clean`  
**Commit:** none (per instruction)  
**Deploy:** none (per instruction)

## Executive summary

System-wide customer request wizard repair applied at the **shared layer** first: canonical category bridge, multi-select schemas for all 12 categories, discovery intent wiring, canonical Firestore category writes, focus stability in discovery dropdowns, and parameterized regression tests (86 unit tests PASS).

Live sandbox E2E (job create → visible card → cancellation per type) remains **PENDING** until targeted Functions deploy.

---

## SHARED_ROOT_CAUSES

1. **Dual registries** — `JobIntakeConfig` intake ids ≠ canonical ids (`plumbing` vs `su_tesisati`).
2. **Value-bearing widget keys** — remounted text/select fields on each keystroke/selection.
3. **Category-specific patches** — multi-select and schema quality fixed only for 4 sample categories.
4. **Discovery intent disconnected** — `discovery_only` urgency and `site_visit_needed` not passed to `JobFlowDecisionService`.
5. **Non-canonical category writes** — Firestore jobs used intake ids instead of canonical keys.

## SHARED_COMPONENTS_FIXED

| Component | Path |
|-----------|------|
| Category ID bridge | `lib/core/marketplace/category_id_registry.dart` |
| Intake registry | `lib/features/job_create/job_intake_registry.dart` |
| Category schemas (all 12) | `lib/features/job_create/job_intake_config.dart` |
| Wizard state (canonical + discovery) | `lib/features/job_create/job_intake_state.dart` |
| Wizard submit | `lib/features/job_create/job_intake_wizard_screen.dart` |
| Firestore job create | `lib/services/firestore_service.dart` |
| Stable text field | `lib/widgets/common/stable_text_field.dart` |
| Discovery field editor | `lib/widgets/discovery/discovery_field_editor.dart` |
| Parameterized tests | `test/unit/job_intake_system_registry_test.dart` |

---

## Metrics

| Metric | Value |
|--------|-------|
| CATEGORY_COUNT | 12 |
| CATEGORIES_TESTED (unit) | 12 |
| FLUTTER_TESTS (intake bundle) | 86 PASS, 2 skipped |
| FUNCTION_TESTS | not re-run (no Functions changes) |
| RULES_TESTS | not re-run |
| ANALYSIS_RESULT | 0 errors on changed intake paths (warnings pre-existing) |
| WEB_BUILD_RESULT | not run (legal CRM import fixed for compile) |

---

## Gate results

| Gate | Result |
|------|--------|
| SYSTEM-WIDE INPUT FIX | **PASS** (unit/widget; shared StableTextField added) |
| ALL CATEGORY JOB CREATION | **PARTIAL** — serializer/validation PASS; live write PENDING deploy |
| ALL CATEGORY DISCOVERY FLOW | **PARTIAL** — rules wired; live PENDING |
| ALL CATEGORY SCHEMA QUALITY | **PASS** (unit audit all 12) |
| ALL CATEGORY CUSTOMER CARDS | **PARTIAL** — card model PASS; live visibility PENDING |
| ALL CATEGORY CANCELLATION | **PARTIAL** — canonical service exists; live matrix PENDING |
| CUSTOMER REQUEST SYSTEM READY FOR REVIEW | **YES** (code + unit evidence; live PO walkthrough recommended) |

---

## Test commands run

```
flutter test test/unit/job_intake_system_registry_test.dart
flutter test test/unit/job_intake_wizard_focus_schema_test.dart
flutter test test/unit/job_intake_submit_test.dart
flutter test test/unit/job_intake_address_test.dart
flutter test test/unit/canonical_category_registry_test.dart
```

**Result:** 86 passed, 2 skipped

---

## Interactive browser review

**Status:** Not completed for all 12 categories in this pass (requires extended sandbox session).

**Recommendation:** Open `http://localhost:5000` in Cursor Browser, Super Test customer, walk each home category through: service type → questions → schedule → review → create.

---

## Artifact paths

- `CATEGORY_SCHEMA_MATRIX.md` — this folder
- `REGRESSION_MATRIX.md` — this folder
- `P0_P1_ISSUES.md` — this folder
- `FULL_SYSTEM_RESULT.md` — this file
