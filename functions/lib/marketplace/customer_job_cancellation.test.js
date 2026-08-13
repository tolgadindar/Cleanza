"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = require("node:assert");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const customer_open_jobs_policy_1 = require("./customer_open_jobs_policy");
(0, node_test_1.describe)('customer job lifecycle status groups', () => {
    (0, node_test_1.it)('open job statuses are active', () => {
        node_assert_1.strict.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)('open'), true);
        node_assert_1.strict.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)('waiting_offers'), true);
        node_assert_1.strict.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)('offer_received'), true);
        node_assert_1.strict.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)('scheduled'), true);
    });
    (0, node_test_1.it)('cancelled variants are terminal', () => {
        for (const status of ['cancelled', 'canceled', 'customer_cancelled']) {
            node_assert_1.strict.equal(customer_open_jobs_policy_1.CUSTOMER_JOB_TERMINAL_STATUSES.has(status), true);
            node_assert_1.strict.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)(status), false);
        }
    });
    (0, node_test_1.it)('completed and closed are terminal', () => {
        node_assert_1.strict.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)('completed'), false);
        node_assert_1.strict.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)('closed'), false);
        node_assert_1.strict.equal((0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)('rejected'), false);
    });
});
(0, node_test_1.describe)('P1: cancellation events are queryable, not just console.log', () => {
    const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'marketplace', 'customer_job_cancellation.ts'), 'utf8');
    (0, node_test_1.it)('writes a job_task_logs entry for a direct cancellation', () => {
        const body = src.slice(src.indexOf('export async function cancelCustomerJobHandler'));
        node_assert_1.strict.match(body, /event: 'customer_cancelled'/);
    });
    (0, node_test_1.it)('writes a job_task_logs entry for a review-request cancellation', () => {
        const body = src.slice(src.indexOf('export async function cancelCustomerJobHandler'));
        node_assert_1.strict.match(body, /event: 'customer_cancel_requested'/);
    });
    (0, node_test_1.it)('uses the same job_task_logs collection as confirm_job_otp.ts for consistency', () => {
        node_assert_1.strict.match(src, /\.collection\('job_task_logs'\)/);
    });
});
