---
name: cleanza
description: Cleanza Flutter/Firebase projesinde kontrollü şekilde görev araştırır, uygular, test eder ve denetler
argument-hint: "[yapılacak görev]"
disable-model-invocation: true
---

Task: $ARGUMENTS

Follow this protocol exactly, in order, for the task above. Do not skip a step. Do not expand scope beyond what the task actually asks for. This skill only runs when the human operator explicitly invokes `/cleanza` — never invoke yourself.

1. **Inspect git state first.** Run `git status` and `git diff` (and `git diff --cached` if anything is staged) before touching anything.
2. **Preserve unrelated work.** This worktree routinely carries a large, intentional dirty state (see root `CLAUDE.md`). Never stage, discard, stash, or otherwise touch any file the task doesn't require.
3. **Never run a destructive Git command**, regardless of how the task is phrased: no `git reset --hard`, `git clean`, `git checkout --`/`git restore` that discards work, `git stash` that hides someone else's changes, `git push --force`, `git rebase`, `git revert`, deleting branches. If the task seems to need one, stop and ask the human operator instead of running it.
4. **Read end-to-end before writing anything.** For the area the task touches, read the relevant screen(s)/widget(s), service(s)/provider(s)/model(s), routing/navigation, the Firebase/Firestore access the flow depends on (client calls and, where applicable, the Cloud Functions callable/trigger behind them), and existing tests covering it. Read the root `CLAUDE.md` and any `.claude/architecture/*.md` / `.claude/rules/*.md` file relevant to the area — do not duplicate a canonical owner named there.
5. **State a short implementation plan before editing**: root cause (if a bug), canonical owner of the affected code, exact files you intend to touch, and why.
6. **Implement only the requested scope.** No unrelated refactors, no opportunistic cleanup, no design/architecture changes that weren't asked for.
7. **No unrelated refactor or redesign** — this is a repeat of rule 6 by design: if you notice something else worth fixing, name it in the final report instead of touching it.
8. **Preserve the dual customer/provider (müşteri/usta) role system** exactly as it exists — do not merge, bypass, or restructure it.
9. **Never weaken `isProviderApproved` or any other existing authorization/eligibility check.** Extend, never bypass.
10. **Never silently change a Firestore field name, shape, or collection structure.** If the task appears to require this, stop and flag it explicitly in your plan instead of doing it quietly.
11. **Never touch:** API keys or secrets, production Firebase data, billing, IAM, payment infrastructure, or any deployment command.
12. **Run `dart format`** on every Dart file you changed — nothing else.
13. **Run `flutter analyze`** and resolve any issue your change introduced. Pre-existing unrelated warnings are not yours to fix.
14. **Run the relevant tests.** If no existing test covers the behavior you changed or fixed, write the smallest focused test that would have caught the bug / verifies the feature, then run it.
15. **Do not consider the task done if a test fails.** Find and fix the actual root cause — never weaken or delete a test just to make it pass, never mark the task complete with a failing or skipped test.
16. **Once implementation and tests pass locally, dispatch one independent subagent** (fresh context, no memory of this conversation) to review the current `git diff` — give it the task description and ask it to look for real bugs, regressions, and scope creep, not style opinions.
17. **If the review finds a real defect or regression, fix it and re-run the tests from step 14.** If it finds nothing actionable, proceed.
18. **Read the full `git diff` yourself once more** before committing. Confirm it contains only what the task asked for — nothing destructive, unrelated, or silently scope-expanding.
19. **Commit only if every check above passed.** Stage only the files this task touched, by explicit name — never `git add -A` / `git add .`. Write a clear, descriptive commit message.
20. **Never push, merge, deploy, or touch production** as part of this skill. Those are always separate, explicitly approved actions.
21. **Final report — always include exactly these sections:**
    - Root cause (or "N/A — feature request" if not a bug)
    - Files changed
    - Changes made
    - Tests run
    - Test results
    - Remaining risks
    - What still needs manual testing
    - Commit hash

Never report a step as done if it was skipped, blocked, or only partially completed.
