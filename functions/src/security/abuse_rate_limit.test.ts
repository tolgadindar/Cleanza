import assert from 'node:assert/strict';
import test from 'node:test';

import { RATE_LIMITS } from './abuse_rate_limit';

test('sensitive actions have documented rate limits', () => {
  const actions = [
    'sendPlatformMessage',
    'reportPlatformMessage',
    'blockPlatformParticipant',
    'saveCustomerPriceEstimate',
    'searchMarketplaceProviders',
    'claimVerifiedPhone',
    'createCustomerJobRequest',
    'submitProviderOffer',
  ] as const;
  for (const action of actions) {
    const limit = RATE_LIMITS[action];
    assert.ok(limit.maxAttempts > 0, action);
    assert.ok(limit.windowSeconds > 0, action);
  }
});
