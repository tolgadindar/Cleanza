"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const provider_capability_admin_1 = require("./provider_capability_admin");
const base = {
    mode: 'close',
    user: { isProvider: true },
    isSelf: false,
    hasStaffDoc: false,
    openJobCount: 0,
    hasProviderJobs: false,
    hasCustomerJobs: false,
    hasOffers: false,
    hasPayments: false,
    hasVouchers: false,
    hasSubMerchant: false,
};
(0, node_test_1.describe)('evaluateProviderClosure', () => {
    (0, node_test_1.it)('closes a clean usta account and disables sign-in', () => {
        strict_1.default.deepEqual((0, provider_capability_admin_1.evaluateProviderClosure)(base), { ok: true, disableSignIn: true });
    });
    (0, node_test_1.it)('keeps sign-in when the usta is also a customer with history', () => {
        strict_1.default.deepEqual((0, provider_capability_admin_1.evaluateProviderClosure)({ ...base, hasCustomerJobs: true }), { ok: true, disableSignIn: false });
    });
    (0, node_test_1.it)('refuses unknown accounts, self, staff and team members', () => {
        strict_1.default.equal((0, provider_capability_admin_1.evaluateProviderClosure)({ ...base, user: undefined }).ok, false);
        strict_1.default.equal((0, provider_capability_admin_1.evaluateProviderClosure)({ ...base, user: { isProvider: false } }).ok, false);
        strict_1.default.equal((0, provider_capability_admin_1.evaluateProviderClosure)({ ...base, isSelf: true }).ok, false);
        strict_1.default.equal((0, provider_capability_admin_1.evaluateProviderClosure)({ ...base, hasStaffDoc: true }).ok, false);
        strict_1.default.equal((0, provider_capability_admin_1.evaluateProviderClosure)({ ...base, user: { isProvider: true, isCleanzaInternalTeam: true } }).ok, false);
    });
    (0, node_test_1.it)('refuses while a job is in progress', () => {
        strict_1.default.equal((0, provider_capability_admin_1.evaluateProviderClosure)({ ...base, openJobCount: 1 }).ok, false);
        strict_1.default.equal((0, provider_capability_admin_1.evaluateProviderClosure)({ ...base, user: { isProvider: true, activeJobId: 'j1' } }).ok, false);
        strict_1.default.equal((0, provider_capability_admin_1.evaluateProviderClosure)({ ...base, user: { isProvider: true, isLockedByActiveJob: true } }).ok, false);
    });
    (0, node_test_1.it)('permanent delete is only for accounts without any history', () => {
        strict_1.default.deepEqual((0, provider_capability_admin_1.evaluateProviderClosure)({ ...base, mode: 'delete' }), { ok: true, disableSignIn: true });
        for (const history of [
            { hasProviderJobs: true },
            { hasOffers: true },
            { hasPayments: true },
            { hasVouchers: true },
            { hasSubMerchant: true },
            { hasCustomerJobs: true },
        ]) {
            strict_1.default.equal((0, provider_capability_admin_1.evaluateProviderClosure)({ ...base, mode: 'delete', ...history }).ok, false);
        }
    });
});
