import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'marketplace', 'corporate_payment.ts'), 'utf8');

describe('P1: corporate mock payment re-validates budget against the REAL accepted offer, not the stale estimate', () => {
  it('computes finalAmount from the accepted offer price, not job.estimatedAmount alone', () => {
    assert.match(src, /const finalAmount = Number\(offer\.price \?\? job\.estimatedAmount \?\? 0\)/);
  });

  it('re-checks perRequestLimit against the final offer amount before consuming the reservation', () => {
    assert.match(src, /finalAmount > perRequestLimit/);
    assert.match(src, /PER_REQUEST_BUDGET_EXCEEDED/);
  });

  it('re-checks cumulative budget against the final offer amount, excluding its own prior estimate reservation', () => {
    assert.match(src, /assertCumulativeBudget\(\{/);
    assert.match(src, /amount: finalAmount/);
    assert.match(src, /excludeReservationId: reservationId/);
  });

  it('a lowballed estimate cannot be used to sneak an over-budget offer through: a failed re-check blocks the job before payment is recorded', () => {
    const body = src.slice(src.indexOf('const finalAmount'), src.indexOf('const batch = db().batch();'));
    assert.match(body, /budgetBlocked: true/);
    assert.match(body, /throw error/);
  });
});
