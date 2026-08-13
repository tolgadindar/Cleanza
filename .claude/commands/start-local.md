---
description: Start the canonical Cleanza local web runtime on port 5000 and verify it actually renders
---

Follow all rules in the root `CLAUDE.md` and `.claude/instructions/local-runtime.md`.

1. Confirm the current working directory is the canonical worktree `C:\Cleanza\cleanza_phase2_clean` (check `git rev-parse --show-toplevel`). If it isn't, stop and tell the user — do not run the launcher from anywhere else.
2. Check whether port 5000 already has a real LISTENING socket and, if so, whether it belongs to this Cleanza worktree (do not trust `.tool-results/runtime/*.json` state files without a live check).
3. If a stale/foreign Cleanza process is holding the port, run `tools\stop_cleanza_local.ps1` first (it only stops processes it can positively identify as Cleanza's own).
4. Start the app: `powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools\start_cleanza_local.ps1`. This is a long-running foreground process by design — run it in the background/monitor so you can keep working, and follow its log at `.tool-results\runtime\cleanza-local-launcher.log` (and `.err`) rather than blocking on it.
5. Poll until ready: port 5000 LISTENING, the launcher's own HTTP+DDC-entrypoint check passes, and Cursor Browser actually renders Flutter content at `http://localhost:5000` — not just HTTP 200 on `index.html`.
6. Report: PID(s), the URL, and which readiness checks you actually performed (don't claim CLEANZA READY on partial evidence).

Do not commit, push, or deploy as part of this command.
