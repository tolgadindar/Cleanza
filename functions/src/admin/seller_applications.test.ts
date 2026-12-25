import assert from 'node:assert/strict';
import { it } from 'node:test';
import { sellerContactPatch } from './seller_applications';

it('records who called and who received a product commitment without rewriting the first touch', () => {
  const now = new Date('2026-12-22T09:00:00Z');
  assert.deepEqual(sellerContactPatch('contacted', {}, 'staff1', now), {
    contactedAt: now, contactedBy: 'staff1',
  });
  assert.deepEqual(sellerContactPatch('contacted', { contactedAt: now }, 'staff2', now), {});
  assert.deepEqual(sellerContactPatch('product_promised', { contactedAt: now }, 'staff2', now), {
    productPromisedAt: now, productPromisedBy: 'staff2',
  });
  assert.deepEqual(sellerContactPatch('product_promised', {
    contactedAt: now, productPromisedAt: now,
  }, 'staff3', now), {});
});

it('does not accept a commitment before contact or let CRM mark a product published', () => {
  assert.throws(() => sellerContactPatch('product_promised', {}, 'staff1', new Date()),
    { code: 'failed-precondition' });
  assert.throws(() => sellerContactPatch('first_published', {}, 'staff1', new Date()),
    { code: 'invalid-argument' });
});
