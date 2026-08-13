"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const approved_sandbox_test_policy_1 = require("./approved_sandbox_test_policy");
(0, node_test_1.describe)('approved sandbox test policy', () => {
    (0, node_test_1.it)('production user keeps production limits', () => {
        const user = {
            isTestAccount: false,
            isTestData: false,
            email: 'real.customer@example.com',
        };
        strict_1.default.deepEqual((0, approved_sandbox_test_policy_1.createJobRateLimitForUser)(user), approved_sandbox_test_policy_1.PRODUCTION_CREATE_JOB_RATE_LIMIT);
        strict_1.default.equal((0, approved_sandbox_test_policy_1.maxOpenJobsForUser)(user), approved_sandbox_test_policy_1.PRODUCTION_MAX_OPEN_CUSTOMER_JOBS);
        strict_1.default.equal((0, approved_sandbox_test_policy_1.resolveApprovedSandboxUser)('uid1', user).isApproved, false);
    });
    (0, node_test_1.it)('test-looking email without server markers is not elevated', () => {
        const user = {
            email: 'customer.test@cleanza.com.tr',
            isTestAccount: false,
            isTestData: false,
        };
        strict_1.default.equal((0, approved_sandbox_test_policy_1.resolveApprovedSandboxUser)('uid2', user).isApproved, false);
        strict_1.default.deepEqual((0, approved_sandbox_test_policy_1.createJobRateLimitForUser)(user), approved_sandbox_test_policy_1.PRODUCTION_CREATE_JOB_RATE_LIMIT);
        strict_1.default.equal((0, approved_sandbox_test_policy_1.maxOpenJobsForUser)(user), approved_sandbox_test_policy_1.PRODUCTION_MAX_OPEN_CUSTOMER_JOBS);
    });
    (0, node_test_1.it)('client isTestData flag alone cannot elevate limits', () => {
        const user = {
            isTestData: true,
            isTestAccount: false,
            createdFor: 'cleanza_simple_test',
        };
        strict_1.default.equal((0, approved_sandbox_test_policy_1.resolveApprovedSandboxUser)('uid3', user).isApproved, false);
        strict_1.default.deepEqual((0, approved_sandbox_test_policy_1.createJobRateLimitForUser)(user), approved_sandbox_test_policy_1.PRODUCTION_CREATE_JOB_RATE_LIMIT);
    });
    (0, node_test_1.it)('approved simple test account receives elevated limits', () => {
        const user = {
            isTestAccount: true,
            isTestData: true,
            createdFor: 'cleanza_simple_test',
            testRunId: 'legal_gate_uid',
        };
        const approved = (0, approved_sandbox_test_policy_1.resolveApprovedSandboxUser)('uid4', user);
        strict_1.default.equal(approved.isApproved, true);
        strict_1.default.equal(approved.createdFor, 'cleanza_simple_test');
        strict_1.default.deepEqual((0, approved_sandbox_test_policy_1.createJobRateLimitForUser)(user), approved_sandbox_test_policy_1.SANDBOX_CREATE_JOB_RATE_LIMIT);
        strict_1.default.equal((0, approved_sandbox_test_policy_1.maxOpenJobsForUser)(user), approved_sandbox_test_policy_1.SANDBOX_MAX_OPEN_CUSTOMER_JOBS);
    });
    (0, node_test_1.it)('approved super test with active run receives elevated limits', () => {
        const user = {
            isTestAccount: true,
            isTestData: true,
            isSuperTestAccount: true,
            activeSuperTestRunId: 'run_super_1',
            createdFor: 'cleanza_super_test',
        };
        strict_1.default.equal((0, approved_sandbox_test_policy_1.resolveApprovedSandboxUser)('uid5', user).isApproved, true);
        strict_1.default.deepEqual((0, approved_sandbox_test_policy_1.createJobRateLimitForUser)(user), approved_sandbox_test_policy_1.SANDBOX_CREATE_JOB_RATE_LIMIT);
        strict_1.default.equal((0, approved_sandbox_test_policy_1.maxOpenJobsForUser)(user), approved_sandbox_test_policy_1.SANDBOX_MAX_OPEN_CUSTOMER_JOBS);
    });
    (0, node_test_1.it)('documents canonical createdFor allowlist', () => {
        strict_1.default.ok(approved_sandbox_test_policy_1.APPROVED_SANDBOX_CREATED_FOR.has('cleanza_simple_test'));
        strict_1.default.ok(approved_sandbox_test_policy_1.APPROVED_SANDBOX_CREATED_FOR.has('cleanza_super_test'));
    });
});
