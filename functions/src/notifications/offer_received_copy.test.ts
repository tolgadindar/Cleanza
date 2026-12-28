import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatTl, offerCustomerTotal, offerReceivedCopy } from './offer_received_copy';

const jobId = 'Be1G76r2x22HoykmlDaB';

describe('offer received texts', () => {
  it('an offer priced by Cleanza tells the total to pay, not the usta amount', () => {
    const copy = offerReceivedCopy({
      jobId,
      offer: { price: 1000, providerAmount: 1000, offerType: 'internal_team_dispatch' },
      job: {},
    });
    assert.equal(
      copy.smsBody,
      `Cleanza: Teklifiniz hazır, toplam 1.180 TL. İnceleyin: https://app.cleanza.com.tr/#/customer-home?is=${jobId}`,
    );
    assert.match(copy.body, /1\.180 TL/);
    assert.doesNotMatch(copy.body, /ustanızı seçin/);
  });

  it('a usta offer asks to compare', () => {
    const copy = offerReceivedCopy({ jobId, offer: { price: 2500 }, job: {} });
    assert.match(copy.smsBody, /yeni teklif geldi, toplam 2\.950 TL/);
    assert.match(copy.body, /ustanızı seçin/);
  });

  it('counts the urgent-job fee the checkout will charge', () => {
    assert.equal(offerCustomerTotal({ price: 1000 }, { isEmergency: true }), 1360);
  });

  it('leaves the amount out when it is unknown or a discovery visit', () => {
    assert.doesNotMatch(offerReceivedCopy({ jobId, offer: {}, job: null }).smsBody, /toplam|NaN/);
    assert.equal(offerCustomerTotal({ price: 500, offerType: 'discovery' }, {}), null);
    assert.equal(offerCustomerTotal({ price: 500, providerRole: 'provider_discovery' }, {}), null);
  });

  it('stays within one 150 character SMS even for long ids and amounts', () => {
    const sms = offerReceivedCopy({ jobId: 'a'.repeat(20), offer: { price: 123456.78 }, job: {} }).smsBody;
    assert.ok(sms.length <= 150, String(sms.length));
  });

  it('writes amounts the Turkish way', () => {
    assert.equal(formatTl(1180), '1.180');
    assert.equal(formatTl(1180.5), '1.180,50');
    assert.equal(formatTl(999), '999');
    assert.equal(formatTl(1234567), '1.234.567');
  });
});
