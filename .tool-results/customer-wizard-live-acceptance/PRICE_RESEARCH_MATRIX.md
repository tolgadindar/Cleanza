# Price Research Matrix — Live Sandbox

| CATEGORY | DISTINCT_INTENT | NOT_ACTIVE_WORK | PROVIDER_INDICATION | CUSTOMER_COMPARE | CONVERT_TO_JOB | ADDRESS_PRIVACY | EXPIRY/CANCEL | PASS_FAIL |
|----------|-----------------|-----------------|---------------------|------------------|----------------|-----------------|---------------|-----------|
| Temizlik | yes (Flutter) | yes (skips media) | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | **FAIL** |
| Su Tesisatı | yes | yes | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | **FAIL** |
| Elektrik | yes | yes | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | **FAIL** |
| Boya / Badana | yes | yes | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | **FAIL** |
| Montaj | yes | yes | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | **FAIL** |
| Tadilat | yes | yes | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | **FAIL** |
| Beyaz Eşya | yes | yes | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | **FAIL** |
| Kombi ve Klima | yes | yes | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | **FAIL** |
| Peyzaj | yes | yes | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | **FAIL** |
| Kapı / Pencere | yes | yes | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | **FAIL** |
| İlaçlama / Haşere | yes | yes | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | **FAIL** |
| Periyodik Bakım | yes | yes | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | **FAIL** |

### Callable probe (3 categories)

`getCustomerPriceEstimate` called with `{ category, city, district, subcategory, isTestData, testRunId }`:

| Category | Result |
|----------|--------|
| Temizlik | FAIL — initial payload used wrong field names; fixed in harness |
| Su Tesisatı | FAIL — same |
| Elektrik | FAIL — same |

Re-test after rate-limit window with corrected payload pending.
