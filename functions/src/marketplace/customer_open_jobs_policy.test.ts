import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAX_OPEN_CUSTOMER_JOBS_SANDBOX,
  isOpenCustomerJobStatus,
  maxOpenCustomerJobs,
} from './customer_open_jobs_policy';

describe('customer open jobs policy', () => {
  it('allows up to configured sandbox max', () => {
    assert.equal(maxOpenCustomerJobs('sandbox'), MAX_OPEN_CUSTOMER_JOBS_SANDBOX);
    assert.equal(MAX_OPEN_CUSTOMER_JOBS_SANDBOX, 10);
  });

  it('treats completed and cancelled as closed', () => {
    assert.equal(isOpenCustomerJobStatus('completed'), false);
    assert.equal(isOpenCustomerJobStatus('cancelled'), false);
    assert.equal(isOpenCustomerJobStatus('open'), true);
    assert.equal(isOpenCustomerJobStatus('payment_pending'), true);
  });
});
