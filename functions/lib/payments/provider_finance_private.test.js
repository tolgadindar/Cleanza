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
(0, node_test_1.default)('client response contains no private field', () => {
    const result = (0, provider_finance_private_1.clientSafeFinanceResult)();
    for (const field of provider_finance_private_1.PRIVATE_FINANCE_FIELDS)
        strict_1.default.equal(field in result, false);
});
