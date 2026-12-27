"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = require("node:assert");
const node_test_1 = require("node:test");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
// In-memory Firestore: just what withdrawal, order e-mail and terms touch.
const store = new Map();
const writes = [];
function ref(path) {
    return {
        path,
        collection: (name) => ({ doc: (id) => ref(`${path}/${name}/${id}`) }),
        get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
        set: async (data) => void writes.push({ path, data }),
    };
}
const fakeDb = {
    collection: (name) => ({ doc: (id) => ref(`${name}/${id}`) }),
    runTransaction: async (fn) => fn({ get: (r) => r.get(), set: (r, data) => void writes.push({ path: r.path, data }) }),
    batch: () => ({ set: (r, data) => void writes.push({ path: r.path, data }), commit: async () => undefined }),
};
/* eslint-disable @typescript-eslint/no-var-requires */
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFirestore = () => fakeDb;
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => 'now' });
const notices = [];
require('../notifications/notification_engine').createNotificationForUser = async (uid, _event, _data, options) => void notices.push({ uid, options });
require('../notifications/push_provider').sendPushToUser = async () => undefined;
require('../notifications/staff_alert').notifyStaffOfEvent = async () => undefined;
require('./provider_quick_lead').resolveLeadAlertRecipient = async () => 'ekip@example.com';
const { checkWithdrawal, recordProductWithdrawal } = require('./product_withdrawal');
const { sendProductOrderInfoEmail } = require('./product_order_info_email');
const terms = require('./product_seller_terms');
/* eslint-enable @typescript-eslint/no-var-requires */
const at = (iso) => Date.parse(iso);
const stamp = (ms) => ({ toMillis: () => ms });
const INSTALLED = at('2026-12-01T10:00:00+03:00');
function seed(overrides = {}, orderOverrides = {}) {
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
            createdAt: stamp(INSTALLED - 86400000),
            installedAt: stamp(INSTALLED),
            preferredDate: '1 Aralık, 09:00-12:00',
            ...orderOverrides,
        },
        ...overrides,
    });
    store.set('payments/pay1', { state: 'paid_held' });
    store.set('users/buyer', { email: 'ayse@example.com' });
    store.set('productOrderPrivate/o1/customer/summary', { customerTotal: 2124 });
}
function mailbox() {
    const sent = [];
    const sendEmail = async (mail) => {
        sent.push(mail);
        return { status: 'sent' };
    };
    return { sent, sendEmail };
}
(0, node_test_1.beforeEach)(() => {
    store.clear();
    writes.length = 0;
    notices.length = 0;
});
(0, node_test_1.describe)('cayma süresi', () => {
    const check = (stage, now) => checkWithdrawal({ stage, deliveredAtMs: INSTALLED, nowMs: at(now) });
    (0, node_test_1.it)('teslimden sonraki 14. günün sonuna kadar açık', () => {
        node_assert_1.strict.equal(check('installed', '2026-12-15T23:59:59+03:00'), 'ok');
        node_assert_1.strict.equal(check('completed', '2026-12-16T00:00:00+03:00'), 'expired');
    });
    (0, node_test_1.it)('montajdan önce bu yol kullanılmaz', () => {
        node_assert_1.strict.equal(check('accepted', '2026-12-02T00:00:00+03:00'), 'stage');
        node_assert_1.strict.equal(checkWithdrawal({ stage: 'installed', deliveredAtMs: 0, nowMs: INSTALLED }), 'stage');
    });
});
(0, node_test_1.describe)('cayma bildirimi', () => {
    const nowMs = at('2026-12-03T12:00:00+03:00');
    (0, node_test_1.it)('kaydeder, aktarılmamış parayı bekletir, alıcıya ve ekibe e-posta gönderir', async () => {
        seed();
        const { sent, sendEmail } = mailbox();
        const holds = [];
        const result = await recordProductWithdrawal('buyer', 'o1', {
            nowMs,
            sendEmail,
            applyHold: async (p) => void holds.push(p),
        });
        node_assert_1.strict.equal(result.emailed, true);
        node_assert_1.strict.equal(result.noticeAtMs, nowMs);
        node_assert_1.strict.equal(result.takeBackByMs, at('2026-12-18T00:00:00+03:00') - 1);
        node_assert_1.strict.equal(writes[0].path, 'jobs/o1');
        node_assert_1.strict.equal(writes[0].data.productOrder.withdrawal.byUid, 'buyer');
        node_assert_1.strict.equal(holds[0].paymentId, 'pay1');
        node_assert_1.strict.equal(holds[0].environment, 'live');
        node_assert_1.strict.deepEqual(sent.map((m) => m.toEmail), ['ayse@example.com', 'ekip@example.com']);
        node_assert_1.strict.match(sent[0].body, /17 Aralık 2026/);
        node_assert_1.strict.match(sent[1].body, /aktarım durduruldu/);
        // Teyit e-postası ayrıca gittiği için bildirim yalnız uygulama içi; satıcıya SMS yok.
        node_assert_1.strict.deepEqual(notices.map((n) => n.options.channelAllowlist), [['inApp'], ['inApp', 'email']]);
    });
    (0, node_test_1.it)('para aktarılmışsa beklemeye almaz, ekibe geri alınacağını yazar', async () => {
        seed();
        store.set('payments/pay1', { state: 'provider_release_approved' });
        const { sent, sendEmail } = mailbox();
        await recordProductWithdrawal('buyer', 'o1', {
            nowMs,
            sendEmail,
            applyHold: async () => node_assert_1.strict.fail('hold'),
        });
        node_assert_1.strict.match(sent[1].body, /satıcıdan geri alınacak/);
        node_assert_1.strict.match(sent[1].body, /satıcıda kalan montaj ücreti 1\.000,00 TL.*geri ödeyeceği 9\.000,00 TL/);
        node_assert_1.strict.match(sent[1].body, /Montaj fotoğrafı: YOK/);
        node_assert_1.strict.match(sent[1].body, /her durumda ödemesinin tamamı iade edilir/);
    });
    (0, node_test_1.it)('ikinci basışta aynı teyit döner, yeni kayıt ve e-posta olmaz', async () => {
        seed({}, { withdrawal: { noticeAt: stamp(nowMs) } });
        const { sent, sendEmail } = mailbox();
        const result = await recordProductWithdrawal('buyer', 'o1', { nowMs: nowMs + 1000, sendEmail });
        node_assert_1.strict.equal(result.idempotent, true);
        node_assert_1.strict.equal(result.noticeAtMs, nowMs);
        node_assert_1.strict.equal(sent.length, 0);
        node_assert_1.strict.equal(writes.length, 0);
    });
    (0, node_test_1.it)('başkasının siparişine ve montaj öncesine izin vermez', async () => {
        seed();
        await node_assert_1.strict.rejects(recordProductWithdrawal('other', 'o1', { nowMs }), /yetkiniz yok/);
        seed({}, { stage: 'accepted' });
        await node_assert_1.strict.rejects(recordProductWithdrawal('buyer', 'o1', { nowMs }), /Siparişi iptal et/);
        node_assert_1.strict.equal(writes.length, 0);
    });
});
(0, node_test_1.describe)('sipariş sonrası ön bilgi e-postası', () => {
    (0, node_test_1.it)('satıcı kimliği, Cleanza kimliği, tutar ve cayma yazılır', async () => {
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
        node_assert_1.strict.equal(await sendProductOrderInfoEmail('o1', { sendEmail }), 'sent');
        const { body, toEmail } = sent[0];
        node_assert_1.strict.equal(toEmail, 'ayse@example.com');
        for (const part of [
            '2 adet Avize',
            '2.124,00 TL',
            '1 Aralık, 09:00-12:00',
            'MERSİS:',
            'en çok 30 gün',
            'CAYMA HAKKI',
            'Cayma bildir',
            'Sipariş numarası: o1',
            '/mesafeli-satis',
        ]) {
            node_assert_1.strict.ok(body.includes(part), part);
        }
        node_assert_1.strict.equal(writes[0].data.productOrder.infoEmail.status, 'sent');
    });
    (0, node_test_1.it)('e-postası olmayan alıcıda kayda geçer, sandbox siparişinde gönderilmez', async () => {
        seed();
        store.set('users/buyer', {});
        const { sent, sendEmail } = mailbox();
        node_assert_1.strict.equal(await sendProductOrderInfoEmail('o1', { sendEmail }), 'no_email');
        seed({ isTestData: true });
        node_assert_1.strict.equal(await sendProductOrderInfoEmail('o1', { sendEmail }), 'test');
        node_assert_1.strict.equal(sent.length, 0);
    });
    (0, node_test_1.it)('ödeme alınınca gönderilir', () => {
        const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '../../src/marketplace/product_orders.ts'), 'utf8');
        const paid = src.slice(src.indexOf('export async function markProductOrderPaid'), src.indexOf('async function bookRequestedSlot'));
        node_assert_1.strict.match(paid, /outcome === 'applied'[\s\S]*sendProductOrderInfoEmail\(params\.jobId\)/);
        node_assert_1.strict.match(src, /withdrawal\) return true;/);
    });
});
(0, node_test_1.describe)('satıcı şartları', () => {
    (0, node_test_1.it)('onay kim, ne zaman, hangi sürüm ve metinle yazılır', async () => {
        await terms.recordSellerTermsAcceptance('seller', { isTestData: false, testRunId: null });
        node_assert_1.strict.deepEqual(writes.map((w) => w.path), [
            'productSellerTerms/seller',
            `productSellerTerms/seller/acceptances/${terms.SELLER_TERMS_VERSION}`,
        ]);
        node_assert_1.strict.equal(writes[1].data.acceptedByUid, 'seller');
        node_assert_1.strict.equal(writes[1].data.items.length, terms.SELLER_TERMS_ITEMS.length);
        store.set('productSellerTerms/seller', { version: 'eski' });
        node_assert_1.strict.equal(await terms.hasAcceptedSellerTerms('seller'), false);
        store.set('productSellerTerms/seller', { version: terms.SELLER_TERMS_VERSION });
        node_assert_1.strict.equal(await terms.hasAcceptedSellerTerms('seller'), true);
    });
    (0, node_test_1.it)('montaj ücreti üst sınıra kadar satıcıda kalır, sınır metinle aynıdır', () => {
        const job = (unitInstallFee, quantity, agreedPrice) => ({
            agreedPrice,
            productItems: [{ quantity, unitInstallFee, unitExtraInstallFee: 0 }],
        });
        node_assert_1.strict.deepEqual(terms.withdrawalSettlement(job(500, 1, 5500)), { installFeeKept: 500, sellerRepays: 5000 });
        node_assert_1.strict.deepEqual(terms.withdrawalSettlement(job(900, 3, 12700)), { installFeeKept: 2000, sellerRepays: 10700 });
        // Eksik kayıt: usta lehine tutar uydurulmaz.
        node_assert_1.strict.deepEqual(terms.withdrawalSettlement({ agreedPrice: 3000 }), { installFeeKept: 0, sellerRepays: 3000 });
        node_assert_1.strict.equal(terms.INSTALL_FEE_COVER_LIMIT, 2000);
        node_assert_1.strict.match(terms.SELLER_TERMS_ITEMS[0], /en çok 2\.000 TL/);
        node_assert_1.strict.match(terms.SELLER_TERMS_ITEMS[2], /müşteriden ücret istemez/);
    });
    const catalog = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '../../src/marketplace/product_catalog.ts'), 'utf8');
    const body = (from, to) => catalog.slice(catalog.indexOf(from), catalog.indexOf(to));
    (0, node_test_1.it)('ilan onaysız kaydedilemez; ekip kaydı ustanın onayı sayılmaz', () => {
        const upsert = body('export const upsertProductListing', 'export const productSellerTerms');
        node_assert_1.strict.match(upsert, /if \(staffUid\) termsPending = true;/);
        node_assert_1.strict.match(upsert, /throw new HttpsError\('failed-precondition', SELLER_TERMS_REQUIRED_MESSAGE\)/);
        node_assert_1.strict.ok(upsert.indexOf('hasAcceptedSellerTerms') < upsert.indexOf('batch.commit'));
        const callable = body('export const productSellerTerms', 'export const setProductListingAvailability');
        node_assert_1.strict.match(callable, /if \(staffUid\) throw new HttpsError\('permission-denied'/);
    });
    (0, node_test_1.it)('yayına alma ve ekip onayı satıcı onayını ister', () => {
        node_assert_1.strict.match(body('export const setProductListingAvailability', 'export const setProviderInstallZones'), /hasAcceptedSellerTerms\(uid\)/);
        node_assert_1.strict.match(body('export const reviewProductListing', 'export const setProductListingFeatured'), /decision === 'approve' && !\(await hasAcceptedSellerTerms/);
    });
});
