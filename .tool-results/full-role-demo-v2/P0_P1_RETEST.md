# P0 / P1 Retest — Multi-Role Flow Repair (local)

| ID | Issue | Retest | Notes |
|----|-------|--------|-------|
| P0-1 | Live `NoSuchMethodError: jU` after email login | **PENDING LIVE** | Fixed `UserModel.fromMap` Firestore timestamp parsing via `firestoreTimestampToDate` (release-safe). Release build compiles. Live deploy not executed (approval gate). |
| P0-2 | Customer cannot reach dashboard | **PENDING LIVE** | Unified `CanonicalPostAuthResolver` + route table updates. Local routing tests PASS. |
| P1-1 | Google account card UI | **PASS (local)** | Full-width `Google ile devam et` button; no `renderButton()` GIS card. |
| P1-2 | Deep links `/job-create`, `/messages`, `/settings` | **PARTIAL** | Routes registered; shell hints map messages/settings/account. Full wizard deep-link needs live UI pass. |
| P1-3/4 | Team `/team-workspace` persona picker | **PASS (routing)** | Team/corporate routes wired to `TeamWorkspaceScreen` / `CorporateWorkspaceScreen`. Sandbox UI re-run pending. |
| P1-5 | Corporate `/corporate-home` | **PARTIAL** | Route resolves to `CorporateWorkspaceScreen`. Full corporate lifecycle not re-captured. |
| P1-6 | Badged provider differentiation | **PARTIAL** | Rozet banner on provider home when badged persona/flag. Comparison/offer badge UI not expanded. |
| P1-7 | Discovery operator generic provider home | **PASS (routing)** | New `/discovery-home` + `ProviderDiscoveryHomeScreen`. |
| P1-8 | Customer lifecycle states unreachable | **STILL_NOT_IMPLEMENTED** | Offer/payment/OTP/evidence/dispute flows exist in codebase but not re-validated end-to-end in this pass. |
