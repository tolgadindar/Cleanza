# SANDBOX_CLEANUP_RESULT

## Callable
`resetSandboxCustomerJobTestState` (deployed `us-central1`)

## Authorized callers
- Approved sandbox test user resetting **own** uid
- Panel admin resetting an approved sandbox target uid

## Scope
- Deletes `abuse_rate_limits/createCustomerJobRequest:{uid}`
- Cancels open jobs where `isTestData == true` (optional `testRunId` filter)
- Never modifies production jobs (`isTestData != true`)
- Aborts self-reset if production jobs detected in customer job set

## customer.test reset (this run)
```json
{
  "rateLimitDocDeleted": true,
  "openJobsBefore": 0,
  "jobsArchived": 0,
  "productionRecordsAffected": 0
}
```
