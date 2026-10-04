import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldFilterByTestRun } from './crm_workspace';

// Regression: getAgentCrmDashboardHandler / listCrmCasesHandler /
// listCrmTasksHandler / reassignSuspendedAgentWorkHandler /
// getSupervisorCrmSnapshotHandler used to always append
// `.where('testRunId', '==', testRunId)`. For a live staff member,
// ctx.testRunId resolves to '' (empty string), while live crm_cases/
// crm_tasks documents store testRunId as null (or, from one writer, ''),
// depending on which handler created them. Firestore's exact-match filter
// never matches across null/''/missing, so every live CRM case and task
// was silently invisible on every dashboard, queue, and supervisor screen.
test('live environment never filters by testRunId, regardless of its value', () => {
  assert.equal(shouldFilterByTestRun('live', ''), false);
  assert.equal(shouldFilterByTestRun('live', 'run-a'), false);
});

test('sandbox environment filters by testRunId only when one is present', () => {
  assert.equal(shouldFilterByTestRun('sandbox', 'run-a'), true);
  assert.equal(shouldFilterByTestRun('sandbox', ''), false);
});
