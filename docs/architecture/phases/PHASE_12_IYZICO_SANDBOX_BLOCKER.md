# Phase 12 iyzico Sandbox Blocker

Phase 12 payment, private-finance, tax/payment-profile, expense-voucher, Firestore-rules, and Cloud Functions implementation is complete and deployed. Local focused tests and builds passed.

The live Sandbox exit gate remains pending because the iyzico Sandbox account returns `errorCode=1001`. All Sandbox retries are paused until iyzico support confirms the account. No production data was affected and no live iyzico endpoint was called.

After account confirmation, the remaining isolated Sandbox verification is:

1. Create or retrieve the marketplace submerchant and prove idempotency.
2. Complete one successful and one failed Checkout Form payment.
3. Verify callback retrieval, replay protection, and duplicate-intent denial.
4. Verify the successful payment stops at `paid_held` and early provider release is denied.
5. Complete the job closure gates, then approve provider release and prove idempotency.
6. Confirm no duplicate critical records, no production-data impact, no live-endpoint access, and no secret exposure.

This document intentionally contains no credentials, secret versions, company identity, tax, banking, address, or contact data.
