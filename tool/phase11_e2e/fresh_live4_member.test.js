'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  LEGACY_MEMBER_EMAIL,
  freshLive4MemberEmail,
  freshLive4MemberFields,
  assertFreshLive4MemberTarget,
} = require('./fresh_live4_member');

test('fresh LIVE4 identity is run-scoped and never the legacy member', () => {
  const email = freshLive4MemberEmail('Fresh_Run-42');
  assert.equal(email, 'phase11.live4.freshrun42@cleanza.com.tr');
  assert.notEqual(email, LEGACY_MEMBER_EMAIL);
});

test('admin fixture patch is restricted to the isolated run-scoped member', () => {
  const testRunId = 'run-42';
  const fields = freshLive4MemberFields(testRunId);
  assert.equal(
    assertFreshLive4MemberTarget({
      email: freshLive4MemberEmail(testRunId),
      testRunId,
      fields,
    }),
    true,
  );
  assert.throws(() =>
    assertFreshLive4MemberTarget({
      email: 'production@example.com',
      testRunId,
      fields,
    }),
  );
  assert.throws(() =>
    assertFreshLive4MemberTarget({
      email: freshLive4MemberEmail(testRunId),
      testRunId,
      fields: { ...fields, isTestData: false },
    }),
  );
});

test('fresh member is isolated, approved, and onboarding-complete', () => {
  const fields = freshLive4MemberFields('run-42');
  assert.equal(fields.userType, 'provider');
  assert.equal(fields.providerStatus, 'approved');
  assert.equal(fields.isProviderApproved, true);
  assert.equal(fields.interviewCompleted, true);
  assert.equal(fields.profileCompleted, true);
  assert.equal(fields.primaryCategory, 'elektrik');
  assert.deepEqual(fields.serviceCategories, ['elektrik']);
  assert.equal(fields.activeTestPersona, 'team_member');
  assert.equal(fields.activeWorkspace, 'team_member');
  assert.equal(fields.activeSuperTestRunId, 'run-42');
  assert.equal(fields.isTestAccount, true);
  assert.equal(fields.isSuperTestAccount, true);
  assert.equal(fields.isTestData, true);
  assert.equal(fields.isProduction, undefined);
});

test('missing testRunId is rejected', () => {
  assert.throws(() => freshLive4MemberEmail(''));
  assert.throws(() => freshLive4MemberFields(''));
});
