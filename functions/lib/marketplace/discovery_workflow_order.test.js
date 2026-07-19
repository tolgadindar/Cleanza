"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * Phase 04: discovery travel step order contract.
 */
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const discovery_workflow_order_1 = require("./discovery_workflow_order");
(0, node_test_1.describe)('discovery workflow order', () => {
    (0, node_test_1.it)('allows depart from paid_assigned', () => {
        strict_1.default.equal((0, discovery_workflow_order_1.isDiscoveryAdvanceAllowed)('on_the_way', 'discovery_paid_assigned'), true);
    });
    (0, node_test_1.it)('allows arrive only from on_the_way', () => {
        strict_1.default.equal((0, discovery_workflow_order_1.isDiscoveryAdvanceAllowed)('arrived', 'discovery_operator_on_the_way'), true);
        strict_1.default.equal((0, discovery_workflow_order_1.isDiscoveryAdvanceAllowed)('arrived', 'discovery_paid_assigned'), false);
    });
    (0, node_test_1.it)('allows start only from arrived', () => {
        strict_1.default.equal((0, discovery_workflow_order_1.isDiscoveryAdvanceAllowed)('started', 'discovery_operator_arrived'), true);
        strict_1.default.equal((0, discovery_workflow_order_1.isDiscoveryAdvanceAllowed)('started', 'discovery_operator_on_the_way'), false);
    });
    (0, node_test_1.it)('denies out-of-order after report / workplan decision', () => {
        for (const step of ['on_the_way', 'arrived', 'started']) {
            strict_1.default.equal((0, discovery_workflow_order_1.isDiscoveryAdvanceAllowed)(step, 'workplan_waiting_first_job_approval'), false, step);
            strict_1.default.equal((0, discovery_workflow_order_1.isDiscoveryAdvanceAllowed)(step, 'execution_model_selection_pending'), false, step);
        }
    });
    (0, node_test_1.it)('treats already-at-target as idempotent', () => {
        strict_1.default.equal((0, discovery_workflow_order_1.isDiscoveryAdvanceIdempotent)('on_the_way', 'discovery_operator_on_the_way'), true);
        strict_1.default.equal((0, discovery_workflow_order_1.isDiscoveryAdvanceAllowed)('on_the_way', 'discovery_operator_on_the_way'), true);
    });
});
