# Deployment Control

- No Firebase hosting deploy unless explicitly approved by the user in the current turn.
- No broad `firebase deploy` (whole project). Deploy only the directly changed functions/rules/indexes.
- Before any deployment, print:
  - Firebase project ID (`cleanza-d4662`, from `.firebaserc`).
  - The exact deploy targets (e.g. `functions:cancelCustomerJob`, `firestore:rules`).
  - The reason each target is needed.
- Run the focused build/tests for the changed area first; do not deploy on a failing or skipped build.
- Rebuild before deploying: compiled `functions/lib/**` output can be stale relative to `functions/src/**` if `npm run build` hasn't been re-run since the last edit — verify the `.js` file is newer than its `.ts` source, not just that it exists.
- BLOCKED is not PASS. A build/test run that didn't complete is not evidence anything is safe to deploy.
- Do not commit or push after deployment unless the user explicitly approves it separately from the deploy approval — deploy approval alone is not commit/push approval.
