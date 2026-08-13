"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const approved_sandbox_test_policy_1 = require("./approved_sandbox_test_policy");
const customer_open_jobs_policy_1 = require("../marketplace/customer_open_jobs_policy");
(0, node_test_1.describe)('reset sandbox customer job test state policy', () => {
    (0, node_test_1.it)('approved sandbox user is eligible for self-reset', () => {
        const user = {
            isTestAccount: true,
            isTestData: true,
            createdFor: 'cleanza_simple_test',
            testRunId: 'legal_gate_uid',
        };
        strict_1.default.equal((0, approved_sandbox_test_policy_1.resolveApprovedSandboxUser)('uid', user).isApproved, true);
    });
    (0, node_test_1.it)('production user is not eligible for self-reset', () => {
        const user = { isTestAccount: false, isTestData: false };
        strict_1.default.equal((0, approved_sandbox_test_policy_1.resolveApprovedSandboxUser)('uid', user).isApproved, false);
    });
    (0, node_test_1.it)('cancelled jobs are not counted as open', () => {
        strict_1.default.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)('cancelled'), false);
        strict_1.default.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)('open'), true);
    });
});
