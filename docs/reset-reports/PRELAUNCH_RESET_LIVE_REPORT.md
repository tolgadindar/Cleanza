# Pre-launch reset — live execution report

**Executed:** 2026-07-18T18:09:45Z  
**Worktree:** `C:\Cleanza\cleanza_phase2_clean`  
**Callable:** `resetPrelaunchTransactionalData` (deployed us-central1)

## Root cause (prior reset)

`cleanupSuperTestData` used capped marker scans, skipped unmarked graph pieces / payments / legal / private subs / Storage, and UI rehydrated via `SuperTestSession` + `customerId` streams.

## Dry-run

| Metric | Value |
|--------|------:|
| scannedTotal | 910 |
| safeTotal | 324 |
| blockedTotal | 586 |
| Auth users | 51 |
| user profiles | 47 |
| providers | 3 |
| staff | 2 |
| admins | 1 |
| legal templates | 26 |

Jobs: scanned 128 / safe 18 / blocked 110 (unclassified preserved)

## Execute

| Metric | Value |
|--------|------:|
| deletedTotal | 324 |
| storageObjectsRemoved | 0 |
| pointersCleared | 1 |
| freshSuperTestRun | CREATED |
| Auth/users/providers/staff/admins/templates | UNCHANGED |

## Super Test visibility after

| Check | Result |
|-------|--------|
| activeSuperTestRunId | SET (fresh, empty) |
| activeSuperTestParentJobId | null |
| hasActiveCustomerFlow | false |
| jobs where customerId == Super Test UID | **0** |

## Preserved unclassified

586 blocked docs (including 110 jobs) were **not** deleted — ownership/markers unproven. Correct per policy.

## Evidence files

- `.tool-results/reset/before-counts.json`
- `.tool-results/reset/latest-dry-run.json`
- `.tool-results/reset/latest-execute.json`
- `.tool-results/reset/supertest-visibility.json`
- `docs/PRELAUNCH_RESET_INVENTORY.md`
