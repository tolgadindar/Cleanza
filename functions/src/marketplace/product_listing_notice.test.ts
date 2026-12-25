import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { isEventSuppressed } from '../notifications/notification_policy';
import { listingNeedsTeamAlert, listingReviewNotice, SELLER_NOTICE_EVENT } from './product_catalog';

describe('product listing notices', () => {
  it('uses an event the engine actually delivers', () => {
    assert.equal(isEventSuppressed(SELLER_NOTICE_EVENT), false);
    assert.equal(isEventSuppressed('jobStatusChanged'), true);
  });

  it('tells the seller whether the product is live or why not', () => {
    const ok = listingReviewNotice(true, 'Salon avizesi', '');
    assert.equal(ok.title, 'Ürününüz yayında');
    assert.equal(ok.emailSubject, 'Cleanza: Ürününüz yayında');
    assert.match(ok.body, /Salon avizesi/);
    const no = listingReviewNotice(false, 'Salon avizesi', 'Fotoğraf bulanık');
    assert.equal(no.title, 'Ürününüz onaylanmadı');
    assert.equal(no.body, 'Salon avizesi: Fotoğraf bulanık');
    assert.equal(no.actionRoute, '/provider_products');
  });

  it('alerts the team once per real submission', () => {
    const real = { staffUid: null, isTestData: false, previousStatus: '' };
    assert.equal(listingNeedsTeamAlert(real), true);
    assert.equal(listingNeedsTeamAlert({ ...real, previousStatus: 'rejected' }), true);
    assert.equal(listingNeedsTeamAlert({ ...real, previousStatus: 'active' }), true);
    assert.equal(listingNeedsTeamAlert({ ...real, previousStatus: 'pending_review' }), false);
    assert.equal(listingNeedsTeamAlert({ ...real, isTestData: true }), false);
    assert.equal(listingNeedsTeamAlert({ ...real, staffUid: 'staff-1' }), false);
  });
});
