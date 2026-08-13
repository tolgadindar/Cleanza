import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  APPROVED_SANDBOX_CREATED_FOR,
  PRODUCTION_CREATE_JOB_RATE_LIMIT,
  PRODUCTION_MAX_OPEN_CUSTOMER_JOBS,
  SANDBOX_CREATE_JOB_RATE_LIMIT,
  SANDBOX_MAX_OPEN_CUSTOMER_JOBS,
  createJobRateLimitForUser,
  maxOpenJobsForUser,
  resolveApprovedSandboxUser,
} from './approved_sandbox_test_policy';

describe('approved sandbox test policy', () => {
  it('production user keeps production limits', () => {
    const user = {
      isTestAccount: false,
      isTestData: false,
      email: 'real.customer@example.com',
    };
    assert.deepEqual(createJobRateLimitForUser(user), PRODUCTION_CREATE_JOB_RATE_LIMIT);
    assert.equal(maxOpenJobsForUser(user), PRODUCTION_MAX_OPEN_CUSTOMER_JOBS);
    assert.equal(resolveApprovedSandboxUser('uid1', user).isApproved, false);
  });

  it('test-looking email without server markers is not elevated', () => {
    const user = {
      email: 'customer.test@cleanza.com.tr',
      isTestAccount: false,
      isTestData: false,
    };
    assert.equal(resolveApprovedSandboxUser('uid2', user).isApproved, false);
    assert.deepEqual(createJobRateLimitForUser(user), PRODUCTION_CREATE_JOB_RATE_LIMIT);
    assert.equal(maxOpenJobsForUser(user), PRODUCTION_MAX_OPEN_CUSTOMER_JOBS);
  });

  it('client isTestData flag alone cannot elevate limits', () => {
    const user = {
      isTestData: true,
      isTestAccount: false,
      createdFor: 'cleanza_simple_test',
    };
    assert.equal(resolveApprovedSandboxUser('uid3', user).isApproved, false);
    assert.deepEqual(createJobRateLimitForUser(user), PRODUCTION_CREATE_JOB_RATE_LIMIT);
  });

  it('approved simple test account receives elevated limits', () => {
    const user = {
      isTestAccount: true,
      isTestData: true,
      createdFor: 'cleanza_simple_test',
      testRunId: 'legal_gate_uid',
    };
    const approved = resolveApprovedSandboxUser('uid4', user);
    assert.equal(approved.isApproved, true);
    assert.equal(approved.createdFor, 'cleanza_simple_test');
    assert.deepEqual(createJobRateLimitForUser(user), SANDBOX_CREATE_JOB_RATE_LIMIT);
    assert.equal(maxOpenJobsForUser(user), SANDBOX_MAX_OPEN_CUSTOMER_JOBS);
  });

  it('approved super test with active run receives elevated limits', () => {
    const user = {
      isTestAccount: true,
      isTestData: true,
      isSuperTestAccount: true,
      activeSuperTestRunId: 'run_super_1',
      createdFor: 'cleanza_super_test',
    };
    assert.equal(resolveApprovedSandboxUser('uid5', user).isApproved, true);
    assert.deepEqual(createJobRateLimitForUser(user), SANDBOX_CREATE_JOB_RATE_LIMIT);
    assert.equal(maxOpenJobsForUser(user), SANDBOX_MAX_OPEN_CUSTOMER_JOBS);
  });

  it('documents canonical createdFor allowlist', () => {
    assert.ok(APPROVED_SANDBOX_CREATED_FOR.has('cleanza_simple_test'));
    assert.ok(APPROVED_SANDBOX_CREATED_FOR.has('cleanza_super_test'));
  });
});
