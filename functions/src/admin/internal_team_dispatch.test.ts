import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { evaluateInternalTeamReassign } from './internal_team_dispatch';

const src = readFileSync(join(__dirname, '..', '..', 'src', 'admin', 'internal_team_dispatch.ts'), 'utf8');

const goodJob = {
  dispatchedToInternalTeam: true,
  status: 'payment_pending',
  paymentStatus: 'pending',
  providerId: 'old-seed-provider',
};
const goodOffer = { offerType: 'internal_team_dispatch' };
const goodProvider = { isCleanzaInternalTeam: true, providerStatus: 'approved' };
const goodFinance = { subMerchantKey: 'sub_123' };

function evaluate(over: Partial<Parameters<typeof evaluateInternalTeamReassign>[0]> = {}) {
  return evaluateInternalTeamReassign({
    job: goodJob,
    offer: goodOffer,
    newProviderId: 'new-team-leader',
    newProvider: goodProvider,
    newFinance: goodFinance,
    ...over,
  });
}

describe('reassignInternalTeamJob guard (payable team account only)', () => {
  it('allows a payment_pending internal-team job to move to an approved, payable team account', () => {
    assert.deepEqual(evaluate(), { ok: true });
  });

  it('refuses when the new account has no iyzico sub-merchant (would recreate the dead end)', () => {
    const r = evaluate({ newFinance: {} });
    assert.equal(r.ok, false);
    assert.equal(evaluate({ newFinance: undefined }).ok, false);
    assert.equal(evaluate({ newFinance: { subMerchantKey: '   ' } }).ok, false);
  });

  it('refuses a non-team or unapproved account', () => {
    assert.equal(evaluate({ newProvider: { ...goodProvider, isCleanzaInternalTeam: false } }).ok, false);
    assert.equal(evaluate({ newProvider: { ...goodProvider, providerStatus: 'pending_review' } }).ok, false);
    assert.equal(evaluate({ newProvider: undefined }).ok, false);
  });

  it('refuses once payment has started or the job is no longer payment_pending', () => {
    assert.equal(evaluate({ job: { ...goodJob, paymentStatus: 'paid' } }).ok, false);
    assert.equal(evaluate({ job: { ...goodJob, paymentStatus: 'refunded' } }).ok, false);
    assert.equal(evaluate({ job: { ...goodJob, status: 'work_started' } }).ok, false);
    assert.equal(evaluate({ job: { ...goodJob, dispatchedToInternalTeam: false } }).ok, false);
  });

  it('refuses a missing / non-dispatch offer and a no-op move', () => {
    assert.equal(evaluate({ offer: undefined }).ok, false);
    assert.equal(evaluate({ offer: { offerType: 'normal' } }).ok, false);
    assert.equal(evaluate({ job: { ...goodJob, providerId: 'new-team-leader' } }).ok, false);
  });

  it('never mixes sandbox and live: a live job needs a live account and vice versa', () => {
    assert.equal(evaluate({ newProvider: { ...goodProvider, isTestAccount: true } }).ok, false);
    assert.equal(evaluate({ newFinance: { subMerchantKey: 'k', isTestData: true } }).ok, false);
    assert.equal(
      evaluate({ job: { ...goodJob, isTestData: true }, newProvider: { ...goodProvider, isTestAccount: true } }).ok,
      true,
    );
    assert.equal(evaluate({ job: { ...goodJob, isTestData: true } }).ok, false);
  });

  it('the callable is staff-gated, transactional, audited and keeps the price untouched', () => {
    const body = src.slice(src.indexOf('export const reassignInternalTeamJob'));
    assert.match(body, /assertStaffPermission\(ctx, 'emergency\.reassign'\)/);
    assert.match(body, /db\(\)\.runTransaction/);
    assert.match(body, /evaluateInternalTeamReassign\(/);
    assert.match(body, /writeStaffAudit\(\{\s*eventType: 'internal_team_job_reassigned'/);
    assert.doesNotMatch(body, /agreedPrice|calculateCleanzaPricing/);
    // The old account is only unlocked when it is still locked by this very job.
    assert.match(body, /activeJobId === jobId/);
  });

  it('is exported from index.ts', () => {
    const indexSrc = readFileSync(join(__dirname, '..', '..', 'src', 'index.ts'), 'utf8');
    assert.match(indexSrc, /reassignInternalTeamJob/);
  });
});
