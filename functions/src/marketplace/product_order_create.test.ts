import { strict as assert } from 'node:assert';
import { beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PRODUCT_PAGE_CALLABLE_REGIONS } from '../config/callable_regions';
import { orderAttribution, PRODUCT_SELLER_CAPABILITY } from './product_order_core';

// In-memory Firestore: just what creating an order reads and writes.
const store = new Map<string, Record<string, unknown>>();
function ref(path: string): any {
  return {
    path,
    id: path.split('/').pop(),
    collection: (name: string) => ({ doc: (id: string) => ref(`${path}/${name}/${id}`) }),
    get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
  };
}
const fakeDb = {
  collection: (name: string) => ({ doc: (id: string) => ref(`${name}/${id}`) }),
  getAll: async (...refs: { path: string }[]) =>
    refs.map((r) => ({ exists: store.has(r.path), data: () => store.get(r.path) })),
  batch: () => {
    const writes: Array<[string, Record<string, unknown>]> = [];
    return {
      create: (r: { path: string }, data: Record<string, unknown>) => void writes.push([r.path, data]),
      set: (r: { path: string }, data: Record<string, unknown>) => void writes.push([r.path, data]),
      commit: async () => writes.forEach(([path, data]) => store.set(path, data)),
    };
  },
};
/* eslint-disable @typescript-eslint/no-var-requires */
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFirestore = () => fakeDb;
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => 'now' });
require('../pricing/finance_config').readFinanceConfig = async () => undefined;
require('./regulated_work_gate').assertRegulatedWorkEligible = async () => undefined;

const { createProductOrder } = require('./product_orders') as typeof import('./product_orders');
/* eslint-enable @typescript-eslint/no-var-requires */

let orderNumber = 0;
async function order(extra: Record<string, unknown> = {}, uid = 'musteri'): Promise<Record<string, unknown>> {
  const orderId = `urun_siparis_${String(++orderNumber).padStart(4, '0')}`;
  const answer = (await createProductOrder.run({
    auth: { uid },
    data: {
      orderId,
      sellerId: 'usta1',
      items: [{ listingId: 'ilan1', quantity: 1 }],
      district: 'Bornova',
      addressLine: 'Deneme Mahallesi 1. Sokak No 2',
      source: 'ad_page',
      ...extra,
    },
  } as never)) as { ok: boolean; jobId: string };
  assert.equal(answer.ok, true);
  return store.get(`jobs/${answer.jobId}`) as Record<string, unknown>;
}

function seed() {
  store.clear();
  store.set('users/musteri', { fullName: 'Deneme Müşteri' });
  store.set('users/usta1', { userType: 'provider', providerStatus: 'approved', fullName: 'Deneme Usta' });
  store.set(`providerCapabilities/usta1_${PRODUCT_SELLER_CAPABILITY}`, { status: 'approved' });
  store.set('providerFinancePrivate/usta1', {
    subMerchantKey: 'anahtar', legalStatus: 'PRIVATE_COMPANY', reviewStatus: 'approved_for_invoice',
    registeredTitle: 'Deneme Ticaret', taxOffice: 'Bornova', taxNumber: '1234567890', iban: 'TR0000',
    verifiedAddress: 'Gizli Sokak 1', email: 'gizli@ornek.test', phoneNumber: '05550000000',
  });
  store.set('providerInstallZones/usta1/private/seller', { fees: { Bornova: 300 } });
  store.set('productListings/ilan1', {
    status: 'active', city: 'İzmir', title: 'Kristal avize', images: ['https://ornek.test/1.jpg'],
    providerId: 'usta1', productType: 'avize', inStock: true,
  });
  store.set('productListings/ilan1/private/seller', { productPrice: 1000, extraInstallFee: 0 });
}

describe('an usta buys from the product page', () => {
  beforeEach(seed);

  it('rejects stale totals before writing and on a retry of a multi-item order', async () => {
    const items = [{ listingId: 'ilan1', quantity: 3 }];
    const orderId = 'urun_coklu_123456';
    await assert.rejects(order({ items, orderId, expectedTotal: 1 }), /fiyat değişti/);
    assert.ok(!store.has('jobs/' + orderId));
    const expectedTotal = require('../pricing/cleanza_pricing').calculateCleanzaPricing(3900, undefined, { itemCount: 3 }).customerTotal;
    await order({ items, orderId, expectedTotal });
    await order({ items, orderId, expectedTotal });
    await assert.rejects(order({ items, orderId, expectedTotal: 1 }), /fiyat değişti/);
  });

  it('another usta orders like any buyer, and stays the buyer of the order', async () => {
    store.set('users/usta2', { userType: 'provider', providerStatus: 'pending_review', fullName: 'Alıcı Usta' });
    const job = await order({}, 'usta2');
    assert.equal(job.customerId, 'usta2');
    assert.equal(job.acceptedProviderId, 'usta1');
    assert.equal(job.status, 'payment_pending');
    assert.equal(store.get('users/usta2')?.userType, 'provider');
  });

  it('nobody buys their own product', async () => {
    await assert.rejects(order({}, 'usta1'), /Kendi ürününüzü satın alamazsınız\./);
    assert.equal([...store.keys()].some((path) => path.startsWith('jobs/')), false);
  });

  it('the seller cannot buy their own product from their separate buyer account', async () => {
    store.set('users/alici_hesabi', { userType: 'customer', linkedOwnerUid: 'usta1' });
    store.set('separate_buyer_accounts/alici_hesabi', { uid: 'alici_hesabi', ownerUid: 'usta1', ownerKind: 'provider' });
    await assert.rejects(order({}, 'alici_hesabi'), /Kendi ürününüzü satın alamazsınız\./);
    assert.equal([...store.keys()].some((path) => path.startsWith('jobs/')), false);
    // The profile field is not what decides: the server-only record is.
    store.set('users/alici_hesabi', { userType: 'customer' });
    await assert.rejects(order({}, 'alici_hesabi'), /Kendi ürününüzü satın alamazsınız\./);
  });

  it('the separate buyer account of another usta or staff member orders like any buyer', async () => {
    store.set('users/alici_hesabi', { userType: 'customer', linkedOwnerUid: 'usta9' });
    store.set('separate_buyer_accounts/alici_hesabi', { uid: 'alici_hesabi', ownerUid: 'usta9', ownerKind: 'provider' });
    const job = await order({}, 'alici_hesabi');
    assert.equal(job.customerId, 'alici_hesabi');
    assert.equal(job.status, 'payment_pending');
  });

  it('naming another seller does not get around it: the listing must be that seller\'s', async () => {
    store.set('users/usta2', { userType: 'provider', providerStatus: 'approved' });
    await assert.rejects(order({ sellerId: 'usta2' }, 'usta1'), /tek satıcının ürünleri/);
    assert.equal([...store.keys()].some((path) => path.startsWith('jobs/')), false);
  });
});

describe('a seller in another province', () => {
  beforeEach(() => {
    seed();
    store.set('providerInstallZones/usta1/private/seller', { fees: { Çankaya: 400 } });
    store.set('productListings/ilan1', { ...store.get('productListings/ilan1'), city: 'Ankara' });
  });

  it('the order is written in the province the product is sold in', async () => {
    const job = await order({ district: 'Çankaya' });
    assert.equal(job.city, 'Ankara');
    assert.equal(job.district, 'Çankaya');
    assert.equal(job.locationText, 'Çankaya, Ankara');
    const priv = store.get(`jobs/${job.jobId}/private/customer`) as Record<string, unknown>;
    assert.match(String(priv.fullAddress), /Çankaya\/Ankara$/);
  });

  it('a district of another province is refused', async () => {
    await assert.rejects(order({ district: 'Bornova' }), /İlçe seçin\./);
  });

  it('products of two provinces cannot share one order', async () => {
    store.set('productListings/ilan2', { ...store.get('productListings/ilan1'), city: 'İzmir' });
    store.set('productListings/ilan2/private/seller', { productPrice: 500, extraInstallFee: 0 });
    await assert.rejects(
      order({ district: 'Çankaya', items: [{ listingId: 'ilan1', quantity: 1 }, { listingId: 'ilan2', quantity: 1 }] }),
      /aynı ilde/,
    );
  });
});

describe('the ad an order came from', () => {
  beforeEach(seed);

  it('is saved on the order with the time, card by card', async () => {
    const job = await order({
      attribution: {
        utm_source: 'meta', utm_medium: 'paid', utm_campaign: 'urun_karusel', utm_content: 'kart3', fbclid: true,
      },
    });
    assert.deepEqual(job.attribution, {
      utm_source: 'meta', utm_medium: 'paid', utm_campaign: 'urun_karusel', utm_content: 'kart3', fbclid: true,
    });
    assert.equal(job.attributedAt, 'now');
    assert.deepEqual((job.productOrder as Record<string, unknown>).source, 'ad_page');
  });

  it('keeps only the known labels, in safe characters, at most 100 long', async () => {
    const job = await order({
      attribution: {
        utm_source: ' me<ta> ',
        utm_medium: 'x'.repeat(250),
        utm_campaign: 'ürün karusel/2026',
        utm_content: '<script>',
        utm_term: 42,
        fbclid: 'IwAR0-gizli-tiklama-kimligi',
        gclid: 'abc',
        phone: '05550000000',
      },
    });
    assert.deepEqual(job.attribution, {
      utm_source: 'meta',
      utm_medium: 'x'.repeat(100),
      utm_campaign: 'rnkarusel2026',
      utm_content: 'script',
    });
  });

  it('an order without it is created exactly as before', async () => {
    for (const attribution of [undefined, null, {}, 'meta', ['meta'], { utm_source: '', fbclid: false }]) {
      const job = await order(attribution === undefined ? {} : { attribution });
      assert.equal('attribution' in job, false, JSON.stringify(attribution));
      assert.equal('attributedAt' in job, false);
      assert.equal(job.status, 'payment_pending');
      assert.equal(job.agreedPrice, 1300);
    }
  });

  it('is not rewritten when the same order key is sent again', async () => {
    const first = await order({ orderId: 'urun_ayni_anahtar_1', attribution: { utm_content: 'kart1' } });
    const again = await order({ orderId: 'urun_ayni_anahtar_1', attribution: { utm_content: 'kart9' } });
    assert.deepEqual(first.attribution, { utm_content: 'kart1' });
    assert.deepEqual(again.attribution, { utm_content: 'kart1' });
  });

  it('the click id itself is never kept, only that there was one', () => {
    assert.deepEqual(orderAttribution({ fbclid: true }), { fbclid: true });
    assert.equal(orderAttribution({ fbclid: 'IwAR0abc' }), null);
    assert.equal(orderAttribution({ fbclid: 1 }), null);
  });
});

describe('installation as a separate, optional service', () => {
  beforeEach(() => {
    seed();
    store.set('system_settings/productInstallation', { separateSale: true });
  });
  const consent = { installation: 'separate', installationConsent: '2026-12-27' };
  const summary = (job: Record<string, unknown>) =>
    store.get(`productOrderPrivate/${job.jobId}/customer/summary`) as Record<string, any>;

  it('records the two prices, the fee that is not refunded and the accepted text', async () => {
    const job = await order({ ...consent, expectedTotal: 1534 });
    assert.equal(job.agreedPrice, 1300);
    assert.deepEqual((job.productOrder as any).installation, { mode: 'separate' });
    const { installation, customerTotal } = summary(job);
    assert.equal(customerTotal, 1534);
    assert.equal(installation.productTotal, 1180);
    assert.equal(installation.installTotal, 354);
    assert.equal(installation.installFee, 300);
    assert.equal(installation.refundAfterInstall, 1234);
    assert.match(installation.consentText, /300,00 TL montaj ücreti geri ödenmez, kalan 1\.234,00 TL iade edilir/);
    assert.equal(installation.consentedByUid, 'musteri');
  });

  it('without installation only the product is paid, and the seller sees it in the title', async () => {
    const job = await order({ installation: 'none', expectedTotal: 1180 });
    assert.equal(job.agreedPrice, 1000);
    assert.match(String(job.title), /montajsız, elden teslim/);
    assert.equal((job.productItems as any[])[0].unitInstallFee, 0);
    assert.equal(summary(job).customerTotal, 1180);
  });

  it('is refused without the consent, while switched off, for certified work and with no pickup address', async () => {
    await assert.rejects(order({ installation: 'separate' }), /onayı eksik/);
    await assert.rejects(order({ installation: 'baska' }), /geçersiz/);
    store.set('productListings/ilan1', { ...store.get('productListings/ilan1'), productType: 'klima' });
    await assert.rejects(order({ installation: 'none' }), /Montaj seçenekleri değişti/);
    seed();
    await assert.rejects(order(consent), /Montaj seçenekleri değişti/);
    store.set('system_settings/productInstallation', { separateSale: true });
    store.set('providerFinancePrivate/usta1', { ...store.get('providerFinancePrivate/usta1'), verifiedAddress: '' });
    await assert.rejects(order(consent), /Montaj seçenekleri değişti|hazır değil/);
    assert.equal([...store.keys()].some((path) => path.startsWith('jobs/')), false);
  });

  it('an app that does not know the choice keeps the single price and the old refund rule', async () => {
    const job = await order({ expectedTotal: 1534 });
    assert.equal('installation' in (job.productOrder as any), false);
    assert.equal('installation' in summary(job), false);
  });

  it('a retry with another choice is not the same order', async () => {
    const orderId = 'urun_secim_123456';
    await order({ ...consent, orderId, expectedTotal: 1534 });
    await order({ ...consent, orderId, expectedTotal: 1534 });
    await assert.rejects(order({ installation: 'none', orderId, expectedTotal: 1534 }), /Sepet değişti/);
  });

  it('a basket at the commission step, where the split would mislead, keeps the single price', () => {
    const { separateInstallation } = require('./product_installation');
    const { computeProductOrderQuote } = require('./product_order_core');
    const line = { listingId: 'a', title: 'a', imageUrl: '', quantity: 1, extraInstallFee: 0 };
    assert.equal(separateInstallation(computeProductOrderQuote({ lines: [{ ...line, productPrice: 95000 }], zoneFee: 10000 })), null);
    assert.ok(separateInstallation(computeProductOrderQuote({ lines: [{ ...line, productPrice: 50000 }], zoneFee: 1000 })));
  });

  it('the page leaves the choice and the consent to the buyer', () => {
    const html = readFileSync(join(__dirname, '..', '..', '..', 'web', 'go', 'urun.html'), 'utf8');
    const step = /<div id="install-step" hidden>[\s\S]*?<h2 id="time-title">/.exec(html)?.[0] ?? '';
    assert.equal(step.match(/type="radio"/g)?.length, 2);
    assert.match(step, /id="install-agree"/);
    assert.doesNotMatch(step, /checked/);
  });
});

describe('the product page sends the same thing the server keeps', () => {
  const html = readFileSync(join(__dirname, '..', '..', '..', 'web', 'go', 'urun.html'), 'utf8');
  const source = /function adAttribution\(\) \{[\s\S]*?\n {2}\}/.exec(html)?.[0] ?? '';
  const fromLink = (search: string) =>
    new Function('location', 'URLSearchParams', `${source}; return adAttribution();`)({ search }, URLSearchParams);

  it('reads the campaign labels of the ad link, and of fbclid only that it is there', () => {
    const sent = fromLink(
      '?id=ilan1&utm_source=meta&utm_medium=paid&utm_campaign=urun_karusel&utm_content=kart7&fbclid=IwAR0abc&ilce=Bornova',
    );
    assert.deepEqual(sent, {
      utm_source: 'meta', utm_medium: 'paid', utm_campaign: 'urun_karusel', utm_content: 'kart7', fbclid: true,
    });
    assert.deepEqual(orderAttribution(sent), sent);
  });

  it('cleans a tampered link the same way, and sends nothing for a plain one', () => {
    const sent = fromLink(`?id=ilan1&utm_source=${encodeURIComponent('me<ta> ')}&utm_content=${'k'.repeat(300)}`);
    assert.deepEqual(sent, { utm_source: 'meta', utm_content: 'k'.repeat(100) });
    assert.deepEqual(orderAttribution(sent), sent);
    assert.equal(fromLink('?id=ilan1&ilce=Bornova'), null);
  });

  it('sends it with the order, outside the cookie answer', () => {
    assert.match(html, /const attribution = adAttribution\(\);/);
    assert.match(html, /source: 'ad_page',\s*\.\.\.\(attribution \? \{ attribution \} : \{\}\),/);
  });
});

describe('the first screen of the product page', () => {
  const html = readFileSync(join(__dirname, '..', '..', '..', 'web', 'go', 'urun.html'), 'utf8');

  it('shows price, district, order button and refund promise before anything else', () => {
    const at = ['id="price"', 'id="district"', 'id="start"', 'id="assurance"', 'id="description"', 'id="order"', 'id="address"']
      .map((part) => html.indexOf(part));
    assert.ok(at.every((i) => i > 0));
    assert.deepEqual(at, [...at].sort((a, b) => a - b));
    // The refund promise sits right under the button, in its own line.
    assert.match(html, /<p class="hint" id="assurance">[^<]*24 saat içinde[^<]*tamamı iade edilir\.<\/p>/);
  });

  it('opens the form only with a district that is served', () => {
    // The button opens the form (and counts the press) only once a served district is chosen.
    assert.match(html, /if \(district\(\)\) \{ step\('siparis_basildi'\); openOrder\(\); return; \}/);
    // Choosing a district shows the price; it does not open the form by itself.
    assert.doesNotMatch(html, /wantsOrder/);
    assert.match(html, /\$\('order'\)\.hidden = !ready \|\| !ordering;/);
  });
});

describe('the product page does not keep the buyer waiting for the payment page', () => {
  const html = readFileSync(join(__dirname, '..', '..', '..', 'web', 'go', 'urun.html'), 'utf8');
  const take = (name: string) => new RegExp(`(?:async )?function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n {2}\\}`).exec(html)?.[0] ?? '';

  it('wakes the six payment functions with an empty call while the SMS is on its way, and only when nobody is signed in', () => {
    const calls: Array<[string, unknown]> = [];
    const fb = (currentUser: unknown) => ({
      auth: { currentUser },
      call: (name: string, data: unknown) => {
        calls.push([name, data]);
        return Promise.reject(new Error('unauthenticated'));
      },
    });
    const warmUp = new Function(`${take('warmUp')}; return warmUp;`)();
    warmUp(fb(null));
    assert.deepEqual(
      calls.map(([name]) => name),
      ['verifyPhoneOtp', 'setMyPaymentIdentity', 'createProductOrder', 'generateLegalDocumentInstance', 'acceptLegalDocument', 'createIyzicoCheckoutSession'],
    );
    // Empty: no phone (a wrong code would count against the real one), no order.
    for (const [, data] of calls) assert.deepEqual(data, {});
    calls.length = 0;
    warmUp(fb({ uid: 'biri' }));
    assert.equal(calls.length, 0);
    assert.match(html, /warmUp\(fb\);\s*await fb\.call\('sendPhoneOtp'/);
  });

  it('accepts the three agreements side by side, each with its own document', async () => {
    const running: string[] = [];
    let most = 0;
    const accepted: Array<Record<string, unknown>> = [];
    const fb = {
      call: async (name: string, data: Record<string, unknown>) => {
        if (name === 'generateLegalDocumentInstance') {
          running.push(String(data.documentType));
          most = Math.max(most, running.length);
          await new Promise((done) => setTimeout(done, 5));
          return { documentInstanceId: `belge_${data.documentType}`, documentHash: `ozet_${data.documentType}` };
        }
        accepted.push(data);
        running.pop();
        return {};
      },
    };
    const acceptAgreements = new Function('page', 'slot', 'money', `${take('acceptAgreements')}; return acceptAgreements;`)(
      { listing: { sellerName: 'Satıcı', title: 'Avize', sellerId: 'usta1' } },
      { label: 'Yarın 10:00' },
      (n: number) => `₺${n}`,
    );
    await acceptAgreements(fb, 'alici1', { jobId: 'urun_1', offerId: 'teklif_1' }, { fullName: 'Deneme Alıcı' }, 100);
    assert.equal(most, 3, 'all three were asked for before the first came back');
    assert.deepEqual(
      accepted.map((a) => [a.documentInstanceId, a.documentHash, a.action]).sort(),
      ['customer_framework_agreement', 'direct_service_agreement', 'payment_terms'].map((t) => [`belge_${t}`, `ozet_${t}`, 'accept']),
    );
  });

  it('a refused agreement still stops the payment', async () => {
    const fb = { call: async (name: string) => { if (name === 'acceptLegalDocument') throw new Error('red'); return {}; } };
    const acceptAgreements = new Function('page', 'slot', 'money', `${take('acceptAgreements')}; return acceptAgreements;`)(
      { listing: { title: 'Avize', sellerId: 'usta1' } }, { label: '' }, String,
    );
    await assert.rejects(acceptAgreements(fb, 'alici1', { jobId: 'j', offerId: 'o' }, { fullName: 'A B' }, 1), /red/);
  });
});

describe('the functions the product page waits on also run next to the database', () => {
  const root = join(__dirname, '..', '..', '..');
  const both = ['us-central1', 'europe-west1'];
  const regionsOf = (fn: unknown) => (fn as { __endpoint: { region?: string[] } }).__endpoint.region;

  it('each of the eight is deployed under the same name in both regions, checks unchanged', async () => {
    const [orders, sales, otp, identity, checkout, legal] = await Promise.all([
      import('./product_orders'),
      import('./product_sales_page'),
      import('../identity/phone_otp'),
      import('../payments/customer_payment_identity'),
      import('../payments/iyzico_checkout'),
      import('../legal/contract_engine'),
    ]);
    const eight: Record<string, unknown> = {
      getProductSalesPage: sales.getProductSalesPage,
      sendPhoneOtp: otp.sendPhoneOtp,
      verifyPhoneOtp: otp.verifyPhoneOtp,
      setMyPaymentIdentity: identity.setMyPaymentIdentity,
      createProductOrder: orders.createProductOrder,
      generateLegalDocumentInstance: legal.generateLegalDocumentInstance,
      acceptLegalDocument: legal.acceptLegalDocument,
      createIyzicoCheckoutSession: checkout.createIyzicoCheckoutSession,
    };
    assert.deepEqual(PRODUCT_PAGE_CALLABLE_REGIONS, both);
    for (const [name, fn] of Object.entries(eight)) assert.deepEqual(regionsOf(fn), both, name);
    // The three that move money or write the order still refuse a caller without App Check.
    const sources: Record<string, string> = {
      setMyPaymentIdentity: 'payments/customer_payment_identity.ts',
      createProductOrder: 'marketplace/product_orders.ts',
      createIyzicoCheckoutSession: 'payments/iyzico_checkout.ts',
    };
    for (const [name, file] of Object.entries(sources)) {
      const src = readFileSync(join(root, 'functions', 'src', file), 'utf8');
      const options = src.slice(src.indexOf(`export const ${name} = onCall(`)).slice(0, 200);
      assert.match(options, /region: PRODUCT_PAGE_CALLABLE_REGIONS,[^}]*enforceAppCheck: true/, name);
    }
  });

  it('every function the page calls is one of the eight', () => {
    const html = readFileSync(join(root, 'web', 'go', 'urun.html'), 'utf8');
    const called = new Set([...html.matchAll(/(?:fb\.call|publicCall)\('([A-Za-z]+)'/g)].map((m) => m[1]));
    // Since 19 Dec also the waitlist of a district without install: submitCustomerQuickLead,
    // in both regions too (customer_quick_lead.test.ts) and never part of an order.
    assert.deepEqual([...called].sort(), [
      'acceptLegalDocument', 'createIyzicoCheckoutSession', 'createProductOrder', 'generateLegalDocumentInstance',
      'getProductSalesPage', 'sendPhoneOtp', 'setMyPaymentIdentity', 'submitCustomerQuickLead', 'verifyPhoneOtp',
    ]);
    // warmUp wakes them by name too.
    for (const name of html.match(/for \(const name of \[([\s\S]*?)\]\)/)?.[1].match(/[A-Za-z]+/g) ?? []) {
      assert.ok(called.has(name), name);
    }
  });

  it('the pages call the European copy, and the two pages load the same shop-window script', () => {
    const html = readFileSync(join(root, 'web', 'go', 'urun.html'), 'utf8');
    const list = readFileSync(join(root, 'web', 'go', 'urunler.html'), 'utf8');
    const script = readFileSync(join(root, 'web', 'go', 'urun-vitrin.js'), 'utf8');
    assert.match(html, /const FUNCTIONS_REGION = 'europe-west1';/);
    assert.match(html, /getFunctions\(app, FUNCTIONS_REGION\)/);
    assert.match(html, /'https:\/\/' \+ FUNCTIONS_REGION \+ '-' \+ projectId \+ '\.cloudfunctions\.net'/);
    assert.match(script, /'https:\/\/europe-west1-' \+ projectId \+ '\.cloudfunctions\.net'/);
    assert.doesNotMatch(html + script, /us-central1/);
    const version = (page: string) => /urun-vitrin\.js\?v=([0-9a-z]+)/.exec(page)?.[1];
    assert.ok(version(html));
    assert.equal(version(html), version(list));
  });

  it('a fix to a /go page reaches the buyer on the next visit, not an hour later', () => {
    const hosting = JSON.parse(readFileSync(join(root, 'firebase.json'), 'utf8')).hosting as Array<{
      target: string; public: string; headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    }>;
    const serving = hosting.filter((site) => site.public === 'build/web');
    assert.deepEqual(serving.map((site) => site.target).sort(), ['admin', 'app']);
    for (const site of serving) {
      const rule = site.headers?.find((h) => h.source === '/go/**');
      assert.deepEqual(rule?.headers, [{ key: 'Cache-Control', value: 'no-cache' }], site.target);
    }
  });
});
