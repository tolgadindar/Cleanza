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
exports.MAX_OPEN_CUSTOMER_JOBS_SANDBOX = 10;
exports.MAX_OPEN_CUSTOMER_JOBS_LIVE = 10;
/** Terminal / closed statuses — not counted toward open limit. */
exports.CUSTOMER_JOB_TERMINAL_STATUSES = new Set([
    'completed',
    'cancelled',
    'canceled',
    'closed',
    'refunded',
    'dispute_resolved',
    'job_closed',
    'finalized',
    'archived',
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
async function assertCustomerOpenJobLimit(customerId, environment) {
    const openCount = await countOpenCustomerJobs(customerId);
    const maxAllowed = maxOpenCustomerJobs(environment);
    if (openCount >= maxAllowed) {
        throw new https_1.HttpsError('resource-exhausted', `En fazla ${maxAllowed} aktif iş talebiniz olabilir. Mevcut işlerinizden birini tamamlayın veya iptal edin.`, { reasonCode: 'max_open_customer_jobs', openCount, maxAllowed });
    }
    return { openCount, maxAllowed };
}
