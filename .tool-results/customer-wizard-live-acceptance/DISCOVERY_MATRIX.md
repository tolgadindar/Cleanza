# Discovery Matrix — Live Sandbox

| CATEGORY | DISCOVERY_SUPPORTED | DISCOVERY_REQUIRED | CARD_CREATED | OPERATOR_VISIBILITY | PROJECT_DESK_ROUTE | CANCELLATION_RESULT | PASS_FAIL |
|----------|---------------------|--------------------|--------------|---------------------|--------------------|---------------------|-----------|
| Temizlik | rule-based | no | NOT TESTED | NOT TESTED | conditional | NOT TESTED | **FAIL** (no live job) |
| Su Tesisatı | rule-based | no | NOT TESTED | NOT TESTED | conditional | NOT TESTED | **FAIL** |
| Elektrik | rule-based | no | NOT TESTED | NOT TESTED | conditional | NOT TESTED | **FAIL** |
| Boya / Badana | rule-based | no | NOT TESTED | NOT TESTED | conditional | NOT TESTED | **FAIL** |
| Montaj | rule-based | no | NOT TESTED | NOT TESTED | conditional | NOT TESTED | **FAIL** |
| Tadilat | yes | yes (Banyo Tadilatı) | NOT TESTED | NOT TESTED | Project Desk when rules match | NOT TESTED | **FAIL** |
| Beyaz Eşya | rule-based | no | NOT TESTED | NOT TESTED | conditional | NOT TESTED | **FAIL** |
| Kombi ve Klima | rule-based | no | NOT TESTED | NOT TESTED | conditional | NOT TESTED | **FAIL** |
| Peyzaj | rule-based | no | NOT TESTED | NOT TESTED | conditional | NOT TESTED | **FAIL** |
| Kapı / Pencere | rule-based | no | NOT TESTED | NOT TESTED | conditional | NOT TESTED | **FAIL** |
| İlaçlama / Haşere | credential-gated | conditional | NOT TESTED | NOT TESTED | conditional | NOT TESTED | **FAIL** |
| Periyodik Bakım | recurring plan | yes (plan path) | NOT TESTED | NOT TESTED | Project Desk | NOT TESTED | **FAIL** |

**Note:** Flutter wiring for `physicalDiscoveryRequested` (discovery_only + site_visit_needed) is in place locally. Live verification blocked by job-create rate limit and undeployed `setCustomerActiveFlow`.
