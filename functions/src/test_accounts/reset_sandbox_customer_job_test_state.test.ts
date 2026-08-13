import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  resolveApprovedSandboxUser,
} from './approved_sandbox_test_policy';
import { isOpenCustomerJobStatus } from '../marketplace/customer_open_jobs_policy';

describe('reset sandbox customer job test state policy', () => {
  it('approved sandbox user is eligible for self-reset', () => {
    const user = {
      isTestAccount: true,
      isTestData: true,
      createdFor: 'cleanza_simple_test',
      testRunId: 'legal_gate_uid',
    };
    assert.equal(resolveApprovedSandboxUser('uid', user).isApproved, true);
  });

  it('production user is not eligible for self-reset', () => {
    const user = { isTestAccount: false, isTestData: false };
    assert.equal(resolveApprovedSandboxUser('uid', user).isApproved, false);
  });

  it('cancelled jobs are not counted as open', () => {
    assert.equal(isOpenCustomerJobStatus('cancelled'), false);
    assert.equal(isOpenCustomerJobStatus('open'), true);
  });
});
