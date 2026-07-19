# Cleanza — Current vs Target Architecture Gap Map

Phase 01 inventory. Live workflows are **not** migrated here.
Target: [CLEANZA_CURSOR_MASTER_SPEC.md](CLEANZA_CURSOR_MASTER_SPEC.md).

Backup note: non-compiling `*.dart.bak` under `lib/` and `_backups/` must stay outside analyzer inputs. Deleted tracked `*.backup.dart` entries must not be restored.

---

## Legend

| Priority | Meaning |
|----------|---------|
| P0 | Blocks correct routing/auth/identity |
| P1 | Blocks Phase 02–04 consolidation |
| P2 | Incomplete coverage / dual systems |
| P3 | Doc drift / polish |

| Phase | Concern |
|-------|---------|
| 01 | Registries + docs (this phase) |
| 02 | Legal resume / protected actions |
| 03 | Current-action resolver |
| 04 | Discovery lifecycle |
| 05+ | Payments, teams, corporate, regulated, pilot |

---

## Gap table

| Area | Canonical owner (extend) | Legacy / duplicate | Missing vs target | Risk | Migrate in | Existing tests | Missing tests |
|------|--------------------------|--------------------|-------------------|------|------------|----------------|---------------|
| Roles | `lib/core/roles/cleanza_roles.dart`, `role_resolution_service.dart` | `provider_discovery` vs `discovery_operator`; Super Test storage aliases `team_owner`/`team_manager`; `OrganizationRoles` separate org layer | First-class `team_leader`/`team_member`/`provider_badged`/`provider_emergency`/regulated constants + role metadata | P0 | 01 (metadata); behavior later | `team_persona_consolidation_test.dart`, Super Test persona tests | Role registry uniqueness + actor-key preservation |
| Super Test personas | `super_test_persona.dart`, `super_test_persona_registry.dart` | Legacy storage values kept for migrate | Must resolve through canonical role defs (not duplicate capability tables) | P1 | 01 | persona routing/rules contract tests | Registry cross-check vs `CleanzaRoles` |
| Corporate org roles | `organization_roles.dart`, `organization_permissions.dart` | Not a public login role | Keep as org permission layer | P2 | 01 (document) | corporate foundation tests | — |
| Categories (28 master) | `master_category_catalog.dart` | Home IDs (`tesisat`,`boya`,`door_window`); ServiceCatalog operational subset | Full §6.1–6.12 subcategory set with schema refs | P1 | 01 | `pest_maintenance_catalog_test.dart`, marketplace tests | 12-domain / ~105 subcategory uniqueness |
| Service / matching | `service_catalog.dart`, `service_catalog_id_resolver.dart` | English/legacy aliases | Stay operational adapter; sync `linkedServiceIds` | P1 | 01 (aliases) | offer eligibility tests | Alias parity with home IDs |
| Category aliases | `category_id_registry.dart` (+ Functions TS) | `plumbing`→`tesisat` vs master `su_tesisati`; Dart↔TS drift | Unify targets toward master/service IDs | P0 | 01 | `category_id_registry_test.dart` | Home + master alias matrix |
| Project trades | `project_trade_registry.dart` | `needs_*` English tradeIds | Sole trade owner | P2 | later | architecture tests | — |
| Discovery level K0–K3 | *(new)* `discovery_level_resolver.dart` | `DiscoveryType`, boolean `requiresDiscovery`, pricing `DiscoveryTier` | Typed K0–K3 + deterministic resolver | P0 | 01 (contract only) | `job_flow_architecture_test.dart` | K0–K3 defaults + escalation |
| Job flow decision | `job_flow_decision_service.dart` | Overlaps DiscoveryRequirementService | Emit/map DiscoveryLevel without rewriting writers | P1 | 04 | job flow tests | Level mapping |
| Actions | `current_action_resolver.dart` + `CurrentActionResult`; bridges orch/step/registry; `JobActionPolicy.primaryDirective` delegates | Corporate approval Phase 08 deferred (waiting only) | Live Super Test S1–S7 PASS (2026-07-19) | — | 03 VERIFIED | resolver + policy + provider/corporate + directive tests | Live E2E 1–7 |
| Legal protected actions | `legal_acceptance_matrix.dart` (`LegalProtectedAction`) | Transaction-type aliases | Already strong; link from action registry | P1 | 02 | legal matrix / scope / coordinator tests | — |
| Intake schemas | `intake_form_schemas.dart` | Partial service coverage | Per-subcategory schema **references** | P2 | 01 refs; forms later | intake stable field tests | Schema key validation |
| Discovery schemas | `discovery_form_schemas.dart`, `discovery_form_presets.dart` | String-contains resolve; parallel presets | Point from subcategory registry | P2 | 01 refs; 04 resolve | discovery tests | Key existence |
| Address / nav | `address_visibility_policy.dart`, `authorized_address_navigation_card.dart` | — | Keep server authority | P1 | later | discovery operator execution tests | — |
| Payments | `mock_payment_*`, Functions `markMockPaymentReceived` | Real iyzico gated | No Phase 01 change | P0 (do not touch) | later | mock payment tests | — |
| Functions writes | marketplace / legal / payments / teams / corporate | Dual discovery request paths; Dart↔TS registry copies | Phase 01 deploy **NOT REQUIRED** unless shared contract changes | P0 | later | Functions unit tests | Registry TS sync when aliases change |
| Firestore rules | `firestore.rules` | Legacy client writes; broad reads | Do not weaken for Super Test | P0 | later | rules contract tests | Emulator suite completeness |
| Navigation shell | `AdaptiveWorkspaceShell`, `WorkspaceDestinationCatalog` | Screens with duplicate chrome | Preserve shell for nested pages | P2 | later | shell / navigation tests | — |
| Typed Project/Phase/Offer models | JobCard absorbs many shapes | — | Typed models deferred | P2 | later | — | Model unit tests |
| Docs | Master spec present | Matrix “26” vs code “28” | CURRENT_VS_TARGET, CANONICAL_IDS, IMPLEMENTATION_PHASES | P2 | 01 | — | — |
| Live 12-flow evidence | Manual Super Test | Smoke-only integration | Not Phase 01 exit | P2 | later | widget smoke | Manual acceptance routes |

---

## Ownership diagram (Phase 01)

```text
CleanzaRoles (+ role definitions)
  └── SuperTestPersonaRegistry / OrganizationRoles (views)

CanonicalCategoryRegistry (12 domains + subcats)
  ├── aliases → CategoryIdRegistry / ServiceCatalogIdResolver
  ├── operational → ServiceCatalog
  └── taxonomy → MasterCategoryCatalog / ProjectTradeRegistry

DiscoveryLevelResolver (K0–K3 contract)
  └── maps ↔ RequestType / DiscoveryType / JobFlowDecision (later)

CanonicalActionRegistry (vocabulary)
  └── CurrentActionResolver → CurrentActionResult → UI directive card
      ├── ProjectOrchestration (customer project facts)
      ├── CurrentStepResolver (field assignment facts)
      └── LegalProtectedAction (prereq only; no auto-execute)
```

---

## Phase 01 exit (this document’s companion work)

1. Gap map committed as this file.
2. Role / category / action / discovery-level registries exist as Dart sources of truth.
3. Focused + full Flutter tests pass for registry determinism.
4. No payment/legal/workflow behavior migration.
5. Deploy: **NOT REQUIRED** unless an unavoidable shared contract forces it.
