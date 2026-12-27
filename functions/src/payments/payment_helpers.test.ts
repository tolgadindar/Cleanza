import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { paymentReturnPage } from './iyzico_callback';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'payments', 'payment_helpers.ts'), 'utf8');
const callbackSrc = readFileSync(join(root, 'src', 'payments', 'iyzico_callback.ts'), 'utf8');

describe('P1: real corporate payment reconciles its budget reservation with the actual paid amount', () => {
  it('applyPaidJobSideEffects consumes the reservation for corporate jobs, guarded by the same already-paid idempotency check', () => {
    const body = src.slice(
      src.indexOf('export async function applyPaidJobSideEffects'),
      src.indexOf('async function consumeCorporateBudgetReservation'),
    );
    assert.match(body, /if \(\s*\n\s*job\?\.isPaid === true/);
    assert.match(body, /if \(job\?\.organizationId\) \{/);
    assert.match(body, /consumeCorporateBudgetReservation\(\{/);
  });

  it('replaces the reservation amount with the real paid gross amount and marks it consumed', () => {
    const body = src.slice(
      src.indexOf('async function consumeCorporateBudgetReservation'),
      src.indexOf('async function acceptOfferAfterPayment'),
    );
    assert.match(body, /status: 'consumed'/);
    assert.match(body, /amount: finalAmount/);
    assert.match(body, /`bres_\$\{jobId\}`/);
  });

  it('the iyzico webhook passes the real gross amount (not just providerAmount) through to the side-effect applier', () => {
    assert.match(callbackSrc, /amount: Number\(intent\.grossMinor\) \/ 100/);
  });
});

describe('page shown after an iyzico payment', () => {
  it('opens the customer web app, where the payer is signed in, not the main site', () => {
    for (const ok of [true, false]) {
      const html = paymentReturnPage(ok);
      assert.match(html, /href="https:\/\/cleanza\.com\.tr\/takip"/);
      assert.doesNotMatch(html, /http-equiv="refresh"/);
      assert.match(html, /uygulamaya dönün/);
    }
  });
});
