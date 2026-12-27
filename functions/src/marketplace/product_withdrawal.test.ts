import { strict as assert } from 'node:assert';
import { beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// In-memory Firestore: just what withdrawal, order e-mail and terms touch.
const store = new Map<string, Record<string, unknown>>();
const writes: { path: string; data: any }[] = [];
function ref(path: string): any {
  return {
    path,
    collection: (name: string) => ({ doc: (id: string) => ref(`${path}/${name}/${id}`) }),
    get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
    set: async (data: any) => void writes.push({ path, data }),
  };
}
const fakeDb = {
  collection: (name: string) => ({ doc: (id: string) => ref(`${name}/${id}`) }),
  runTransaction: async (fn: any) =>
    fn({ get: (r: any) => r.get(), set: (r: any, data: any) => void writes.push({ path: r.path, data }) }),
  batch: () => ({ set: (r: any, data: any) => void writes.push({ path: r.path, data }), commit: async () => undefined }),
};

/* eslint-disable @typescript-eslint/no-var-requires */
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFirestore = () => fakeDb;
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => 'now' });
const notices: { uid: string; options: any }[] = [];
require('../notifications/notification_engine').createNotificationForUser = async (
  uid: string,
  _event: string,
  _data: unknown,
  options: unknown,
) => void notices.push({ uid, options });
require('../notifications/push_provider').sendPushToUser = async () => undefined;
require('../notifications/staff_alert').notifyStaffOfEvent = async () => undefined;
require('./provider_quick_lead').resolveLeadAlertRecipient = async () => 'ekip@example.com';

const { checkWithdrawal, recordProductWithdrawal } = require('./product_withdrawal');
const { sendProductOrderInfoEmail } = require('./product_order_info_email');
const terms = require('./product_seller_terms');
/* eslint-enable @typescript-eslint/no-var-requires */

const at = (iso: string) => Date.parse(iso);
const stamp = (ms: number) => ({ toMillis: () => ms });
const INSTALLED = at('2026-12-01T10:00:00+03:00');

function seed(overrides: Record<string, unknown> = {}, orderOverrides: Record<string, unknown> = {}): void {
  store.set('jobs/o1', {
    jobKind: 'product_install',
    customerId: 'buyer',
    customerName: 'Ayşe',
    acceptedProviderId: 'seller',
    providerName: 'Usta',
    title: 'Avize',
    district: 'Konak',
    city: 'İzmir',
    paymentIntentId: 'pay1',
    agreedPrice: 10000,
    productItems: [
      { title: 'Avize', quantity: 2, unitProductPrice: 4500, unitInstallFee: 400, unitExtraInstallFee: 100, lineProviderAmount: 10000 },
    ],
    productOrder: {
      stage: 'installed',
      createdAt: stamp(INSTALLED - 86_400_000),
      installedAt: stamp(INSTALLED),
      preferredDate: '1 Aralık, 09:00-12:00',
      ...orderOverrides,
    },
    ...overrides,
  });
  store.set('payments/pay1', { state: 'paid_held' });
  store.set('users/buyer', { email: 'ayse@example.com' });
  store.set('productOrderPrivate/o1/customer/summary', { customerTotal: 11800 });
}

function mailbox() {
  const sent: { toEmail: string; subject: string; body: string }[] = [];
  const sendEmail = async (mail: any) => {
    sent.push(mail);
    return { status: 'sent' as const };
  };
  return { sent, sendEmail };
}

beforeEach(() => {
  store.clear();
  writes.length = 0;
  notices.length = 0;
});

describe('cayma süresi', () => {
  const check = (stage: string, now: string) =>
    checkWithdrawal({ stage, deliveredAtMs: INSTALLED, nowMs: at(now) });

  it('teslimden sonraki 14. günün sonuna kadar açık', () => {
    assert.equal(check('installed', '2026-12-15T23:59:59+03:00'), 'ok');
    assert.equal(check('completed', '2026-12-16T00:00:00+03:00'), 'expired');
  });

  it('montajdan önce bu yol kullanılmaz', () => {
    assert.equal(check('accepted', '2026-12-02T00:00:00+03:00'), 'stage');
    assert.equal(checkWithdrawal({ stage: 'installed', deliveredAtMs: 0, nowMs: INSTALLED }), 'stage');
  });
});

describe('cayma bildirimi', () => {
  const nowMs = at('2026-12-03T12:00:00+03:00');

  it('kaydeder, aktarılmamış parayı bekletir, alıcıya ve ekibe e-posta gönderir', async () => {
    seed();
    const { sent, sendEmail } = mailbox();
    const holds: any[] = [];
    const result = await recordProductWithdrawal('buyer', 'o1', {
      nowMs,
      sendEmail,
      applyHold: async (p: any) => void holds.push(p),
    });
    assert.equal(result.emailed, true);
    assert.equal(result.noticeAtMs, nowMs);
    assert.equal(result.takeBackByMs, at('2026-12-18T00:00:00+03:00') - 1);
    assert.equal(writes[0].path, 'jobs/o1');
    assert.equal(writes[0].data.productOrder.withdrawal.byUid, 'buyer');
    assert.equal(holds[0].paymentId, 'pay1');
    assert.equal(holds[0].environment, 'live');
    assert.deepEqual(sent.map((m) => m.toEmail), ['ayse@example.com', 'ekip@example.com']);
    assert.match(sent[0].body, /17 Aralık 2026/);
    assert.match(sent[1].body, /aktarım durduruldu/);
    // Teyit e-postası ayrıca gittiği için bildirim yalnız uygulama içi; satıcıya SMS yok.
    assert.deepEqual(notices.map((n) => n.options.channelAllowlist), [['inApp'], ['inApp', 'email']]);
  });

  it('para aktarılmışsa beklemeye almaz, ekibe geri alınacağını yazar', async () => {
    seed();
    store.set('payments/pay1', { state: 'provider_release_approved' });
    const { sent, sendEmail } = mailbox();
    await recordProductWithdrawal('buyer', 'o1', {
      nowMs,
      sendEmail,
      applyHold: async () => assert.fail('hold'),
    });
    assert.match(sent[1].body, /satıcıdan geri alınacak/);
    // Tek fiyatlı sipariş: 24 Aralık kuralı aynen geçerli, müşteri de satıcı da montajı geri alır/öder.
    assert.match(sent[1].body, /montaj dahil tek fiyat/);
    assert.match(sent[1].body, /iade 11\.800,00 TL, satıcıda kalan montaj ücreti 0,00 TL.*geri ödeyeceği 11\.800,00 TL/);
    assert.match(sent[0].body, /Ödemenizin tamamı/);
    assert.doesNotMatch(sent[0].body, /montaj ücreti iade edilmez/);
  });

  it('ikinci basışta aynı teyit döner, yeni kayıt ve e-posta olmaz', async () => {
    seed({}, { withdrawal: { noticeAt: stamp(nowMs) } });
    const { sent, sendEmail } = mailbox();
    const result = await recordProductWithdrawal('buyer', 'o1', { nowMs: nowMs + 1000, sendEmail });
    assert.equal(result.idempotent, true);
    assert.equal(result.noticeAtMs, nowMs);
    assert.equal(sent.length, 0);
    assert.equal(writes.length, 0);
  });

  it('başkasının siparişine ve montaj öncesine izin vermez', async () => {
    seed();
    await assert.rejects(recordProductWithdrawal('other', 'o1', { nowMs }), /yetkiniz yok/);
    seed({}, { stage: 'accepted' });
    await assert.rejects(recordProductWithdrawal('buyer', 'o1', { nowMs }), /Siparişi iptal et/);
    assert.equal(writes.length, 0);
  });
});

describe('montaj ayrı hizmet olarak satıldıysa', () => {
  const nowMs = at('2026-12-03T12:00:00+03:00');
  const photo = { workflow: { afterMedia: [{ label: 'installed_product', url: 'https://ornek.test/1.jpg' }] } };
  const declare = async () => {
    const { sent, sendEmail } = mailbox();
    await recordProductWithdrawal('buyer', 'o1', { nowMs, sendEmail, applyHold: async () => undefined });
    return sent;
  };

  it('montaj ücreti satıcıda kalır, ürün parası ve hizmet bedeli müşteriye döner', async () => {
    seed(photo, { installation: { mode: 'separate' } });
    const [buyer, staff] = await declare();
    assert.match(buyer.body, /10\.800,00 TL, ürün satıcıya teslim edildikten sonra/);
    assert.match(buyer.body, /1\.000,00 TL montaj ücreti iade edilmez/);
    assert.match(buyer.body, /ayıplı veya yanlışsa[^\n]*tamamı iade edilir/);
    assert.match(staff.body, /iade 10\.800,00 TL, satıcıda kalan montaj ücreti 1\.000,00 TL.*geri ödeyeceği 9\.000,00 TL/);
  });

  it('montaj fotoğrafı yoksa montaj yapılmış sayılmaz, tam iade', async () => {
    seed({}, { installation: { mode: 'separate' } });
    const [buyer, staff] = await declare();
    assert.match(buyer.body, /Ödemenizin tamamı/);
    assert.match(staff.body, /DİKKAT: montaj fotoğrafı yok/);
  });

  it('montajsız siparişte tam iade; satıcı aldığı ürün parasını geri öder', () => {
    const settle = require('./product_installation').withdrawalSettlement;
    const job = { ...photo, agreedPrice: 9000, productItems: [{ quantity: 2, unitInstallFee: 0 }], productOrder: { installation: { mode: 'none' } } };
    assert.deepEqual(settle(job, 10620), { mode: 'none', installFeeKept: 0, customerRefund: 10620, sellerRepays: 9000 });
  });
});

describe('sipariş sonrası ön bilgi e-postası', () => {
  it('satıcı kimliği, Cleanza kimliği, tutar ve cayma yazılır', async () => {
    seed();
    store.set('providerFinancePrivate/seller', {
      legalStatus: 'SOLE_PROPRIETOR',
      legalCompanyTitle: 'Usta Aydınlatma',
      taxNumber: '1234567890',
      verifiedAddress: 'Konak / İzmir',
      phoneNumber: '05000000000',
      reviewStatus: 'approved',
      paymentEligible: true,
    });
    const { sent, sendEmail } = mailbox();
    assert.equal(await sendProductOrderInfoEmail('o1', { sendEmail }), 'sent');
    const { body, toEmail } = sent[0];
    assert.equal(toEmail, 'ayse@example.com');
    for (const part of [
      '2 adet Avize',
      '11.800,00 TL',
      '(montaj dahil)',
      '1 Aralık, 09:00-12:00',
      'MERSİS:',
      'en çok 30 gün',
      'CAYMA HAKKI',
      'Cayma bildir',
      'Sipariş numarası: o1',
      '/mesafeli-satis',
    ]) {
      assert.ok(body.includes(part), part);
    }
    assert.equal(writes[0].data.productOrder.infoEmail.status, 'sent');
  });

  it('ayrı montajda iki fiyatı ve onaylanan metni, montajsızda teslim almayı yazar', async () => {
    seed();
    const summary = 'productOrderPrivate/o1/customer/summary';
    const { sent, sendEmail } = mailbox();
    store.set(summary, {
      customerTotal: 11800,
      installation: { mode: 'separate', productTotal: 10620, installTotal: 1180, consentText: 'ONAY METNİ', defectText: 'AYIP METNİ' },
    });
    await sendProductOrderInfoEmail('o1', { sendEmail });
    for (const part of ['Ürün: 10.620,00 TL', 'ayrıca seçtiniz): 1.180,00 TL', 'ONAY METNİ', 'AYIP METNİ']) {
      assert.ok(sent[0].body.includes(part), part);
    }
    assert.doesNotMatch(sent[0].body, /montaj dahil/);
    store.set(summary, { customerTotal: 10620, installation: { mode: 'none' } });
    await sendProductOrderInfoEmail('o1', { sendEmail });
    assert.match(sent[1].body, /satıcının yukarıdaki adresinden kendiniz teslim alırsınız/);
    assert.match(sent[1].body, /\(montajsız\)/);
  });

  it('e-postası olmayan alıcıda kayda geçer, sandbox siparişinde gönderilmez', async () => {
    seed();
    store.set('users/buyer', {});
    const { sent, sendEmail } = mailbox();
    assert.equal(await sendProductOrderInfoEmail('o1', { sendEmail }), 'no_email');
    seed({ isTestData: true });
    assert.equal(await sendProductOrderInfoEmail('o1', { sendEmail }), 'test');
    assert.equal(sent.length, 0);
  });

  it('ödeme alınınca gönderilir', () => {
    const src = readFileSync(join(__dirname, '../../src/marketplace/product_orders.ts'), 'utf8');
    const paid = src.slice(
      src.indexOf('export async function markProductOrderPaid'),
      src.indexOf('async function bookRequestedSlot'),
    );
    assert.match(paid, /outcome === 'applied'[\s\S]*sendProductOrderInfoEmail\(params\.jobId\)/);
    assert.match(src, /withdrawal\) return true;/);
  });
});

describe('satıcı şartları', () => {
  it('onay kim, ne zaman, hangi sürüm ve metinle yazılır', async () => {
    await terms.recordSellerTermsAcceptance('seller', { isTestData: false, testRunId: null });
    assert.deepEqual(writes.map((w) => w.path), [
      'productSellerTerms/seller',
      `productSellerTerms/seller/acceptances/${terms.SELLER_TERMS_VERSION}`,
    ]);
    assert.equal(writes[1].data.acceptedByUid, 'seller');
    assert.equal(writes[1].data.items.length, terms.SELLER_TERMS_ITEMS.length);
    store.set('productSellerTerms/seller', { version: 'eski' });
    assert.equal(await terms.hasAcceptedSellerTerms('seller'), false);
    store.set('productSellerTerms/seller', { version: terms.SELLER_TERMS_VERSION });
    assert.equal(await terms.hasAcceptedSellerTerms('seller'), true);
  });

  it('şartlar hesapla aynı şeyi söyler; montaj ücretini Cleanza karşılamaz', () => {
    const all = terms.SELLER_TERMS_ITEMS.join(' ');
    assert.match(all, /montaj ücreti satıcıda kalır\. Satıcı yalnız ürün bedelini geri öder/);
    assert.match(all, /müşteriden ücret istemez/);
    assert.doesNotMatch(all, /2\.000/);
  });

  const catalog = readFileSync(join(__dirname, '../../src/marketplace/product_catalog.ts'), 'utf8');
  const body = (from: string, to: string) => catalog.slice(catalog.indexOf(from), catalog.indexOf(to));

  it('ilan onaysız kaydedilemez; ekip kaydı ustanın onayı sayılmaz', () => {
    const upsert = body('export const upsertProductListing', 'export const productSellerTerms');
    assert.match(upsert, /if \(staffUid\) termsPending = true;/);
    assert.match(upsert, /throw new HttpsError\('failed-precondition', SELLER_TERMS_REQUIRED_MESSAGE\)/);
    assert.ok(upsert.indexOf('hasAcceptedSellerTerms') < upsert.indexOf('batch.commit'));
    const callable = body('export const productSellerTerms', 'export const setProductListingAvailability');
    assert.match(callable, /if \(staffUid\) throw new HttpsError\('permission-denied'/);
  });

  it('yayına alma ve ekip onayı satıcı onayını ister', () => {
    assert.match(
      body('export const setProductListingAvailability', 'export const setProviderInstallZones'),
      /hasAcceptedSellerTerms\(uid\)/,
    );
    assert.match(
      body('export const reviewProductListing', 'export const setProductListingFeatured'),
      /decision === 'approve' && !\(await hasAcceptedSellerTerms/,
    );
  });
});
