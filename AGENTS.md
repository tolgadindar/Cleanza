# Cleanza Agent Manual (phase2_clean)

Windows worktree: **`C:\Cleanza\cleanza_phase2_clean` only**  
Reference (read-only): `C:\Cleanza\cleanza` — never merge its dirty tree  
Web runtime: port **5000** from the active worktree  
Control tool: `.\tool\cleanza.ps1` (when present)

## Mandatory reads (every writing agent / subagent)

Before coding, debugging, or repairing:

1. [docs/architecture/CLEANZA_CURSOR_MASTER_SPEC.md](docs/architecture/CLEANZA_CURSOR_MASTER_SPEC.md) — operating law  
2. [docs/architecture/CLEANZA_IMPLEMENTATION_PHASES.md](docs/architecture/CLEANZA_IMPLEMENTATION_PHASES.md) — only valid 18-phase index  
3. Exact [docs/architecture/phases/PHASE_XX.txt](docs/architecture/phases/) for the **current** phase  
4. [docs/architecture/CLEANZA_CANONICAL_IDS.md](docs/architecture/CLEANZA_CANONICAL_IDS.md)  
5. [docs/architecture/CLEANZA_CURRENT_VS_TARGET.md](docs/architecture/CLEANZA_CURRENT_VS_TARGET.md) when relevant  
6. [.cursor/rules/cleanza-canonical.mdc](.cursor/rules/cleanza-canonical.mdc)

**Do not** treat `docs/CLEANZA_18_PHASE_EXECUTION_MAP.md` as authoritative (DEPRECATED).

## One architecture

- One project → ordered phases → work packages.  
- Backend-authoritative state; one current primary action per actor.  
- Legal acceptance ≠ business execution (`LegalReturnContext` = navigation/form only).  
- Modify only the **current phase** scope.

## Hard constraints

- Preserve dirty work; no reset/revert/restore/clean/stash/discard unless explicitly ordered.  
- No auto-commit; no full Firebase deploy; no iyzico before Phase 12.  
- Super Test isolation; mock payment only in Super Test; never fabricate lawyer approval.  
- Never invent screen-local workflows or raw Firebase errors in UI.  
- Never leave backup `*.dart` under `lib/`.  
- One writing agent at a time on this worktree; parallel agents may be read-only.

## Agent executes all terminal work

Never ask the user to run format, analyze, test, Functions build, Firebase deploy, netstat, taskkill, `flutter run`, or browser start.

## Verification

1. Format changed Dart only.  
2. `flutter analyze`.  
3. Focused tests for the current phase.  
4. Full `flutter test` at Phase 11 / release milestones.  
5. Functions/rules: build, focused tests, **targeted** deploy only.  
6. Open app from this worktree on :5000 (Cursor Browser; never OS default browser).  
7. Report evidence only; never invent PASS.

## Stop and ask only when

- Destructive Git is required  
- Production data could change  
- Real money could be charged  
- Production legal approval would be fabricated  
- Two authoritative requirements directly conflict  
- Scope would leave the current phase  

## Codex–Claude ortak çalışma günlüğü

Her göreve başlamadan [ORTAK_CALISMA.md](ORTAK_CALISMA.md) dosyasını oku ve kapsamını kaydet. Önemli değişiklik, test, yayın, engel ve devirleri aynı dosyaya işle. Emek ve yetki çakışması varsa diğer ajanın dosyalarına dokunma; kullanıcıyla netleştir.

## Final response format

Lead with **APPLICATION** (status, Open Cleanza link, port 5000, HTTP, Cursor Browser, external browser NO), then TASK RESULT / phase evidence.
