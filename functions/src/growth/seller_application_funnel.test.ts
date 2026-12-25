import assert from 'node:assert/strict';
import { it } from 'node:test';
import { sellerProgress } from './seller_application_funnel';

it('tracks an unmatched lead, account, pending product, and first published product', () => {
  assert.equal(sellerProgress(5000, '', []).stage, 'awaiting_account');
  assert.equal(sellerProgress(5000, 'seller', []).stage, 'awaiting_product');
  assert.equal(sellerProgress(5000, 'seller', [{ id: 'p', data: { status: 'pending_review' } }]).stage, 'product_in_review');
  assert.deepEqual(sellerProgress(5000, 'seller', [
    { id: 'later', data: { status: 'active', approvedAt: new Date(8000) } },
    { id: 'first', data: { status: 'paused', approvedAt: new Date(6000) } },
    { id: 'test', data: { isTestData: true, approvedAt: new Date(1000) } },
  ]), { stage: 'first_published', firstProductId: 'first', firstPublishedAt: '1970-01-01T00:00:06.000Z' });
});

it('does not call a repeat seller, missing history or incomplete search a new publication', () => {
  const old = { id: 'old', data: { status: 'active', approvedAt: new Date(4000) } };
  const current = { id: 'new', data: { status: 'active', approvedAt: new Date(8000) } };
  assert.equal(sellerProgress(5000, 'seller', [old, current]).stage, 'existing_seller');
  assert.equal(sellerProgress(5000, 'seller', [current], true).stage, 'unconfirmed');
  assert.equal(sellerProgress(5000, 'seller', [{ id: 'legacy', data: { status: 'active' } }]).stage, 'unconfirmed');
  assert.equal(sellerProgress(5000, 'seller', [{ id: 'edited', data: {
    status: 'active', firstApprovedAt: new Date(4000), approvedAt: new Date(8000),
  } }]).stage, 'existing_seller');
});
