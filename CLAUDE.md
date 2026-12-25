# Cleanza Project Identity

Codex ve Claude için ortak günlük: [ORTAK_CALISMA.md](ORTAK_CALISMA.md). Her işe başlamadan oku ve kapsamını kaydet. Önemli değişiklik, test, yayın, engel ve devirleri aynı dosyaya işle. Diğer ajanın aktif kapsamına izinsiz müdahale etme.

- Project: Cleanza — Flutter + Firebase shared Web/Android marketplace app.
- Canonical worktree: `C:\Cleanza\cleanza_phase2_clean`
- Canonical branch: `phase2-clean-rebuild-20260718`
- Never work from a duplicate repository or worktree (e.g. `C:\Cleanza\cleanza` is a separate, read-only reference tree — never merge its state into this one).
- Local Web URL: `http://localhost:5000`
- Browser for local acceptance: Cursor Browser, unless the user explicitly changes the workflow.
- Cursor-native instructions (`AGENTS.md`, `.cursor/rules/cleanza-canonical.mdc`) describe the same rules for a different tool — if they conflict, ask rather than guessing.
- Phase-governed spec system (read the relevant one before non-trivial work under its scope): `docs/architecture/CLEANZA_CURSOR_MASTER_SPEC.md`, `docs/architecture/CLEANZA_IMPLEMENTATION_PHASES.md`, the current `docs/architecture/phases/PHASE_XX.txt`, `docs/architecture/CLEANZA_CANONICAL_IDS.md`. Treat `docs/CLEANZA_18_PHASE_EXECUTION_MAP.md` as deprecated.

@.claude/instructions/firebase-security.md
@.claude/instructions/local-runtime.md
@.claude/instructions/testing-acceptance.md
@.claude/instructions/deployment-control.md
@.claude/instructions/operating-limits.md
@.claude/instructions/communication-language.md
@.claude/architecture/ARCHITECTURE_INDEX.md

# Operating Principles

- Inspect before editing. Identify and report root cause before making broad changes.
- Prefer the smallest safe fix in shared Flutter/backend code; preserve working flows.
- Do not claim success from source inspection alone — automated tests do not replace live UI acceptance.
- One flow at a time. Do not expand scope beyond the current phase without evidence that it's required.

# Git Safety

Never run without explicit user approval in the current turn: `git reset`, `git clean`, `git restore`, any `git checkout` that discards work, `git stash`, a branch switch, `git revert`, `git commit`, `git push` (or force-push), `git rebase`.

Always:
- Preserve unrelated uncommitted changes — this worktree routinely carries a large, intentional dirty state.
- Show `git status` and the changed-files list before proposing any git action.
- Never delete generated or unknown files unless their purpose is proven.
- Never commit local logs, tokens, credentials, or sandbox secrets.

# Architecture Preservation

Before any code change: read `.claude/architecture/ARCHITECTURE_INDEX.md` (always loaded), then only the on-demand detailed file(s) the task actually touches — `CLEANZA_BACKBONE.md`, `FEATURE_OWNERSHIP.md`, `CANONICAL_FLOWS.md`, `DO_NOT_DUPLICATE.md`, `.claude/testing/TEST_ACTORS.md`, `TEST_DATA_POLICY.md`. Never read all of them by default (see `operating-limits.md`).

State the canonical owner, intended files, and whether shared Web/Android behavior is affected before editing. Search for an existing implementation before adding a service/provider/model/policy/status map/lifecycle handler/Firebase initializer/launcher/callable — see `DO_NOT_DUPLICATE.md`.

Never: duplicate Firebase/App Check bootstrap, role resolution, lifecycle/cancellation logic, or catalog registries; move/delete files for cosmetic reasons; broad-restructure during a bug fix; replace active architecture with a new pattern without explicit approval; delete legacy-looking files until references and runtime ownership are proven.

If ownership changed or a duplicate was removed, update the relevant `.claude/architecture/*.md` file and say so in the report.

# Required Engineering Workflow

For code tasks:
1. Inspect active source and runtime evidence.
2. Identify the exact root cause.
3. State intended files and scope before editing.
4. Make the smallest safe fix.
5. Add focused tests.
6. Run only the analysis/build gates the change actually requires (see `run-quality-gates` for the change-aware rule).
7. Restart the relevant runtime.
8. Perform one live regression check.
9. Report actual evidence (see Reporting Format).
10. Stop before commit/push unless the user explicitly approved it this turn.

# Reporting Format

Keep engineering summaries under 250 words. No full stack traces unless requested. No full file dumps. No restating the task. Detailed evidence (logs, full output) belongs in `.tool-results/`, not the chat response.

```
ROOT_CAUSE:
FILES_CHANGED:
TESTS:
LIVE_RESULT:
BLOCKERS:
DEPLOY_REQUIRED:

TASK_PASS: YES / NO
READY_FOR_MANUAL_RETEST: YES / NO
```

Never mark YES when the relevant acceptance step was not actually performed.
