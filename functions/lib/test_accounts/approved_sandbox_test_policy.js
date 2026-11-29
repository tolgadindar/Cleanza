"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SANDBOX_MAX_OPEN_CUSTOMER_JOBS = exports.SANDBOX_CREATE_JOB_RATE_LIMIT = exports.PRODUCTION_MAX_OPEN_CUSTOMER_JOBS = exports.PRODUCTION_CREATE_JOB_RATE_LIMIT = exports.APPROVED_SANDBOX_CREATED_FOR = void 0;
exports.resolveApprovedSandboxUser = resolveApprovedSandboxUser;
exports.createJobRateLimitForUser = createJobRateLimitForUser;
exports.maxOpenJobsForUser = maxOpenJobsForUser;
/**
 * Server-authoritative markers for approved sandbox / Super Test accounts.
 * Never trust client-supplied flags without matching users/{uid} document fields.
 */
exports.APPROVED_SANDBOX_CREATED_FOR = new Set([
    'cleanza_simple_test',
    'cleanza_super_test',
]);
/** Production limits — unchanged for non-approved accounts. */
exports.PRODUCTION_CREATE_JOB_RATE_LIMIT = {
    maxAttempts: 10,
    windowSeconds: 3600,
};
// Raised 10 -> 25 (16 Kasım 2026, Tolga'nın talimatı): 10 bir gerçek
// müşteriyi (ör. birden fazla ev/ofis işi olan, ya da platformu yoğun
// kullanan bir hesabı) kolayca tıkıyordu. Hâlâ sınırlı (spam/kötüye
// kullanım koruması kalkmıyor), sadece eşik gevşetildi.
exports.PRODUCTION_MAX_OPEN_CUSTOMER_JOBS = 25;
/** Elevated limits for approved sandbox test accounts only. */
exports.SANDBOX_CREATE_JOB_RATE_LIMIT = {
    maxAttempts: 100,
    windowSeconds: 3600,
};
exports.SANDBOX_MAX_OPEN_CUSTOMER_JOBS = 100;
function hasText(value) {
    return String(value ?? '').trim().length > 0;
}
/**
 * Approved when users/{uid} carries server-side test markers:
 * - isTestAccount + isTestData
 * - createdFor in allowlist OR active Super Test run id
 */
function resolveApprovedSandboxUser(uid, user) {
    const createdFor = hasText(user.createdFor) ? String(user.createdFor).trim() : null;
    const testRunId = hasText(user.testRunId)
        ? String(user.testRunId).trim()
        : hasText(user.activeSuperTestRunId)
            ? String(user.activeSuperTestRunId).trim()
            : null;
    const hasApprovedCreatedFor = createdFor != null && exports.APPROVED_SANDBOX_CREATED_FOR.has(createdFor);
    const isSuperTestWithRun = user.isTestAccount === true &&
        user.isSuperTestAccount === true &&
        hasText(user.activeSuperTestRunId);
    const isApproved = user.isTestAccount === true &&
        user.isTestData === true &&
        (hasApprovedCreatedFor || isSuperTestWithRun);
    return {
        uid,
        isApproved,
        createdFor,
        testRunId,
    };
}
function createJobRateLimitForUser(user) {
    const approved = resolveApprovedSandboxUser('', user);
    return approved.isApproved
        ? { ...exports.SANDBOX_CREATE_JOB_RATE_LIMIT }
        : { ...exports.PRODUCTION_CREATE_JOB_RATE_LIMIT };
}
function maxOpenJobsForUser(user) {
    const approved = resolveApprovedSandboxUser('', user);
    return approved.isApproved
        ? exports.SANDBOX_MAX_OPEN_CUSTOMER_JOBS
        : exports.PRODUCTION_MAX_OPEN_CUSTOMER_JOBS;
}
