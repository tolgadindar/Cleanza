"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = require("node:assert");
const node_test_1 = require("node:test");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const callable_regions_1 = require("../config/callable_regions");
const product_order_core_1 = require("./product_order_core");
// In-memory Firestore: just what creating an order reads and writes.
const store = new Map();
function ref(path) {
    return {
        path,
        id: path.split('/').pop(),
        collection: (name) => ({ doc: (id) => ref(`${path}/${name}/${id}`) }),
        get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
    };
}
const fakeDb = {
    collection: (name) => ({ doc: (id) => ref(`${name}/${id}`) }),
    getAll: async (...refs) => refs.map((r) => ({ exists: store.has(r.path), data: () => store.get(r.path) })),
    batch: () => {
        const writes = [];
        return {
            create: (r, data) => void writes.push([r.path, data]),
            set: (r, data) => void writes.push([r.path, data]),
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
const { createProductOrder } = require('./product_orders');
/* eslint-enable @typescript-eslint/no-var-requires */
let orderNumber = 0;
async function order(extra = {}, uid = 'musteri') {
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
    }));
    node_assert_1.strict.equal(answer.ok, true);
    return store.get(`jobs/${answer.jobId}`);
}
function seed() {
    store.clear();
    store.set('users/musteri', { fullName: 'Deneme Müşteri' });
    store.set('users/usta1', { userType: 'provider', providerStatus: 'approved', fullName: 'Deneme Usta' });
    store.set(`providerCapabilities/usta1_${product_order_core_1.PRODUCT_SELLER_CAPABILITY}`, { status: 'approved' });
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
(0, node_test_1.describe)('an usta buys from the product page', () => {
    (0, node_test_1.beforeEach)(seed);
    (0, node_test_1.it)('rejects stale totals before writing and on a retry of a multi-item order', async () => {
        const items = [{ listingId: 'ilan1', quantity: 3 }];
        const orderId = 'urun_coklu_123456';
        await node_assert_1.strict.rejects(order({ items, orderId, expectedTotal: 1 }), /fiyat değişti/);
        node_assert_1.strict.ok(!store.has('jobs/' + orderId));
        const expectedTotal = require('../pricing/cleanza_pricing').calculateCleanzaPricing(3900, undefined, { itemCount: 3 }).customerTotal;
        await order({ items, orderId, expectedTotal });
        await order({ items, orderId, expectedTotal });
        await node_assert_1.strict.rejects(order({ items, orderId, expectedTotal: 1 }), /fiyat değişti/);
    });
    (0, node_test_1.it)('another usta orders like any buyer, and stays the buyer of the order', async () => {
        store.set('users/usta2', { userType: 'provider', providerStatus: 'pending_review', fullName: 'Alıcı Usta' });
        const job = await order({}, 'usta2');
        node_assert_1.strict.equal(job.customerId, 'usta2');
        node_assert_1.strict.equal(job.acceptedProviderId, 'usta1');
        node_assert_1.strict.equal(job.status, 'payment_pending');
        node_assert_1.strict.equal(store.get('users/usta2')?.userType, 'provider');
    });
    (0, node_test_1.it)('nobody buys their own product', async () => {
        await node_assert_1.strict.rejects(order({}, 'usta1'), /Kendi ürününüzü satın alamazsınız\./);
        node_assert_1.strict.equal([...store.keys()].some((path) => path.startsWith('jobs/')), false);
    });
    (0, node_test_1.it)('the seller cannot buy their own product from their separate buyer account', async () => {
        store.set('users/alici_hesabi', { userType: 'customer', linkedOwnerUid: 'usta1' });
        store.set('separate_buyer_accounts/alici_hesabi', { uid: 'alici_hesabi', ownerUid: 'usta1', ownerKind: 'provider' });
        await node_assert_1.strict.rejects(order({}, 'alici_hesabi'), /Kendi ürününüzü satın alamazsınız\./);
        node_assert_1.strict.equal([...store.keys()].some((path) => path.startsWith('jobs/')), false);
        // The profile field is not what decides: the server-only record is.
        store.set('users/alici_hesabi', { userType: 'customer' });
        await node_assert_1.strict.rejects(order({}, 'alici_hesabi'), /Kendi ürününüzü satın alamazsınız\./);
    });
    (0, node_test_1.it)('the separate buyer account of another usta or staff member orders like any buyer', async () => {
        store.set('users/alici_hesabi', { userType: 'customer', linkedOwnerUid: 'usta9' });
        store.set('separate_buyer_accounts/alici_hesabi', { uid: 'alici_hesabi', ownerUid: 'usta9', ownerKind: 'provider' });
        const job = await order({}, 'alici_hesabi');
        node_assert_1.strict.equal(job.customerId, 'alici_hesabi');
        node_assert_1.strict.equal(job.status, 'payment_pending');
    });
    (0, node_test_1.it)('naming another seller does not get around it: the listing must be that seller\'s', async () => {
        store.set('users/usta2', { userType: 'provider', providerStatus: 'approved' });
        await node_assert_1.strict.rejects(order({ sellerId: 'usta2' }, 'usta1'), /tek satıcının ürünleri/);
        node_assert_1.strict.equal([...store.keys()].some((path) => path.startsWith('jobs/')), false);
    });
});
(0, node_test_1.describe)('a seller in another province', () => {
    (0, node_test_1.beforeEach)(() => {
        seed();
        store.set('providerInstallZones/usta1/private/seller', { fees: { Çankaya: 400 } });
        store.set('productListings/ilan1', { ...store.get('productListings/ilan1'), city: 'Ankara' });
    });
    (0, node_test_1.it)('the order is written in the province the product is sold in', async () => {
        const job = await order({ district: 'Çankaya' });
        node_assert_1.strict.equal(job.city, 'Ankara');
        node_assert_1.strict.equal(job.district, 'Çankaya');
        node_assert_1.strict.equal(job.locationText, 'Çankaya, Ankara');
        const priv = store.get(`jobs/${job.jobId}/private/customer`);
        node_assert_1.strict.match(String(priv.fullAddress), /Çankaya\/Ankara$/);
    });
    (0, node_test_1.it)('a district of another province is refused', async () => {
        await node_assert_1.strict.rejects(order({ district: 'Bornova' }), /İlçe seçin\./);
    });
    (0, node_test_1.it)('products of two provinces cannot share one order', async () => {
        store.set('productListings/ilan2', { ...store.get('productListings/ilan1'), city: 'İzmir' });
        store.set('productListings/ilan2/private/seller', { productPrice: 500, extraInstallFee: 0 });
        await node_assert_1.strict.rejects(order({ district: 'Çankaya', items: [{ listingId: 'ilan1', quantity: 1 }, { listingId: 'ilan2', quantity: 1 }] }), /aynı ilde/);
    });
});
(0, node_test_1.describe)('the ad an order came from', () => {
    (0, node_test_1.beforeEach)(seed);
    (0, node_test_1.it)('is saved on the order with the time, card by card', async () => {
        const job = await order({
            attribution: {
                utm_source: 'meta', utm_medium: 'paid', utm_campaign: 'urun_karusel', utm_content: 'kart3', fbclid: true,
            },
        });
        node_assert_1.strict.deepEqual(job.attribution, {
            utm_source: 'meta', utm_medium: 'paid', utm_campaign: 'urun_karusel', utm_content: 'kart3', fbclid: true,
        });
        node_assert_1.strict.equal(job.attributedAt, 'now');
        node_assert_1.strict.deepEqual(job.productOrder.source, 'ad_page');
    });
    (0, node_test_1.it)('keeps only the known labels, in safe characters, at most 100 long', async () => {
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
        node_assert_1.strict.deepEqual(job.attribution, {
            utm_source: 'meta',
            utm_medium: 'x'.repeat(100),
            utm_campaign: 'rnkarusel2026',
            utm_content: 'script',
        });
    });
    (0, node_test_1.it)('an order without it is created exactly as before', async () => {
        for (const attribution of [undefined, null, {}, 'meta', ['meta'], { utm_source: '', fbclid: false }]) {
            const job = await order(attribution === undefined ? {} : { attribution });
            node_assert_1.strict.equal('attribution' in job, false, JSON.stringify(attribution));
            node_assert_1.strict.equal('attributedAt' in job, false);
            node_assert_1.strict.equal(job.status, 'payment_pending');
            node_assert_1.strict.equal(job.agreedPrice, 1300);
        }
    });
    (0, node_test_1.it)('is not rewritten when the same order key is sent again', async () => {
        const first = await order({ orderId: 'urun_ayni_anahtar_1', attribution: { utm_content: 'kart1' } });
        const again = await order({ orderId: 'urun_ayni_anahtar_1', attribution: { utm_content: 'kart9' } });
        node_assert_1.strict.deepEqual(first.attribution, { utm_content: 'kart1' });
        node_assert_1.strict.deepEqual(again.attribution, { utm_content: 'kart1' });
    });
    (0, node_test_1.it)('the click id itself is never kept, only that there was one', () => {
        node_assert_1.strict.deepEqual((0, product_order_core_1.orderAttribution)({ fbclid: true }), { fbclid: true });
        node_assert_1.strict.equal((0, product_order_core_1.orderAttribution)({ fbclid: 'IwAR0abc' }), null);
        node_assert_1.strict.equal((0, product_order_core_1.orderAttribution)({ fbclid: 1 }), null);
    });
});
(0, node_test_1.describe)('installation as a separate, optional service', () => {
    (0, node_test_1.beforeEach)(() => {
        seed();
        store.set('system_settings/productInstallation', { separateSale: true });
    });
    const consent = { installation: 'separate', installationConsent: '2026-12-27' };
    const summary = (job) => store.get(`productOrderPrivate/${job.jobId}/customer/summary`);
    (0, node_test_1.it)('records the two prices, the fee that is not refunded and the accepted text', async () => {
        const job = await order({ ...consent, expectedTotal: 1534 });
        node_assert_1.strict.equal(job.agreedPrice, 1300);
        node_assert_1.strict.deepEqual(job.productOrder.installation, { mode: 'separate' });
        const { installation, customerTotal } = summary(job);
        node_assert_1.strict.equal(customerTotal, 1534);
        node_assert_1.strict.equal(installation.productTotal, 1180);
        node_assert_1.strict.equal(installation.installTotal, 354);
        node_assert_1.strict.equal(installation.installFee, 300);
        node_assert_1.strict.equal(installation.refundAfterInstall, 1234);
        node_assert_1.strict.match(installation.consentText, /300,00 TL montaj ücreti geri ödenmez, kalan 1\.234,00 TL iade edilir/);
        node_assert_1.strict.equal(installation.consentedByUid, 'musteri');
    });
    (0, node_test_1.it)('without installation only the product is paid, and the seller sees it in the title', async () => {
        const job = await order({ installation: 'none', expectedTotal: 1180 });
        node_assert_1.strict.equal(job.agreedPrice, 1000);
        node_assert_1.strict.match(String(job.title), /montajsız, elden teslim/);
        node_assert_1.strict.equal(job.productItems[0].unitInstallFee, 0);
        node_assert_1.strict.equal(summary(job).customerTotal, 1180);
    });
    (0, node_test_1.it)('is refused without the consent, while switched off, for certified work and with no pickup address', async () => {
        await node_assert_1.strict.rejects(order({ installation: 'separate' }), /onayı eksik/);
        await node_assert_1.strict.rejects(order({ installation: 'baska' }), /geçersiz/);
        store.set('productListings/ilan1', { ...store.get('productListings/ilan1'), productType: 'klima' });
        await node_assert_1.strict.rejects(order({ installation: 'none' }), /Montaj seçenekleri değişti/);
        seed();
        await node_assert_1.strict.rejects(order(consent), /Montaj seçenekleri değişti/);
        store.set('system_settings/productInstallation', { separateSale: true });
        store.set('providerFinancePrivate/usta1', { ...store.get('providerFinancePrivate/usta1'), verifiedAddress: '' });
        await node_assert_1.strict.rejects(order(consent), /Montaj seçenekleri değişti|hazır değil/);
        node_assert_1.strict.equal([...store.keys()].some((path) => path.startsWith('jobs/')), false);
    });
    (0, node_test_1.it)('an app that does not know the choice keeps the single price and the old refund rule', async () => {
        const job = await order({ expectedTotal: 1534 });
        node_assert_1.strict.equal('installation' in job.productOrder, false);
        node_assert_1.strict.equal('installation' in summary(job), false);
    });
    (0, node_test_1.it)('a retry with another choice is not the same order', async () => {
        const orderId = 'urun_secim_123456';
        await order({ ...consent, orderId, expectedTotal: 1534 });
        await order({ ...consent, orderId, expectedTotal: 1534 });
        await node_assert_1.strict.rejects(order({ installation: 'none', orderId, expectedTotal: 1534 }), /Sepet değişti/);
    });
    (0, node_test_1.it)('a basket at the commission step, where the split would mislead, keeps the single price', () => {
        const { separateInstallation } = require('./product_installation');
        const { computeProductOrderQuote } = require('./product_order_core');
        const line = { listingId: 'a', title: 'a', imageUrl: '', quantity: 1, extraInstallFee: 0 };
        node_assert_1.strict.equal(separateInstallation(computeProductOrderQuote({ lines: [{ ...line, productPrice: 95000 }], zoneFee: 10000 })), null);
        node_assert_1.strict.ok(separateInstallation(computeProductOrderQuote({ lines: [{ ...line, productPrice: 50000 }], zoneFee: 1000 })));
    });
    (0, node_test_1.it)('the page leaves the choice and the consent to the buyer', () => {
        const html = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', '..', 'web', 'go', 'urun.html'), 'utf8');
        const step = /<div id="install-step" hidden>[\s\S]*?<h2 id="time-title">/.exec(html)?.[0] ?? '';
        node_assert_1.strict.equal(step.match(/type="radio"/g)?.length, 2);
        node_assert_1.strict.match(step, /id="install-agree"/);
        node_assert_1.strict.doesNotMatch(step, /checked/);
    });
});
(0, node_test_1.describe)('the product page sends the same thing the server keeps', () => {
    const html = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', '..', 'web', 'go', 'urun.html'), 'utf8');
    const source = /function adAttribution\(\) \{[\s\S]*?\n {2}\}/.exec(html)?.[0] ?? '';
    const fromLink = (search) => new Function('location', 'URLSearchParams', `${source}; return adAttribution();`)({ search }, URLSearchParams);
    (0, node_test_1.it)('reads the campaign labels of the ad link, and of fbclid only that it is there', () => {
        const sent = fromLink('?id=ilan1&utm_source=meta&utm_medium=paid&utm_campaign=urun_karusel&utm_content=kart7&fbclid=IwAR0abc&ilce=Bornova');
        node_assert_1.strict.deepEqual(sent, {
            utm_source: 'meta', utm_medium: 'paid', utm_campaign: 'urun_karusel', utm_content: 'kart7', fbclid: true,
        });
        node_assert_1.strict.deepEqual((0, product_order_core_1.orderAttribution)(sent), sent);
    });
    (0, node_test_1.it)('cleans a tampered link the same way, and sends nothing for a plain one', () => {
        const sent = fromLink(`?id=ilan1&utm_source=${encodeURIComponent('me<ta> ')}&utm_content=${'k'.repeat(300)}`);
        node_assert_1.strict.deepEqual(sent, { utm_source: 'meta', utm_content: 'k'.repeat(100) });
        node_assert_1.strict.deepEqual((0, product_order_core_1.orderAttribution)(sent), sent);
        node_assert_1.strict.equal(fromLink('?id=ilan1&ilce=Bornova'), null);
    });
    (0, node_test_1.it)('sends it with the order, outside the cookie answer', () => {
        node_assert_1.strict.match(html, /const attribution = adAttribution\(\);/);
        node_assert_1.strict.match(html, /source: 'ad_page',\s*\.\.\.\(attribution \? \{ attribution \} : \{\}\),/);
    });
});
(0, node_test_1.describe)('the first screen of the product page', () => {
    const html = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', '..', 'web', 'go', 'urun.html'), 'utf8');
    (0, node_test_1.it)('shows price, district, order button and refund promise before anything else', () => {
        const at = ['id="price"', 'id="district"', 'id="start"', 'id="assurance"', 'id="description"', 'id="order"', 'id="address"']
            .map((part) => html.indexOf(part));
        node_assert_1.strict.ok(at.every((i) => i > 0));
        node_assert_1.strict.deepEqual(at, [...at].sort((a, b) => a - b));
        // The refund promise sits right under the button, in its own line.
        node_assert_1.strict.match(html, /<p class="hint" id="assurance">[^<]*24 saat içinde[^<]*tamamı iade edilir\.<\/p>/);
    });
    (0, node_test_1.it)('opens the form only with a district that is served', () => {
        // The button opens the form (and counts the press) only once a served district is chosen.
        node_assert_1.strict.match(html, /if \(district\(\)\) \{ step\('siparis_basildi'\); openOrder\(\); return; \}/);
        // Choosing a district shows the price; it does not open the form by itself.
        node_assert_1.strict.doesNotMatch(html, /wantsOrder/);
        node_assert_1.strict.match(html, /\$\('order'\)\.hidden = !ready \|\| !ordering;/);
    });
});
(0, node_test_1.describe)('the product page does not keep the buyer waiting for the payment page', () => {
    const html = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', '..', 'web', 'go', 'urun.html'), 'utf8');
    const take = (name) => new RegExp(`(?:async )?function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n {2}\\}`).exec(html)?.[0] ?? '';
    (0, node_test_1.it)('wakes the six payment functions with an empty call while the SMS is on its way, and only when nobody is signed in', () => {
        const calls = [];
        const fb = (currentUser) => ({
            auth: { currentUser },
            call: (name, data) => {
                calls.push([name, data]);
                return Promise.reject(new Error('unauthenticated'));
            },
        });
        const warmUp = new Function(`${take('warmUp')}; return warmUp;`)();
        warmUp(fb(null));
        node_assert_1.strict.deepEqual(calls.map(([name]) => name), ['verifyPhoneOtp', 'setMyPaymentIdentity', 'createProductOrder', 'generateLegalDocumentInstance', 'acceptLegalDocument', 'createIyzicoCheckoutSession']);
        // Empty: no phone (a wrong code would count against the real one), no order.
        for (const [, data] of calls)
            node_assert_1.strict.deepEqual(data, {});
        calls.length = 0;
        warmUp(fb({ uid: 'biri' }));
        node_assert_1.strict.equal(calls.length, 0);
        node_assert_1.strict.match(html, /warmUp\(fb\);\s*await fb\.call\('sendPhoneOtp'/);
    });
    (0, node_test_1.it)('accepts the three agreements side by side, each with its own document', async () => {
        const running = [];
        let most = 0;
        const accepted = [];
        const fb = {
            call: async (name, data) => {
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
        const acceptAgreements = new Function('page', 'slot', 'money', `${take('acceptAgreements')}; return acceptAgreements;`)({ listing: { sellerName: 'Satıcı', title: 'Avize', sellerId: 'usta1' } }, { label: 'Yarın 10:00' }, (n) => `₺${n}`);
        await acceptAgreements(fb, 'alici1', { jobId: 'urun_1', offerId: 'teklif_1' }, { fullName: 'Deneme Alıcı' }, 100);
        node_assert_1.strict.equal(most, 3, 'all three were asked for before the first came back');
        node_assert_1.strict.deepEqual(accepted.map((a) => [a.documentInstanceId, a.documentHash, a.action]).sort(), ['customer_framework_agreement', 'direct_service_agreement', 'payment_terms'].map((t) => [`belge_${t}`, `ozet_${t}`, 'accept']));
    });
    (0, node_test_1.it)('a refused agreement still stops the payment', async () => {
        const fb = { call: async (name) => { if (name === 'acceptLegalDocument')
                throw new Error('red'); return {}; } };
        const acceptAgreements = new Function('page', 'slot', 'money', `${take('acceptAgreements')}; return acceptAgreements;`)({ listing: { title: 'Avize', sellerId: 'usta1' } }, { label: '' }, String);
        await node_assert_1.strict.rejects(acceptAgreements(fb, 'alici1', { jobId: 'j', offerId: 'o' }, { fullName: 'A B' }, 1), /red/);
    });
});
(0, node_test_1.describe)('the functions the product page waits on also run next to the database', () => {
    const root = (0, node_path_1.join)(__dirname, '..', '..', '..');
    const both = ['us-central1', 'europe-west1'];
    const regionsOf = (fn) => fn.__endpoint.region;
    (0, node_test_1.it)('each of the eight is deployed under the same name in both regions, checks unchanged', async () => {
        const [orders, sales, otp, identity, checkout, legal] = await Promise.all([
            Promise.resolve().then(() => __importStar(require('./product_orders'))),
            Promise.resolve().then(() => __importStar(require('./product_sales_page'))),
            Promise.resolve().then(() => __importStar(require('../identity/phone_otp'))),
            Promise.resolve().then(() => __importStar(require('../payments/customer_payment_identity'))),
            Promise.resolve().then(() => __importStar(require('../payments/iyzico_checkout'))),
            Promise.resolve().then(() => __importStar(require('../legal/contract_engine'))),
        ]);
        const eight = {
            getProductSalesPage: sales.getProductSalesPage,
            sendPhoneOtp: otp.sendPhoneOtp,
            verifyPhoneOtp: otp.verifyPhoneOtp,
            setMyPaymentIdentity: identity.setMyPaymentIdentity,
            createProductOrder: orders.createProductOrder,
            generateLegalDocumentInstance: legal.generateLegalDocumentInstance,
            acceptLegalDocument: legal.acceptLegalDocument,
            createIyzicoCheckoutSession: checkout.createIyzicoCheckoutSession,
        };
        node_assert_1.strict.deepEqual(callable_regions_1.PRODUCT_PAGE_CALLABLE_REGIONS, both);
        for (const [name, fn] of Object.entries(eight))
            node_assert_1.strict.deepEqual(regionsOf(fn), both, name);
        // The three that move money or write the order still refuse a caller without App Check.
        const sources = {
            setMyPaymentIdentity: 'payments/customer_payment_identity.ts',
            createProductOrder: 'marketplace/product_orders.ts',
            createIyzicoCheckoutSession: 'payments/iyzico_checkout.ts',
        };
        for (const [name, file] of Object.entries(sources)) {
            const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'functions', 'src', file), 'utf8');
            const options = src.slice(src.indexOf(`export const ${name} = onCall(`)).slice(0, 200);
            node_assert_1.strict.match(options, /region: PRODUCT_PAGE_CALLABLE_REGIONS,[^}]*enforceAppCheck: true/, name);
        }
    });
    (0, node_test_1.it)('every function the page calls is one of the eight', () => {
        const html = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'web', 'go', 'urun.html'), 'utf8');
        const called = new Set([...html.matchAll(/(?:fb\.call|publicCall)\('([A-Za-z]+)'/g)].map((m) => m[1]));
        // Since 19 Dec also the waitlist of a district without install: submitCustomerQuickLead,
        // in both regions too (customer_quick_lead.test.ts) and never part of an order.
        node_assert_1.strict.deepEqual([...called].sort(), [
            'acceptLegalDocument', 'createIyzicoCheckoutSession', 'createProductOrder', 'generateLegalDocumentInstance',
            'getProductSalesPage', 'sendPhoneOtp', 'setMyPaymentIdentity', 'submitCustomerQuickLead', 'verifyPhoneOtp',
        ]);
        // warmUp wakes them by name too.
        for (const name of html.match(/for \(const name of \[([\s\S]*?)\]\)/)?.[1].match(/[A-Za-z]+/g) ?? []) {
            node_assert_1.strict.ok(called.has(name), name);
        }
    });
    (0, node_test_1.it)('the pages call the European copy, and the two pages load the same shop-window script', () => {
        const html = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'web', 'go', 'urun.html'), 'utf8');
        const list = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'web', 'go', 'urunler.html'), 'utf8');
        const script = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'web', 'go', 'urun-vitrin.js'), 'utf8');
        node_assert_1.strict.match(html, /const FUNCTIONS_REGION = 'europe-west1';/);
        node_assert_1.strict.match(html, /getFunctions\(app, FUNCTIONS_REGION\)/);
        node_assert_1.strict.match(html, /'https:\/\/' \+ FUNCTIONS_REGION \+ '-' \+ projectId \+ '\.cloudfunctions\.net'/);
        node_assert_1.strict.match(script, /'https:\/\/europe-west1-' \+ projectId \+ '\.cloudfunctions\.net'/);
        node_assert_1.strict.doesNotMatch(html + script, /us-central1/);
        const version = (page) => /urun-vitrin\.js\?v=([0-9a-z]+)/.exec(page)?.[1];
        node_assert_1.strict.ok(version(html));
        node_assert_1.strict.equal(version(html), version(list));
    });
    (0, node_test_1.it)('a fix to a /go page reaches the buyer on the next visit, not an hour later', () => {
        const hosting = JSON.parse((0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'firebase.json'), 'utf8')).hosting;
        const serving = hosting.filter((site) => site.public === 'build/web');
        node_assert_1.strict.deepEqual(serving.map((site) => site.target).sort(), ['admin', 'app']);
        for (const site of serving) {
            const rule = site.headers?.find((h) => h.source === '/go/**');
            node_assert_1.strict.deepEqual(rule?.headers, [{ key: 'Cache-Control', value: 'no-cache' }], site.target);
        }
    });
});
