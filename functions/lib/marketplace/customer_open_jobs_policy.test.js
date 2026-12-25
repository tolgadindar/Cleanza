"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const customer_open_jobs_policy_1 = require("./customer_open_jobs_policy");
const approved_sandbox_test_policy_1 = require("../test_accounts/approved_sandbox_test_policy");
(0, node_test_1.describe)('customer open jobs policy', () => {
    (0, node_test_1.it)('allows up to configured sandbox max', () => {
        strict_1.default.equal((0, customer_open_jobs_policy_1.maxOpenCustomerJobs)('sandbox'), customer_open_jobs_policy_1.MAX_OPEN_CUSTOMER_JOBS_SANDBOX);
        // The fallback must stay in step with the policy the server actually uses.
        strict_1.default.equal(customer_open_jobs_policy_1.MAX_OPEN_CUSTOMER_JOBS_SANDBOX, approved_sandbox_test_policy_1.SANDBOX_MAX_OPEN_CUSTOMER_JOBS);
    });
    (0, node_test_1.it)('elevates open-job cap for approved sandbox users only', () => {
        const production = { isTestAccount: false, isTestData: false };
        const sandbox = {
            isTestAccount: true,
            isTestData: true,
            createdFor: 'cleanza_simple_test',
        };
        strict_1.default.equal((0, approved_sandbox_test_policy_1.maxOpenJobsForUser)(production), approved_sandbox_test_policy_1.PRODUCTION_MAX_OPEN_CUSTOMER_JOBS);
        strict_1.default.equal((0, approved_sandbox_test_policy_1.maxOpenJobsForUser)(sandbox), approved_sandbox_test_policy_1.SANDBOX_MAX_OPEN_CUSTOMER_JOBS);
    });
    (0, node_test_1.it)('treats completed and cancelled as closed', () => {
        strict_1.default.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)('completed'), false);
        strict_1.default.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)('cancelled'), false);
        strict_1.default.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)('open'), true);
        strict_1.default.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)('payment_pending'), true);
    });
});
