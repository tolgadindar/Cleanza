import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolveOfferEquipmentMatch } from './submit_provider_offer';

describe('resolveOfferEquipmentMatch — soft equipment matching signal (not a hard filter)', () => {
  it('returns true when the category has no equipment requirement', () => {
    assert.equal(
      resolveOfferEquipmentMatch([], { category: 'temizlik' }),
      true,
    );
    assert.equal(
      resolveOfferEquipmentMatch(undefined, { category: 'temizlik' }),
      true,
    );
  });

  it('returns true when the provider owns every required item for the category', () => {
    assert.equal(
      resolveOfferEquipmentMatch(
        ['Vakum Pompası', 'Manifold Seti', 'Extra Tool'],
        { category: 'klima' },
      ),
      true,
    );
  });

  it('returns false when the provider is missing a required item', () => {
    assert.equal(
      resolveOfferEquipmentMatch(['Vakum Pompası'], { category: 'klima' }),
      false,
    );
    assert.equal(
      resolveOfferEquipmentMatch(undefined, { category: 'klima' }),
      false,
    );
  });

  it('falls back to the fallback category (no equipment) for an unknown category', () => {
    assert.equal(
      resolveOfferEquipmentMatch([], { category: 'bilinmeyen_kategori_xyz' }),
      true,
    );
  });
});
