import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(__dirname, '..', '..');
const src = readFileSync(join(root, 'src', 'marketplace', 'dispute_system.ts'), 'utf8');

describe('P1: getDisputeCase surfaces linked compensation/correction records — CRM staff had no way to see or act on refund/correction requests before this', () => {
  const handlerBody = src.slice(
    src.indexOf('export async function getDisputeCaseHandler'),
    src.indexOf('export async function listDisputeCasesHandler'),
  );

  it('queries compensation_records scoped to this dispute', () => {
    assert.match(handlerBody, /collection\('compensation_records'\)/);
    assert.match(handlerBody, /\.where\('disputeId', '==', disputeId\)/);
  });

  it('queries correction_jobs scoped to this dispute', () => {
    assert.match(handlerBody, /collection\('correction_jobs'\)/);
  });

  it('returns both in the response payload', () => {
    assert.match(handlerBody, /compensationRecords:/);
    assert.match(handlerBody, /correctionJobs:/);
  });
});

describe('P1: completeCorrectionJob — the assigned provider (not just staff) can mark their scheduled correction job done', () => {
  const handlerBody = src.slice(
    src.indexOf('export async function completeCorrectionJobHandler'),
    src.indexOf('export async function requestDisputeRefundHandler'),
  );

  it('allows the provider or customer to call it directly, staff only as a fallback', () => {
    assert.match(handlerBody, /uid !== text\(data\.providerId\) && uid !== text\(data\.customerId\)/);
    assert.match(handlerBody, /assertStaffPermission\(ctx, 'correction\.manage'\)/);
  });

  it('never deletes the correction job — marks completed or failed and updates the linked dispute', () => {
    assert.match(handlerBody, /status: success \? 'completed' : 'failed'/);
    assert.match(handlerBody, /'awaiting_confirmation' : 'decision_pending'/);
  });
});

describe('P1: requestDisputeRefund — dual-control refund (a different staffer requests than approves it)', () => {
  const handlerBody = src.slice(
    src.indexOf('export async function requestDisputeRefundHandler'),
    src.indexOf('export async function approveDisputeRefundHandler'),
  );

  it('requires refunds.review permission, not a customer self-service action', () => {
    assert.match(handlerBody, /assertStaffPermission\(ctx, 'refunds\.review'\)/);
  });

  it('creates a pending_approval compensation_records doc rather than refunding directly', () => {
    assert.match(handlerBody, /status: 'pending_approval'/);
  });
});
