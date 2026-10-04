import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluateTeamPayoutShares } from './team_payout_shares';

const base = {
  providerAmountMinor: 250000,
  leaderId: 'leader',
  teamMemberIds: new Set(['leader', 'a', 'b']),
};

describe('evaluateTeamPayoutShares', () => {
  it('accepts a split and leaves the remainder with the leader', () => {
    const result = evaluateTeamPayoutShares({
      ...base,
      shares: [{ memberId: 'a', amountMinor: 100000 }, { memberId: 'b', amountMinor: 50000 }],
    });
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.leaderRemainderMinor, 100000);
  });

  it('allows an empty split (everything stays with the leader)', () => {
    const result = evaluateTeamPayoutShares({ ...base, shares: [] });
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.leaderRemainderMinor, 250000);
  });

  it('rejects totals above the payable amount', () => {
    const result = evaluateTeamPayoutShares({
      ...base,
      shares: [{ memberId: 'a', amountMinor: 200000 }, { memberId: 'b', amountMinor: 60000 }],
    });
    assert.equal(result.ok, false);
  });

  it('rejects the leader, non-members, duplicates and bad amounts', () => {
    for (const shares of [
      [{ memberId: 'leader', amountMinor: 1000 }],
      [{ memberId: 'stranger', amountMinor: 1000 }],
      [{ memberId: 'a', amountMinor: 1000 }, { memberId: 'a', amountMinor: 2000 }],
      [{ memberId: 'a', amountMinor: 0 }],
      [{ memberId: 'a', amountMinor: -5 }],
      [{ memberId: 'a', amountMinor: 10.5 }],
      [{ memberId: '', amountMinor: 1000 }],
    ]) {
      assert.equal(evaluateTeamPayoutShares({ ...base, shares }).ok, false);
    }
  });

  it('rejects a missing amount or a non-list payload', () => {
    assert.equal(evaluateTeamPayoutShares({ ...base, providerAmountMinor: 0, shares: [] }).ok, false);
    assert.equal(evaluateTeamPayoutShares({ ...base, shares: 'nope' }).ok, false);
  });
});
