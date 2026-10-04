"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const internal_team_dispatch_1 = require("./internal_team_dispatch");
const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'admin', 'internal_team_dispatch.ts'), 'utf8');
const goodJob = {
    dispatchedToInternalTeam: true,
    status: 'payment_pending',
    paymentStatus: 'pending',
    providerId: 'old-seed-provider',
};
const goodOffer = { offerType: 'internal_team_dispatch' };
const goodProvider = { isCleanzaInternalTeam: true, providerStatus: 'approved' };
const goodFinance = { subMerchantKey: 'sub_123' };
function evaluate(over = {}) {
    return (0, internal_team_dispatch_1.evaluateInternalTeamReassign)({
        job: goodJob,
        offer: goodOffer,
        newProviderId: 'new-team-leader',
        newProvider: goodProvider,
        newFinance: goodFinance,
        ...over,
    });
}
(0, node_test_1.describe)('reassignInternalTeamJob guard (payable team account only)', () => {
    (0, node_test_1.it)('allows a payment_pending internal-team job to move to an approved, payable team account', () => {
        strict_1.default.deepEqual(evaluate(), { ok: true });
    });
    (0, node_test_1.it)('refuses when the new account has no iyzico sub-merchant (would recreate the dead end)', () => {
        const r = evaluate({ newFinance: {} });
        strict_1.default.equal(r.ok, false);
        strict_1.default.equal(evaluate({ newFinance: undefined }).ok, false);
        strict_1.default.equal(evaluate({ newFinance: { subMerchantKey: '   ' } }).ok, false);
    });
    (0, node_test_1.it)('refuses a non-team or unapproved account', () => {
        strict_1.default.equal(evaluate({ newProvider: { ...goodProvider, isCleanzaInternalTeam: false } }).ok, false);
        strict_1.default.equal(evaluate({ newProvider: { ...goodProvider, providerStatus: 'pending_review' } }).ok, false);
        strict_1.default.equal(evaluate({ newProvider: undefined }).ok, false);
    });
    (0, node_test_1.it)('refuses once payment has started or the job is no longer payment_pending', () => {
        strict_1.default.equal(evaluate({ job: { ...goodJob, paymentStatus: 'paid' } }).ok, false);
        strict_1.default.equal(evaluate({ job: { ...goodJob, paymentStatus: 'refunded' } }).ok, false);
        strict_1.default.equal(evaluate({ job: { ...goodJob, status: 'work_started' } }).ok, false);
        strict_1.default.equal(evaluate({ job: { ...goodJob, dispatchedToInternalTeam: false } }).ok, false);
    });
    (0, node_test_1.it)('refuses a missing / non-dispatch offer and a no-op move', () => {
        strict_1.default.equal(evaluate({ offer: undefined }).ok, false);
        strict_1.default.equal(evaluate({ offer: { offerType: 'normal' } }).ok, false);
        strict_1.default.equal(evaluate({ job: { ...goodJob, providerId: 'new-team-leader' } }).ok, false);
    });
    (0, node_test_1.it)('never mixes sandbox and live: a live job needs a live account and vice versa', () => {
        strict_1.default.equal(evaluate({ newProvider: { ...goodProvider, isTestAccount: true } }).ok, false);
        strict_1.default.equal(evaluate({ newFinance: { subMerchantKey: 'k', isTestData: true } }).ok, false);
        strict_1.default.equal(evaluate({ job: { ...goodJob, isTestData: true }, newProvider: { ...goodProvider, isTestAccount: true } }).ok, true);
        strict_1.default.equal(evaluate({ job: { ...goodJob, isTestData: true } }).ok, false);
    });
    (0, node_test_1.it)('the callable is staff-gated, transactional, audited and keeps the price untouched', () => {
        const body = src.slice(src.indexOf('export const reassignInternalTeamJob'));
        strict_1.default.match(body, /assertStaffPermission\(ctx, 'emergency\.reassign'\)/);
        strict_1.default.match(body, /db\(\)\.runTransaction/);
        strict_1.default.match(body, /evaluateInternalTeamReassign\(/);
        strict_1.default.match(body, /writeStaffAudit\(\{\s*eventType: 'internal_team_job_reassigned'/);
        strict_1.default.doesNotMatch(body, /agreedPrice|calculateCleanzaPricing/);
        // The old account is only unlocked when it is still locked by this very job.
        strict_1.default.match(body, /activeJobId === jobId/);
    });
    (0, node_test_1.it)('is exported from index.ts', () => {
        const indexSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'index.ts'), 'utf8');
        strict_1.default.match(indexSrc, /reassignInternalTeamJob/);
    });
});
