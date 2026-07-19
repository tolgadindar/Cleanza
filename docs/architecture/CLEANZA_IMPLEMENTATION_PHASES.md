# Cleanza Implementation Phases

**Status:** authoritative phase index for `C:\Cleanza\cleanza_phase2_clean`  
**Master law:** [CLEANZA_CURSOR_MASTER_SPEC.md](CLEANZA_CURSOR_MASTER_SPEC.md)  
**IDs:** [CLEANZA_CANONICAL_IDS.md](CLEANZA_CANONICAL_IDS.md)  
**Gap map:** [CLEANZA_CURRENT_VS_TARGET.md](CLEANZA_CURRENT_VS_TARGET.md)  
**Exact phase files:** [phases/](phases/)

Do **not** rename, reorder, invent, or follow deprecated alternate phase maps
(e.g. `docs/CLEANZA_18_PHASE_EXECUTION_MAP.md`).

Source priority:

1. Latest explicit product-owner requirements  
2. `CLEANZA_CURSOR_MASTER_SPEC.md`  
3. Exact `phases/PHASE_XX.txt`  
4. `CLEANZA_CANONICAL_IDS.md`  
5. `CLEANZA_CURRENT_VS_TARGET.md`  
6. Server-validated canonical state → domain services → Functions → rules → Flutter UI  

---

| # | Exact name | Phase file | Status |
|--:|------------|------------|--------|
| 01 | Architecture Audit and Canonical Registry / Mimari Denetim ve Kanonik Kayıt Sistemi | [PHASE_01.txt](phases/PHASE_01.txt) | **COMPLETED** |
| 02 | Sözleşme ve İşlem Döngüsü Motoru | [PHASE_02.txt](phases/PHASE_02.txt) | **IMPLEMENTATION COMPLETED — POST-RESET REGRESSION REQUIRED** |
| 03 | Tek Mevcut Adım Motoru | [PHASE_03.txt](phases/PHASE_03.txt) | **VERIFIED** — live S1–S7 PASS; targeted Functions deploy PASS; P0=0 P1=0 |
| 04 | Keşif Yaşam Döngüsü | [PHASE_04.txt](phases/PHASE_04.txt) | **VERIFIED** — live travel→report→decision PASS; targeted Functions deploy PASS; P0=0 P1=0 |
| 05 | Doğrudan Hizmet Akışı | [PHASE_05.txt](phases/PHASE_05.txt) | **VERIFIED** — live direct happy path PASS; targeted Functions deploy PASS; P0=0 P1=0 |
| 06 | Proje ve İş Paketleri | [PHASE_06.txt](phases/PHASE_06.txt) | **PARTIAL** — local package field/rules wired; live accept/pay blocked by Functions list deploy failure |
| 07 | Ekip Lideri ve Ekip Üyesi | [PHASE_07.txt](phases/PHASE_07.txt) | **VERIFIED** — live 17-step gate PASS; fresh team project assign/address isolation PASS; P0=0; Phase 06 P1 OPEN |
| 08 | Kurumsal Müşteri | [PHASE_08.txt](phases/PHASE_08.txt) | NOT STARTED |
| 09 | İlaçlama ve Periyodik Bakım | [PHASE_09.txt](phases/PHASE_09.txt) | NOT STARTED |
| 10 | Kanıt, Kalite, Düzeltme, Ek İş ve OTP | [PHASE_10.txt](phases/PHASE_10.txt) | NOT STARTED |
| 11 | Tam Regresyon ve iyzico Öncesi Kontrol | [PHASE_11.txt](phases/PHASE_11.txt) | NOT STARTED |
| 12 | iyzico Sandbox ve Kontrollü Canlı Geçiş | [PHASE_12.txt](phases/PHASE_12.txt) | NOT STARTED — **iyzico forbidden before this phase** |
| 13 | Admin Komuta Merkezi | [PHASE_13.txt](phases/PHASE_13.txt) | NOT STARTED |
| 14 | Takvim, Kapasite ve Yedek Usta | [PHASE_14.txt](phases/PHASE_14.txt) | NOT STARTED |
| 15 | Güven Endeksi ve Cleanza Akademi | [PHASE_15.txt](phases/PHASE_15.txt) | NOT STARTED |
| 16 | Garanti, Hasar ve Uyuşmazlık Merkezi | [PHASE_16.txt](phases/PHASE_16.txt) | NOT STARTED |
| 17 | Sabit Fiyatlı İşler ve Büyüme Motoru | [PHASE_17.txt](phases/PHASE_17.txt) | NOT STARTED |
| 18 | Dört AI Sistemi ve Pilot Hazırlığı | [PHASE_18.txt](phases/PHASE_18.txt) | NOT STARTED |

---

## Phase 01 — Architecture Audit and Canonical Registry

**File:** [phases/PHASE_01.txt](phases/PHASE_01.txt)  
**Status:** COMPLETED  
**Scope:** Gap map, role/category/discovery/action registries; no live workflow migration.  
**Evidence:** registries in Dart; architecture docs present.  
**Smoke (2026-07-18):** `canonical_role_registry_test`, `canonical_category_registry_test`, `canonical_action_discovery_registry_test` — PASS.

## Phase 02 — Sözleşme ve İşlem Döngüsü Motoru

**File:** [phases/PHASE_02.txt](phases/PHASE_02.txt)  
**Status:** IMPLEMENTATION COMPLETED — POST-RESET REGRESSION REQUIRED  
**Scope:** Legal matrix, `LegalReturnContext`, separate acceptance screen, no auto business execute.  
**Post-reset regression:** contracts open separately; acceptance persists; legal closes; business not auto-run; correct screen returns; no repeated valid contract; no legal/payment loop.  
**Automated evidence (2026-07-18):** `legal_business_separation_test`, `legal_acceptance_side_effect_test`, `legal_acceptance_matrix_test` — PASS.  
**Live Super Test legal↔business return path:** still required before declaring Phase 02 regression fully PASS.

## Phase 03 — Tek Mevcut Adım Motoru

**File:** [phases/PHASE_03.txt](phases/PHASE_03.txt)  
**Status:** VERIFIED
**Live evidence:** `.tool-results/phase03-live/` — scenarios 1–7 PASS (2026-07-19).
**Targeted deploy:** repairSuperTestRun + createCustomerJobRequest + markMockPaymentReceived (not full project).
**PHASE 04 allowed:** YES (do not auto-start).  
**Scope:** One current primary directive per actor/workspace/subject from backend truth.  
**Owner:** `lib/core/orchestration/current_action_resolver.dart` → `CurrentActionResult`  
**UI:** `CurrentActionDirectiveCard`; Aktif İşim, provider lifecycle, child-detail migrated.  
**JobActionPolicy:** secondary utilities only; `primaryDirective` delegates to resolver.  
**Corporate:** create CTA via `CorporateCurrentAction`; approval chains deferred Phase 08.  
**Automated evidence (2026-07-18):** resolver + policy + provider/corporate + widget + full `flutter test` (524) + web build — PASS.  
**Live evidence:** `.tool-results/phase03-live/` — S1/S2/S7 PASS; S3–S5 BLOCKED (Functions deploy + discovery visibility); S6 PARTIAL.  
**PHASE 04 allowed:** NO until S3–S6 PASS and gate criteria met.

## Phase 04 — Keşif Yaşam Döngüsü

**File:** [phases/PHASE_04.txt](phases/PHASE_04.txt)  
**Status:** VERIFIED  
**Live evidence:** `.tool-results/phase04-live/` — travel, report+decision, negative out-of-order PASS (2026-07-19).  
**Targeted deploy:** discovery operator + workplan callables including `regenerateWorkPlanDrafts` (not full project).  
**PHASE 05 allowed:** YES (do not auto-start).  
**Scope:** Post-assignment discovery ops: travel → arrive → start → report → customer execution-model / revision decision via resolver + existing callables (no second orchestrator).  
**Client:** `DiscoveryFlowService` depart/arrive/start; operator directive CTAs on provider job detail; discovery active form after arrive/start.  
**Fix:** `extractTradeSelections` accepts string trade keys so child drafts are created.  

## Phase 05 — Doğrudan Hizmet Akışı

**File:** [phases/PHASE_05.txt](phases/PHASE_05.txt)  
**Status:** VERIFIED  
**Live evidence:** `.tool-results/phase05-live/` — request→offer→pay→field→OTP→closure PASS (job `xpx2SJIPw7bymfCaMrxu`, 2026-07-19).  
**Targeted deploy:** `advanceProviderWorkflow`, `createCustomerJobRequest`, `acceptOfferForJob`, `confirmJobOtp` (+ earlier `firestore:rules`; not full project).  
**PHASE 06 allowed:** YES (do not auto-start).  
**Scope:** Direct (non-discovery) vertical slice through mock payment, provider field steps, legal OTP/final delivery, and `confirmJobOtp` closure.  

## Phase 06 — Proje ve İş Paketleri

**Status:** VERIFIED  
**Live evidence:** `.tool-results/phase06-live/` — dependency repair → reuse offer `V8tlnwJkJK0zDXqaPpu4` → accept → mock pay → Yola Çık gate (parent `ynpj396Yiyu1DhtxTXzM`, 2026-07-19).  
**Targeted deploy:** `acceptOfferForJob`, `repairStuckImplementationWorkplan` (+ earlier Phase 06 CFs/rules; not full project).  
**PHASE 07 allowed:** YES (do not auto-start).  
**Scope:** Canonical child sequenceIndex/dependencyJobIds; first package offerable; later blocked; package offer→pay→assignment through Yola Çık.  
**Carried P1:** `repairStuckImplementationWorkplan` latest no-downgrade/address-backfill revision not redeployed (DNS/list blocker).

## Phase 07 — Ekip Lideri ve Ekip Üyesi

**Status:** VERIFIED  
**Live evidence:** `.tool-results/phase07-live/live-17-gate-complete.json` — steps 1–17 PASS; fresh team project `bJuFrRzAaLlT98c22GyJ` (package `BjlVjr519OdE1rkWaHdX`, milestone `5jw6Aa8srKWaW1DJapxP`); assign + address isolation + 5-cap PASS (2026-07-19).  
**Targeted deploy:** team package/trade publish path + `seedLegalTestTemplates` (`team_offer_record`); not full project.  
**Backend:** `team_system` + `team_execution` + provider network membership; membership ≠ assignment.  
**Phase 06 carried P1:** OPEN — `repairStuckImplementationWorkplan` latest revision not redeployed; do not claim system P1=0.  
**PHASE 08 allowed:** YES (do not auto-start).

## Phases 08–18

See the matching `phases/PHASE_XX.txt` and master-spec §19. Do not expand or shrink a phase silently. Do not start the next phase before current exit criteria pass.

---

## Deploy policy

| Change type | Deploy |
|-------------|--------|
| Docs / Cursor rules / AGENTS only | NOT REQUIRED |
| Dart registry metadata only | NOT REQUIRED |
| Shared Dart↔Functions contract / authz | Targeted Functions deploy |
| Rules change | Rules tests + `firestore:rules` only |
| Full project deploy | Forbidden by default |
| Real iyzico | Only Phase 12 after Phase 11 gate PASS |
