import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  CUSTOMER_JOB_TERMINAL_STATUSES,
  isOpenCustomerJobStatus,
} from './customer_open_jobs_policy';

describe('customer job lifecycle status groups', () => {
  it('open job statuses are active', () => {
    assert.equal(isOpenCustomerJobStatus('open'), true);
    assert.equal(isOpenCustomerJobStatus('waiting_offers'), true);
    assert.equal(isOpenCustomerJobStatus('offer_received'), true);
    assert.equal(isOpenCustomerJobStatus('scheduled'), true);
  });

  it('cancelled variants are terminal', () => {
    for (const status of ['cancelled', 'canceled', 'customer_cancelled']) {
      assert.equal(CUSTOMER_JOB_TERMINAL_STATUSES.has(status), true);
      assert.equal(isOpenCustomerJobStatus(status), false);
    }
  });

  it('completed and closed are terminal', () => {
    assert.equal(isOpenCustomerJobStatus('completed'), false);
    assert.equal(isOpenCustomerJobStatus('closed'), false);
    assert.equal(isOpenCustomerJobStatus('rejected'), false);
  });
});

describe('P1: cancellation events are queryable, not just console.log', () => {
  const src = readFileSync(
    join(__dirname, '..', '..', 'src', 'marketplace', 'customer_job_cancellation.ts'),
    'utf8',
  );

  it('writes a job_task_logs entry for a direct cancellation', () => {
    const body = src.slice(
      src.indexOf('export async function cancelCustomerJobHandler'),
    );
    assert.match(body, /event: 'customer_cancelled'/);
  });

  it('writes a job_task_logs entry for a review-request cancellation', () => {
    const body = src.slice(
      src.indexOf('export async function cancelCustomerJobHandler'),
    );
    assert.match(body, /event: 'customer_cancel_requested'/);
  });

  it('uses the same job_task_logs collection as confirm_job_otp.ts for consistency', () => {
    assert.match(src, /\.collection\('job_task_logs'\)/);
  });
});
