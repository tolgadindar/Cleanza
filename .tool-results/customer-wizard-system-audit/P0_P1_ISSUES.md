# Customer Wizard System Audit — P0 / P1 Issues

Generated: 2026-07-29

## P0 — Resolved in this pass

| ID | Issue | Root cause | Fix |
|----|-------|------------|-----|
| P0-01 | Input focus loss in wizard | `ValueKey` included answer value | `_IntakeStableTextField` + stable keys (`intake_text_{id}`) |
| P0-02 | Multi-select only in plumbing/pest | Category-specific patches | Schema-driven `multiChoice` on all 12 categories |
| P0-03 | Canonical ID drift on write | Intake ids (`plumbing`, `electric`) written raw | `CategoryIdRegistry.canonicalKey()` in state, wizard, Firestore |
| P0-04 | `discovery_only` not wired to flow engine | Missing `physicalDiscoveryRequested` | `JobIntakeState.physicalDiscoveryRequested` + wizard submit |
| P0-05 | Discovery dropdown focus loss | `ValueKey('select_${id}_$selected')` | Stable key `select_${id}` in `discovery_field_editor.dart` |

## P0 — Remaining (live verification)

| ID | Issue | Blocker |
|----|-------|---------|
| P0-LIVE-01 | Live job card after create | `createCustomerJobRequest` `setCustomerActiveFlow` fix built locally, **not deployed** |
| P0-LIVE-02 | Full E2E per category in browser | Requires sandbox login + Functions deploy + 12× wizard walkthrough |
| P0-LIVE-03 | Cancellation matrix all request types | Canonical service exists; live sandbox per status not run |

## P1 — Remaining

| ID | Issue | Notes |
|----|-------|-------|
| P1-01 | Functions `category_id_registry.ts` stale vs Dart | TS mirror uses `tesisat`/`boya` not full canonical set |
| P1-02 | Wizard still uses static `JobIntakeConfig` not `CanonicalCategoryRegistry` subcategories | Master spec alignment — future phase |
| P1-03 | Price research bypasses `setCustomerActiveFlow` | By design (estimate only); separate card type |
| P1-04 | CRM dialogs still create `TextEditingController` in sheet open (acceptable) | Modal scope; not rebuild-loop |
| P1-05 | `StableTextField` not yet adopted in login/register/address | Shared widget created; incremental adoption |

## P1 — Resolved

| ID | Issue | Fix |
|----|-------|-----|
| P1-R01 | `beyaz_esya` / `hvac` / `landscape` alias gaps | Added to `CategoryIdRegistry` |
| P1-R02 | Review showed raw ids for multi-select | `_labelForAnswer` joins option labels |
