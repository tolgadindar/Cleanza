> **DEPRECATED — NOT A CLEANZA SOURCE OF TRUTH**  
> This document used an incorrect alternate phase numbering (e.g. Phase 02 as identity/persona, Phase 03 as legal separation).  
> **Authoritative phase index:** [architecture/CLEANZA_IMPLEMENTATION_PHASES.md](architecture/CLEANZA_IMPLEMENTATION_PHASES.md)  
> **Master law:** [architecture/CLEANZA_CURSOR_MASTER_SPEC.md](architecture/CLEANZA_CURSOR_MASTER_SPEC.md)  
> **Exact phase files:** [architecture/phases/](architecture/phases/)  
> Do not use this file for Cursor phase selection, status, or sequencing. Retained only as historical evidence of a rejected map.

# Cleanza 18-Phase Execution Map (DEPRECATED)

**Worktree:** `C:\Cleanza\cleanza_phase2_clean`  
**Graph:** [CLEANZA_CANONICAL_SYSTEM_GRAPH.md](CLEANZA_CANONICAL_SYSTEM_GRAPH.md) — also not the phase index  
**Superseded by:** [architecture/CLEANZA_IMPLEMENTATION_PHASES.md](architecture/CLEANZA_IMPLEMENTATION_PHASES.md)

Status values below are historical only and must not be updated.

---

## Crosswalk (18 ↔ 12)

| Arch | Title | Delivery |
|------|-------|----------|
| 1 | Inventory / governance | 01 |
| 2 | Identity / Super Test | CF + client |
| 3 | Legal/business separation | 02 |
| 4 | Routing / current-action | 03 |
| 5 | Customer request | marketplace |
| 6–8 | Discovery request→report | 04 + 07–08 |
| 9–10 | Project / packages | 05 |
| 11–12 | Offers / payment / address | 06–08 |
| 13–14 | Provider / team execution | 08–09 |
| 15–17 | Corporate / regulated / OTP | 10–12 |
| 18 | Release gate | Exit gate |

---

## Phase 1 — Canonical inventory and governance

- **Objective:** Permanent SoT (graph, map, Cursor rule, AGENTS.md)
- **Current:** Graph, map, `.cursor/rules/cleanza-canonical.mdc`, `AGENTS.md` created
- **Status:** `IMPLEMENTED`
- **Evidence:** files present 2026-07-18; registries already in Dart
- **Live:** n/a
- **P0/P1:** none

## Phase 2 — Identity, persona, Super Test lifecycle

- **Objective:** Authoritative `activeSuperTestRunId` before forms; submit match; safe errors
- **Current:** `super_test_account.ts` ported + deployed; `SuperTestActiveRunService`; JobIntakeWizard gate; session resolver
- **Missing:** Operator-confirmed live Banyo create in this window (manual acceptance pending)
- **Flutter:** `super_test_active_run_service.dart`, `job_intake_wizard_screen.dart`, `super_test_persona_service.dart`, `customer_job_create_failure.dart`, `safe_user_error.dart`
- **Functions:** `startSuperTestRun`, `ensureSuperTestAccount`, `repairSuperTestRun`, `resetSuperTestRun`, …
- **Tests:** `super_test_job_create_session_test`, `super_test_active_run_bootstrap_test`
- **Deploy:** Super Test callables updated successfully (earlier this window)
- **Status:** `IMPLEMENTED` (live → `VERIFIED` when Banyo confirmed)
- **P0:** none in code path

## Phase 3 — Legal / business-action separation

- **Objective:** Accept → return → explicit business CTA
- **Current:** `LegalPrerequisiteGate.satisfy`; coordinator ignores `execute`; job detail discovery pay uses separate legal gate then returns on `justAccepted`
- **Tests:** `legal_business_separation_test`, side-effect widget tests
- **Status:** `IMPLEMENTED`
- **P0:** none for execute-after-accept

## Phase 4 — Routing / current-action resolver

- **Objective:** One primary action; LoginEntry public entry
- **Current:** `LoginEntryScreen` default; `CurrentActionFacade` wired to request submit + discovery pay CTA labels; helpers for offer accept / provider offer
- **Missing:** Full job-state inference driving all active-job surfaces
- **Status:** `PARTIAL`
- **P1:** Broader active-job surface wiring

## Phase 5 — Customer request creation

- **Objective:** Direct + discovery request; media; idempotency
- **Current:** `createCustomerJobRequest` + intake wizard + Super Test gate
- **Status:** `PARTIAL` (awaits live Banyo VERIFIED)
- **P0:** none code

## Phase 6 — Discovery operator request / customer selection

- **Status:** `PARTIAL`
- **Files:** `provider_job_detail_screen.dart`, `job_detail_screen.dart`
- **Evidence this window:** operator select errors sanitized (Law 18)

## Phase 7 — Discovery payment / assignment / address

- **Current (code):** Client discovery mock pay uses `customerDiscoveryPayment`; server asserts discovery matrix when `discovery_payment_pending`; job-detail errors sanitized
- **Deploy:** `markMockPaymentReceived` **BLOCKED** — GCP `Failed to list functions` / identity errors (retry when healthy)
- **Status:** `PARTIAL` / deploy `BLOCKED`
- **P0:** Deployed CF may still be stale until successful targeted deploy

## Phase 8 — Discovery execution / report

- **Status:** `PARTIAL`

## Phase 9 — Project generation

- **Status:** `PARTIAL`
- **P0:** `discovery_workplan.ts` excluded from Functions build / not exported from `index.ts` in this worktree

## Phase 10 — Work-package dependency engine

- **Current:** `canonical_work_package_order.dart` + unit tests PASS (demolition/debris/cleaning separate)
- **Missing:** Law 14 protection/preparation + final debris catalog trades (P1)
- **Status:** `PARTIAL`

## Phase 11 — Provider and team offers

- **Status:** `PARTIAL`

## Phase 12 — Payment / assignment / address

- **Status:** `PARTIAL` (mock CF present; iyzico gated)

## Phase 13 — Provider execution

- **Status:** `PARTIAL`

## Phase 14 — Team execution

- **Current this window:** address policy unlocks only assigned discovery op / assigned team member / `addressViewerUids` after payment; `assignTeamProjectMember` minimal CF + `team_leader_authority`; rules `canReadJobPrivateCustomer` extended locally
- **Missing:** full team execution CF surface; team collection rules not yet in phase2 rules file (do not deploy rules until ported); member marketplace UI still overshares packages (P1)
- **Deploy:** `assignTeamProjectMember` local only (GCP list/deploy failing)
- **Status:** `PARTIAL`
- **P0:** CF + rules deploy pending

## Phase 15 — Corporate

- **Status:** `PARTIAL`
- **P1:** org isolation gaps in rules (audit)

## Phase 16 — Regulated / recurring / CO / incidents

- **Status:** `PARTIAL`
- **P1:** `generateMaintenanceOccurrence` CF may be absent

## Phase 17 — Final review / OTP / closure

- **Current:** `confirmJobOtp` — fixed `123456` restricted to strict Super Test mock; duplicate completion denied
- **Deploy:** local only until targeted deploy recovers
- **Status:** `PARTIAL`
- **P0:** Deploy required before production-safe OTP behavior is live

## Phase 18 — Release-readiness gate

- **Status:** `NOT STARTED`
- **Exit:** [CLEANZA_TEST_EXIT_GATE.md](CLEANZA_TEST_EXIT_GATE.md)

---

## Gate notes

- Public production launch remains **BLOCKED** until iyzico + lawyer-approved production legal texts.
- Technical candidate requires Phase 2 live VERIFIED + P0 discovery payment CF deploy + OTP CF deploy + Phase 18 evidence.
- External blocker this window: Firebase Functions deploy identity/DNS flakiness.
