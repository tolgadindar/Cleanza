"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const provider_finance_private_1 = require("./provider_finance_private");
const valid = { providerId: 'p1', isTestData: true, testRunId: 'r1', environment: 'sandbox' };
(0, node_test_1.default)('trusted server access requires exact Sandbox isolation', () => {
    strict_1.default.doesNotThrow(() => (0, provider_finance_private_1.assertPrivateFinanceIsolation)(valid, 'p1', 'r1'));
    strict_1.default.throws(() => (0, provider_finance_private_1.assertPrivateFinanceIsolation)({ ...valid, testRunId: 'wrong' }, 'p1', 'r1'));
    strict_1.default.throws(() => (0, provider_finance_private_1.assertPrivateFinanceIsolation)({ ...valid, production: true }, 'p1', 'r1'));
    strict_1.default.throws(() => (0, provider_finance_private_1.assertPrivateFinanceIsolation)({ ...valid, environment: 'production' }, 'p1', 'r1'));
});
const liveProfile = { providerId: 'p1', isTestData: false, environment: 'live' };
(0, node_test_1.default)('P0: live finance ownership — a real payment/payout must own its finance profile and must never touch a sandbox-tagged one', () => {
    strict_1.default.doesNotThrow(() => (0, provider_finance_private_1.assertLiveFinanceOwnership)(liveProfile, 'p1'));
    strict_1.default.doesNotThrow(() => (0, provider_finance_private_1.assertLiveFinanceOwnership)({ providerId: 'p1' }, 'p1'));
    strict_1.default.throws(() => (0, provider_finance_private_1.assertLiveFinanceOwnership)(liveProfile, 'someone-else'), /Ödeme hesabı sahipliği/);
    strict_1.default.throws(() => (0, provider_finance_private_1.assertLiveFinanceOwnership)({ ...liveProfile, isTestData: true }, 'p1'), /Ödeme hesabı sahipliği/);
    strict_1.default.throws(() => (0, provider_finance_private_1.assertLiveFinanceOwnership)({ ...liveProfile, environment: 'sandbox' }, 'p1'), /Ödeme hesabı sahipliği/);
    strict_1.default.throws(() => (0, provider_finance_private_1.assertLiveFinanceOwnership)(valid, 'p1'), /Ödeme hesabı sahipliği/);
});
(0, node_test_1.default)('client response contains no private field', () => {
    const result = (0, provider_finance_private_1.clientSafeFinanceResult)();
    for (const field of provider_finance_private_1.PRIVATE_FINANCE_FIELDS)
        strict_1.default.equal(field in result, false);
});
