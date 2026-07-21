'use strict';

const LEGACY_MEMBER_EMAIL = 'phase11.active.member@cleanza.com.tr';

function freshLive4MemberEmail(testRunId) {
  const safeRunId = String(testRunId || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
  if (!safeRunId) throw new Error('A nonempty testRunId is required.');
  return `phase11.live4.${safeRunId}@cleanza.com.tr`;
}

function freshLive4MemberFields(testRunId) {
  if (!String(testRunId || '').trim()) {
    throw new Error('A nonempty testRunId is required.');
  }
  return {
    fullName: 'Phase 11 LIVE4 Member',
    displayName: 'Phase 11 LIVE4 Member',
    userType: 'provider',
    isCustomer: false,
    isProvider: true,
    providerStatus: 'approved',
    status: 'approved',
    providerApproved: true,
    isApprovedProvider: true,
    isProviderApproved: true,
    documentsApproved: true,
    trainingCompleted: true,
    interviewCompleted: true,
    interviewApproved: true,
    profileCompleted: true,
    canReceiveJobs: true,
    canSubmitOffers: true,
    canBid: true,
    primaryCategory: 'elektrik',
    serviceCategories: ['elektrik'],
    selectedCategories: ['elektrik'],
    activeTestPersona: 'team_member',
    activeWorkspace: 'team_member',
    isTestAccount: true,
    isSuperTestAccount: true,
    isTestData: true,
    testRunId,
    activeSuperTestRunId: testRunId,
  };
}

function assertFreshLive4MemberTarget({ email, testRunId, fields }) {
  if (email !== freshLive4MemberEmail(testRunId)) {
    throw new Error('Refusing to patch a non-run-scoped LIVE4 member.');
  }
  const expected = freshLive4MemberFields(testRunId);
  for (const key of [
    'isTestAccount',
    'isSuperTestAccount',
    'isTestData',
  ]) {
    if (fields[key] !== true || expected[key] !== true) {
      throw new Error(`Refusing non-isolated LIVE4 member: ${key}`);
    }
  }
  if (fields.activeSuperTestRunId !== testRunId) {
    throw new Error('Refusing mismatched LIVE4 testRunId.');
  }
  return true;
}

module.exports = {
  LEGACY_MEMBER_EMAIL,
  freshLive4MemberEmail,
  freshLive4MemberFields,
  assertFreshLive4MemberTarget,
};
