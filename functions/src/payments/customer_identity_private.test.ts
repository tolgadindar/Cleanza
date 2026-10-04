import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { CUSTOMER_PAYMENT_PRIVATE, hasCustomerIdentityFlag } from './customer_identity_private';

const src = (name: string) => readFileSync(join(__dirname, '..', '..', 'src', 'payments', name), 'utf8');

describe('customer identity private storage', () => {
  it('flags presence without exposing the number', () => {
    assert.equal(hasCustomerIdentityFlag({ hasPaymentIdentity: true }), true);
    assert.equal(hasCustomerIdentityFlag({ identityNumber: '10000000146' }), true);
    assert.equal(hasCustomerIdentityFlag({}), false);
  });

  it('uses a collection that firestore.rules never matches (server-only)', () => {
    const rules = readFileSync(join(__dirname, '..', '..', '..', 'firestore.rules'), 'utf8');
    assert.equal(CUSTOMER_PAYMENT_PRIVATE, 'customerPaymentPrivate');
    assert.equal(rules.includes('customerPaymentPrivate'), false);
  });

  it('no payment code reads the number straight off the user document any more', () => {
    for (const file of ['iyzico_checkout.ts', 'change_order_checkout.ts']) {
      assert.doesNotMatch(src(file), /required\(user, 'identityNumber'/, file);
    }
    assert.doesNotMatch(src('customer_payment_identity.ts'), /patch = \{[^}]*identityNumber/s);
  });
});
