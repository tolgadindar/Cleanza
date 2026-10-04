import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluateProviderClosure, ProviderClosureFacts } from './provider_capability_admin';

const base: ProviderClosureFacts = {
  mode: 'close',
  user: { isProvider: true },
  isSelf: false,
  hasStaffDoc: false,
  openJobCount: 0,
  hasProviderJobs: false,
  hasCustomerJobs: false,
  hasOffers: false,
  hasPayments: false,
  hasVouchers: false,
  hasSubMerchant: false,
};

describe('evaluateProviderClosure', () => {
  it('closes a clean usta account and disables sign-in', () => {
    assert.deepEqual(evaluateProviderClosure(base), { ok: true, disableSignIn: true });
  });

  it('keeps sign-in when the usta is also a customer with history', () => {
    assert.deepEqual(evaluateProviderClosure({ ...base, hasCustomerJobs: true }), { ok: true, disableSignIn: false });
  });

  it('refuses unknown accounts, self, staff and team members', () => {
    assert.equal(evaluateProviderClosure({ ...base, user: undefined }).ok, false);
    assert.equal(evaluateProviderClosure({ ...base, user: { isProvider: false } }).ok, false);
    assert.equal(evaluateProviderClosure({ ...base, isSelf: true }).ok, false);
    assert.equal(evaluateProviderClosure({ ...base, hasStaffDoc: true }).ok, false);
    assert.equal(evaluateProviderClosure({ ...base, user: { isProvider: true, isCleanzaInternalTeam: true } }).ok, false);
  });

  it('refuses while a job is in progress', () => {
    assert.equal(evaluateProviderClosure({ ...base, openJobCount: 1 }).ok, false);
    assert.equal(evaluateProviderClosure({ ...base, user: { isProvider: true, activeJobId: 'j1' } }).ok, false);
    assert.equal(evaluateProviderClosure({ ...base, user: { isProvider: true, isLockedByActiveJob: true } }).ok, false);
  });

  it('permanent delete is only for accounts without any history', () => {
    assert.deepEqual(evaluateProviderClosure({ ...base, mode: 'delete' }), { ok: true, disableSignIn: true });
    for (const history of [
      { hasProviderJobs: true },
      { hasOffers: true },
      { hasPayments: true },
      { hasVouchers: true },
      { hasSubMerchant: true },
      { hasCustomerJobs: true },
    ]) {
      assert.equal(evaluateProviderClosure({ ...base, mode: 'delete', ...history }).ok, false);
    }
  });
});
