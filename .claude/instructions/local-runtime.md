# Local Runtime Rules

- Canonical launcher: `tools\start_cleanza_local.ps1` (stop helper: `tools\stop_cleanza_local.ps1`). These are the current scripts in this worktree — do not resurrect the older `tool\cleanza.ps1` control tool for starting/stopping the local server unless the user asks for its other subcommands (format/analyze/feature testing).
- On Windows, invoke with: `powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools\start_cleanza_local.ps1` (same pattern for the stop script).
- The start script already stops only its own recorded Cleanza process before relaunching, deletes `build\web` and `.dart_tool\flutter_build` (safe generated artifacts), and runs `flutter run -d web-server --web-hostname 127.0.0.1 --web-port 5000`, logging to `.tool-results\runtime\cleanza-local-launcher.log`.
- Keep the Flutter server process alive once started — don't kill it as a side effect of an unrelated command.
- Stop only the Cleanza process bound to port 5000 (identified by command line containing `cleanza`, `--web-port=5000`, or the repo path). Never kill every Chrome or Dart process on the machine — another process may legitimately hold a Dart/Chrome name.
- Never report "CLEANZA READY" (or equivalent) unless all of the following are actually true, just verified:
  - Port 5000 has a real LISTENING socket (`netstat -ano` or equivalent) — a state-file saying "running" is not evidence; state files go stale (this has been observed in this repo).
  - The Flutter process recorded as owning that port is alive.
  - The bootstrap/entrypoint request (e.g. `web_entrypoint.dart.lib.js`) returns HTTP 200 with a JavaScript content type, not an HTML fallback page.
  - Cursor Browser actually renders Flutter content at `http://localhost:5000` (not a blank/white screen).
- Distinguish, and say which one you're looking at: server stopped vs. compile still running vs. stale cache vs. wrong MIME type vs. a runtime exception after the shell loaded. These have different fixes — don't guess.
