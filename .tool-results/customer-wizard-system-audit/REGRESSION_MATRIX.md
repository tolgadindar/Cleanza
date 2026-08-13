# Customer Wizard — Full Regression Matrix

Generated: 2026-07-29  
Categories tested: **12 / 12** (parameterized unit tests)

Legend: **PASS** = automated unit/widget test | **PENDING** = requires live sandbox + Functions deploy

| Category | A Standard | B Planned | C Price Research | D Discovery | E Multi-select | F Review | G Customer Card | H Provider Projection | I Cancellation | J Refresh |
|----------|------------|-----------|------------------|-------------|----------------|----------|-----------------|----------------------|----------------|-----------|
| Temizlik | PASS | PASS | PASS | PENDING | PASS | PASS | PENDING | PENDING | PENDING | PENDING |
| Su Tesisatı | PASS | PASS | PASS | PENDING | PASS | PASS | PENDING | PENDING | PENDING | PENDING |
| Elektrik | PASS | PASS | PASS | PENDING | PASS | PASS | PENDING | PENDING | PENDING | PENDING |
| Boya / Badana | PASS | PASS | PASS | PENDING | PASS | PASS | PENDING | PENDING | PENDING | PENDING |
| Montaj | PASS | PASS | PASS | PENDING | PASS | PASS | PENDING | PENDING | PENDING | PENDING |
| Tadilat | PASS | PASS | PASS | PASS (rules) | PASS | PASS | PENDING | PENDING | PENDING | PENDING |
| Beyaz Eşya | PASS | PASS | PASS | PENDING | PASS | PASS | PENDING | PENDING | PENDING | PENDING |
| Kombi ve Klima | PASS | PASS | PASS | PENDING | PASS | PASS | PENDING | PENDING | PENDING | PENDING |
| Peyzaj | PASS | PASS | PASS | PENDING | PASS | PASS | PENDING | PENDING | PENDING | PENDING |
| Kapı / Pencere | PASS | PASS | PASS | PENDING | PASS | PASS | PENDING | PENDING | PENDING | PENDING |
| İlaçlama / Haşere | PASS | PASS | PASS | PENDING | PASS | PASS | PENDING | PENDING | PENDING | PENDING |
| Periyodik Bakım | PASS | PASS | PASS | PASS (recurring) | PASS | PASS | PENDING | PENDING | PENDING | PENDING |

## Shared component tests (all categories)

| Defect area | Test file | Result |
|-------------|-----------|--------|
| Input focus (intake fields) | `job_intake_wizard_focus_schema_test.dart` | PASS |
| Input focus (20+ chars) | `job_intake_system_registry_test.dart` | PASS |
| StableTextField shared widget | `job_intake_system_registry_test.dart` | PASS |
| Canonical ID alignment | `job_intake_system_registry_test.dart` | PASS |
| Scheduling validation | `job_intake_system_registry_test.dart` | PASS |
| Submit validation | `job_intake_submit_test.dart` | PASS |
| Address / mahalle | `job_intake_address_test.dart` | PASS (2 skipped UI harness) |
| Registry (12 domains) | `canonical_category_registry_test.dart` | PASS |

## Discovery eligibility matrix

| CATEGORY | DISCOVERY_SUPPORTED | DISCOVERY_REQUIRED_RULE | CUSTOMER_CARD | OPERATOR_VISIBILITY | PROJECT_DESK_ROUTE | RESULT |
|----------|---------------------|-------------------------|---------------|----------------------|--------------------|--------|
| Tadilat | YES | komple/banyo/mutfak + `site_visit_needed` / `discovery_only` | discovery card | operator queue | Project Desk when multi-trade | RULE PASS |
| Periyodik Bakım | YES | recurring plan path | project/recurring card | operator queue | Project Desk | RULE PASS |
| Others | conditional | `JobFlowDecisionService` + routing engine | standard/discovery per rules | per status | when project triggered | UNIT PASS |
