"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const agent_activity_report_1 = require("./agent_activity_report");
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
(0, node_test_1.default)('applyRowToTotals counts provider account decisions', () => {
    const t = totals();
    (0, agent_activity_report_1.applyRowToTotals)(t, { eventType: 'provider_account_status_changed', actorUid: 'a', status: 'approved', isTestData: false });
    (0, agent_activity_report_1.applyRowToTotals)(t, { eventType: 'provider_account_status_changed', actorUid: 'a', status: 'rejected', isTestData: false });
    (0, agent_activity_report_1.applyRowToTotals)(t, { eventType: 'provider_account_status_changed', actorUid: 'a', status: 'suspended', isTestData: false });
    strict_1.default.deepEqual({ approved: t.approved, rejected: t.rejected, suspended: t.suspended }, { approved: 1, rejected: 1, suspended: 1 });
});
(0, node_test_1.default)('applyRowToTotals counts capability and document reviews separately', () => {
    const t = totals();
    (0, agent_activity_report_1.applyRowToTotals)(t, { eventType: 'provider_capability_status_changed', actorUid: 'a', status: 'approved', isTestData: false });
    (0, agent_activity_report_1.applyRowToTotals)(t, { eventType: 'provider_capability_status_changed', actorUid: 'a', status: 'rejected', isTestData: false });
    (0, agent_activity_report_1.applyRowToTotals)(t, { eventType: 'verification_document_status_changed', actorUid: 'a', status: 'approved', isTestData: false });
    strict_1.default.deepEqual({ capabilityApproved: t.capabilityApproved, capabilityRejected: t.capabilityRejected, docApproved: t.docApproved }, { capabilityApproved: 1, capabilityRejected: 1, docApproved: 1 });
});
(0, node_test_1.default)('applyRowToTotals ignores unknown event types without throwing', () => {
    const t = totals();
    strict_1.default.doesNotThrow(() => (0, agent_activity_report_1.applyRowToTotals)(t, { eventType: 'something_else', actorUid: 'a', isTestData: false }));
    strict_1.default.deepEqual(t, totals());
});
(0, node_test_1.default)('filterRealRows excludes sandbox test-account rows from the owner report', () => {
    const rows = [
        { eventType: 'provider_account_status_changed', actorUid: 'a', status: 'approved', isTestData: false },
        { eventType: 'provider_account_status_changed', actorUid: 'a', status: 'approved', isTestData: true },
        { eventType: 'provider_account_status_changed', actorUid: '', status: 'approved', isTestData: false },
    ];
    const result = (0, agent_activity_report_1.filterRealRows)(rows);
    strict_1.default.equal(result.length, 1);
    strict_1.default.equal(result[0].isTestData, false);
});
