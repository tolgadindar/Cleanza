/**
 * Focused unit coverage for the isolated Super Test primary-category repair.
 * No Firebase reads or writes.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  planSuperTestPrimaryCategoryRepair,
  SUPER_TEST_CANONICAL_PRIMARY_CATEGORY,
} from './super_test_account';

const ACTIVE_RUN = 'AeZFpUZSoFhXpJxG0pWG';
const CANONICAL_IDS = ['elektrik', 'tadilat', 'temizlik'] as const;

function eligibleAccount(overrides: Record<string, unknown> = {}) {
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

describe('Super Test primaryCategory repair planner', () => {
  it('repairs a missing primaryCategory with the canonical value', () => {
    const account = eligibleAccount();
    const plan = planSuperTestPrimaryCategoryRepair(account, CANONICAL_IDS);

    assert.equal(plan.eligible, true);
    assert.equal(plan.changeRequired, true);
    assert.equal(plan.primaryCategory, SUPER_TEST_CANONICAL_PRIMARY_CATEGORY);
    assert.deepEqual(plan.patch, { primaryCategory: 'elektrik' });
  });

  it('preserves an existing valid canonical primaryCategory', () => {
    const plan = planSuperTestPrimaryCategoryRepair(
      eligibleAccount({ primaryCategory: 'tadilat' }),
      CANONICAL_IDS,
    );

    assert.equal(plan.eligible, true);
    assert.equal(plan.changeRequired, false);
    assert.equal(plan.primaryCategory, 'tadilat');
    assert.deepEqual(plan.patch, {});
  });

  it('requires all three isolation flags', () => {
    for (const flag of ['isTestAccount', 'isSuperTestAccount', 'isTestData']) {
      const plan = planSuperTestPrimaryCategoryRepair(
        eligibleAccount({ [flag]: false }),
        CANONICAL_IDS,
      );
      assert.equal(plan.eligible, false, flag);
      assert.equal(plan.changeRequired, false, flag);
      assert.deepEqual(plan.patch, {}, flag);
    }
  });

  it('cannot modify non-test, production, or non-approved-provider accounts', () => {
    const cases = [
      eligibleAccount({ isTestAccount: false }),
      eligibleAccount({ isProduction: true }),
      eligibleAccount({ isProvider: false }),
      eligibleAccount({ providerStatus: 'pending' }),
      eligibleAccount({ isProviderApproved: false }),
    ];
    for (const account of cases) {
      const plan = planSuperTestPrimaryCategoryRepair(account, CANONICAL_IDS);
      assert.equal(plan.eligible, false);
      assert.equal(plan.changeRequired, false);
      assert.deepEqual(plan.patch, {});
    }
  });

  it('leaves activeSuperTestRunId unchanged', () => {
    const account = eligibleAccount();
    const plan = planSuperTestPrimaryCategoryRepair(account, CANONICAL_IDS);
    const repaired = { ...account, ...plan.patch };

    assert.equal(repaired.activeSuperTestRunId, ACTIVE_RUN);
    assert.equal('activeSuperTestRunId' in plan.patch, false);
  });

  it('is idempotent after the first repair', () => {
    const account = eligibleAccount();
    const first = planSuperTestPrimaryCategoryRepair(account, CANONICAL_IDS);
    const repaired = { ...account, ...first.patch };
    const second = planSuperTestPrimaryCategoryRepair(repaired, CANONICAL_IDS);

    assert.equal(first.changeRequired, true);
    assert.equal(second.eligible, true);
    assert.equal(second.changeRequired, false);
    assert.deepEqual(second.patch, {});
  });
});
