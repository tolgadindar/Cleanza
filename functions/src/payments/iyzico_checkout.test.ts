import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'payments', 'iyzico_checkout.ts'), 'utf8');

describe('P1: real iyzico checkout supports corporate jobs, not just individual customers', () => {
  it('a corporate job (organizationId set) is authorized via org finance membership, not job.customerId', () => {
    assert.match(src, /if \(organizationId\) \{/);
    assert.match(src, /resolveOrgMembership\(uid, organizationId/);
    assert.match(src, /membershipCanFinance\(membership\)/);
    assert.match(src, /\} else if \(String\(job\.customerId \?\? job\.userId \?\? ''\) !== uid\)/);
  });

  it('requires the corporate request to already be approved and not budget-blocked before checkout', () => {
    const body = src.slice(src.indexOf('if (organizationId) {'), src.indexOf('if (String(offer.jobId'));
    assert.match(body, /job\.approvalStatus[\s\S]*!== 'approved'/);
    assert.match(body, /job\.budgetBlocked === true/);
  });

  it('re-validates the real offer price against budget policy BEFORE initiating checkout (money cannot be un-captured after the fact)', () => {
    assert.match(src, /assertCorporateCheckoutBudgetOk\(\{ jobId, job, finalAmount: pricing\.customerTotal \}\)/);
    const helper = src.slice(
      src.indexOf('async function assertCorporateCheckoutBudgetOk'),
      src.indexOf('export async function createIyzicoCheckoutSessionHandler'),
    );
    assert.match(helper, /PER_REQUEST_BUDGET_EXCEEDED/);
    assert.match(helper, /assertCumulativeBudget\(\{/);
    assert.match(helper, /excludeReservationId: reservationId/);
  });

  it('uses the corporate legal acceptance action key, not the individual one, for corporate jobs', () => {
    assert.match(
      src,
      /actionKey: organizationId \? LegalProtectedAction\.corporatePayment : LegalProtectedAction\.customerPaymentInitiate/,
    );
  });
});

describe('P0: real (non-test) job payments must not be rejected by the sandbox-only finance isolation check', () => {
  it('branches on job.isTestData between the strict sandbox check and the live ownership check', () => {
    const body = src.slice(
      src.indexOf("if (job.isTestData === true) {\n    assertPrivateFinanceIsolation"),
      src.indexOf("if (!isApprovedFinanceProfile"),
    );
    assert.match(body, /assertPrivateFinanceIsolation\(providerFinance\.data\(\) \?\? \{\}, providerId, testRunId\)/);
    assert.match(body, /\} else \{\s*assertLiveFinanceOwnership\(providerFinance\.data\(\) \?\? \{\}, providerId\)/);
  });
});
