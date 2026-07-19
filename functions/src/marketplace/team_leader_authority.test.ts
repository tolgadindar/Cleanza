import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  resolveTeamLeaderId,
  teamLeaderNormalizationPatch,
} from '../marketplace/team_leader_authority';

describe('team_leader_authority', () => {
  it('prefers teamLeaderId', () => {
    assert.equal(
      resolveTeamLeaderId({
        teamLeaderId: 'L1',
        ownerId: 'O1',
        leaderIds: ['X'],
      }),
      'L1',
    );
  });

  it('falls back to ownerId', () => {
    assert.equal(resolveTeamLeaderId({ ownerId: 'O9' }), 'O9');
  });

  it('normalization collapses multiple leaders', () => {
    const patch = teamLeaderNormalizationPatch({
      ownerId: 'O1',
      leaderIds: ['A', 'O1'],
      managerIds: ['M'],
    });
    assert.ok(patch);
    assert.equal(patch!.teamLeaderId, 'O1');
    assert.deepEqual(patch!.leaderIds, ['O1']);
    assert.deepEqual(patch!.managerIds, []);
  });

  it('normalization is idempotent', () => {
    assert.equal(
      teamLeaderNormalizationPatch({
        teamLeaderId: 'L1',
        leaderIds: ['L1'],
        managerIds: [],
      }),
      null,
    );
  });
});
