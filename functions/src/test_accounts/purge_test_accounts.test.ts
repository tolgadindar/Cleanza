import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PROTECTED_SUPER_ADMIN_UID } from '../admin/staff_permissions';
import { evaluateTestAccountPurge, PurgeFacts } from './purge_test_accounts';

const base: PurgeFacts = {
  uid: 'u1',
  user: { isTestAccount: true },
  callerUid: 'caller',
  hasStaffDoc: false,
  hasRealActivity: false,
};

describe('evaluateTestAccountPurge', () => {
  it('accepts accounts that carry a server-written test marker', () => {
    assert.equal(evaluateTestAccountPurge(base).eligible, true);
    assert.equal(evaluateTestAccountPurge({ ...base, user: { isTestData: true } }).eligible, true);
  });

  it('never accepts an account without a test marker', () => {
    assert.equal(evaluateTestAccountPurge({ ...base, user: { isProvider: true } }).eligible, false);
    assert.equal(evaluateTestAccountPurge({ ...base, user: { isTestAccount: false, isTestData: false } }).eligible, false);
  });

  it('protects the owner, the caller, staff, team members and real activity', () => {
    assert.equal(evaluateTestAccountPurge({ ...base, uid: PROTECTED_SUPER_ADMIN_UID }).eligible, false);
    assert.equal(evaluateTestAccountPurge({ ...base, uid: 'caller' }).eligible, false);
    assert.equal(evaluateTestAccountPurge({ ...base, hasStaffDoc: true }).eligible, false);
    assert.equal(
      evaluateTestAccountPurge({ ...base, user: { isTestAccount: true, isCleanzaInternalTeam: true } }).eligible,
      false,
    );
    assert.equal(evaluateTestAccountPurge({ ...base, hasRealActivity: true }).eligible, false);
  });
});
