import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  checkoutIdentityNumber,
  CUSTOMER_PAYMENT_PRIVATE,
  hasCustomerIdentityFlag,
  UNDECLARED_BUYER_IDENTITY,
} from './customer_identity_private';
import { isValidTurkishIdentityNumber } from './provider_finance_private';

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

describe('identity number sent to iyzico', () => {
  it('a product order with no identity number goes to checkout as an undeclared final consumer', () => {
    assert.equal(checkoutIdentityNumber('', true), '11111111111');
    assert.equal(checkoutIdentityNumber('  ', true), UNDECLARED_BUYER_IDENTITY);
  });

  it('a service payment with no identity number is still refused', () => {
    assert.equal(checkoutIdentityNumber('', false), '');
  });

  it('a real identity number is always used as it is', () => {
    assert.equal(checkoutIdentityNumber(' 10000000146 ', true), '10000000146');
    assert.equal(checkoutIdentityNumber('10000000146', false), '10000000146');
  });

  it('the placeholder is not a valid identity number, so nobody can store it as one', () => {
    assert.equal(isValidTurkishIdentityNumber(UNDECLARED_BUYER_IDENTITY), false);
  });

  it('only the product branch of job checkout uses it; change orders do not', () => {
    assert.match(
      src('iyzico_checkout.ts'),
      /checkoutIdentityNumber\(\s*await readCustomerIdentityNumber\(uid, user[^)]*\),\s*productOrder,?\s*\)/,
    );
    // An empty answer (a service job without a number) still stops at the same KYC error.
    assert.match(src('iyzico_checkout.ts'), /required\(\s*\{\s*identityNumber: checkoutIdentityNumber\(/);
    assert.match(src('iyzico_checkout.ts'), /const productOrder = isProductInstallJob\(job\)/);
    assert.doesNotMatch(src('change_order_checkout.ts'), /checkoutIdentityNumber|UNDECLARED_BUYER/);
    // The placeholder is written nowhere: only the checkout request carries it.
    assert.doesNotMatch(src('customer_payment_identity.ts'), /UNDECLARED_BUYER|checkoutIdentityNumber/);
  });
});
