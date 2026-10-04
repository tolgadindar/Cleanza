import assert from 'node:assert/strict';
import test from 'node:test';
import { applyRowToTotals, filterRealRows } from './agent_activity_report';

function totals() {
  return {
    displayName: 'Funda Çelik',
    approved: 0,
    rejected: 0,
    suspended: 0,
    capabilityApproved: 0,
    capabilityRejected: 0,
    docApproved: 0,
    docRejected: 0,
  };
}

test('applyRowToTotals counts provider account decisions', () => {
  const t = totals();
  applyRowToTotals(t, { eventType: 'provider_account_status_changed', actorUid: 'a', status: 'approved', isTestData: false });
  applyRowToTotals(t, { eventType: 'provider_account_status_changed', actorUid: 'a', status: 'rejected', isTestData: false });
  applyRowToTotals(t, { eventType: 'provider_account_status_changed', actorUid: 'a', status: 'suspended', isTestData: false });
  assert.deepEqual(
    { approved: t.approved, rejected: t.rejected, suspended: t.suspended },
    { approved: 1, rejected: 1, suspended: 1 },
  );
});

test('applyRowToTotals counts capability and document reviews separately', () => {
  const t = totals();
  applyRowToTotals(t, { eventType: 'provider_capability_status_changed', actorUid: 'a', status: 'approved', isTestData: false });
  applyRowToTotals(t, { eventType: 'provider_capability_status_changed', actorUid: 'a', status: 'rejected', isTestData: false });
  applyRowToTotals(t, { eventType: 'verification_document_status_changed', actorUid: 'a', status: 'approved', isTestData: false });
  assert.deepEqual(
    { capabilityApproved: t.capabilityApproved, capabilityRejected: t.capabilityRejected, docApproved: t.docApproved },
    { capabilityApproved: 1, capabilityRejected: 1, docApproved: 1 },
  );
});

test('applyRowToTotals ignores unknown event types without throwing', () => {
  const t = totals();
  assert.doesNotThrow(() => applyRowToTotals(t, { eventType: 'something_else', actorUid: 'a', isTestData: false }));
  assert.deepEqual(t, totals());
});

test('filterRealRows excludes sandbox test-account rows from the owner report', () => {
  const rows = [
    { eventType: 'provider_account_status_changed', actorUid: 'a', status: 'approved', isTestData: false },
    { eventType: 'provider_account_status_changed', actorUid: 'a', status: 'approved', isTestData: true },
    { eventType: 'provider_account_status_changed', actorUid: '', status: 'approved', isTestData: false },
  ];
  const result = filterRealRows(rows);
  assert.equal(result.length, 1);
  assert.equal(result[0].isTestData, false);
});
