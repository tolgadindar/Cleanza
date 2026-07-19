# Pre-launch reset report (implementation)

**Timestamp:** 2026-07-18T21:00+03:00 (approx)  
**Worktree:** `C:\Cleanza\cleanza_phase2_clean`

## Root cause

Existing `cleanupSuperTestData`:

- `limit(800)` unpaged scans
- marker-only deletes (`isTestDoc`); unmarked Super Test–owned jobs can survive
- `teamProjects` only when `isTestData == true`
- omits payments, legal instances, `jobs/*/private`, Storage
- CRM did not clear client `SuperTestSession`
- UI rehydrates via session + `customerId` job streams

## Implementation delivered

| Artifact | Path |
|----------|------|
| Inventory | `docs/PRELAUNCH_RESET_INVENTORY.md` |
| CF | `functions/src/test_accounts/reset_prelaunch_transactional.ts` |
| Local runner | `tool/run_prelaunch_reset.js` |
| CRM UI | `lib/screens/crm/crm_test_tools_screen.dart` (dry-run → confirm → execute) |
| Client API | `SuperTestPersonaService.resetPrelaunchTransactionalData` |
| Unit tests | `reset_prelaunch_transactional.test.ts` (10 PASS) |

## Live execution status

**BLOCKED by external GCP/Firebase tooling:**

1. `firebase deploy --only functions:resetPrelaunchTransactionalData` → `Failed to list functions for cleanza-d4662`
2. Local Admin SDK dry-run → `Could not load the default credentials` (ADC missing; `firebase login` present but no application-default credentials)

**Not executed:** destructive delete, fresh Super Test run mint, live Banyo verification.

## Next operator steps (when GCP recovers)

1. `gcloud auth application-default login` **or** successful `firebase deploy --only functions:resetPrelaunchTransactionalData`
2. Dry-run: CRM “Kuru çalıştırma” **or** `node tool/run_prelaunch_reset.js dry-run`
3. Review `.tool-results/reset/latest-dry-run.json` — blocked/unclassified counts
4. Execute once: CRM confirm **or** `node tool/run_prelaunch_reset.js execute`
5. Hard refresh browser → Super Test customer → confirm no stale project
6. Create one Banyo Tadilatı request → exactly one new job

## Safety already enforced in code

- Admin-only (`assertPanelAdmin`)
- Default `dryRun=true`
- Execution requires `CONFIRM_PRELAUNCH_RESET`
- Server allowlist only
- Production / real iyzico / unclassified → blocked, not deleted
- Auth users and identity docs never deleted
- Pointer clear only on test UIDs
