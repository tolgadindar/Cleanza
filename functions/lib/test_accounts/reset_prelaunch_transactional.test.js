"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * Unit tests for pre-launch reset classifier and confirmation gate.
 * No live Firebase writes.
 */
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const reset_prelaunch_transactional_1 = require("./reset_prelaunch_transactional");
(0, node_test_1.describe)('prelaunch reset allowlist', () => {
    (0, node_test_1.it)('exports a non-empty server allowlist', () => {
        strict_1.default.ok(reset_prelaunch_transactional_1.PRELAUNCH_TRANSACTIONAL_COLLECTIONS.length > 10);
        const cols = reset_prelaunch_transactional_1.PRELAUNCH_TRANSACTIONAL_COLLECTIONS;
        strict_1.default.ok(cols.includes('jobs'));
        strict_1.default.ok(cols.includes('payments'));
        strict_1.default.ok(!cols.includes('users'));
        strict_1.default.ok(!cols.includes('legalDocumentTemplates'));
    });
});
(0, node_test_1.describe)('classifyTransactionalDoc', () => {
    const testUids = new Set(['super-uid']);
    (0, node_test_1.it)('marks isTestData as safe', () => {
        const r = (0, reset_prelaunch_transactional_1.classifyTransactionalDoc)({ isTestData: true, testRunId: 'r1' }, { collection: 'jobs', testUids });
        strict_1.default.equal(r.classification, 'safe_to_delete');
    });
    (0, node_test_1.it)('marks production as blocked', () => {
        const r = (0, reset_prelaunch_transactional_1.classifyTransactionalDoc)({ isTestData: true, isProduction: true }, { collection: 'jobs', testUids });
        strict_1.default.equal(r.classification, 'blocked');
        strict_1.default.equal(r.reason, 'production_marker');
    });
    (0, node_test_1.it)('blocks real iyzico payments', () => {
        const r = (0, reset_prelaunch_transactional_1.classifyTransactionalDoc)({ paymentProvider: 'iyzico', paymentStatus: 'succeeded' }, { collection: 'payments', testUids });
        strict_1.default.equal(r.classification, 'blocked');
        strict_1.default.equal(r.reason, 'real_payment_provider');
    });
    (0, node_test_1.it)('allows mock payments with isTestData', () => {
        const r = (0, reset_prelaunch_transactional_1.classifyTransactionalDoc)({ isTestData: true, paymentProvider: 'mock', isMockPayment: true }, { collection: 'payments', testUids });
        strict_1.default.equal(r.classification, 'safe_to_delete');
    });
    (0, node_test_1.it)('treats ownership by super-test uid as safe', () => {
        const r = (0, reset_prelaunch_transactional_1.classifyTransactionalDoc)({ customerId: 'super-uid', status: 'in_progress' }, { collection: 'jobs', testUids });
        strict_1.default.equal(r.classification, 'safe_to_delete');
        strict_1.default.equal(r.reason, 'owned_by_test_uid');
    });
    (0, node_test_1.it)('blocks unclassified records', () => {
        const r = (0, reset_prelaunch_transactional_1.classifyTransactionalDoc)({ customerId: 'real-customer', status: 'open' }, { collection: 'jobs', testUids });
        strict_1.default.equal(r.classification, 'blocked');
        strict_1.default.equal(r.reason, 'unclassified');
    });
    (0, node_test_1.it)('marks supertest actor keys as safe', () => {
        const r = (0, reset_prelaunch_transactional_1.classifyTransactionalDoc)({ customerActorKey: 'supertest:customer' }, { collection: 'jobs', testUids });
        strict_1.default.equal(r.classification, 'safe_to_delete');
    });
});
(0, node_test_1.describe)('confirmation gate', () => {
    (0, node_test_1.it)('allows dry-run without token', () => {
        strict_1.default.equal((0, reset_prelaunch_transactional_1.assertConfirmationForExecution)(true, ''), true);
    });
    (0, node_test_1.it)('denies execution without exact token', () => {
        strict_1.default.equal((0, reset_prelaunch_transactional_1.assertConfirmationForExecution)(false, 'yes'), false);
        strict_1.default.equal((0, reset_prelaunch_transactional_1.assertConfirmationForExecution)(false, reset_prelaunch_transactional_1.PRELAUNCH_RESET_CONFIRMATION), true);
    });
});
