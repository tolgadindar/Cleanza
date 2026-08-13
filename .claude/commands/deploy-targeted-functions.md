---
description: Build, test, and deploy only the named Cloud Functions (never hosting, never unrelated functions)
argument-hint: <functionName1> [functionName2 ...]
---

Function names: $ARGUMENTS

If no function name was given, ask the user for at least one. This is a build/verify/deploy workflow, not a fix workflow — use `/fix-and-verify` first if the functions need code changes.

1. Apply root `CLAUDE.md`'s Architecture Preservation, scoped to `.claude/architecture/FEATURE_OWNERSHIP.md`'s Backend section and `.claude/instructions/deployment-control.md` only. Confirm each requested name is a real export from `functions/src/index.ts` (grep it) — do not deploy a name you can't locate.
2. Confirm canonical worktree (`git rev-parse --show-toplevel` = `C:\Cleanza\cleanza_phase2_clean`).
3. Print the Firebase project ID from `.firebaserc` before doing anything else.
4. Verify every requested function exists in `functions/src/index.ts`. If any are missing, stop and report exactly which — don't deploy the rest without telling the user first.
5. Build: Functions TypeScript build. Do not proceed on a failing build.
6. Run only the tests relevant to the target functions (see `testing-acceptance.md`'s hand-maintained `npm test` list caveat).
7. Print the exact deploy command before running anything: `firebase deploy --only functions:<name1>,functions:<name2> --project cleanza-d4662` — scoped only to `$ARGUMENTS`, never `hosting`, never an unnamed function.
8. Stop and require explicit human approval of that exact command in this turn before running `firebase deploy`.
9. Once approved, run exactly that command.
10. Report using the root `CLAUDE.md` Reporting Format, plus:

```
FIREBASE_PROJECT_ID:
FUNCTIONS_DEPLOYED:
FUNCTIONS_FAILED:
HOSTING_INCLUDED: must always be NO
```

Do not commit or push at any point in this command.
