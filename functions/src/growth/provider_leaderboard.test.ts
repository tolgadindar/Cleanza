import assert from 'node:assert/strict';
import { test } from 'node:test';

const entries = [
  { rank: 1, providerId: 'usta1', providerName: 'Ali', completedJobs: 1, avgRating: 5, netEarnings: 400, score: 5 },
  { rank: 2, providerId: 'usta2', providerName: 'Veli', completedJobs: 1, avgRating: 4, netEarnings: 900, score: 4 },
];
/* eslint-disable @typescript-eslint/no-var-requires */
require('../test_accounts/admin_sdk').adminFirestore = () => ({
  collection: (name: string) => ({
    doc: () => ({ get: async () => ({ exists: true, data: () => (name === 'users' ? { isProvider: true } : { entries }) }) }),
  }),
});
const { getProviderLeaderboardHandler } = require('./provider_leaderboard') as typeof import('./provider_leaderboard');
/* eslint-enable @typescript-eslint/no-var-requires */

test("an usta gets only their own earnings, not another usta's", async () => {
  const board = await getProviderLeaderboardHandler({
    auth: { uid: 'usta1' }, data: { periodType: 'week', view: 'provider' }, rawRequest: { headers: {} },
  } as never);
  assert.equal(board.entries.length, 2);
  assert.equal((board.entries[0] as { netEarnings?: number }).netEarnings, 400);
  assert.ok(!JSON.stringify(board.entries[1]).includes('900'));
  assert.equal((board.entries[1] as { providerName?: string }).providerName, 'Veli');
});
