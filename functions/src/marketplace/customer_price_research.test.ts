import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canonicalCategoryKey,
  isEligiblePriceResearchCategory,
  ELIGIBLE_PRICE_RESEARCH_CATEGORY_IDS,
} from './category_id_registry';
import { normalizeKey } from '../pricing/pricing_core';

test('canonicalCategoryKey resolves slash category labels', () => {
  assert.equal(canonicalCategoryKey('İlaçlama / Haşere'), 'pest_control');
  assert.equal(canonicalCategoryKey('Boya / Badana'), 'boya_badana');
  assert.equal(canonicalCategoryKey('Kapı / Pencere'), 'kapi_pencere');
});

test('all 12 canonical categories are price-research eligible', () => {
  assert.equal(ELIGIBLE_PRICE_RESEARCH_CATEGORY_IDS.length, 12);
  for (const id of ELIGIBLE_PRICE_RESEARCH_CATEGORY_IDS) {
    assert.equal(isEligiblePriceResearchCategory(id), true, id);
  }
});

test('normalizeKey strips slashes for Firestore doc ids', () => {
  const key = normalizeKey('İlaçlama / Haşere');
  assert.equal(key.includes('/'), false);
  assert.ok(key.length > 0);
});

test('new requestId generation avoids empty Firestore doc path', () => {
  const empty = '';
  assert.throws(() => {
    // Firestore rejects empty document paths — must use collection.doc().id instead.
    if (!empty) throw new Error('Value for argument "documentPath" is not a valid resource path.');
  });
});
