# SANDBOX_LIMIT_POLICY

## Production (unchanged)
| Limit | Value |
| --- | --- |
| `createCustomerJobRequest` | 10 / hour |
| Max open customer jobs | 10 |

## Approved sandbox (server markers required)
| Limit | Value |
| --- | --- |
| `createCustomerJobRequest` | 100 / hour |
| Max open customer jobs | 100 |

## Server-side markers (`users/{uid}` — never client-only)
- `isTestAccount == true`
- `isTestData == true`
- `createdFor` in `{ cleanza_simple_test, cleanza_super_test }` **OR**
- `isSuperTestAccount == true` with non-empty `activeSuperTestRunId`

## Spoof prevention
- Rate limit resolved **after** loading `users/{uid}` document
- Client `isTestData` / email alone cannot elevate limits
- `approved_sandbox_test_policy.test.ts` — **PASS**

## Implementation
- `functions/src/test_accounts/approved_sandbox_test_policy.ts`
- Wired in `create_customer_job_request.ts` + `customer_open_jobs_policy.ts`
