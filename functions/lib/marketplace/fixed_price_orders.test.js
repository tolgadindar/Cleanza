"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const store = new Map();
let autoId = 0;
/* eslint-disable @typescript-eslint/no-var-requires */
const { FieldValue } = require('firebase-admin/firestore');
/** Applies `a.b` paths of an update and server timestamps, as Firestore does. */
const merge = (target, d) => {
    const out = structuredClone(target);
    for (const [key, value] of Object.entries(d)) {
        const path = key.split('.');
        const last = path.pop();
        const parent = path.reduce((o, k) => (o[k] ?? (o[k] = {})), out);
        parent[last] = value instanceof FieldValue ? 'now' : value;
    }
    return out;
};
const ref = (path) => ({
    path,
    id: path.split('/').pop(),
    collection: (name) => collection(`${path}/${name}`),
    get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
    set: async (d, options) => void store.set(path, merge(options?.merge ? store.get(path) ?? {} : {}, d)),
    update: (d) => {
        strict_1.default.ok(store.has(path), `update of missing ${path}`);
        store.set(path, merge(store.get(path), d));
    },
});
const collection = (col) => ({
    doc: (id) => ref(`${col}/${id ?? `auto${++autoId}`}`),
    where: (field, op, value) => ({
        get: async () => {
            const docs = [...store]
                .filter(([p, d]) => p.startsWith(`${col}/`) && (op === 'in' ? value.includes(d[field]) : op === 'array-contains' ? Boolean(d[field]?.includes(value)) : d[field] === value))
                .map(([p]) => ({ id: p.split('/').pop(), ref: ref(p), data: () => store.get(p) }));
            return { docs, empty: !docs.length };
        },
    }),
});
const writer = () => {
    const ops = [];
    return {
        get: (r) => {
            strict_1.default.equal(ops.length, 0, 'reads come before writes');
            return r.get();
        },
        set: (r, d) => void ops.push(() => r.set(d)),
        update: (r, d) => void ops.push(() => r.update(d)),
        commit: async () => ops.forEach((op) => op()),
    };
};
const sdk = require('../test_accounts/admin_sdk');
sdk.adminFirestore = () => ({
    collection,
    batch: writer,
    runTransaction: async (run) => {
        const tx = writer();
        const result = await run(tx);
        await tx.commit();
        return result;
    },
});
sdk.adminFieldValue = () => FieldValue;
sdk.adminTimestamp = () => ({ now: () => 'now', fromDate: (d) => d.toISOString() });
const legalInputs = [];
const { HttpsError } = require('firebase-functions/v2/https');
require('../security/abuse_rate_limit').assertUserRateLimit = async () => undefined;
const phone = require('../identity/phone_verification_core');
let phoneVerified = true;
phone.loadTrustedPhoneState = async () => ({ phoneVerified, phoneNumberE164: '' });
phone.assertProviderCanSubmitOffer = async () => undefined;
require('../legal/legal_acceptance_assert').assertLegalRequirements = async (input) => void legalInputs.push(input);
/** null = the staff have opened the place; else the refusal carries what they set by hand. */
let marketClosed = null;
require('../admin/market_location_management').assertMarketLocationAllowed = async () => {
    if (marketClosed)
        throw new HttpsError('failed-precondition', 'Henüz açık değil.', { categoryOverrides: marketClosed });
    return { categoryOverrides: {} };
};
require('./resolve_service_availability').resolveServiceAvailability = async () => {
    throw new Error('an order looks for no other usta');
};
require('./customer_open_jobs_policy').assertCustomerOpenJobLimit = async () => undefined;
require('./customer_active_flow').setCustomerActiveFlow = async () => undefined;
require('../identity/phone_identity_registry').separateBuyerOwnerUid = async (uid) => uid === 'sb_usta1' ? 'usta1' : '';
const notices = [];
require('../notifications/notification_engine').createNotificationForUser = async (uid, event, content, options) => {
    notices.push({ uid, event, ...content, ...options });
    return 'id';
};
require('../notifications/push_provider').sendPushToUser = async () => undefined;
const staffAlerts = [];
require('../notifications/staff_alert').notifyStaffOfEvent = async (title) => void staffAlerts.push(title);
let gateBlock = '';
require('./provider_offer_eligibility').assertProviderCanSubmitOffer = async (p) => {
    strict_1.default.equal(p.job.visibleToNormalProviders, true);
    if (gateBlock)
        throw new HttpsError('failed-precondition', gateBlock);
};
const orders = require('./fixed_price_orders');
const core = require('./fixed_price_order_core');
const { FIXED_PRICE_JOBS } = require('./fixed_price_jobs');
const { handleCreateCustomerJobRequest } = require('./create_customer_job_request');
const { announcesToProviders } = require('./new_job_alert');
const { updateProviderOfferHandler } = require('./update_provider_offer');
const { assertRegulatedWorkEligible } = require('./regulated_work_gate');
const { offerCustomerTotal, offerReceivedCopy } = require('../notifications/offer_received_copy');
const { getPublicProviderProfileHandler, getFixedPriceComparisonHandler } = require('./fixed_price_catalog');
/* eslint-enable @typescript-eslint/no-var-requires */
const as = (uid, data) => ({ auth: uid ? { uid, token: {} } : undefined, data });
const TV = { tv_askisi: { boyut: 'kadar65', zemin: 'beton' } };
/** 600 + 2 x 200 + 250 service fee = 1250 for the usta, 1475 for the customer. */
const basket = [{ jobId: 'tv_askisi', quantity: 1 }, { jobId: 'raf', quantity: 2 }];
const answers = { ...TV, raf: { zemin: 'beton' } };
const FEE_CONSENT = { version: core.FEE_CONSENT_VERSION, fee: 250 };
const quote = (uid, extra = {}) => orders.quoteFixedPriceOrderHandler(as(uid, { providerId: 'usta1', district: 'Bornova', items: basket, ...extra }));
const place = (order = {}, job = {}, uid = 'musteri') => handleCreateCustomerJobRequest(as(uid, {
    jobId: 'is1', city: 'İzmir', district: 'Bornova', neighborhood: 'Kazımdirik', categoryId: 'temizlik',
    categoryName: 'Temizlik', serviceName: 'Ev', description: 'müşterinin yazdığı', fullAddress: 'Gizli Sokak No 1 Daire 2',
    media: [{ url: 'https://firebasestorage.googleapis.com/a.jpg' }],
    fixedPriceOrder: { providerId: 'usta1', items: basket, answers, seenTotal: 1475, feeConsent: FEE_CONSENT, ...order },
    ...job,
}));
const respond = (accept, reason, uid = 'usta1') => orders.respondFixedPriceOrderHandler(as(uid, { jobId: 'is1', accept, reason }));
const list = async (uid = 'usta1') => (await orders.listMyFixedPriceOrdersHandler(as(uid, {}))).orders;
const job = () => store.get('jobs/is1');
const order = () => store.get('fixedPriceOrders/is1');
const offers = () => [...store].filter(([p]) => p.startsWith('offers/')).map(([p, d]) => ({ id: p.split('/')[1], ...d }));
const lastTitle = () => notices[notices.length - 1].title;
const HOUR = 60 * 60 * 1000;
(0, node_test_1.beforeEach)(() => {
    store.clear();
    notices.length = 0;
    staffAlerts.length = 0;
    gateBlock = '';
    marketClosed = null;
    phoneVerified = true;
    store.set('system_settings/fixedPrices', { customerOpen: true, orderOpen: true });
    store.set('users/usta1', {
        userType: 'provider', providerStatus: 'approved', city: 'İzmir', serviceCategories: ['montaj', 'elektrik'],
        firstName: 'Mehmet', lastName: 'Kaya', phoneNumber: '+905550000000',
    });
    store.set('providerFinancePrivate/usta1', { subMerchantKey: 'key' });
    store.set('providerFixedPrices/usta1', {
        city: 'İzmir', prices: { tv_askisi: 600, raf: 200, avize_takma: 500, kitaplik: 900 }, fees: { Bornova: 250, Buca: 0 },
        jobIds: ['tv_askisi', 'raf', 'kitaplik'],
    });
    store.set('users/musteri', { userType: 'customer', firstName: 'Ayşe', lastName: 'Yılmaz', phoneNumber: '+905551112233' });
});
(0, node_test_1.describe)('the orderable jobs', () => {
    (0, node_test_1.it)('are on the price list, and every question has a way through', () => {
        const ids = Object.keys(core.ORDERABLE_JOBS);
        strict_1.default.equal(ids.length, 17);
        for (const id of ids) {
            strict_1.default.ok(FIXED_PRICE_JOBS.some((j) => j.id === id && ['montaj', 'elektrik', 'su_tesisati'].includes(j.serviceId)), id);
            for (const q of core.ORDERABLE_JOBS[id]) {
                strict_1.default.ok(q.options.some((o) => !o.blocks), `${id}.${q.id}`);
                strict_1.default.equal(new Set(q.options.map((o) => o.id)).size, q.options.length);
            }
        }
    });
    (0, node_test_1.it)('need no licence: the texts we write never trip the regulated work gate', async () => {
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
(0, node_test_1.describe)('ordering at a fixed price', () => {
    (0, node_test_1.it)('goes from the price to a pending offer the customer can pay', async () => {
        strict_1.default.deepEqual(await quote('musteri'), { total: 1475, feeConsent: core.feeConsentFor(250) });
        const created = await place();
        strict_1.default.equal(created.projectDeskReview, false);
        strict_1.default.equal(job().status, 'open');
        strict_1.default.equal(job().title, 'TV duvara asma, Raf takma (2 adet)');
        strict_1.default.equal(job().serviceId, 'montaj', 'the server names the service, not the app');
        strict_1.default.match(job().description, /Dahil: .*65 inçe kadar/);
        strict_1.default.equal(job().visibleToNormalProviders, false);
        strict_1.default.equal(announcesToProviders(job()), false);
        strict_1.default.deepEqual(job().fixedPriceOrder, {
            status: 'waiting', providerId: 'usta1', providerName: 'Mehmet K.', customerTotal: 1475,
        });
        strict_1.default.ok(!JSON.stringify(job()).match(/1250|Gizli Sokak/), 'neither the usta amount nor the address on the job');
        await orders.announceFixedPriceOrder('is1');
        strict_1.default.deepEqual(notices.map((n) => [n.uid, n.actionRoute]), [['usta1', '/provider_fixed_orders']]);
        strict_1.default.ok(notices[0].smsOverride.includes('/#/provider_fixed_orders'));
        strict_1.default.equal(staffAlerts.length, 1);
        const [mine] = await list();
        strict_1.default.equal(mine.providerAmount, 1250);
        strict_1.default.equal(mine.answers.length, 3);
        strict_1.default.ok(!JSON.stringify(mine).match(/Ayşe|musteri|Gizli|0555111|1475/));
        strict_1.default.deepEqual(await list('usta2'), []);
        await respond(true);
        const [offer] = offers();
        strict_1.default.equal(offer.status, 'pending');
        strict_1.default.equal(offer.price, 1250);
        strict_1.default.equal(offerCustomerTotal(offer, job()), 1475);
        strict_1.default.match(offerReceivedCopy({ jobId: 'is1', offer, job: job() }).body, /ödeme adımına geçin/);
        strict_1.default.equal(job().status, 'offer_received');
        strict_1.default.equal(job().offerCount, 1);
        strict_1.default.equal(job().fixedPriceOrder.status, 'approved');
        strict_1.default.equal(job().fixedPriceOrder.customerTotal, 1475);
        await strict_1.default.rejects(updateProviderOfferHandler(as('usta1', { offerId: offer.id, price: 5000 })), /tutarı değişmez/);
        await strict_1.default.rejects(respond(true), /artık açık değil/);
        strict_1.default.equal(offers().length, 1);
        await orders.settleFixedPriceOrder('is1', { status: 'payment_pending' });
        strict_1.default.equal(order().status, 'accepted');
        store.set('jobs/is1', { ...job(), status: 'payment_pending', providerId: 'usta1' });
        strict_1.default.equal(await orders.runFixedPriceOrderExpiry(Date.now() + 1000 * HOUR), 0, 'an accepted order never expires');
    });
    (0, node_test_1.it)('stays closed until both switches are on, then opens where the usta has a price', async () => {
        for (const settings of [undefined, { orderOpen: true }, { customerOpen: true }, { customerOpen: true, orderDistricts: ['Bornova'] }]) {
            if (settings)
                store.set('system_settings/fixedPrices', settings);
            else
                store.delete('system_settings/fixedPrices');
            await strict_1.default.rejects(quote('musteri'), /henüz açık değil/);
            await strict_1.default.rejects(place(), /henüz açık değil/);
        }
        const open = { customerOpen: true, orderOpen: true };
        store.set('system_settings/fixedPrices', open);
        await strict_1.default.rejects(quote('musteri', { district: 'Konak' }), /bu ilçede/);
        const districts = async () => (await getPublicProviderProfileHandler(as('musteri', { providerId: 'usta1' }))).order?.districts.join() ?? null;
        strict_1.default.equal(await districts(), 'Bornova,Buca');
        store.set('system_settings/fixedPrices', { ...open, closedPlaces: ['İzmir|Bornova', 'Ankara'] });
        strict_1.default.equal(await districts(), 'Buca');
        store.set('system_settings/fixedPrices', { ...open, closedPlaces: ['İzmir'] });
        strict_1.default.equal(await districts(), null);
        strict_1.default.ok(!store.has('jobs/is1'));
    });
    (0, node_test_1.it)('lets a named trial account order while ordering is closed to everyone else', async () => {
        const look = (uid) => getFixedPriceComparisonHandler(as(uid, { jobId: 'raf', city: 'İzmir', district: 'Bornova' }));
        store.set('system_settings/fixedPrices', { customerOpen: true, orderTrialUids: ['musteri', ''] });
        for (const other of ['baska', null]) {
            await strict_1.default.rejects(quote(other), /henüz açık değil/);
            strict_1.default.equal((await getPublicProviderProfileHandler(as(other, { providerId: 'usta1' }))).order, null);
            strict_1.default.equal((await look(other)).ordering, false);
        }
        store.set('users/baska', { ...store.get('users/musteri') });
        await strict_1.default.rejects(place({}, {}, 'baska'), /henüz açık değil/);
        strict_1.default.equal((await look('musteri')).offers[0].canOrder, true);
        await place();
        strict_1.default.equal(order().status, 'waiting');
        store.set('system_settings/fixedPrices', { orderTrialUids: ['musteri'] });
        await strict_1.default.rejects(quote('musteri'), /henüz açık değil/, 'the list itself must be open');
    });
    (0, node_test_1.it)('works in any province, and a district of the same name elsewhere is another place', async () => {
        store.set('users/usta1', { ...store.get('users/usta1'), city: 'Artvin' });
        store.set('providerFixedPrices/usta1', { ...store.get('providerFixedPrices/usta1'), city: 'Artvin', fees: { Merkez: 250, Kemalpaşa: 250 } });
        marketClosed = {};
        await strict_1.default.rejects(place({}, { city: 'İzmir', district: 'Kemalpaşa' }), /bu ilçede/);
        await strict_1.default.rejects(place({}, { city: 'Rize', district: 'Merkez' }), /bu ilçede/);
        await place({}, { city: 'Artvin', district: 'Merkez' });
        strict_1.default.deepEqual([order().city, order().district, job().status], ['Artvin', 'Merkez', 'open']);
    });
    (0, node_test_1.it)('files simple plumbing under the trade the usta has, open at once', async () => {
        const plumbing = Object.keys(core.ORDERABLE_JOBS).filter((id) => core.normalizeOrderItems([{ jobId: id, quantity: 1 }])[0].job.serviceId === 'su_tesisati');
        strict_1.default.equal(plumbing.length, 7);
        store.set('users/usta1', { ...store.get('users/usta1'), serviceCategories: ['su_tesisati', 'elektrik'] });
        store.set('providerFixedPrices/usta1', {
            city: 'İzmir', fees: { Bornova: 0 }, prices: { priz_anahtar: 100, ...Object.fromEntries(plumbing.map((id) => [id, 1000])) },
        });
        for (const id of plumbing) {
            const given = Object.fromEntries(core.ORDERABLE_JOBS[id].map((q) => [q.id, q.options.find((o) => !o.blocks).id]));
            store.delete('jobs/is1');
            store.delete('fixedPriceOrders/is1');
            const created = await place({ items: [{ jobId: id, quantity: 1 }], answers: { [id]: given }, seenTotal: 1180, feeConsent: undefined });
            strict_1.default.deepEqual([created.projectDeskReview, job().status, job().serviceId], [false, 'open', 'su_tesisati'], id);
        }
        // A plumber who is also an electrician does no montaj: never filed under it.
        const mixed = core.normalizeOrderItems([{ jobId: 'priz_anahtar', quantity: 1 }, { jobId: 'sifon', quantity: 1 }]);
        strict_1.default.equal(core.orderService(mixed).serviceId, 'elektrik');
        marketClosed = { su_tesisati: false };
        store.delete('jobs/is1');
        store.delete('fixedPriceOrders/is1');
        await strict_1.default.rejects(place({
            items: mixed.map(({ job: j }) => ({ jobId: j.id, quantity: 1 })), seenTotal: 1298, feeConsent: undefined,
            answers: { priz_anahtar: { yer: 'ayni', belirti: 'yok' }, sifon: { parca: 'var', yer: 'lavabo' } },
        }), /şu an kapalı/, 'a closed trade stays closed inside a mixed basket');
    });
    (0, node_test_1.it)('opens a district the staff have not opened, but not a category they closed by hand', async () => {
        marketClosed = { montaj: false };
        await strict_1.default.rejects(place(), /şu an kapalı/);
        marketClosed = {};
        await strict_1.default.rejects(handleCreateCustomerJobRequest(as('musteri', {
            jobId: 'is2', city: 'İzmir', district: 'Bornova', categoryId: 'montaj', categoryName: 'Montaj',
            description: 'sıradan bir talep', fullAddress: 'Gizli Sokak No 1 Daire 2', media: [{ url: 'https://firebasestorage.googleapis.com/a.jpg' }],
        })), /Henüz açık değil/, 'an ordinary request still follows the market list');
        await place();
        strict_1.default.equal(job().status, 'open');
    });
    (0, node_test_1.it)('needs the separate yes to the service fee, for the fee of today', async () => {
        for (const feeConsent of [undefined, { version: 'eski', fee: 250 }, { ...FEE_CONSENT, fee: 100 }]) {
            await strict_1.default.rejects(place({ feeConsent }), /onay kutusunu/);
        }
        await place();
        strict_1.default.equal(order().feeConsent.fee, 250);
        strict_1.default.match(order().feeConsent.text, /250 TL servis ücretinin ustada kalmasını/);
        strict_1.default.ok(order().feeConsent.acceptedAt);
        // Free of charge in Buca: nothing to agree to.
        strict_1.default.equal((await quote('musteri', { district: 'Buca' })).feeConsent, null);
    });
    (0, node_test_1.it)('sells no price the usta has not confirmed for 60 days', async () => {
        const saved = store.get('providerFixedPrices/usta1');
        const confirmed = (days) => store.set('providerFixedPrices/usta1', { ...saved, confirmedAt: { toMillis: () => Date.now() - days * 24 * HOUR } });
        confirmed(61);
        await strict_1.default.rejects(quote('musteri'), /henüz açık değil/);
        await strict_1.default.rejects(getPublicProviderProfileHandler(as('musteri', { providerId: 'usta1' })), /bulunamadı/);
        confirmed(59);
        strict_1.default.equal((await quote('musteri')).total, 1475);
    });
    (0, node_test_1.it)('pays only the amount the usta said yes to', async () => {
        strict_1.default.equal(await orders.assertFixedPriceOffer('is1', 'x', {}), false, 'an ordinary job');
        await place();
        await strict_1.default.rejects(orders.assertFixedPriceOffer('is1', 'x', { price: 1250 }), /doğrulanamadı/, 'before the yes');
        await respond(true);
        const [offer] = offers();
        strict_1.default.equal(await orders.assertFixedPriceOffer('is1', offer.id, offer), true);
        await strict_1.default.rejects(orders.assertFixedPriceOffer('is1', offer.id, { ...offer, providerAmount: 1 }), /doğrulanamadı/);
        await strict_1.default.rejects(orders.assertFixedPriceOffer('is1', 'baska', offer), /doğrulanamadı/);
    });
    (0, node_test_1.it)('marks in the comparison who can take the order, those first', async () => {
        const copy = (id, prices, extra = {}) => {
            store.set(`users/${id}`, { ...store.get('users/usta1'), firstName: id, ...extra });
            store.set(`providerFixedPrices/${id}`, { ...store.get('providerFixedPrices/usta1'), prices });
            store.set(`providerFinancePrivate/${id}`, { subMerchantKey: 'key' });
        };
        copy('mesgul', { raf: 100 }, { activeJobId: 'baska' });
        copy('pahali', { raf: 900 });
        const compare = async (jobId) => {
            const found = await getFixedPriceComparisonHandler(as('musteri', { jobId, city: 'İzmir', district: 'Bornova' }));
            return [found.ordering, ...found.offers.map((o) => [o.providerId, o.canOrder].join(' '))];
        };
        strict_1.default.deepEqual(await compare('raf'), [true, 'usta1 true', 'pahali true', 'mesgul false']);
        strict_1.default.deepEqual(await compare('kitaplik'), [false, 'usta1 false'], 'on the list, but not orderable yet');
        store.set('system_settings/fixedPrices', { customerOpen: true });
        strict_1.default.deepEqual((await compare('raf'))[0], false);
    });
    (0, node_test_1.it)('lets a test account try it while closed, with test ustas only', async () => {
        store.set('system_settings/fixedPrices', { customerOpen: false });
        store.set('users/musteri', { ...store.get('users/musteri'), isTestAccount: true, testRunId: 'run1' });
        await strict_1.default.rejects(quote('musteri'), /henüz açık değil/);
        store.set('users/usta1', { ...store.get('users/usta1'), isTestAccount: true, isTestData: true, testRunId: 'run1' });
        store.set('providerFixedPrices/usta1', { ...store.get('providerFixedPrices/usta1'), isTestData: true });
        strict_1.default.equal((await quote('musteri')).total, 1475);
        strict_1.default.ok((await getPublicProviderProfileHandler(as('musteri', { providerId: 'usta1' }))).order);
        await strict_1.default.rejects(getPublicProviderProfileHandler(as(null, { providerId: 'usta1' })), /bulunamadı/);
        strict_1.default.deepEqual(await getFixedPriceComparisonHandler(as(null, {})), { open: false });
        await place();
        await orders.announceFixedPriceOrder('is1');
        strict_1.default.deepEqual(notices[0].channelAllowlist, ['inApp'], 'no SMS or e-mail for test data');
        strict_1.default.equal(staffAlerts.length, 0);
    });
    (0, node_test_1.it)('carries a test order to the offer without a payment account, inside one test run', async () => {
        const marks = { isTestAccount: true, isTestData: true, testRunId: 'run1', environment: 'sandbox' };
        store.set('system_settings/fixedPrices', { customerOpen: false });
        store.set('users/musteri', { ...store.get('users/musteri'), ...marks });
        const usta = { ...store.get('users/usta1'), ...marks };
        store.set('users/usta1', usta);
        store.delete('providerFinancePrivate/usta1');
        gateBlock = 'Zorunlu eğitim tamamlanmamış.';
        strict_1.default.equal((await quote('musteri')).total, 1475);
        for (const wrong of [{ testRunId: 'run2' }, { isTestData: false }, { activeJobId: 'baska' }]) {
            store.set('users/usta1', { ...usta, ...wrong });
            await strict_1.default.rejects(quote('musteri'), /yeni iş alamıyor/, JSON.stringify(wrong));
        }
        store.set('users/usta1', usta);
        await place();
        strict_1.default.equal(job().testRunId, 'run1');
        legalInputs.length = 0;
        await respond(true);
        strict_1.default.equal(offers()[0].status, 'pending');
        strict_1.default.deepEqual([legalInputs[0].isTestData, legalInputs[0].testRunId], [true, undefined]);
    });
    (0, node_test_1.it)('takes the price and the scope from the server, whatever the app sends', async () => {
        await strict_1.default.rejects(place({ seenTotal: 1 }), /fiyatını az önce değiştirdi/);
        await strict_1.default.rejects(place({ answers: {} }), /yanıtlayın/);
        await strict_1.default.rejects(place({ answers: { ...answers, tv_askisi: { boyut: 'buyuk', zemin: 'beton' } } }), /65 inçe kadar/);
        await strict_1.default.rejects(place({ items: [{ jobId: 'kitaplik', quantity: 1 }] }), /Listeden/, 'priced, but not orderable yet');
        for (const quantity of [0, 11, 1.5, '2', null]) {
            await strict_1.default.rejects(place({ items: [{ jobId: 'raf', quantity }] }), /adet/);
        }
        await strict_1.default.rejects(place({ items: [basket[1], basket[1]] }), /Listeden/);
        await strict_1.default.rejects(place({ providerId: '../users/x' }), /Usta bilgisi/);
        await strict_1.default.rejects(place({}, { city: 'Ankara' }), /bu ilçede/);
        // What the app adds cannot make it urgent, managed or a site visit.
        await place({}, { isEmergency: true, cleanzaManaged: true, requiresDiscovery: true });
        strict_1.default.deepEqual([job().isEmergency, job().cleanzaManaged, job().requiresDiscovery, job().visibleToDiscoveryOperators, job().status], [false, undefined, false, false, 'open']);
    });
    (0, node_test_1.it)('refuses an usta who could not be paid or is busy, and the usta themselves', async () => {
        gateBlock = 'Önce IBAN bilginizi kaydedin.';
        await strict_1.default.rejects(quote('musteri'), (e) => /yeni iş alamıyor/.test(e.message) && !/IBAN/.test(e.message));
        gateBlock = '';
        store.set('providerFinancePrivate/usta1', {});
        await strict_1.default.rejects(quote('musteri'), /yeni iş alamıyor/);
        store.set('providerFinancePrivate/usta1', { subMerchantKey: 'key' });
        store.set('users/usta1', { ...store.get('users/usta1'), activeJobId: 'baska' });
        await strict_1.default.rejects(quote('musteri'), /yeni iş alamıyor/);
        store.set('users/usta1', { ...store.get('users/usta1'), activeJobId: null });
        await strict_1.default.rejects(quote('usta1'), /Kendi fiyatınızdan/);
        await strict_1.default.rejects(quote('sb_usta1'), /Kendi fiyatınızdan/);
        phoneVerified = false;
        await strict_1.default.rejects(place({}, { publish: false }), /telefon/);
    });
    (0, node_test_1.it)('keeps one open order per customer and usta', async () => {
        await place();
        await strict_1.default.rejects(place({}, { jobId: 'is2' }), /zaten açık/);
    });
    (0, node_test_1.it)('closes on a no, and tells the customer nothing was taken', async () => {
        await place();
        await strict_1.default.rejects(respond(false), /Neden/);
        await strict_1.default.rejects(respond(true, undefined, 'usta2'), /size ait değil/);
        await respond(false, 'scope');
        strict_1.default.equal(job().status, 'cancelled');
        strict_1.default.equal(order().declineReason, 'scope');
        strict_1.default.equal(offers().length, 0);
        strict_1.default.deepEqual(notices.map((n) => [n.uid, n.title]), [['musteri', 'İşiniz hazır fiyata uymadı']]);
        await orders.settleFixedPriceOrder('is1', job());
        strict_1.default.equal(notices.length, 1, 'the usta is not told that the customer gave up');
        await place({}, { jobId: 'is2' });
    });
    (0, node_test_1.it)('does not let a late yes revive an order the customer gave up', async () => {
        await place();
        store.set('jobs/is1', { ...job(), status: 'customer_cancelled' });
        await strict_1.default.rejects(respond(true), /artık açık değil/);
        await orders.settleFixedPriceOrder('is1', job());
        strict_1.default.equal(order().status, 'cancelled');
        strict_1.default.deepEqual(notices.map((n) => n.uid), ['usta1']);
        strict_1.default.deepEqual(await list(), []);
    });
    (0, node_test_1.it)('closes by itself: no answer, no payment, or the offer taken back', async () => {
        await place();
        strict_1.default.equal(await orders.runFixedPriceOrderExpiry(Date.now() + 23 * HOUR), 0);
        strict_1.default.equal(await orders.runFixedPriceOrderExpiry(Date.now() + 25 * HOUR), 1);
        strict_1.default.equal(job().status, 'cancelled');
        strict_1.default.equal(lastTitle(), 'Usta siparişinize yanıt vermedi');
        await place({}, { jobId: 'is2' });
        await orders.respondFixedPriceOrderHandler(as('usta1', { jobId: 'is2', accept: true }));
        strict_1.default.equal(await orders.runFixedPriceOrderExpiry(Date.now() + 71 * HOUR), 0);
        strict_1.default.equal(await orders.runFixedPriceOrderExpiry(Date.now() + 73 * HOUR), 1);
        strict_1.default.equal(offers()[0].status, 'withdrawn');
        strict_1.default.equal(lastTitle(), 'Siparişinizin süresi doldu');
        await place({}, { jobId: 'is3' });
        await orders.respondFixedPriceOrderHandler(as('usta1', { jobId: 'is3', accept: true }));
        const offerId = store.get('fixedPriceOrders/is3').offerId;
        store.set(`offers/${offerId}`, { ...store.get(`offers/${offerId}`), status: 'withdrawn' });
        strict_1.default.equal(await orders.runFixedPriceOrderExpiry(Date.now()), 1);
        strict_1.default.equal(store.get('jobs/is3').status, 'cancelled');
        strict_1.default.equal(lastTitle(), 'Usta bu siparişi alamadı');
    });
});
