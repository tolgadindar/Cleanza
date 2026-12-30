import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

/**
 * Ordering at an usta's fixed price, on the real function code from the price
 * list to the pending offer. Stand-ins: Firestore, notices, legal and phone
 * records, the market list and the general usta gate (tested on its own).
 */
type Doc = Record<string, any>;
const store = new Map<string, Doc>();
let autoId = 0;

/* eslint-disable @typescript-eslint/no-var-requires */
const { FieldValue } = require('firebase-admin/firestore');
/** Applies `a.b` paths of an update and server timestamps, as Firestore does. */
const merge = (target: Doc, d: Doc): Doc => {
  const out = structuredClone(target);
  for (const [key, value] of Object.entries(d)) {
    const path = key.split('.');
    const last = path.pop()!;
    const parent = path.reduce((o, k) => (o[k] ??= {}), out);
    parent[last] = value instanceof FieldValue ? 'now' : value;
  }
  return out;
};
const ref = (path: string): any => ({
  path,
  id: path.split('/').pop(),
  collection: (name: string) => collection(`${path}/${name}`),
  get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
  set: (d: Doc) => void store.set(path, merge({}, d)),
  update: (d: Doc) => {
    assert.ok(store.has(path), `update of missing ${path}`);
    store.set(path, merge(store.get(path)!, d));
  },
});
const collection = (col: string): any => ({
  doc: (id?: string) => ref(`${col}/${id ?? `auto${++autoId}`}`),
  where: (field: string, op: string, value: any) => ({
    get: async () => {
      const docs = [...store]
        .filter(([p, d]) => p.startsWith(`${col}/`) && (op === 'in' ? value.includes(d[field]) : d[field] === value))
        .map(([p]) => ({ id: p.split('/').pop(), ref: ref(p), data: () => store.get(p) }));
      return { docs, empty: !docs.length };
    },
  }),
});
const writer = () => {
  const ops: (() => void)[] = [];
  return {
    get: (r: any) => {
      assert.equal(ops.length, 0, 'reads come before writes');
      return r.get();
    },
    set: (r: any, d: Doc) => void ops.push(() => r.set(d)),
    update: (r: any, d: Doc) => void ops.push(() => r.update(d)),
    commit: async () => ops.forEach((op) => op()),
  };
};
const sdk = require('../test_accounts/admin_sdk');
sdk.adminFirestore = () => ({
  collection,
  batch: writer,
  runTransaction: async (run: (tx: any) => unknown) => {
    const tx = writer();
    const result = await run(tx);
    await tx.commit();
    return result;
  },
});
sdk.adminFieldValue = () => FieldValue;
sdk.adminTimestamp = () => ({ now: () => 'now', fromDate: (d: Date) => d.toISOString() });

const legalInputs: Doc[] = [];
const { HttpsError } = require('firebase-functions/v2/https');
require('../security/abuse_rate_limit').assertUserRateLimit = async () => undefined;
const phone = require('../identity/phone_verification_core');
let phoneVerified = true;
phone.loadTrustedPhoneState = async () => ({ phoneVerified, phoneNumberE164: '' });
phone.assertProviderCanSubmitOffer = async () => undefined;
require('../legal/legal_acceptance_assert').assertLegalRequirements = async (input: Doc) => void legalInputs.push(input);
require('../admin/market_location_management').assertMarketLocationAllowed = async () => ({ categoryOverrides: {} });
require('./resolve_service_availability').resolveServiceAvailability = async () => {
  throw new Error('an order looks for no other usta');
};
require('./customer_open_jobs_policy').assertCustomerOpenJobLimit = async () => undefined;
require('./customer_active_flow').setCustomerActiveFlow = async () => undefined;
require('../identity/phone_identity_registry').separateBuyerOwnerUid = async (uid: string) =>
  uid === 'sb_usta1' ? 'usta1' : '';
const notices: Doc[] = [];
require('../notifications/notification_engine').createNotificationForUser = async (
  uid: string, event: string, content: Doc, options: Doc,
) => {
  notices.push({ uid, event, ...content, ...options });
  return 'id';
};
require('../notifications/push_provider').sendPushToUser = async () => undefined;
const staffAlerts: string[] = [];
require('../notifications/staff_alert').notifyStaffOfEvent = async (title: string) => void staffAlerts.push(title);
let gateBlock = '';
require('./provider_offer_eligibility').assertProviderCanSubmitOffer = async (p: Doc) => {
  assert.equal(p.job.visibleToNormalProviders, true);
  if (gateBlock) throw new HttpsError('failed-precondition', gateBlock);
};

const orders = require('./fixed_price_orders') as typeof import('./fixed_price_orders');
const core = require('./fixed_price_order_core') as typeof import('./fixed_price_order_core');
const { FIXED_PRICE_JOBS } = require('./fixed_price_jobs') as typeof import('./fixed_price_jobs');
const { handleCreateCustomerJobRequest } = require('./create_customer_job_request');
const { announcesToProviders } = require('./new_job_alert');
const { updateProviderOfferHandler } = require('./update_provider_offer');
const { assertRegulatedWorkEligible } = require('./regulated_work_gate');
const { offerCustomerTotal, offerReceivedCopy } = require('../notifications/offer_received_copy');
const { getPublicProviderProfileHandler, getFixedPriceComparisonHandler } = require('./fixed_price_catalog');
/* eslint-enable @typescript-eslint/no-var-requires */

const as = (uid: string | null, data: Doc) => ({ auth: uid ? { uid, token: {} } : undefined, data }) as never;
const TV = { tv_askisi: { boyut: 'kadar65', zemin: 'beton' } };
/** 600 + 2 x 200 + 250 service fee = 1250 for the usta, 1475 for the customer. */
const basket = [{ jobId: 'tv_askisi', quantity: 1 }, { jobId: 'raf', quantity: 2 }];
const answers = { ...TV, raf: { zemin: 'beton' } };
const quote = (uid: string | null, extra: Doc = {}) =>
  orders.quoteFixedPriceOrderHandler(as(uid, { providerId: 'usta1', district: 'Bornova', items: basket, ...extra }));
const place = (order: Doc = {}, job: Doc = {}, uid = 'musteri') =>
  handleCreateCustomerJobRequest(as(uid, {
    jobId: 'is1', city: 'İzmir', district: 'Bornova', neighborhood: 'Kazımdirik', categoryId: 'temizlik',
    categoryName: 'Temizlik', serviceName: 'Ev', description: 'müşterinin yazdığı', fullAddress: 'Gizli Sokak No 1 Daire 2',
    media: [{ url: 'https://firebasestorage.googleapis.com/a.jpg' }],
    fixedPriceOrder: { providerId: 'usta1', items: basket, answers, seenTotal: 1475, ...order },
    ...job,
  }));
const respond = (accept: boolean, reason?: string, uid = 'usta1') =>
  orders.respondFixedPriceOrderHandler(as(uid, { jobId: 'is1', accept, reason }));
const list = async (uid = 'usta1') => (await orders.listMyFixedPriceOrdersHandler(as(uid, {}))).orders as Doc[];
const job = () => store.get('jobs/is1')!;
const order = () => store.get('fixedPriceOrders/is1')!;
const offers = () => [...store].filter(([p]) => p.startsWith('offers/')).map(([p, d]) => ({ id: p.split('/')[1], ...d }) as Doc);
const lastTitle = () => notices[notices.length - 1].title;
const HOUR = 60 * 60 * 1000;

beforeEach(() => {
  store.clear();
  notices.length = 0;
  staffAlerts.length = 0;
  gateBlock = '';
  phoneVerified = true;
  store.set('system_settings/fixedPrices', { customerOpen: true, orderDistricts: ['Bornova', 'Konak'] });
  store.set('users/usta1', {
    userType: 'provider', providerStatus: 'approved', city: 'İzmir', serviceCategories: ['montaj', 'elektrik'],
    firstName: 'Mehmet', lastName: 'Kaya', phoneNumber: '+905550000000',
  });
  store.set('providerFinancePrivate/usta1', { subMerchantKey: 'key' });
  store.set('providerFixedPrices/usta1', {
    city: 'İzmir', prices: { tv_askisi: 600, raf: 200, avize_takma: 500, kitaplik: 900 }, fees: { Bornova: 250, Buca: 0 },
    jobIds: ['tv_askisi', 'raf'],
  });
  store.set('users/musteri', { userType: 'customer', firstName: 'Ayşe', lastName: 'Yılmaz', phoneNumber: '+905551112233' });
});

describe('the ten orderable jobs', () => {
  it('are on the price list, and every question has a way through', () => {
    const ids = Object.keys(core.ORDERABLE_JOBS);
    assert.equal(ids.length, 10);
    for (const id of ids) {
      assert.ok(FIXED_PRICE_JOBS.some((j) => j.id === id && ['montaj', 'elektrik'].includes(j.serviceId)), id);
      for (const q of core.ORDERABLE_JOBS[id]) {
        assert.ok(q.options.some((o) => !o.blocks), `${id}.${q.id}`);
        assert.equal(new Set(q.options.map((o) => o.id)).size, q.options.length);
      }
    }
  });

  it('need no licence: the texts we write never trip the regulated work gate', async () => {
    store.set('system_settings/regulatedWorkGate', { mode: 'strict' });
    for (const id of Object.keys(core.ORDERABLE_JOBS)) {
      const items = core.normalizeOrderItems([{ jobId: id, quantity: 1 }]);
      const lines = core.ORDERABLE_JOBS[id].map((q) => `${q.text} ${q.options[0].label}`);
      await assertRegulatedWorkEligible({
        providerId: 'usta1',
        job: { serviceId: core.orderService(items).serviceId, title: core.orderTitle(items), description: core.orderDescription(items, lines) },
      });
    }
  });
});

describe('ordering at a fixed price', () => {
  it('goes from the price to a pending offer the customer can pay', async () => {
    assert.deepEqual(await quote('musteri'), { total: 1475 });
    const created = await place();
    assert.equal(created.projectDeskReview, false);

    assert.equal(job().status, 'open');
    assert.equal(job().title, 'TV duvara asma, Raf takma (2 adet)');
    assert.equal(job().serviceId, 'montaj', 'the server names the service, not the app');
    assert.match(job().description, /Dahil: .*65 inçe kadar/);
    assert.equal(job().visibleToNormalProviders, false);
    assert.equal(announcesToProviders(job()), false);
    assert.deepEqual(job().fixedPriceOrder, {
      status: 'waiting', providerId: 'usta1', providerName: 'Mehmet K.', customerTotal: 1475,
    });
    assert.ok(!JSON.stringify(job()).match(/1250|Gizli Sokak/), 'neither the usta amount nor the address on the job');

    await orders.announceFixedPriceOrder('is1');
    assert.deepEqual(notices.map((n) => [n.uid, n.actionRoute]), [['usta1', '/provider_fixed_orders']]);
    assert.ok(notices[0].smsOverride.includes('/#/provider_fixed_orders'));
    assert.equal(staffAlerts.length, 1);

    const [mine] = await list();
    assert.equal(mine.providerAmount, 1250);
    assert.equal(mine.answers.length, 3);
    assert.ok(!JSON.stringify(mine).match(/Ayşe|musteri|Gizli|0555111|1475/));
    assert.deepEqual(await list('usta2'), []);

    await respond(true);
    const [offer] = offers();
    assert.equal(offer.status, 'pending');
    assert.equal(offer.price, 1250);
    assert.equal(offerCustomerTotal(offer, job()), 1475);
    assert.match(offerReceivedCopy({ jobId: 'is1', offer, job: job() }).body, /ödeme adımına geçin/);
    assert.equal(job().status, 'offer_received');
    assert.equal(job().offerCount, 1);
    assert.equal(job().fixedPriceOrder.status, 'approved');
    assert.equal(job().fixedPriceOrder.customerTotal, 1475);

    await assert.rejects(updateProviderOfferHandler(as('usta1', { offerId: offer.id, price: 5000 })), /tutarı değişmez/);
    await assert.rejects(respond(true), /artık açık değil/);
    assert.equal(offers().length, 1);

    await orders.settleFixedPriceOrder('is1', { status: 'payment_pending' });
    assert.equal(order().status, 'accepted');
    store.set('jobs/is1', { ...job(), status: 'payment_pending', providerId: 'usta1' });
    assert.equal(await orders.runFixedPriceOrderExpiry(Date.now() + 1000 * HOUR), 0, 'an accepted order never expires');
  });

  it('stays closed until the switch and the district are both on', async () => {
    for (const settings of [undefined, { customerOpen: false, orderDistricts: ['Bornova'] }, { customerOpen: true }]) {
      if (settings) store.set('system_settings/fixedPrices', settings);
      else store.delete('system_settings/fixedPrices');
      await assert.rejects(quote('musteri'), /henüz açık değil/);
      await assert.rejects(place(), /henüz açık değil/);
    }
    store.set('system_settings/fixedPrices', { customerOpen: true, orderDistricts: ['Bornova'] });
    await assert.rejects(quote('musteri', { district: 'Buca' }), /bu ilçede/);
    assert.equal((await getPublicProviderProfileHandler(as('musteri', { providerId: 'usta1' }))).order.districts.join(), 'Bornova');
    assert.ok(!store.has('jobs/is1'));
  });

  it('lets a test account try it while closed, with test ustas only', async () => {
    store.set('system_settings/fixedPrices', { customerOpen: false });
    store.set('users/musteri', { ...store.get('users/musteri'), isTestAccount: true, testRunId: 'run1' });
    await assert.rejects(quote('musteri'), /henüz açık değil/);
    store.set('users/usta1', { ...store.get('users/usta1'), isTestAccount: true, isTestData: true, testRunId: 'run1' });
    store.set('providerFixedPrices/usta1', { ...store.get('providerFixedPrices/usta1'), isTestData: true });
    assert.equal((await quote('musteri')).total, 1475);
    assert.ok((await getPublicProviderProfileHandler(as('musteri', { providerId: 'usta1' }))).order);
    await assert.rejects(getPublicProviderProfileHandler(as(null, { providerId: 'usta1' })), /bulunamadı/);
    assert.deepEqual(await getFixedPriceComparisonHandler(as(null, {})), { open: false });
    await place();
    await orders.announceFixedPriceOrder('is1');
    assert.deepEqual(notices[0].channelAllowlist, ['inApp'], 'no SMS or e-mail for test data');
    assert.equal(staffAlerts.length, 0);
  });

  it('carries a test order to the offer without a payment account, inside one test run', async () => {
    const marks = { isTestAccount: true, isTestData: true, testRunId: 'run1', environment: 'sandbox' };
    store.set('system_settings/fixedPrices', { customerOpen: false });
    store.set('users/musteri', { ...store.get('users/musteri'), ...marks });
    const usta = { ...store.get('users/usta1'), ...marks };
    store.set('users/usta1', usta);
    store.delete('providerFinancePrivate/usta1');
    gateBlock = 'Zorunlu eğitim tamamlanmamış.';

    assert.equal((await quote('musteri')).total, 1475);
    for (const wrong of [{ testRunId: 'run2' }, { isTestData: false }, { activeJobId: 'baska' }]) {
      store.set('users/usta1', { ...usta, ...wrong });
      await assert.rejects(quote('musteri'), /yeni iş alamıyor/, JSON.stringify(wrong));
    }
    store.set('users/usta1', usta);
    await place();
    assert.equal(job().testRunId, 'run1');
    legalInputs.length = 0;
    await respond(true);
    assert.equal(offers()[0].status, 'pending');
    assert.deepEqual([legalInputs[0].isTestData, legalInputs[0].testRunId], [true, undefined]);
  });

  it('takes the price and the scope from the server, whatever the app sends', async () => {
    await assert.rejects(place({ seenTotal: 1 }), /fiyatını az önce değiştirdi/);
    await assert.rejects(place({ answers: {} }), /yanıtlayın/);
    await assert.rejects(place({ answers: { ...answers, tv_askisi: { boyut: 'buyuk', zemin: 'beton' } } }), /65 inçe kadar/);
    await assert.rejects(place({ items: [{ jobId: 'kitaplik', quantity: 1 }] }), /Listeden/, 'priced, but not orderable yet');
    for (const quantity of [0, 11, 1.5, '2', null]) {
      await assert.rejects(place({ items: [{ jobId: 'raf', quantity }] }), /adet/);
    }
    await assert.rejects(place({ items: [basket[1], basket[1]] }), /Listeden/);
    await assert.rejects(place({ providerId: '../users/x' }), /Usta bilgisi/);
    await assert.rejects(place({}, { city: 'Ankara' }), /bu ilçede/);
    // What the app adds cannot make it urgent, managed or a site visit.
    await place({}, { isEmergency: true, cleanzaManaged: true, requiresDiscovery: true });
    assert.deepEqual(
      [job().isEmergency, job().cleanzaManaged, job().requiresDiscovery, job().visibleToDiscoveryOperators, job().status],
      [false, undefined, false, false, 'open'],
    );
  });

  it('refuses an usta who could not be paid or is busy, and the usta themselves', async () => {
    gateBlock = 'Önce IBAN bilginizi kaydedin.';
    await assert.rejects(quote('musteri'), (e: Error) => /yeni iş alamıyor/.test(e.message) && !/IBAN/.test(e.message));
    gateBlock = '';
    store.set('providerFinancePrivate/usta1', {});
    await assert.rejects(quote('musteri'), /yeni iş alamıyor/);
    store.set('providerFinancePrivate/usta1', { subMerchantKey: 'key' });
    store.set('users/usta1', { ...store.get('users/usta1'), activeJobId: 'baska' });
    await assert.rejects(quote('musteri'), /yeni iş alamıyor/);
    store.set('users/usta1', { ...store.get('users/usta1'), activeJobId: null });
    await assert.rejects(quote('usta1'), /Kendi fiyatınızdan/);
    await assert.rejects(quote('sb_usta1'), /Kendi fiyatınızdan/);
    phoneVerified = false;
    await assert.rejects(place({}, { publish: false }), /telefon/);
  });

  it('keeps one open order per customer and usta', async () => {
    await place();
    await assert.rejects(place({}, { jobId: 'is2' }), /zaten açık/);
  });

  it('closes on a no, and tells the customer nothing was taken', async () => {
    await place();
    await assert.rejects(respond(false), /Neden/);
    await assert.rejects(respond(true, undefined, 'usta2'), /size ait değil/);
    await respond(false, 'scope');
    assert.equal(job().status, 'cancelled');
    assert.equal(order().declineReason, 'scope');
    assert.equal(offers().length, 0);
    assert.deepEqual(notices.map((n) => [n.uid, n.title]), [['musteri', 'İşiniz hazır fiyata uymadı']]);
    await orders.settleFixedPriceOrder('is1', job());
    assert.equal(notices.length, 1, 'the usta is not told that the customer gave up');
    await place({}, { jobId: 'is2' });
  });

  it('does not let a late yes revive an order the customer gave up', async () => {
    await place();
    store.set('jobs/is1', { ...job(), status: 'customer_cancelled' });
    await assert.rejects(respond(true), /artık açık değil/);
    await orders.settleFixedPriceOrder('is1', job());
    assert.equal(order().status, 'cancelled');
    assert.deepEqual(notices.map((n) => n.uid), ['usta1']);
    assert.deepEqual(await list(), []);
  });

  it('closes by itself: no answer, no payment, or the offer taken back', async () => {
    await place();
    assert.equal(await orders.runFixedPriceOrderExpiry(Date.now() + 23 * HOUR), 0);
    assert.equal(await orders.runFixedPriceOrderExpiry(Date.now() + 25 * HOUR), 1);
    assert.equal(job().status, 'cancelled');
    assert.equal(lastTitle(), 'Usta siparişinize yanıt vermedi');

    await place({}, { jobId: 'is2' });
    await orders.respondFixedPriceOrderHandler(as('usta1', { jobId: 'is2', accept: true }));
    assert.equal(await orders.runFixedPriceOrderExpiry(Date.now() + 71 * HOUR), 0);
    assert.equal(await orders.runFixedPriceOrderExpiry(Date.now() + 73 * HOUR), 1);
    assert.equal(offers()[0].status, 'withdrawn');
    assert.equal(lastTitle(), 'Siparişinizin süresi doldu');

    await place({}, { jobId: 'is3' });
    await orders.respondFixedPriceOrderHandler(as('usta1', { jobId: 'is3', accept: true }));
    const offerId = store.get('fixedPriceOrders/is3')!.offerId;
    store.set(`offers/${offerId}`, { ...store.get(`offers/${offerId}`), status: 'withdrawn' });
    assert.equal(await orders.runFixedPriceOrderExpiry(Date.now()), 1);
    assert.equal(store.get('jobs/is3')!.status, 'cancelled');
    assert.equal(lastTitle(), 'Usta bu siparişi alamadı');
  });
});
