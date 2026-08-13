---
description: Run change-aware quality gates (only the checks the actual diff requires) without deploying, committing, or pushing
argument-hint: [optional focus area]
---

Focus (optional): $ARGUMENTS

This is a verification pass, not a fix workflow. If a gate fails and needs a code fix, stop and hand off to `/fix-and-verify` rather than silently patching it here. Do not fix unrelated warnings — report them, don't touch code outside what already changed.

1. **Get the real changed-file list**: `git status --short` + `git diff --stat`. Don't assume from memory of earlier turns.

2. **Classify the change** and run only the matching gates below — never run every gate for every change:

   - **Flutter-only** (`lib/**`, `test/**` only): `flutter analyze` scoped to changed files, focused Flutter tests for those files, `flutter build web`. Add the Android build only if a changed file is outside web-only paths (touches `lib/core/`, `lib/models/`, `lib/services/`, or other shared non-web-conditional code) — otherwise skip it and say why.
   - **Functions-only** (`functions/src/**` only): Functions TypeScript build (`npm run build`), focused backend tests for the changed files (check the `npm test` hand-maintained-list caveat in `testing-acceptance.md`). No Flutter/web/Android build needed.
   - **Documentation-only** (`.md`, `.json` config, no `lib/`/`functions/src/` changes): validate changed JSON files parse, validate changed Markdown isn't malformed, `git diff --check`. No test suite or build needed.
   - **Mixed change**: apply each of the above sections to its matching files — don't run the full matrix if e.g. only one Functions file and one doc changed.

3. **`git diff --check`**: always run, regardless of category — catches whitespace errors.

4. **Safe secret filename/path scan**: check the changed-file list only (never contents) for `.env*`, `*.pem`, `*.jks`, `*.keystore`, `*secret*`, `*credential*`, or the two known local credential files. Never open a matched file.

5. **Show `git status --short`** again at the end to reflect the actual final state.

Report using the root `CLAUDE.md` Reporting Format, plus:

```
CHANGE_CATEGORY: Flutter-only / Functions-only / documentation-only / mixed
GATES_RUN:
GATES_SKIPPED_AND_WHY:
SECRET_PATH_SCAN_RESULT:
```
