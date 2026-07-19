# Cleanza Phase OS Compatibility Matrix

**Authority:** supplementary to [CLEANZA_IMPLEMENTATION_PHASES.md](CLEANZA_IMPLEMENTATION_PHASES.md)  
**Master law:** [CLEANZA_CURSOR_MASTER_SPEC.md](CLEANZA_CURSOR_MASTER_SPEC.md)  
**Active worktree:** `C:\Cleanza\cleanza_phase2_clean`

This matrix maps Master Operating System capabilities to implementation phases.
It is **not** a competing phase plan.

| OS capability | Owning phase | Status |
|---------------|-------------:|--------|
| Canonical registries (roles, categories, actions, discovery) | 01 | COMPLETED |
| Legal acceptance matrix + LegalReturnContext (nav/form only) | 02 | IMPLEMENTATION COMPLETED — POST-RESET REGRESSION (auto PASS) |
| Current Action Resolver — one primary directive | 03 | VERIFIED (live S1–S7 PASS; targeted CF deploy PASS) |
| Discovery lifecycle | 04 | VERIFIED (live travel→report→decision PASS; targeted CF deploy PASS) |
| Direct service flow | 05 | VERIFIED (live request→OTP→closure PASS; targeted CF deploy PASS) |
| Project / work packages | 06 | VERIFIED (canonical deps + live offer→pay→Yola gate; acceptOffer + repair CF ACTIVE) |
| Team leader / member | 07 | VERIFIED (live 17-step gate PASS; assign/address isolation PASS; Phase 06 P1 OPEN) |
| Corporate customer | 08 | NOT STARTED |
| Pest / periodic maintenance | 09 | NOT STARTED |
| Evidence, quality, correction, Change Order, OTP | 10 | NOT STARTED |
| Full regression / pre-iyzico gate | 11 | NOT STARTED |
| iyzico sandbox + controlled live | 12 | NOT STARTED — forbidden before Phase 11 PASS |
| Admin command center | 13 | NOT STARTED |
| Calendar / capacity / backup | 14 | NOT STARTED |
| Trust index / Academy | 15 | NOT STARTED |
| Warranty / damage / dispute | 16 | NOT STARTED |
| Fixed-price / growth | 17 | NOT STARTED |
| Four AI systems + pilot | 18 | NOT STARTED |

## Phase 03 notes

- Canonical owner: `lib/core/orchestration/current_action_resolver.dart`
- Result model: `CurrentActionResult` (`current_action_result.dart`)
- Presentation: `CurrentActionDirectiveCard`
- Reuses: `CurrentStepResolver`, `ProjectOrchestration`, `CanonicalActionRegistry`
- `JobActionPolicy` = secondary adapter only (`primaryDirective` → resolver)
- Provider lifecycle + child-detail + corporate create CTA migrated
- Corporate approval/budget: deferred Phase 08 (waiting only)
- Does **not** implement Phase 04–10 lifecycle transitions
- Legal acceptance remains side-effect free (Phase 02 law)
- Live evidence path: `.tool-results/phase03-live/`

## Phase 04 notes

- Closes discovery ops back half: travel → report → customer decision
- Callables: `advanceDiscoveryWorkflow`, `submitDiscoveryReportWithWorkplan`, workplan select/approve/revision/`regenerateWorkPlanDrafts`
- Client: `DiscoveryFlowService` + operator `CurrentActionDirectiveCard` CTAs (no second orchestrator)
- Legal remains side-effect free; payment remains explicit (Phase 02/03 law)
- Live evidence path: `.tool-results/phase04-live/`
- PHASE 05 allowed: YES (do not auto-start)