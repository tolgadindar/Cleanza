# P0 / P1 Remaining — Customer Wizard Live Gate

**Updated:** 2026-07-29

## P0 — cleared

| ID | Issue | Status |
|----|-------|--------|
| P0-DEPLOY-01 | Cloud Run revision 00053 legal config missing | **FIXED** + redeployed |
| P0-RATE-01 | Super Test hourly rate limit exhausted | **FIXED** (isolated doc delete) |
| P0-LOC-01 | Sandbox market gate denied Konak | **FIXED** (sandbox market fixture) |
| P0-FLOW-01 | `setCustomerActiveFlow` not on deployed revision | **FIXED** + verified 12/12 |
| P0-ACCEPT-01 | 12-category live acceptance | **PASS 12/12** |

## P1 — remaining

| ID | Issue | Notes |
|----|-------|-------|
| P1-UI-01 | Full Cursor Browser PO walkthrough all 12 categories | Backend PASS; visual demo pending PO session |
| P1-PRICE-01 | Price research returns `insufficient_data` for some categories | Callable responds; data depth not blocking job create |
| P1-SYNC-01 | Keep `functions/config/legal_company_config.json` in sync with repo root | Operational hygiene |

## Production impact

**NONE** — sandbox fixtures and rate-limit deletes scoped to Super Test UID / testRunId only.
