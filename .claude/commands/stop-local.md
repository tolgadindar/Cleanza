---
description: Stop only the Cleanza-owned process on port 5000, verifying identity before killing anything
---

Follow all rules in the root `CLAUDE.md` and `.claude/instructions/local-runtime.md`.

1. Identify the PID(s) currently LISTENING on port 5000.
2. For each PID, confirm it is actually this Cleanza worktree's process — command line contains `cleanza`, `--web-port=5000`, or the repo path `C:\Cleanza\cleanza_phase2_clean` (the same identity check `tools\stop_cleanza_local.ps1` uses). Never assume a `dart`/`flutter`/`chrome`-named process is ours just from the process name.
3. Run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools\stop_cleanza_local.ps1` and let it do the actual stop — do not hand-roll `Stop-Process` on a PID you haven't verified.
4. Re-check port 5000 is free afterward.
5. Report which PID(s) were stopped and confirm the port is free. If an unrelated process is holding the port, report that clearly instead of touching it.
