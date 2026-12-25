import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { Timestamp } from 'firebase-admin/firestore';
import {
  crmTimeMs,
  filterTasksForView,
  isTaskOverdue,
  orderCasesForList,
  sanitizeCrmProjection,
  shouldFilterByTestRun,
} from './crm_workspace';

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

// ---------------------------------------------------------------------------
// Red team 2026-12-13: "rozet gorunuyor, tiklayinca o islere ulasamiyoruz".
// Live: 23 open crm_tasks, 22 overdue, none assigned; the badge said 22 while
// "Gecikenler", "Bugun" and "Benim Gorevlerim" were all empty.
// ---------------------------------------------------------------------------

type Row = { id: string; data: Record<string, unknown> };

// 2026-12-13 12:00 in Turkiye (UTC+3).
const NOW = Date.UTC(2026, 11, 13, 9, 0, 0);
const HOUR = 60 * 60 * 1000;
const ts = (ms: number) => Timestamp.fromMillis(ms);
const row = (id: string, data: Record<string, unknown>): Row => ({ id, data: { taskId: id, status: 'open', ...data } });
const ids = (rows: Row[]) => rows.map((r) => r.id);

const TASKS: Row[] = [
  row('late_unassigned', { dueAt: ts(NOW - 30 * HOUR), assignedAgentId: '' }),
  row('late_no_field', { dueAt: ts(NOW - 50 * HOUR) }),
  row('late_null', { dueAt: ts(NOW - 2 * HOUR), assignedAgentId: null }),
  row('today_mine', { dueAt: ts(NOW + 3 * HOUR), assignedAgentId: 'me' }),
  row('next_week_other', { dueAt: ts(NOW + 7 * 24 * HOUR), assignedAgentId: 'other' }),
  row('no_due_mine', { assignedAgentId: 'me', createdAt: ts(NOW - HOUR) }),
  row('done_mine', { status: 'completed', dueAt: ts(NOW - 90 * HOUR), assignedAgentId: 'me', completedAt: ts(NOW - 80 * HOUR) }),
  row('done_late', { status: 'completed', dueAt: ts(NOW - 10 * HOUR), assignedAgentId: 'other', completedAt: ts(NOW - HOUR) }),
];

test('crmTimeMs reads every stored shape of a time', () => {
  assert.equal(crmTimeMs(ts(NOW)), NOW);
  assert.equal(crmTimeMs(new Date(NOW)), NOW);
  assert.equal(crmTimeMs(NOW), NOW);
  assert.equal(crmTimeMs(new Date(NOW).toISOString()), NOW);
  // What sanitizeCrmProjection leaves of a Timestamp.
  assert.equal(crmTimeMs(sanitizeCrmProjection({ dueAt: ts(NOW) }).dueAt), NOW);
  assert.equal(crmTimeMs({ seconds: NOW / 1000 }), NOW);
  for (const empty of [null, undefined, '', 'yarin', {}, Number.NaN]) assert.equal(crmTimeMs(empty), null);
});

test('overdue is found on raw Timestamps (the list used to filter after sanitizing and was always empty)', () => {
  const sanitized = sanitizeCrmProjection({ dueAt: ts(NOW - HOUR) });
  assert.equal(typeof (sanitized.dueAt as { toDate?: unknown }).toDate, 'undefined', 'sanitize drops toDate');
  assert.deepEqual(ids(filterTasksForView(TASKS, 'overdue', 'me', NOW)), ['late_no_field', 'late_unassigned', 'late_null']);
  assert.equal(TASKS.filter((t) => isTaskOverdue(t.data, NOW)).length, 3, 'the badge counts the same rows');
});

test('a completed task is never overdue, and a task without a due date is not overdue', () => {
  assert.equal(isTaskOverdue({ status: 'completed', dueAt: ts(NOW - HOUR) }, NOW), false);
  assert.equal(isTaskOverdue({ status: 'open' }, NOW), false);
  assert.equal(isTaskOverdue({ status: 'open', dueAt: ts(NOW + HOUR) }, NOW), false);
});

test('"all" lists every unfinished task, overdue first, no due date last', () => {
  assert.deepEqual(ids(filterTasksForView(TASKS, 'all', 'me', NOW)), [
    'late_no_field', 'late_unassigned', 'late_null', 'today_mine', 'next_week_other', 'no_due_mine',
  ]);
});

test('"unassigned" catches an empty, null or missing assignee (an == "" query missed the last two)', () => {
  assert.deepEqual(ids(filterTasksForView(TASKS, 'unassigned', 'me', NOW)), ['late_no_field', 'late_unassigned', 'late_null']);
});

test('"mine" is only my tasks, unfinished first', () => {
  assert.deepEqual(ids(filterTasksForView(TASKS, 'mine', 'me', NOW)), ['today_mine', 'no_due_mine', 'done_mine']);
});

test('"today" is the Turkiye calendar day', () => {
  assert.deepEqual(ids(filterTasksForView(TASKS, 'today', 'me', NOW)), ['late_null', 'today_mine', 'done_late']);
  // 13 Dec 00:30 TR is still 12 Dec in UTC: it belongs to the 13th.
  const justAfterMidnight = [row('early', { dueAt: ts(Date.UTC(2026, 11, 12, 21, 30)) }), row('yesterday', { dueAt: ts(Date.UTC(2026, 11, 12, 20, 30)) })];
  assert.deepEqual(ids(filterTasksForView(justAfterMidnight, 'today', 'me', NOW)), ['early']);
});

test('"completed" lists the latest completion first; an unknown view keeps every row', () => {
  assert.deepEqual(ids(filterTasksForView(TASKS, 'completed', 'me', NOW)), ['done_late', 'done_mine']);
  assert.equal(filterTasksForView(TASKS, 'something_else', 'me', NOW).length, TASKS.length);
});

test('filterTasksForView does not reorder the caller\'s array', () => {
  const before = ids(TASKS);
  filterTasksForView(TASKS, 'all', 'me', NOW);
  assert.deepEqual(ids(TASKS), before);
});

test('cases: open first, then the newest, cut to the page after ordering', () => {
  const cases: Row[] = [
    { id: 'closed_new', data: { status: 'resolved', createdAt: ts(NOW) } },
    { id: 'open_old', data: { status: 'new', createdAt: ts(NOW - 90 * HOUR) } },
    { id: 'closed_old', data: { status: 'closed', createdAt: ts(NOW - 99 * HOUR) } },
    { id: 'open_new', data: { status: 'waiting_for_customer', createdAt: ts(NOW - HOUR) } },
    { id: 'open_no_date', data: { status: 'in_progress' } },
  ];
  assert.deepEqual(ids(orderCasesForList(cases, 200)), ['open_new', 'open_old', 'open_no_date', 'closed_new', 'closed_old']);
  assert.deepEqual(ids(orderCasesForList(cases, 2)), ['open_new', 'open_old'], 'the page never drops an open case for a closed one');
});

test('the dashboard and both lists no longer read an unordered page of 50', () => {
  const source = readFileSync(join(__dirname, '..', '..', 'src', 'admin', 'crm_workspace.ts'), 'utf8');
  const body = (name: string) => {
    const start = source.indexOf(`export async function ${name}(`);
    assert.ok(start >= 0, name);
    return source.slice(start, source.indexOf('\nexport async function ', start + 1));
  };
  const dashboard = body('getAgentCrmDashboardHandler');
  assert.ok(!dashboard.includes('.limit(MAX_PAGE)'), 'dashboard counters scan every row');
  assert.equal(dashboard.split('.limit(COUNT_SCAN_LIMIT)').length - 1, 2);
  assert.ok(dashboard.includes('isTaskOverdue('), 'badge and list share one overdue rule');
  for (const name of ['listCrmCasesHandler', 'listCrmTasksHandler']) {
    const text = body(name);
    assert.ok(text.includes('.limit(LIST_SCAN_LIMIT)'), `${name} reads before it orders`);
    assert.ok(!text.includes('.limit(limit).get()'), `${name} must not cut before ordering`);
  }
  const tasks = body('listCrmTasksHandler');
  assert.ok(tasks.indexOf('filterTasksForView(') < tasks.indexOf('sanitizeCrmProjection('), 'filter raw documents, then sanitize');
});
