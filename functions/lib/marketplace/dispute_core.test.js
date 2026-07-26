"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const dispute_core_1 = require("./dispute_core");
(0, node_test_1.describe)('dispute core', () => {
    (0, node_test_1.it)('warranty starts only after valid closure', () => {
        const open = (0, dispute_core_1.computeWarrantyState)({ job: { status: 'in_progress' } });
        strict_1.default.equal(open.state, 'not_applicable');
        const closed = (0, dispute_core_1.computeWarrantyState)({
            job: { status: 'completed', completedAt: new Date().toISOString() },
        });
        strict_1.default.equal(closed.state, 'active');
        strict_1.default.equal((0, dispute_core_1.isJobValidlyClosed)({ status: 'completed', completedAt: new Date() }), true);
    });
    (0, node_test_1.it)('expired warranty handled correctly', () => {
        const old = new Date(Date.now() - 120 * 86400000);
        const calc = (0, dispute_core_1.computeWarrantyState)({
            job: { status: 'completed', completedAt: old.toISOString() },
            now: new Date(),
        });
        strict_1.default.equal(calc.state, 'expired');
        strict_1.default.equal(calc.withinClaimWindow, false);
    });
    (0, node_test_1.it)('dedupes duplicate claim keys', () => {
        const a = (0, dispute_core_1.duplicateClaimKey)('job1', 'cust1', 'poor_quality');
        const b = (0, dispute_core_1.duplicateClaimKey)('job1', 'cust1', 'poor_quality');
        const c = (0, dispute_core_1.duplicateClaimKey)('job1', 'cust1', 'other');
        strict_1.default.equal(a, b);
        strict_1.default.notEqual(a, c);
    });
    (0, node_test_1.it)('open allegation does not auto trust', () => {
        strict_1.default.equal((0, dispute_core_1.shouldRecordTrustOnOpenAllegation)(), false);
    });
    (0, node_test_1.it)('provider fault decision maps to one trust event', () => {
        strict_1.default.equal((0, dispute_core_1.trustEventForDecision)('provider_fault', 'partial_refund_approved'), 'complaint_upheld');
        strict_1.default.equal((0, dispute_core_1.trustEventForDecision)('customer_fault', 'claim_rejected'), 'complaint_rejected');
    });
    (0, node_test_1.it)('rejected complaint does not penalize provider', () => {
        strict_1.default.equal((0, dispute_core_1.trustEventForDecision)('no_fault', 'claim_rejected'), 'complaint_rejected');
    });
    (0, node_test_1.it)('critical damage requires manual decision path', () => {
        strict_1.default.equal((0, dispute_core_1.requiresManualDecisionForSeverity)('critical'), true);
        strict_1.default.equal((0, dispute_core_1.requiresManualDecisionForSeverity)('minor'), false);
    });
    (0, node_test_1.it)('high value refund requires supervisor threshold', () => {
        strict_1.default.equal((0, dispute_core_1.requiresSupervisorForRefund)(600000, 500000), true);
        strict_1.default.equal((0, dispute_core_1.requiresSupervisorForRefund)(100000, 500000), false);
    });
    (0, node_test_1.it)('sanitizes internal fields from projection', () => {
        const out = (0, dispute_core_1.sanitizeDisputeProjection)({
            status: 'opened',
            trustScore: 42,
            fraudFlags: ['x'],
            iban: 'TR00',
        });
        strict_1.default.equal(out.status, 'opened');
        strict_1.default.equal(out.trustScore, undefined);
        strict_1.default.equal(out.fraudFlags, undefined);
        strict_1.default.equal(out.iban, undefined);
    });
    (0, node_test_1.it)('validates dispute status transitions', () => {
        strict_1.default.equal((0, dispute_core_1.canTransitionDisputeStatus)('opened', 'triage'), true);
        strict_1.default.equal((0, dispute_core_1.canTransitionDisputeStatus)('closed', 'opened'), false);
        strict_1.default.equal((0, dispute_core_1.canTransitionDisputeStatus)('closed', 'reopened'), true);
    });
});
