import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { phoneIdentityKey } from './phone_identity_registry';

describe('phone_identity_registry', () => {
  it('produces stable hash key for same phone', () => {
    const a = phoneIdentityKey('+905321112233');
    const b = phoneIdentityKey('+905321112233');
    assert.equal(a, b);
    assert.notEqual(a, phoneIdentityKey('+905321112234'));
  });
});
