import assert from 'node:assert/strict';
import test from 'node:test';
import { isActiveProvider, isEligibleNormalProvider } from './provider_match_helpers';

test('isActiveProvider: an approved provider that never set isActive stays active (regression: live provider-not-approved false rejection)', () => {
  // Reproduces the exact production diagnostic: providerStatus='approved',
  // status='approved', isActive=undefined (field never set). The old code
  // (`parseTruthy(provider.isActive) === false`) treated "missing" the same
  // as "explicitly false" and rejected every provider that predates this
  // field — blocking all real offer submissions.
  const result = isActiveProvider({
    uid: 'p1',
    providerStatus: 'approved',
    status: 'approved',
    isProviderApproved: true,
  });
  assert.equal(result, true);
});

test('isActiveProvider: explicit isActive=false still deactivates', () => {
  const result = isActiveProvider({
    uid: 'p1',
    providerStatus: 'approved',
    isProviderApproved: true,
    isActive: false,
  });
  assert.equal(result, false);
});

test('isActiveProvider: status=suspended still deactivates regardless of isActive', () => {
  const result = isActiveProvider({
    uid: 'p1',
    providerStatus: 'approved',
    isProviderApproved: true,
    status: 'suspended',
    isActive: true,
  });
  assert.equal(result, false);
});

test('isActiveProvider: explicit isActive=true stays active', () => {
  const result = isActiveProvider({
    uid: 'p1',
    providerStatus: 'approved',
    isProviderApproved: true,
    isActive: true,
  });
  assert.equal(result, true);
});

test('isEligibleNormalProvider: full live-production shape (approved, documents/interview confirmed, isActive unset) is eligible', () => {
  const result = isEligibleNormalProvider({
    uid: 'p1',
    providerStatus: 'approved',
    isProviderApproved: true,
    interviewCompleted: true,
    documentsApproved: true,
  });
  assert.equal(result, true);
});
