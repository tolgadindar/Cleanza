import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'payments', 'change_order_checkout.ts'), 'utf8');
const handlerBody = src.slice(
  src.indexOf('export async function createChangeOrderCheckoutSessionHandler'),
  src.indexOf('export const createChangeOrderCheckoutSession'),
);

describe('P0: createChangeOrderCheckoutSession — real payment for a Change Order price delta (mock-only path was the only option before this)', () => {
  it('charges only the price delta, not the full job price', () => {
    assert.match(handlerBody, /deltaProviderAmount = newPrice - oldPrice/);
    assert.match(handlerBody, /deltaProviderAmount <= 0/);
  });

  it('does not support corporate jobs yet — explicit, not silent', () => {
    assert.match(handlerBody, /job\.organizationId/);
    assert.match(handlerBody, /Kurumsal işler için ek iş ödemesi henüz desteklenmiyor/);
  });

  it('only the job owner can pay for a change order', () => {
    assert.match(handlerBody, /String\(job\.customerId \?\? job\.userId \?\? ''\) !== uid/);
  });

  it('requires the same provider payment-profile checks as a normal job payment (no split-payment shortcut)', () => {
    assert.match(handlerBody, /subMerchantKey/);
    assert.match(handlerBody, /assertPrivateFinanceIsolation/);
    assert.match(handlerBody, /isApprovedFinanceProfile/);
  });

  it('P0: a real (non-test) change order payment uses live finance ownership, not the sandbox-only isolation check', () => {
    assert.match(handlerBody, /if \(job\.isTestData === true\) \{\s*assertPrivateFinanceIsolation/);
    assert.match(handlerBody, /\} else \{\s*assertLiveFinanceOwnership\(providerFinance\.data\(\) \?\? \{\}, providerId\)/);
  });

  it('runs the same fixed commission/VAT pricing engine as every other payment, not a bespoke calculation', () => {
    assert.match(handlerBody, /calculateCleanzaPricing\(providerMinor \/ 100, await readFinanceConfig\(\)\)/);
    assert.match(handlerBody, /assertMoneyEquation\(grossMinor, platformMinor, providerMinor\)/);
  });

  it('tags the payment record so the webhook can tell it apart from a normal job payment', () => {
    assert.match(handlerBody, /paymentType: 'change_order'/);
  });

  it('is registered as a callable in index.ts', () => {
    const indexSrc = readFileSync(join(root, 'src', 'index.ts'), 'utf8');
    assert.match(indexSrc, /createChangeOrderCheckoutSession/);
  });
});

describe('P0: iyzico webhook activates a Change Order instead of a job when paymentType is change_order', () => {
  const callbackSrc = readFileSync(join(root, 'src', 'payments', 'iyzico_callback.ts'), 'utf8');

  it('branches on paymentType before applying normal job-paid side effects', () => {
    assert.match(callbackSrc, /intent\.paymentType === 'change_order'/);
    assert.match(callbackSrc, /applyChangeOrderPaymentSideEffects/);
  });
});

describe('P0: applyChangeOrderPaymentSideEffects — shares the same activation write as the mock-payment path', () => {
  const closureSrc = readFileSync(
    join(root, 'src', 'marketplace', 'phase10_closure.ts'),
    'utf8',
  );
  const fnBody = closureSrc.slice(
    closureSrc.indexOf('export async function applyChangeOrderPaymentSideEffects'),
    closureSrc.indexOf('/** Strict Super Test mock payment'),
  );

  it('is idempotent — does nothing if already activated', () => {
    assert.match(fnBody, /String\(co\.status\) === 'activated'\) return/);
  });

  it('resumes the original job context by setting activeChangeOrderId, never creating a second project', () => {
    assert.match(fnBody, /activeChangeOrderId: changeOrderId/);
  });
});
