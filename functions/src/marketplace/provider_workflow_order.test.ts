/**
 * Phase 05: provider field step order contract.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isProviderAdvanceAllowed,
  isProviderAdvanceIdempotent,
} from './provider_workflow_order';

describe('provider workflow order', () => {
  it('allows depart from payment_received', () => {
    assert.equal(
      isProviderAdvanceAllowed('on_the_way', 'payment_received'),
      true,
    );
  });

  it('allows arrive only from on_the_way', () => {
    assert.equal(
      isProviderAdvanceAllowed('arrived', 'provider_on_the_way'),
      true,
    );
    assert.equal(isProviderAdvanceAllowed('arrived', 'payment_received'), false);
  });

  it('allows start only from arrived (Başladım after Ulaştım)', () => {
    assert.equal(isProviderAdvanceAllowed('started', 'provider_arrived'), true);
    assert.equal(
      isProviderAdvanceAllowed('started', 'provider_on_the_way'),
      false,
    );
  });

  it('denies out-of-order after otp_pending', () => {
    for (const step of ['on_the_way', 'arrived', 'started', 'completed'] as const) {
      assert.equal(isProviderAdvanceAllowed(step, 'otp_pending'), false, step);
      assert.equal(isProviderAdvanceAllowed(step, 'completed'), false, step);
    }
  });

  it('treats already-at-target as idempotent', () => {
    assert.equal(
      isProviderAdvanceIdempotent('on_the_way', 'provider_on_the_way'),
      true,
    );
  });
});
