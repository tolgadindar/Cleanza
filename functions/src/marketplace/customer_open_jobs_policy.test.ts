import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAX_OPEN_CUSTOMER_JOBS_SANDBOX,
  isOpenCustomerJobStatus,
  maxOpenCustomerJobs,
} from './customer_open_jobs_policy';
import {
  PRODUCTION_MAX_OPEN_CUSTOMER_JOBS,
  SANDBOX_MAX_OPEN_CUSTOMER_JOBS,
  maxOpenJobsForUser,
} from '../test_accounts/approved_sandbox_test_policy';

describe('customer open jobs policy', () => {
  it('allows up to configured sandbox max', () => {
    assert.equal(maxOpenCustomerJobs('sandbox'), MAX_OPEN_CUSTOMER_JOBS_SANDBOX);
    // The fallback must stay in step with the policy the server actually uses.
    assert.equal(MAX_OPEN_CUSTOMER_JOBS_SANDBOX, SANDBOX_MAX_OPEN_CUSTOMER_JOBS);
  });

  it('elevates open-job cap for approved sandbox users only', () => {
    const production = { isTestAccount: false, isTestData: false };
    const sandbox = {
      isTestAccount: true,
      isTestData: true,
      createdFor: 'cleanza_simple_test',
    };
    assert.equal(maxOpenJobsForUser(production), PRODUCTION_MAX_OPEN_CUSTOMER_JOBS);
    assert.equal(maxOpenJobsForUser(sandbox), SANDBOX_MAX_OPEN_CUSTOMER_JOBS);
  });

  it('treats completed and cancelled as closed', () => {
    assert.equal(isOpenCustomerJobStatus('completed'), false);
    assert.equal(isOpenCustomerJobStatus('cancelled'), false);
    assert.equal(isOpenCustomerJobStatus('open'), true);
    assert.equal(isOpenCustomerJobStatus('payment_pending'), true);
  });
});
