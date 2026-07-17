# Cleanza Implementation Phases

Maps master-spec delivery to the existing repository owners.
Target product architecture: [CLEANZA_CURSOR_MASTER_SPEC.md](CLEANZA_CURSOR_MASTER_SPEC.md).
Gap inventory: [CLEANZA_CURRENT_VS_TARGET.md](CLEANZA_CURRENT_VS_TARGET.md).
IDs: [CLEANZA_CANONICAL_IDS.md](CLEANZA_CANONICAL_IDS.md).

---

## Phase 01 — Architecture audit and canonical registry (current)

**Exit gate**

- Gap map documented
- Role / category / action / discovery-level registries in Dart
- Focused + full Flutter tests for registry determinism
- App opens on `:5000` (Cursor Browser)
- **No** live workflow migration, payment/legal behavior change, or blanket Firebase deploy

**Owners**

- `CleanzaRoles`, `CanonicalCategoryRegistry`, `CanonicalActionRegistry`, `DiscoveryLevelResolver`

---

## Phase 02 — Legal resume and protected actions

Extend `LegalFlowCoordinator`, `LegalAcceptanceMatrix`, pending protected actions.
Keep templates `approved_for_test` until lawyer approval.

---

## Phase 03 — Current-action resolver

Wire `CanonicalActionRegistry` through `CurrentActionFacade` so each workspace shows one primary action.

---

## Phase 04 — Discovery lifecycle

Map K0–K3 into `JobFlowDecisionService` writers; keep travel → arrive → start order; no payment changes.

---

## Phase 05 — Project / phase / work-package models

Typed models beyond `JobCard` absorption; preserve project → phase → package hierarchy.

---

## Phase 06 — Offers and assignment

Unify provider/team offer acceptance and assignment activation.

---

## Phase 07 — Payment (mock → real gate)

Mock remains isolated; real iyzico only after pre-iyzico exit gate PASS.

---

## Phase 08 — Address, navigation, evidence, OTP

Server-authorized address reveal; evidence/quality checklists; OTP closure.

---

## Phase 09 — Team execution

Leader authority, package assignment, leader review — extend existing team system.

---

## Phase 10 — Corporate and recurring

Organization permissions, recurring plans, occurrence projects.

---

## Phase 11 — Regulated pest / periodic

Credential enforcement and official-control separation (already started in catalogs).

---

## Phase 12 — Admin / CRM / pilot readiness

CRM ops, audit completeness, pilot checklist.

---

## Deploy policy

| Change type | Deploy |
|-------------|--------|
| Dart registry metadata only | NOT REQUIRED |
| Shared Dart↔Functions contract / authz | Targeted Functions deploy |
| Rules change | Rules tests + `firestore:rules` only |
| Full project deploy | Forbidden by default |
