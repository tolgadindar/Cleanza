import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRecentSignIn } from './staff_permissions';

describe('isRecentSignIn', () => {
  const now = Date.UTC(2026, 9, 4, 12, 0, 0);
  const secs = (offsetSeconds: number) => Math.floor(now / 1000) - offsetSeconds;

  it('accepts a sign-in inside the window', () => {
    assert.equal(isRecentSignIn(secs(60), now, 900), true);
    assert.equal(isRecentSignIn(secs(900), now, 900), true);
  });

  it('rejects an old or missing sign-in', () => {
    assert.equal(isRecentSignIn(secs(901), now, 900), false);
    assert.equal(isRecentSignIn(undefined, now, 900), false);
    assert.equal(isRecentSignIn('nope', now, 900), false);
    assert.equal(isRecentSignIn(0, now, 900), false);
  });
});
