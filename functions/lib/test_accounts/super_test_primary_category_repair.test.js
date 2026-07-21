"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * Focused unit coverage for the isolated Super Test primary-category repair.
 * No Firebase reads or writes.
 */
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const super_test_account_1 = require("./super_test_account");
const ACTIVE_RUN = 'AeZFpUZSoFhXpJxG0pWG';
const CANONICAL_IDS = ['elektrik', 'tadilat', 'temizlik'];
function eligibleAccount(overrides = {}) {
    return {
        isTestAccount: true,
        isSuperTestAccount: true,
        isTestData: true,
        isProvider: true,
        providerStatus: 'approved',
        isProviderApproved: true,
        activeSuperTestRunId: ACTIVE_RUN,
        ...overrides,
    };
}
(0, node_test_1.describe)('Super Test primaryCategory repair planner', () => {
    (0, node_test_1.it)('repairs a missing primaryCategory with the canonical value', () => {
        const account = eligibleAccount();
        const plan = (0, super_test_account_1.planSuperTestPrimaryCategoryRepair)(account, CANONICAL_IDS);
        strict_1.default.equal(plan.eligible, true);
        strict_1.default.equal(plan.changeRequired, true);
        strict_1.default.equal(plan.primaryCategory, super_test_account_1.SUPER_TEST_CANONICAL_PRIMARY_CATEGORY);
        strict_1.default.deepEqual(plan.patch, { primaryCategory: 'elektrik' });
    });
    (0, node_test_1.it)('preserves an existing valid canonical primaryCategory', () => {
        const plan = (0, super_test_account_1.planSuperTestPrimaryCategoryRepair)(eligibleAccount({ primaryCategory: 'tadilat' }), CANONICAL_IDS);
        strict_1.default.equal(plan.eligible, true);
        strict_1.default.equal(plan.changeRequired, false);
        strict_1.default.equal(plan.primaryCategory, 'tadilat');
        strict_1.default.deepEqual(plan.patch, {});
    });
    (0, node_test_1.it)('requires all three isolation flags', () => {
        for (const flag of ['isTestAccount', 'isSuperTestAccount', 'isTestData']) {
            const plan = (0, super_test_account_1.planSuperTestPrimaryCategoryRepair)(eligibleAccount({ [flag]: false }), CANONICAL_IDS);
            strict_1.default.equal(plan.eligible, false, flag);
            strict_1.default.equal(plan.changeRequired, false, flag);
            strict_1.default.deepEqual(plan.patch, {}, flag);
        }
    });
    (0, node_test_1.it)('cannot modify non-test, production, or non-approved-provider accounts', () => {
        const cases = [
            eligibleAccount({ isTestAccount: false }),
            eligibleAccount({ isProduction: true }),
            eligibleAccount({ isProvider: false }),
            eligibleAccount({ providerStatus: 'pending' }),
            eligibleAccount({ isProviderApproved: false }),
        ];
        for (const account of cases) {
            const plan = (0, super_test_account_1.planSuperTestPrimaryCategoryRepair)(account, CANONICAL_IDS);
            strict_1.default.equal(plan.eligible, false);
            strict_1.default.equal(plan.changeRequired, false);
            strict_1.default.deepEqual(plan.patch, {});
        }
    });
    (0, node_test_1.it)('leaves activeSuperTestRunId unchanged', () => {
        const account = eligibleAccount();
        const plan = (0, super_test_account_1.planSuperTestPrimaryCategoryRepair)(account, CANONICAL_IDS);
        const repaired = { ...account, ...plan.patch };
        strict_1.default.equal(repaired.activeSuperTestRunId, ACTIVE_RUN);
        strict_1.default.equal('activeSuperTestRunId' in plan.patch, false);
    });
    (0, node_test_1.it)('is idempotent after the first repair', () => {
        const account = eligibleAccount();
        const first = (0, super_test_account_1.planSuperTestPrimaryCategoryRepair)(account, CANONICAL_IDS);
        const repaired = { ...account, ...first.patch };
        const second = (0, super_test_account_1.planSuperTestPrimaryCategoryRepair)(repaired, CANONICAL_IDS);
        strict_1.default.equal(first.changeRequired, true);
        strict_1.default.equal(second.eligible, true);
        strict_1.default.equal(second.changeRequired, false);
        strict_1.default.deepEqual(second.patch, {});
    });
});
