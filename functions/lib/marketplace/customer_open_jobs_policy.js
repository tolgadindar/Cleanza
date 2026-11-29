"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CUSTOMER_JOB_TERMINAL_STATUSES = exports.MAX_OPEN_CUSTOMER_JOBS_LIVE = exports.MAX_OPEN_CUSTOMER_JOBS_SANDBOX = void 0;
exports.maxOpenCustomerJobs = maxOpenCustomerJobs;
exports.isOpenCustomerJobStatus = isOpenCustomerJobStatus;
exports.countOpenCustomerJobs = countOpenCustomerJobs;
exports.assertCustomerOpenJobLimit = assertCustomerOpenJobLimit;
/**
 * Phase 20 — Multiple independent customer jobs policy.
 */
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const approved_sandbox_test_policy_1 = require("../test_accounts/approved_sandbox_test_policy");
/**
 * Default caps when no user context is available (production). The real
 * per-call limit normally comes from `maxOpenJobsForUser` below, which
 * reads `approved_sandbox_test_policy.ts`'s PRODUCTION/SANDBOX constants —
 * keep this fallback in sync with those (raised 10 -> 25, 16 Kasım 2026).
 */
exports.MAX_OPEN_CUSTOMER_JOBS_SANDBOX = 100;
exports.MAX_OPEN_CUSTOMER_JOBS_LIVE = 25;
/** Terminal / closed statuses — not counted toward open limit. */
exports.CUSTOMER_JOB_TERMINAL_STATUSES = new Set([
    'completed',
    'cancelled',
    'canceled',
    'customer_cancelled',
    'discovery_cancelled',
    'project_completed',
    'provider_cancelled',
    'rejected',
    'closed',
    'refunded',
    'dispute_resolved',
    'job_closed',
    'finalized',
    'archived',
    'expired',
]);
function maxOpenCustomerJobs(environment) {
    return environment === 'live' ? exports.MAX_OPEN_CUSTOMER_JOBS_LIVE : exports.MAX_OPEN_CUSTOMER_JOBS_SANDBOX;
}
function isOpenCustomerJobStatus(status) {
    const normalized = String(status ?? '').trim().toLowerCase();
    if (!normalized)
        return true;
    return !exports.CUSTOMER_JOB_TERMINAL_STATUSES.has(normalized);
}
async function countOpenCustomerJobs(customerId) {
    const snap = await (0, admin_sdk_1.adminFirestore)()
        .collection('jobs')
        .where('customerId', '==', customerId)
        .limit(50)
        .get();
    return snap.docs.filter((d) => isOpenCustomerJobStatus(d.data()?.status)).length;
}
async function assertCustomerOpenJobLimit(customerId, environment, user) {
    const openCount = await countOpenCustomerJobs(customerId);
    const maxAllowed = user != null ? (0, approved_sandbox_test_policy_1.maxOpenJobsForUser)(user) : maxOpenCustomerJobs(environment);
    if (openCount >= maxAllowed) {
        throw new https_1.HttpsError('resource-exhausted', `En fazla ${maxAllowed} aktif iş talebiniz olabilir. Mevcut işlerinizden birini tamamlayın veya iptal edin.`, { reasonCode: 'max_open_customer_jobs', openCount, maxAllowed });
    }
    return { openCount, maxAllowed };
}
