"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = __importDefault(require("node:test"));
const firestore_1 = require("firebase-admin/firestore");
const crm_workspace_1 = require("./crm_workspace");
// Regression: getAgentCrmDashboardHandler / listCrmCasesHandler /
// listCrmTasksHandler / reassignSuspendedAgentWorkHandler /
// getSupervisorCrmSnapshotHandler used to always append
// `.where('testRunId', '==', testRunId)`. For a live staff member,
// ctx.testRunId resolves to '' (empty string), while live crm_cases/
// crm_tasks documents store testRunId as null (or, from one writer, ''),
// depending on which handler created them. Firestore's exact-match filter
// never matches across null/''/missing, so every live CRM case and task
// was silently invisible on every dashboard, queue, and supervisor screen.
(0, node_test_1.default)('live environment never filters by testRunId, regardless of its value', () => {
    strict_1.default.equal((0, crm_workspace_1.shouldFilterByTestRun)('live', ''), false);
    strict_1.default.equal((0, crm_workspace_1.shouldFilterByTestRun)('live', 'run-a'), false);
});
(0, node_test_1.default)('sandbox environment filters by testRunId only when one is present', () => {
    strict_1.default.equal((0, crm_workspace_1.shouldFilterByTestRun)('sandbox', 'run-a'), true);
    strict_1.default.equal((0, crm_workspace_1.shouldFilterByTestRun)('sandbox', ''), false);
});
// 2026-12-13 12:00 in Turkiye (UTC+3).
const NOW = Date.UTC(2026, 11, 13, 9, 0, 0);
const HOUR = 60 * 60 * 1000;
const ts = (ms) => firestore_1.Timestamp.fromMillis(ms);
const row = (id, data) => ({ id, data: { taskId: id, status: 'open', ...data } });
const ids = (rows) => rows.map((r) => r.id);
const TASKS = [
    row('late_unassigned', { dueAt: ts(NOW - 30 * HOUR), assignedAgentId: '' }),
    row('late_no_field', { dueAt: ts(NOW - 50 * HOUR) }),
    row('late_null', { dueAt: ts(NOW - 2 * HOUR), assignedAgentId: null }),
    row('today_mine', { dueAt: ts(NOW + 3 * HOUR), assignedAgentId: 'me' }),
    row('next_week_other', { dueAt: ts(NOW + 7 * 24 * HOUR), assignedAgentId: 'other' }),
    row('no_due_mine', { assignedAgentId: 'me', createdAt: ts(NOW - HOUR) }),
    row('done_mine', { status: 'completed', dueAt: ts(NOW - 90 * HOUR), assignedAgentId: 'me', completedAt: ts(NOW - 80 * HOUR) }),
    row('done_late', { status: 'completed', dueAt: ts(NOW - 10 * HOUR), assignedAgentId: 'other', completedAt: ts(NOW - HOUR) }),
];
(0, node_test_1.default)('crmTimeMs reads every stored shape of a time', () => {
    strict_1.default.equal((0, crm_workspace_1.crmTimeMs)(ts(NOW)), NOW);
    strict_1.default.equal((0, crm_workspace_1.crmTimeMs)(new Date(NOW)), NOW);
    strict_1.default.equal((0, crm_workspace_1.crmTimeMs)(NOW), NOW);
    strict_1.default.equal((0, crm_workspace_1.crmTimeMs)(new Date(NOW).toISOString()), NOW);
    // What sanitizeCrmProjection leaves of a Timestamp.
    strict_1.default.equal((0, crm_workspace_1.crmTimeMs)((0, crm_workspace_1.sanitizeCrmProjection)({ dueAt: ts(NOW) }).dueAt), NOW);
    strict_1.default.equal((0, crm_workspace_1.crmTimeMs)({ seconds: NOW / 1000 }), NOW);
    for (const empty of [null, undefined, '', 'yarin', {}, Number.NaN])
        strict_1.default.equal((0, crm_workspace_1.crmTimeMs)(empty), null);
});
(0, node_test_1.default)('overdue is found on raw Timestamps (the list used to filter after sanitizing and was always empty)', () => {
    const sanitized = (0, crm_workspace_1.sanitizeCrmProjection)({ dueAt: ts(NOW - HOUR) });
    strict_1.default.equal(typeof sanitized.dueAt.toDate, 'undefined', 'sanitize drops toDate');
    strict_1.default.deepEqual(ids((0, crm_workspace_1.filterTasksForView)(TASKS, 'overdue', 'me', NOW)), ['late_no_field', 'late_unassigned', 'late_null']);
    strict_1.default.equal(TASKS.filter((t) => (0, crm_workspace_1.isTaskOverdue)(t.data, NOW)).length, 3, 'the badge counts the same rows');
});
(0, node_test_1.default)('a completed task is never overdue, and a task without a due date is not overdue', () => {
    strict_1.default.equal((0, crm_workspace_1.isTaskOverdue)({ status: 'completed', dueAt: ts(NOW - HOUR) }, NOW), false);
    strict_1.default.equal((0, crm_workspace_1.isTaskOverdue)({ status: 'open' }, NOW), false);
    strict_1.default.equal((0, crm_workspace_1.isTaskOverdue)({ status: 'open', dueAt: ts(NOW + HOUR) }, NOW), false);
});
(0, node_test_1.default)('"all" lists every unfinished task, overdue first, no due date last', () => {
    strict_1.default.deepEqual(ids((0, crm_workspace_1.filterTasksForView)(TASKS, 'all', 'me', NOW)), [
        'late_no_field', 'late_unassigned', 'late_null', 'today_mine', 'next_week_other', 'no_due_mine',
    ]);
});
(0, node_test_1.default)('"unassigned" catches an empty, null or missing assignee (an == "" query missed the last two)', () => {
    strict_1.default.deepEqual(ids((0, crm_workspace_1.filterTasksForView)(TASKS, 'unassigned', 'me', NOW)), ['late_no_field', 'late_unassigned', 'late_null']);
});
(0, node_test_1.default)('"mine" is only my tasks, unfinished first', () => {
    strict_1.default.deepEqual(ids((0, crm_workspace_1.filterTasksForView)(TASKS, 'mine', 'me', NOW)), ['today_mine', 'no_due_mine', 'done_mine']);
});
(0, node_test_1.default)('"today" is the Turkiye calendar day', () => {
    strict_1.default.deepEqual(ids((0, crm_workspace_1.filterTasksForView)(TASKS, 'today', 'me', NOW)), ['late_null', 'today_mine', 'done_late']);
    // 13 Dec 00:30 TR is still 12 Dec in UTC: it belongs to the 13th.
    const justAfterMidnight = [row('early', { dueAt: ts(Date.UTC(2026, 11, 12, 21, 30)) }), row('yesterday', { dueAt: ts(Date.UTC(2026, 11, 12, 20, 30)) })];
    strict_1.default.deepEqual(ids((0, crm_workspace_1.filterTasksForView)(justAfterMidnight, 'today', 'me', NOW)), ['early']);
});
(0, node_test_1.default)('"completed" lists the latest completion first; an unknown view keeps every row', () => {
    strict_1.default.deepEqual(ids((0, crm_workspace_1.filterTasksForView)(TASKS, 'completed', 'me', NOW)), ['done_late', 'done_mine']);
    strict_1.default.equal((0, crm_workspace_1.filterTasksForView)(TASKS, 'something_else', 'me', NOW).length, TASKS.length);
});
(0, node_test_1.default)('filterTasksForView does not reorder the caller\'s array', () => {
    const before = ids(TASKS);
    (0, crm_workspace_1.filterTasksForView)(TASKS, 'all', 'me', NOW);
    strict_1.default.deepEqual(ids(TASKS), before);
});
(0, node_test_1.default)('cases: open first, then the newest, cut to the page after ordering', () => {
    const cases = [
        { id: 'closed_new', data: { status: 'resolved', createdAt: ts(NOW) } },
        { id: 'open_old', data: { status: 'new', createdAt: ts(NOW - 90 * HOUR) } },
        { id: 'closed_old', data: { status: 'closed', createdAt: ts(NOW - 99 * HOUR) } },
        { id: 'open_new', data: { status: 'waiting_for_customer', createdAt: ts(NOW - HOUR) } },
        { id: 'open_no_date', data: { status: 'in_progress' } },
    ];
    strict_1.default.deepEqual(ids((0, crm_workspace_1.orderCasesForList)(cases, 200)), ['open_new', 'open_old', 'open_no_date', 'closed_new', 'closed_old']);
    strict_1.default.deepEqual(ids((0, crm_workspace_1.orderCasesForList)(cases, 2)), ['open_new', 'open_old'], 'the page never drops an open case for a closed one');
});
(0, node_test_1.default)('the dashboard and both lists no longer read an unordered page of 50', () => {
    const source = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'admin', 'crm_workspace.ts'), 'utf8');
    const body = (name) => {
        const start = source.indexOf(`export async function ${name}(`);
        strict_1.default.ok(start >= 0, name);
        return source.slice(start, source.indexOf('\nexport async function ', start + 1));
    };
    const dashboard = body('getAgentCrmDashboardHandler');
    strict_1.default.ok(!dashboard.includes('.limit(MAX_PAGE)'), 'dashboard counters scan every row');
    strict_1.default.equal(dashboard.split('.limit(COUNT_SCAN_LIMIT)').length - 1, 2);
    strict_1.default.ok(dashboard.includes('isTaskOverdue('), 'badge and list share one overdue rule');
    for (const name of ['listCrmCasesHandler', 'listCrmTasksHandler']) {
        const text = body(name);
        strict_1.default.ok(text.includes('.limit(LIST_SCAN_LIMIT)'), `${name} reads before it orders`);
        strict_1.default.ok(!text.includes('.limit(limit).get()'), `${name} must not cut before ordering`);
    }
    const tasks = body('listCrmTasksHandler');
    strict_1.default.ok(tasks.indexOf('filterTasksForView(') < tasks.indexOf('sanitizeCrmProjection('), 'filter raw documents, then sanitize');
});
