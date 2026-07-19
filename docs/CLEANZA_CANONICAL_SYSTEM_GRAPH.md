# Cleanza Canonical System Graph

> **NOT THE PHASE INDEX.** Phase authority is  
> [architecture/CLEANZA_IMPLEMENTATION_PHASES.md](architecture/CLEANZA_IMPLEMENTATION_PHASES.md) and  
> [architecture/CLEANZA_CURSOR_MASTER_SPEC.md](architecture/CLEANZA_CURSOR_MASTER_SPEC.md).  
> This file is a supplementary workflow/object graph only. Do not invent a second phase plan from it.

**Status:** supplementary operating graph for `cleanza_phase2_clean`  
**Audience:** agents and humans implementing workflows  
**Do not** invent a second conflicting architecture. Screens consume canonical domain/backend state.

## Precedence

1. Latest explicit product-owner requirements  
2. [architecture/CLEANZA_CURSOR_MASTER_SPEC.md](architecture/CLEANZA_CURSOR_MASTER_SPEC.md)  
3. Exact [architecture/phases/PHASE_XX.txt](architecture/phases/)  
4. [architecture/CLEANZA_CANONICAL_IDS.md](architecture/CLEANZA_CANONICAL_IDS.md)  
5. [architecture/CLEANZA_CURRENT_VS_TARGET.md](architecture/CLEANZA_CURRENT_VS_TARGET.md)  
6. This graph (objects/flows) — never as a replacement phase map  
7. Server-validated state → domain services → Functions → rules → Flutter UI  

Money, security, legal approval, or production-data conflicts → mark **BLOCKED**, do not guess.

## Sources (read, do not fork)

| Source | Role |
|--------|------|
| [architecture/CLEANZA_CURSOR_MASTER_SPEC.md](architecture/CLEANZA_CURSOR_MASTER_SPEC.md) | **Master operating law** |
| [architecture/CLEANZA_IMPLEMENTATION_PHASES.md](architecture/CLEANZA_IMPLEMENTATION_PHASES.md) | **Only valid 18-phase index** |
| [architecture/phases/](architecture/phases/) | Exact `PHASE_XX.txt` instructions |
| [architecture/CLEANZA_CANONICAL_IDS.md](architecture/CLEANZA_CANONICAL_IDS.md) | Write-canonical IDs |
| [architecture/CLEANZA_CURRENT_VS_TARGET.md](architecture/CLEANZA_CURRENT_VS_TARGET.md) | Gap inventory |
| [CLEANZA_CORE_SPEC.md](../CLEANZA_CORE_SPEC.md) | Roles, visibility, offers, discovery, locks |
| [CLEANZA_18_PHASE_EXECUTION_MAP.md](CLEANZA_18_PHASE_EXECUTION_MAP.md) | **DEPRECATED** — historical only |
| [CONTRACT_TEMPLATE_MATRIX.md](../CONTRACT_TEMPLATE_MATRIX.md) | Legal document matrix |
| `lib/core/orchestration/canonical_action_registry.dart` | Action vocabulary |
| `lib/core/catalog/canonical_category_registry.dart` | 12 domains |
| `lib/core/workspace/canonical_workspace.dart` | Public login workspaces |
| `lib/core/roles/cleanza_roles.dart` | Role registry |

---

## Non-negotiable laws (summary)

| Law | Rule |
|-----|------|
| 1 | Master spec + phase index are authoritative; this graph supplements objects/flows only |
| 2 | Backend-authoritative business state; widgets display, they do not invent |
| 3 | One current primary action per actor |
| 4 | Legal acceptance ≠ business action (`LegalReturnContext` → user presses business CTA) |
| 5 | Payment is a separate explicit CTA after required contracts |
| 6 | Valid legal acceptances reusable only for same actor/instance/version/hash/scope |
| 7 | Strict Super Test boundary (`isTestAccount` + `isSuperTestAccount` + `isTestData` + matching `testRunId` + actorKey) |
| 8 | Super Test session ready **before** business forms; refresh at submit without losing form data |
| 9 | Same UID, different test actors; no self-offer |
| 10 | Address privacy until valid assignment |
| 11 | Mock payment Super Test only; no real iyzico until Phase 12 (after Phase 11 gate) |
| 12 | Membership ≠ assignment |
| 13 | Exactly one Team Leader per active team execution |
| 14 | Work packages open in canonical dependency order |
| 15 | Execution order: Yola Çık → Ulaştım → Başladım → evidence → Bitirdim → review |
| 16 | Bitirdim does not auto-close; review/correction first |
| 17 | OTP is final gate after packages/evidence/reviews/payment/incidents |
| 18 | No raw internal errors in normal UI |

---

## Actors

| Actor | Canonical role ID | Super Test actorKey | Workspace |
|-------|-------------------|---------------------|-----------|
| Customer | `customer` | `supertest:customer` | customer |
| Corporate requester | `corporate_requester` | `supertest:corporate_requester` | corporate |
| Normal provider | `provider_normal` | `supertest:provider_normal` | provider |
| Badged provider | `provider_badged` | `supertest:provider_badged` | provider |
| Emergency provider | `provider_emergency` | `supertest:provider_emergency` | provider |
| Discovery Operator | `discovery_operator` | `supertest:discovery_operator` | discovery |
| Pest-control provider | `provider_pest_control` | `supertest:provider_pest_control` | provider |
| Periodic specialist | `provider_periodic_specialist` | `supertest:provider_periodic_specialist` | provider |
| Team Leader | `team_leader` | `supertest:team_leader` | team leader |
| Team Member | `team_member` | `supertest:team_member` | team member |
| Corporate approver / finance | org roles | — | corporate |
| Admin / legal reviewer | `admin` | — | admin |

---

## Workspaces

Public login (`CanonicalWorkspace`): `customer` | `provider` | `corporate`.

Operational / Super Test shells: discovery, team leader, team member, admin, Super Test control surfaces.

---

## Business objects and status owners

One **canonical status source** per object. Screens must not invent parallel fields that independently claim “current state”.

| Object | Canonical status owner | Notes |
|--------|------------------------|-------|
| user | `users/{uid}` | flags, persona, `activeSuperTestRunId` |
| actor/persona | `activeTestPersona` + Super Test session | Auth UID unchanged |
| Super Test run | `testRuns/{id}` + `users.activeSuperTestRunId` | Server-minted only |
| service request / job | `jobs/{id}` lifecycle fields | CF transitions |
| operator request | `jobs/.../discoveryOperatorRequests` | |
| discovery / report | job discovery fields + report docs | |
| project | parent job / project doc | project → phase → package |
| project phase | phase docs / indices | |
| work package | package docs | dependency order |
| provider / team offer | `offers/{id}` | |
| payment intent / payment | payment docs + CF | mock isolated |
| assignment | assignment fields after payment | unlocks address |
| team roster / member assignment | team + package assignment | membership ≠ assignment |
| evidence | evidence subcollections | required before Bitirdim close |
| quality review / correction | review docs | |
| Change Order | CO docs | legal + payment separate |
| recurring plan / occurrence | plan + occurrence docs | no duplicate occurrences |
| regulated report | pest/periodic reports | |
| incident/dispute | incident docs | blocks OTP if open |
| OTP | OTP CF | single-use |
| legal template / instance / acceptance | legal CF + acceptances | separate from business execute |

---

## End-to-end flows (canonical)

### A — Direct service

Request → offerable → provider offer (legal separate) → Teklif Ver → customer accept offer (legal separate) → payment (legal separate) → Mock Ödemeyi Tamamla → assignment → address → Yola Çık → Ulaştım → Başladım → evidence → Bitirdim → review → OTP → complete.

### B — Discovery

Discovery request → operator İstek Gönder → customer accept scope/fee (legal separate) → payment separate → assignment → address → Yola Çık → Ulaştım → Keşfe Başladım → report → customer chooses Adım Adım / Ekibe Devret.

### C — Step-by-step project

Report approved → project/phases/packages once → dependency-ready package → offers → select → pay → execute → next package → … → OTP → close once.

### D — Team-delegated project

Ekibe Devret → team offers → select → legal separate → pay separate → one Team Leader → assign packages → member only assigned work → Bitirdim → leader review → OTP → close.

### E — Corporate

Org request → approvals/budget → offers → select → legal → finance pays → execute → corporate completion → OTP where applicable.

### F — Pest control

Request → credentials → offer → legal/safety → pay → assignment → travel → pre/post evidence → treatment record → report → ack → complete / next visit.

### G — Periodic maintenance

Plan → occurrence once → approval → offer/assign → legal → pay → execute → report → close → next occurrence calculated once.

### H — Change Order

Extra work → document scope/price → legal separate → explicit approve → additional pay if required → activate scope → continue.

### I — Final closure

Packages done → evidence → corrections closed → reviews approved → no blocking incident → final delivery → OTP generate → validate once → 100% → `completedAt` once → revoke address → retain history.

---

## Super Test session graph

```
login (Super Test account)
  → ensureSuperTestAccount (CF)
  → startSuperTestRun | reuse users.activeSuperTestRunId (CF; server mints id)
  → persona switch (same UID; preserves run)
  → business form (gate: run present before steps)
  → submit (inject user-doc testRunId + actorKey)
  → createCustomerJobRequest validates match
```

**Forbidden:** client-invented `testRunId`; preferring stale session over user doc; starting a new run on every widget rebuild when a valid run exists.

**Owners:**

- Mint / write pointer: Cloud Functions `startSuperTestRun`, `repairSuperTestRun`, `resetSuperTestRun`
- Client bootstrap: `SuperTestActiveRunService`
- Submit gate: `SuperTestJobCreateSessionResolver` + `createCustomerJobRequest`

---

## Legal / payment boundary

Legal screen: show docs → accept → save → **close → return**.  
Never: create request, submit/accept offer, pay, assign, expose address, start/complete work, OTP.

Payment screen: only after legal satisfied for that action; user presses payment CTA explicitly.

---

## Address visibility

Before valid selection + required payment + assignment: İl / İlçe / Mahalle only.  
After assignment: full address only to authorized assigned actor(s). Revoke when authorization ends.

---

## Error surface

UI receives safe Turkish message + optional retry. Never render UID, email, full address, testRunId, actorKey lists, payloads, function names, regions, stacks, or raw Firebase text in normal UI.

---

## Current-action resolver (target)

One facade returns: state, actor, workspace, project/package, primary action, secondary utilities, prerequisites, blockers, next state, progress, address auth. Screens consume the result; they do not infer future CTAs.

Registry vocabulary: `CanonicalActionRegistry` (wire live in execution-map Phase 4).
