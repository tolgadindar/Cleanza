import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { __legalReleaseTestHelpers } from './legal_release';

describe('legal_release', () => {
  it('sha256 is stable', () => {
    const h = __legalReleaseTestHelpers.sha256('test');
    assert.equal(h.length, 64);
  });

  it('blocks production when KEP or ETBIS pending', () => {
    assert.throws(
      () => __legalReleaseTestHelpers.assertLegalReleaseProductionReady(false),
      /LEGAL_RELEASE_NOT_READY/,
    );
  });

  it('allows sandbox test data', () => {
    __legalReleaseTestHelpers.assertLegalReleaseProductionReady(true);
  });
});
