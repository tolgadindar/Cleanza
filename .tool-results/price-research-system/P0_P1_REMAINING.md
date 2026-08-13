# P0/P1 Remaining — Price Research System

## P0

1. **Conversion publish path** — `convertPriceResearchToJob` stages `conversionPayload` and sets `convertedJobId`, but does not yet invoke `createCustomerJobRequest` to publish a canonical executable job card. Customer sees conversion success with staged payload only.
2. **Provider UI screen** — Backend feed (`listProviderPriceResearchFeed`) and indication callable exist; dedicated provider "Fiyat Araştırmaları" screen with "Fiyat Bildir" form not yet wired in Flutter provider home.

## P1

1. **Expiry cron** — `expiresAt` is set on create (14 days) but no scheduled function marks records `expired`.
2. **Provider indication eligibility** — Feed is city/status filtered; category/provider eligibility matching not yet enforced server-side.
3. **Customer home card integration** — Detail/history screens exist; active customer dashboard card for in-progress price research may need dedicated slot separate from executable jobs.
4. **Audit events** — Conversion/cancel write record fields; dedicated audit collection events not yet emitted.
5. **Matrix extensions** — Sandbox gate covers submit/list/feed/cancel per category; indication/conversion/cancel-before-conversion/expiry require extended gate script rows.

## Fixed in this pass

- Empty Firestore doc path on `requestId` generation (`researchRef('').id` → `collection.doc().id`).
- Wizard no longer calls `getCustomerPriceEstimate` before save (slash category INTERNAL 500).
- Canonical `customer_price_research` collection + 7 callables deployed.
- All 12 eligible categories submit/list/feed/cancel PASS in sandbox gate.
- İlaçlama / Haşere pest regression PASS with address privacy.
