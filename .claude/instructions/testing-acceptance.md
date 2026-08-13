# Testing & Acceptance

## Web

- Use the canonical localhost runtime (see `local-runtime.md`) — don't stand up an ad hoc server on a different port.
- Confirm the server is actually listening before testing against it; don't assume from a prior report.
- Do not treat `index.html` returning HTTP 200 as full readiness — Flutter web-server (DDC) serves the shell before the app is compiled and runnable. Verify the actual JS/DDC entrypoint resource returns a JavaScript content type, not HTML.
- Clear the browser console before a live regression run, so errors you see are attributable to this run.
- Record job IDs and operation counts (uploads, callable invocations) where relevant — this is how you catch double-submits and duplicate uploads.
- Verify refresh persistence: reload the page mid-flow and confirm state/status is what Firestore actually has, not stale client state.
- Verify address privacy: full address must not appear in the DOM/network payload before the lifecycle stage that unlocks it.
- Separate application errors (real bugs) from tooling-only noise (browser extension warnings, source-map 404s, etc.) in your report — don't let tooling noise inflate or hide the real error count.

## Android

- Run an Android build whenever shared Flutter code changes (`lib/core/**`, `lib/models/**`, `lib/services/**`, anything not gated behind `web` conditionals).
- An Android build PASS is not an interactive Android PASS — it only proves compilation.
- Claiming interactive Android PASS requires an actual run on a real device or emulator; if you haven't done that, say so and mark it not performed rather than inferring it from the build.

## General

- Automated tests (`flutter test`, functions `npm test`) do not replace live UI acceptance for user-facing flow changes — run both, and report both separately.
- Note: `functions/package.json`'s `test` script lists an explicit, hand-maintained set of compiled test files; a new `*.test.ts` you add won't run under `npm test` until its compiled `.js` counterpart is added to that list. Check this before reporting functions tests as "all passing."
