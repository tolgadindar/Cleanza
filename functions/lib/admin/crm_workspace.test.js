"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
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
