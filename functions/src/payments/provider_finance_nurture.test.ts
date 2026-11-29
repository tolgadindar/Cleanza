import assert from 'node:assert/strict';
import test from 'node:test';
import { isProviderApproved } from './provider_finance_nurture';

test('isProviderApproved recognizes the canonical boolean flag', () => {
  assert.equal(isProviderApproved({ isProviderApproved: true }), true);
});

test('isProviderApproved recognizes the canonical status string', () => {
  assert.equal(isProviderApproved({ providerStatus: 'approved' }), true);
});

test('isProviderApproved rejects pending/rejected/suspended providers', () => {
  assert.equal(isProviderApproved({ providerStatus: 'pending_review' }), false);
  assert.equal(isProviderApproved({ providerStatus: 'rejected' }), false);
  assert.equal(isProviderApproved({}), false);
});
