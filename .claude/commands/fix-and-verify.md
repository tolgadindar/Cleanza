---
description: Full inspect -> root-cause -> minimal fix -> verify cycle for a Cleanza bug, stopping before commit/push/deploy
argument-hint: [description of the bug or task]
---

Task: $ARGUMENTS

Follow root `CLAUDE.md` in full (Architecture Preservation, Required Engineering Workflow, Git Safety, Reporting Format, `operating-limits.md`) plus any `.claude/rules/*.md` matching the files you touch. Read only the architecture/testing detail files relevant to this task — not the full set.

1. Inspect: read the actual current source and, where applicable, live runtime evidence — not prior assumptions.
2. Root cause: identify the exact cause. If you can't pin it down, say what you ruled out and what's still ambiguous.
3. State scope: canonical owner, intended files, and why — before editing.
4. Minimal fix: change only what's needed. Do not refactor or "clean up" unrelated code. Do not create a duplicate implementation when `DO_NOT_DUPLICATE.md` names a canonical owner — extend it instead.
5. Focused tests: add/update the smallest test(s) that would have caught this bug.
6. Run `/run-quality-gates` scoped to your changed files for analysis/build verification (it's already change-aware — don't re-run gates unrelated to what you touched).
7. Restart the relevant runtime (`/start-local` / `/stop-local`) and confirm it's actually serving.
8. One live regression: exercise the actual affected flow once, end-to-end, with real evidence (job ID, console state, screenshot) — not an inference from source. If a sandbox actor is needed, use one from `.claude/testing/TEST_ACTORS.md` by email/role only — never its password.
9. If this changed architecture ownership, update the relevant `.claude/architecture/*.md` file.
10. Report using the root `CLAUDE.md` Reporting Format.

Do not commit, push, or deploy — stop after reporting and wait for explicit approval.
