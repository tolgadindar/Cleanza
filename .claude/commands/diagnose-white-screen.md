---
description: Diagnose why the Cleanza web app is showing a blank/white screen, without assuming the fix
---

Follow root `CLAUDE.md` and `.claude/instructions/local-runtime.md`. This is a diagnostic command — most runs end at "which state is true," not a code change.

Work through these in order and report which one is actually true — do not skip ahead to a fix before you've localized the cause:

1. **Is the server even running?** Check for a LISTENING socket on port 5000 and that the recorded Flutter process PID is alive. If not, this is a stopped server, not an app defect — say so and stop (offer `/start-local`).
2. **Is compile still running?** Tail `.tool-results\runtime\cleanza-local-launcher.log` (and `.err`) — grep for known failure markers (`Failed to compile`, `Target dart2js failed`, `Error: No pubspec`) rather than reading the whole log.
3. **Is the entrypoint actually compiled?** Request the bootstrap/entrypoint resource (e.g. `web_entrypoint.dart.lib.js`) and check both HTTP status and `Content-Type` — an HTML fallback with a `javascript`-sounding filename means the DDC entrypoint isn't ready yet, not that it's broken.
4. **Is it a stale cache / service worker issue?** If the entrypoint looks fine server-side but the browser still shows white, consider a stale service worker or cached asset — note this as a distinct possibility rather than assuming a code bug.
5. **Is there a first runtime exception?** If the shell loads and the entrypoint is real JS, check the browser console for the first uncaught exception during Flutter bootstrap.

Do not claim the white screen is fixed until you have actually observed Flutter content render in Cursor Browser after your change.

If diagnosis leads into a code change: apply root `CLAUDE.md`'s Architecture Preservation section, scoped to the runtime section of `.claude/architecture/CLEANZA_BACKBONE.md` only (not the full architecture set) — identify the canonical owner, search for existing implementations, state scope before editing.

Report which of the five states above was the actual cause and the evidence for it, using the root `CLAUDE.md` Reporting Format.
