import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

/**
 * Collecting prices for a "Cleanza Halletsin" job, on the real function code.
 * Only Firestore, the staff check, notices, legal/phone records and the usta
 * suitability gate (tested on its own) are stand-ins.
 */
type Doc = Record<string, any>;
const store = new Map<string, Doc>();
let autoId = 0;

/* eslint-disable @typescript-eslint/no-var-requires */
const { FieldValue } = require('firebase-admin/firestore');
const plain = (d: Doc): Doc =>
  Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v instanceof FieldValue ? 'now' : v]));
const ref = (path: string): any => ({
  path,
  id: path.split('/').pop(),
  get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
  set: (d: Doc, o?: { merge?: boolean }) =>
    void store.set(path, { ...(o?.merge ? store.get(path) : {}), ...plain(d) }),
  update: (d: Doc) => {
    assert.ok(store.has(path), `update of missing ${path}`);
    store.set(path, { ...store.get(path), ...plain(d) });
  },
});
const collection = (col: string): any => ({
  doc: (id?: string) => ref(`${col}/${id ?? `auto${++autoId}`}`),
  where: (field: string, _op: string, value: unknown) => ({
    get: async () => {
      const docs = [...store]
        .filter(([p, d]) => p.startsWith(`${col}/`) && d[field] === value)
        .map(([p]) => ({ ref: ref(p), data: () => store.get(p) }));
      return { docs, empty: !docs.length };
    },
  }),
});
/** Writes land together at the end, as in Firestore; a throw leaves nothing behind. */
const writer = () => {
  const ops: (() => void)[] = [];
  return {
    get: (r: any) => {
      assert.equal(ops.length, 0, 'reads come before writes');
      return r.get();
    },
    set: (r: any, d: Doc, o: any) => void ops.push(() => r.set(d, o)),
    update: (r: any, d: Doc) => void ops.push(() => r.update(d)),
    commit: async () => ops.forEach((op) => op()),
  };
};
const db: any = {
  collection,
  batch: writer,
  runTransaction: async (run: (tx: any) => unknown) => {
    const tx = writer();
    const result = await run(tx);
    await tx.commit();
    return result;
  },
};
const sdk = require('../test_accounts/admin_sdk');
sdk.adminFirestore = () => db;
sdk.adminFieldValue = () => FieldValue;

const staff = require('../admin/staff_permissions');
staff.loadStaffContext = async (r: Doc) => ({ uid: r.auth.uid });
staff.assertStaffPermission = (ctx: Doc) => {
  if (ctx.uid !== 'personel') throw new Error('no permission');
};
staff.writeStaffAudit = async () => undefined;
require('../security/abuse_rate_limit').assertUserRateLimit = async () => undefined;
require('../identity/phone_verification_core').assertProviderCanSubmitOffer = async () => undefined;
require('../legal/legal_acceptance_assert').assertLegalRequirements = async () => undefined;
const registry = require('../identity/phone_identity_registry');
registry.separateBuyerOwnerUid = async (uid: string) => (uid === 'sb_usta5' ? 'usta5' : null);
const notices: Doc[] = [];
require('../notifications/notification_engine').createNotificationForUser = async (
  uid: string, event: string, content: Doc, options: Doc,
) => {
  notices.push({ uid, event, ...content, ...options });
  return 'id';
};
require('../notifications/staff_alert').notifyStaffOfEvent = async () => undefined;
const { HttpsError } = require('firebase-functions/v2/https');
require('./provider_offer_eligibility').assertProviderCanSubmitOffer = async (p: Doc) => {
  assert.equal(p.job.invitedProviderId, p.providerId);
  if (p.provider.unsuitable) throw new HttpsError('failed-precondition', 'Belge eksik.');
};

const quotes = require('./cleanza_quote_requests');
const call = (fn: any, uid: string, data: Doc) => fn.run({ auth: { uid, token: {} }, data: { jobId: 'is1', ...data } });
const ask = (...providerIds: string[]) => call(quotes.requestCleanzaQuotes, 'personel', { providerIds });
const price = (uid: string, amount: number, note?: string) => call(quotes.submitCleanzaQuote, uid, { price: amount, note });
const pick = (providerId: string, expectedPrice: number) =>
  call(quotes.selectCleanzaQuote, 'personel', { providerId, expectedPrice });
const quote = (uid: string) => store.get(`cleanzaQuotes/is1_${uid}`);
const job = () => store.get('jobs/is1')!;

describe('prices from several ustas for one Halletsin job', () => {
  beforeEach(() => {
    store.clear();
    notices.length = 0;
    for (let i = 1; i <= 7; i++) {
      store.set(`users/usta${i}`, { displayName: `Usta ${i}` });
      store.set(`providerFinancePrivate/usta${i}`, { subMerchantKey: 'key' });
    }
    store.set('jobs/is1', {
      customerId: 'musteri', cleanzaManaged: true, status: 'waiting_offers', title: 'Musluk',
      category: 'Su tesisatı', description: 'Damlatıyor, beni 0555 000 00 00 dan arayın', city: 'İzmir',
      district: 'Konak', customerName: 'Ayşe Yılmaz', customerPhone: '+905550000000',
    });
  });

  it('asks, collects and picks: one accepted offer, one total, the others closed', async () => {
    const asked = await ask('usta1', 'usta2', 'usta3');
    assert.deepEqual(asked.results.map((r: Doc) => r.ok), [true, true, true]);
    assert.ok(!JSON.stringify(quote('usta1')).match(/0555|Ayşe|musteri/));
    assert.equal(job().status, 'waiting_offers');
    assert.ok(notices.every((n) => n.event === 'jobInvitation' && n.actionRoute === '/provider_quotes'));

    await price('usta1', 1200);
    await price('usta2', 1500);
    await price('usta2', 1000, 'Ara beni 0532 111 22 33');
    assert.equal(quote('usta2')!.customerTotal, 1180);
    assert.ok(!quote('usta2')!.note.includes('0532'));
    assert.ok(![...store.keys()].some((k) => k.startsWith('offers/')));

    const result = await pick('usta2', 1000);
    assert.equal(result.customerTotal, 1180);
    const offer = store.get(`offers/${result.offerId}`)!;
    assert.equal(offer.status, 'accepted');
    assert.equal(offer.price, 1000);
    assert.equal(job().status, 'payment_pending');
    assert.equal(job().acceptedOfferId, result.offerId);
    assert.equal(job().fullAddressHidden, true);
    assert.equal(store.get('users/usta2')!.activeJobId, 'is1');
    assert.deepEqual(['usta1', 'usta2', 'usta3'].map((u) => quote(u)!.status), ['not_selected', 'selected', 'not_selected']);
    assert.equal(notices[notices.length - 1].event, 'offerAccepted');

    await assert.rejects(pick('usta1', 1200), /atanmış/);
    await assert.rejects(price('usta1', 900), /atanmış/);
  });

  it('keeps five open requests at most and does not ask the same usta twice', async () => {
    await ask('usta1', 'usta2', 'usta3', 'usta4');
    await ask('usta1');
    assert.equal(quote('usta1')!.round, 1);
    const more = await ask('usta5', 'usta6');
    assert.deepEqual(more.results.map((r: Doc) => r.ok), [true, false]);
    await assert.rejects(ask('usta1', 'usta2', 'usta3', 'usta4', 'usta5', 'usta6'), /arasında/);

    await call(quotes.declineCleanzaQuote, 'usta1', {});
    assert.equal((await ask('usta6')).results[0].ok, true);
    await assert.rejects(price('usta1', 500), /artık fiyat almıyor/);
  });

  it('one unsuitable usta does not stop the others, and an owner never prices the own job', async () => {
    store.set('users/usta1', { unsuitable: true });
    store.set('jobs/is1', { ...job(), customerId: 'sb_usta5' });
    const { results } = await ask('usta1', 'usta5', 'usta2');
    assert.deepEqual(results.map((r: Doc) => r.ok), [false, false, true]);
    assert.equal(quote('usta5'), undefined);
  });

  it('refuses people who were not asked, bad amounts and staff without the permission', async () => {
    await ask('usta1');
    await assert.rejects(price('usta2', 1000), /istenmedi/);
    for (const bad of [0, -5, NaN]) await assert.rejects(price('usta1', bad), /Geçerli/);
    await assert.rejects(call(quotes.requestCleanzaQuotes, 'usta1', { providerIds: ['usta1'] }), /permission/);
    await assert.rejects(call(quotes.selectCleanzaQuote, 'usta1', { providerId: 'usta1', expectedPrice: 1 }), /permission/);
  });

  it('picks nothing when the price moved, the usta is busy or cannot be paid', async () => {
    await ask('usta1');
    await assert.rejects(pick('usta1', 1000), /geçerli bir fiyatı yok/);
    await price('usta1', 1000);
    await price('usta1', 1300);
    await assert.rejects(pick('usta1', 1000), /değiştirdi/);
    store.set('users/usta1', { activeJobId: 'baska' });
    await assert.rejects(pick('usta1', 1300), /başka bir işi/);
    store.set('users/usta1', {});
    store.set('providerFinancePrivate/usta1', {});
    await assert.rejects(pick('usta1', 1300), /ödeme hesabı/);
    assert.equal(job().status, 'waiting_offers');
    assert.equal(quote('usta1')!.status, 'quoted');
  });

  it('a cancelled job takes no price and its open requests are closed', async () => {
    await ask('usta1', 'usta2');
    await price('usta1', 1000);
    store.set('jobs/is1', { ...job(), status: 'cancelled' });
    await assert.rejects(price('usta2', 900), /artık fiyat almıyor/);
    await assert.rejects(pick('usta1', 1000), /artık fiyat almıyor/);
    await quotes.closeOpenCleanzaQuotes('is1');
    assert.deepEqual([quote('usta1')!.status, quote('usta2')!.status], ['closed', 'closed']);
  });

  it('ordinary, corporate, invited and paid jobs are left alone', async () => {
    for (const change of [
      { cleanzaManaged: false }, { organizationId: 'org' }, { invitedProviderId: 'usta9' }, { paymentStatus: 'paid' },
    ]) {
      const before = { ...job() };
      store.set('jobs/is1', { ...before, ...change });
      await assert.rejects(ask('usta1'));
      store.set('jobs/is1', before);
    }
  });
});
