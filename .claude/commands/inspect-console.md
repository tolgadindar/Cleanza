---
description: Classify a browser console / log dump into real blockers vs. noise
argument-hint: [path to log file, or paste the log after the command]
---

Input: `$ARGUMENTS` — a path to a log/console dump, or inline pasted log text. If neither is given, ask the user where the log is instead of guessing.

Inspect the supplied log and classify every entry into one of: App Check, Auth, Firestore, Functions/callables, Storage, MIME/content-type, uncaught JS exception, or other/noise (browser extension warnings, source-map 404s, etc.).

Specifically look for and call out:
- Duplicate submit or duplicate media upload (same job/operation logged more than once for what should be one user action).
- Wizard step bounce or routing loops (repeated navigation events without user input in between).
- Any error that blocks the flow the user cares about, vs. one that's cosmetic/tooling-only.

Include timestamps and job IDs from the log wherever they're present — this is what makes "one tap = one transition" verifiable later.

Report: a short list of real blockers (with evidence lines quoted), then a short list of noise you're setting aside and why it's noise. Do not treat the presence of any console error as proof the feature is broken — and do not treat a clean console as proof it works, since this doesn't replace an actual live regression per `.claude/instructions/testing-acceptance.md`.
