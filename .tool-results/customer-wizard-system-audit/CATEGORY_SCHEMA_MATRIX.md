# Customer Wizard — Category Schema Matrix

Generated: 2026-07-29 (system-wide repair pass)  
Worktree: `C:\Cleanza\cleanza_phase2_clean`  
Canonical registry: 12 domains (`CanonicalCategoryRegistry`)

| CATEGORY | CANONICAL_ID | SERVICE_TYPES | QUESTION_COUNT | MULTI_SELECT_FIELDS | SCHEDULE | DISCOVERY | PRICE_RESEARCH | JOB_CREATE | DISCOVERY_CREATE | PROVIDER_SUMMARY | ISSUES |
|----------|--------------|---------------|----------------|---------------------|----------|-----------|----------------|------------|------------------|------------------|--------|
| Temizlik | temizlik | 10 | 10 | rooms_to_clean | YES | rule-based | YES | UNIT PASS | rule-based | schema labels | — |
| Su Tesisatı | su_tesisati | 10 | 8 | issue_location, issue_type | YES | rule-based | YES | UNIT PASS | rule-based | schema labels | intake id `plumbing` aliased |
| Elektrik | elektrik | 9 | 8 | issue_location, symptoms | YES | rule-based | YES | UNIT PASS | rule-based | schema labels | intake id `electric` aliased |
| Boya / Badana | boya_badana | 10 | 9 | surfaces_to_paint | YES | rule-based | YES | UNIT PASS | rule-based | schema labels | intake id `painting` aliased |
| Montaj | montaj | 9 | 9 | mount_locations | YES | rule-based | YES | UNIT PASS | rule-based | schema labels | — |
| Tadilat | tadilat | 10 | 10 | work_scopes | YES | YES (komple/banyo/mutfak) | YES | UNIT PASS | YES when rules match | schema labels | intake id `renovation` aliased |
| Beyaz Eşya | beyaz_esya | 9 | 8 | device_types, issue_type | YES | rule-based | YES | UNIT PASS | rule-based | schema labels | intake id `white_goods` aliased |
| Kombi ve Klima | klima | 9 | 8 | issue_type | YES | rule-based | YES | UNIT PASS | rule-based | schema labels | intake id `hvac` aliased |
| Peyzaj | peyzaj | 9 | 7 | services_needed | YES | rule-based | YES | UNIT PASS | rule-based | schema labels | intake id `landscape` aliased |
| Kapı / Pencere | kapi_pencere | 9 | 7 | issue_type | YES | rule-based | YES | UNIT PASS | rule-based | schema labels | — |
| İlaçlama / Haşere | pest_control | 12 | 11 | affected_areas | YES | credential-gated | YES | UNIT PASS | rule-based | pest-specific types | — |
| Periyodik Bakım | periodic_maintenance | 9 | 12 | systems_to_maintain, malfunction_symptoms, access_constraints | YES | recurring plan | YES | UNIT PASS | recurring/project path | schema labels | — |

## Notes

- **Canonical write target:** all job payloads now resolve `categoryId` via `CategoryIdRegistry.canonicalKey()` (Flutter) before Firestore write.
- **Multi-select:** expanded from 2 categories (plumbing, pest) to all 12 enabled categories.
- **Review screen:** generated from `JobIntakeState.buildSummaryItems()` — Turkish labels, no raw enum ids for choice fields.
- **Live E2E job create:** requires targeted Functions deploy of `createCustomerJobRequest` + sandbox credentials (not performed in this pass).
