"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const customer_open_jobs_policy_1 = require("./customer_open_jobs_policy");
(0, node_test_1.describe)('customer open jobs policy', () => {
    (0, node_test_1.it)('allows up to configured sandbox max', () => {
        strict_1.default.equal((0, customer_open_jobs_policy_1.maxOpenCustomerJobs)('sandbox'), customer_open_jobs_policy_1.MAX_OPEN_CUSTOMER_JOBS_SANDBOX);
        strict_1.default.equal(customer_open_jobs_policy_1.MAX_OPEN_CUSTOMER_JOBS_SANDBOX, 10);
    });
    (0, node_test_1.it)('treats completed and cancelled as closed', () => {
        strict_1.default.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)('completed'), false);
        strict_1.default.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)('cancelled'), false);
        strict_1.default.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)('open'), true);
        strict_1.default.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)('payment_pending'), true);
    });
});
