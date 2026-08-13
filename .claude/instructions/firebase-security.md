# Firebase & Data Security

## Secrets — never display, read aloud, commit, or ask the user to paste

API keys, Firebase private/service-account credentials, App Check debug tokens, passwords, card data, SMS provider credentials, private certificates. If a task seems to require reading one of these to proceed, stop and ask the user instead of opening the file.

## Production integrity

- Production security must not be weakened for testing convenience.
- Sandbox/test privileges require **server-verified** markers — never trust a client-supplied `isTestData` flag alone. The canonical shape (see `.cursor/rules/cleanza-canonical.mdc`) is `isTestAccount` + `isSuperTestAccount` + `isTestData` + a matching non-empty `testRunId`, checked server-side, plus an authorized `actorKey`. Never invent a client-side `testRunId`; authority is `users.activeSuperTestRunId`.
- Do not modify real production data during testing. Test-data cleanup is scoped only to records with an approved `isTestData=true` and the matching `testRunId`.
- Ownership and authorization checks belong server-side (Cloud Functions / Firestore rules), never assumed from client state.
- Production App Check remains enabled; never disable or bypass it to make a test pass.
- The local App Check debug token stays local, stable, unlogged, and uncommitted.

## Firestore/Storage rules

- Treat `firestore.rules` and `storage.rules` changes as security-sensitive: a rule loosened for one flow can leak data on every other flow that shares the same path pattern. State explicitly which paths a rule change affects and why the new condition can't be satisfied by an unauthorized actor.
- Prefer adding a narrowly-scoped rule over widening an existing one.
