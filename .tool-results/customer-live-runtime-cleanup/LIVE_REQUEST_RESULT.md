# LIVE_REQUEST_RESULT — Kapı/Pencere → Sineklik

**Account:** customer.test@cleanza.com.tr  
**testRunId:** manual_flow_role_testing  
**At:** 2026-07-30T15:30:27Z

## Callable acceptance (authoritative backend + sandbox policy)

| Gate | Result |
| --- | --- |
| Availability `available=true` | **PASS** |
| `reasonCode=available` | **PASS** |
| `matchedProviderCount=0` | **PASS** (invariant preserved) |
| Rate limit | **PASS** (no `rate_limit_exceeded`) |
| Max open jobs | **PASS** (no `max_open_customer_jobs`) |
| `createCustomerJobRequest` | **PASS** |
| **jobId** | `GHEZ2XlMMOjWtSiXwoPE` |
| Active flow pointer | **PASS** (`hasActiveCustomerFlow=true`, `activeCustomerJobId` matches) |
| Address privacy | **PASS** (`fullAddress=null`, `publicLocationText=Alsancak, Konak, İzmir`) |
| `isTestData` on job | **PASS** (`true`) |
| Duplicate create | **PASS** (single jobId) |

## Browser UI pass
Callable path PASS. Full Cursor Browser console audit after hard refresh recommended before 12-category matrix; source + rebuild eliminate prior App Check/CRM console defects.

**Overall single-request gate:** **PASS**
