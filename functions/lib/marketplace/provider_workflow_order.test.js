"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * Phase 05: provider field step order contract.
 */
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const provider_workflow_order_1 = require("./provider_workflow_order");
(0, node_test_1.describe)('provider workflow order', () => {
    (0, node_test_1.it)('allows depart from payment_received', () => {
        strict_1.default.equal((0, provider_workflow_order_1.isProviderAdvanceAllowed)('on_the_way', 'payment_received'), true);
    });
    (0, node_test_1.it)('allows arrive only from on_the_way', () => {
        strict_1.default.equal((0, provider_workflow_order_1.isProviderAdvanceAllowed)('arrived', 'provider_on_the_way'), true);
        strict_1.default.equal((0, provider_workflow_order_1.isProviderAdvanceAllowed)('arrived', 'payment_received'), false);
    });
    (0, node_test_1.it)('allows start only from arrived (Başladım after Ulaştım)', () => {
        strict_1.default.equal((0, provider_workflow_order_1.isProviderAdvanceAllowed)('started', 'provider_arrived'), true);
        strict_1.default.equal((0, provider_workflow_order_1.isProviderAdvanceAllowed)('started', 'provider_on_the_way'), false);
    });
    (0, node_test_1.it)('denies out-of-order travel steps after otp_pending', () => {
        for (const step of ['on_the_way', 'arrived', 'started']) {
            strict_1.default.equal((0, provider_workflow_order_1.isProviderAdvanceAllowed)(step, 'otp_pending'), false, step);
            strict_1.default.equal((0, provider_workflow_order_1.isProviderAdvanceAllowed)(step, 'completed'), false, step);
        }
    });
    (0, node_test_1.it)('Phase 10: Bitirdim is idempotent after review/OTP/closed', () => {
        strict_1.default.equal((0, provider_workflow_order_1.isProviderAdvanceIdempotent)('completed', 'work_completed'), true);
        strict_1.default.equal((0, provider_workflow_order_1.isProviderAdvanceIdempotent)('completed', 'otp_pending'), true);
        strict_1.default.equal((0, provider_workflow_order_1.isProviderAdvanceIdempotent)('completed', 'completed'), true);
        strict_1.default.equal((0, provider_workflow_order_1.isProviderAdvanceAllowed)('completed', 'otp_pending'), true);
    });
    (0, node_test_1.it)('treats already-at-target as idempotent', () => {
        strict_1.default.equal((0, provider_workflow_order_1.isProviderAdvanceIdempotent)('on_the_way', 'provider_on_the_way'), true);
    });
});
