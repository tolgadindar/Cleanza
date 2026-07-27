import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isValidTurkishMobileE164,
  normalizePhoneE164,
} from './phone_verification_core';

describe('phone_verification_core', () => {
  it('normalizes Turkish mobile to E.164', () => {
    assert.equal(normalizePhoneE164('0532 111 22 33'), '+905321112233');
    assert.equal(normalizePhoneE164('+905321112233'), '+905321112233');
  });

  it('validates Turkish mobile pattern', () => {
    assert.equal(isValidTurkishMobileE164('+905321112233'), true);
    assert.equal(isValidTurkishMobileE164('+14155552671'), false);
  });
});
