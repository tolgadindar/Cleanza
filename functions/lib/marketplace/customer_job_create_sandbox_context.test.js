"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const customer_job_create_sandbox_context_1 = require("./customer_job_create_sandbox_context");
(0, node_test_1.describe)('resolveCustomerJobCreateSandboxContext', () => {
    (0, node_test_1.it)('simple test account uses sandbox legal context without super test isolation', () => {
        const ctx = (0, customer_job_create_sandbox_context_1.resolveCustomerJobCreateSandboxContext)({
            isTestAccount: true,
            isSuperTestAccount: false,
            createdFor: 'cleanza_simple_test',
            testRunId: 'manual_flow_role_testing',
        }, 'uid_customer_test', {});
        strict_1.default.equal(ctx.userIsSuperTest, false);
        strict_1.default.equal(ctx.isSuperTestIsolation, false);
        strict_1.default.equal(ctx.legalIsTestData, true);
        strict_1.default.equal(ctx.legalTestRunId, (0, customer_job_create_sandbox_context_1.simpleTestLegalRunId)('uid_customer_test'));
        strict_1.default.equal(ctx.sandboxEnvironment, 'sandbox');
        strict_1.default.equal(ctx.markJobAsSandboxData, true);
        strict_1.default.equal(ctx.superTestAvailabilityBypass, false);
        strict_1.default.equal(ctx.sandboxAvailabilityBypass, true);
    });
    (0, node_test_1.it)('super test account with payload isolation enables run checks', () => {
        const ctx = (0, customer_job_create_sandbox_context_1.resolveCustomerJobCreateSandboxContext)({
            isTestAccount: true,
            isSuperTestAccount: true,
            activeSuperTestRunId: 'run_abc',
        }, 'uid_super', { isTestData: true, testRunId: 'run_abc' });
        strict_1.default.equal(ctx.isSuperTestIsolation, true);
        strict_1.default.equal(ctx.legalIsTestData, true);
        strict_1.default.equal(ctx.legalTestRunId, 'run_abc');
        strict_1.default.equal(ctx.superTestAvailabilityBypass, true);
        strict_1.default.equal(ctx.sandboxAvailabilityBypass, true);
        strict_1.default.equal(ctx.jobSandboxTestRunId, 'run_abc');
    });
    (0, node_test_1.it)('production customer has live environment and no sandbox legal', () => {
        const ctx = (0, customer_job_create_sandbox_context_1.resolveCustomerJobCreateSandboxContext)({ isTestAccount: false, isSuperTestAccount: false }, 'uid_prod', {});
        strict_1.default.equal(ctx.legalIsTestData, false);
        strict_1.default.equal(ctx.sandboxEnvironment, 'live');
        strict_1.default.equal(ctx.markJobAsSandboxData, false);
        strict_1.default.equal(ctx.sandboxAvailabilityBypass, false);
    });
});
