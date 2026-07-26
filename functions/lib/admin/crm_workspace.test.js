"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const crm_workspace_1 = require("./crm_workspace");
(0, node_test_1.describe)('crm_workspace routing', () => {
    (0, node_test_1.it)('routes emergency to emergency_dispatch', () => {
        strict_1.default.equal((0, crm_workspace_1.routeCaseQueue)('emergency', 'normal'), 'emergency_dispatch');
    });
    (0, node_test_1.it)('routes payment questions to payment_support', () => {
        strict_1.default.equal((0, crm_workspace_1.routeCaseQueue)('payment_question', 'normal'), 'payment_support');
    });
    (0, node_test_1.it)('routes disputes to disputes queue', () => {
        strict_1.default.equal((0, crm_workspace_1.routeCaseQueue)('dispute', 'high'), 'disputes');
    });
    (0, node_test_1.it)('deterministic agent pick is stable for same seed', () => {
        const agents = [
            { id: 'agent_b', workload: 1 },
            { id: 'agent_a', workload: 1 },
            { id: 'agent_c', workload: 3 },
        ];
        const first = (0, crm_workspace_1.deterministicAgentPick)('customer_support', agents, 'CS-2026-000001:complaint');
        const second = (0, crm_workspace_1.deterministicAgentPick)('customer_support', agents, 'CS-2026-000001:complaint');
        strict_1.default.equal(first, second);
        strict_1.default.ok(first === 'agent_a' || first === 'agent_b');
    });
});
(0, node_test_1.describe)('crm_workspace sanitization', () => {
    (0, node_test_1.it)('strips private finance fields from projections', () => {
        const out = (0, crm_workspace_1.sanitizeCrmProjection)({
            displayName: 'Test Usta',
            subMerchantKey: 'secret-key',
            taxNumber: '1234567890',
            iban: 'TR000000000000000000000000',
        });
        strict_1.default.equal(out.displayName, 'Test Usta');
        strict_1.default.equal('subMerchantKey' in out, false);
        strict_1.default.equal('taxNumber' in out, false);
        strict_1.default.equal('iban' in out, false);
    });
});
(0, node_test_1.describe)('crm_workspace case types', () => {
    (0, node_test_1.it)('includes required support case types', () => {
        for (const type of ['customer_request', 'dispute', 'emergency', 'refund_request']) {
            strict_1.default.equal(crm_workspace_1.CRM_CASE_TYPES.includes(type), true);
        }
    });
});
