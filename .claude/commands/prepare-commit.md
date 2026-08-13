---
description: Inspect the current working-tree changes and prepare (but never make) a commit — summary, risk flags, and a suggested message only
argument-hint: [optional scope note]
---

Scope note (optional): $ARGUMENTS

Read-only. Never stages, commits, or pushes. Do not modify application business logic.

1. `git status` (not `-uall`) + `git diff --stat`.
2. Summarize changed files by purpose, one line each, naming the canonical area from `.claude/architecture/ARCHITECTURE_INDEX.md` where relevant rather than a generic description.
3. Call out modifications that don't belong to the same piece of work as the rest — this worktree routinely carries a large intentional dirty state; separate "part of this change" from "pre-existing dirty state."
4. Flag generated/local-only artifacts (`.tool-results/`, `build/`, `.dart_tool/`, `android/.gradle/`) and note whether each is already gitignored.
5. Scan the changed-file list (paths only, never contents) for anything secret-shaped: `.env*`, `*.pem`, `*.jks`, `*.keystore`, `*secret*`, `*credential*`. Explicitly confirm neither `.tool-results/manual-flow-testing/TEST_ACCOUNTS.local.txt` nor `.tool-results/release-role-audit/TEST_ACCOUNT_CREDENTIALS.local.txt` appears in the list (`git check-ignore -v`, never open them).
6. Suggest one focused commit message for the coherent piece of work — if the tree holds multiple unrelated changes, say so and suggest splitting rather than papering over it with one message.

Do not run `git add`. Do not create a commit. Never push — this is a recommendation only; the user approves the actual commit separately.

Report using the root `CLAUDE.md` Reporting Format, plus:

```
SUGGESTED_COMMIT_MESSAGE:
CREDENTIAL_FILES_EXCLUDED: must always be YES
```
