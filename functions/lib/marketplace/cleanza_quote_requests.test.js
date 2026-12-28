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
const plain = (d) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v instanceof FieldValue ? 'now' : v]));
const ref = (path) => ({
    path,
    id: path.split('/').pop(),
    get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
    set: (d, o) => void store.set(path, { ...(o?.merge ? store.get(path) : {}), ...plain(d) }),
    update: (d) => {
        strict_1.default.ok(store.has(path), `update of missing ${path}`);
        store.set(path, { ...store.get(path), ...plain(d) });
    },
});
const collection = (col) => ({
    doc: (id) => ref(`${col}/${id ?? `auto${++autoId}`}`),
    where: (field, _op, value) => ({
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
    const ops = [];
    return {
        get: (r) => {
            strict_1.default.equal(ops.length, 0, 'reads come before writes');
            return r.get();
        },
        set: (r, d, o) => void ops.push(() => r.set(d, o)),
        update: (r, d) => void ops.push(() => r.update(d)),
        commit: async () => ops.forEach((op) => op()),
    };
};
const db = {
    collection,
    batch: writer,
    runTransaction: async (run) => {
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
staff.loadStaffContext = async (r) => ({ uid: r.auth.uid });
staff.assertStaffPermission = (ctx) => {
    if (ctx.uid !== 'personel')
        throw new Error('no permission');
};
staff.writeStaffAudit = async () => undefined;
require('../security/abuse_rate_limit').assertUserRateLimit = async () => undefined;
require('../identity/phone_verification_core').assertProviderCanSubmitOffer = async () => undefined;
require('../legal/legal_acceptance_assert').assertLegalRequirements = async () => undefined;
const registry = require('../identity/phone_identity_registry');
registry.separateBuyerOwnerUid = async (uid) => (uid === 'sb_usta5' ? 'usta5' : null);
const notices = [];
require('../notifications/notification_engine').createNotificationForUser = async (uid, event, content, options) => {
    notices.push({ uid, event, ...content, ...options });
    return 'id';
};
require('../notifications/staff_alert').notifyStaffOfEvent = async () => undefined;
const { HttpsError } = require('firebase-functions/v2/https');
require('./provider_offer_eligibility').assertProviderCanSubmitOffer = async (p) => {
    strict_1.default.equal(p.job.invitedProviderId, p.providerId);
    if (p.provider.unsuitable)
        throw new HttpsError('failed-precondition', 'Belge eksik.');
};
const quotes = require('./cleanza_quote_requests');
const call = (fn, uid, data) => fn.run({ auth: { uid, token: {} }, data: { jobId: 'is1', ...data } });
const ask = (...providerIds) => call(quotes.requestCleanzaQuotes, 'personel', { providerIds });
const price = (uid, amount, note) => call(quotes.submitCleanzaQuote, uid, { price: amount, note });
const pick = (providerId, expectedPrice) => call(quotes.selectCleanzaQuote, 'personel', { providerId, expectedPrice });
const quote = (uid) => store.get(`cleanzaQuotes/is1_${uid}`);
const job = () => store.get('jobs/is1');
(0, node_test_1.describe)('prices from several ustas for one Halletsin job', () => {
    (0, node_test_1.beforeEach)(() => {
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
    (0, node_test_1.it)('asks, collects and picks: one accepted offer, one total, the others closed', async () => {
        const asked = await ask('usta1', 'usta2', 'usta3');
        strict_1.default.deepEqual(asked.results.map((r) => r.ok), [true, true, true]);
        strict_1.default.ok(!JSON.stringify(quote('usta1')).match(/0555|Ayşe|musteri/));
        strict_1.default.equal(job().status, 'waiting_offers');
        strict_1.default.ok(notices.every((n) => n.event === 'jobInvitation' && n.actionRoute === '/provider_quotes'));
        await price('usta1', 1200);
        await price('usta2', 1500);
        await price('usta2', 1000, 'Ara beni 0532 111 22 33');
        strict_1.default.equal(quote('usta2').customerTotal, 1180);
        strict_1.default.ok(!quote('usta2').note.includes('0532'));
        strict_1.default.ok(![...store.keys()].some((k) => k.startsWith('offers/')));
        const result = await pick('usta2', 1000);
        strict_1.default.equal(result.customerTotal, 1180);
        const offer = store.get(`offers/${result.offerId}`);
        strict_1.default.equal(offer.status, 'accepted');
        strict_1.default.equal(offer.price, 1000);
        strict_1.default.equal(job().status, 'payment_pending');
        strict_1.default.equal(job().acceptedOfferId, result.offerId);
        strict_1.default.equal(job().fullAddressHidden, true);
        strict_1.default.equal(store.get('users/usta2').activeJobId, 'is1');
        strict_1.default.deepEqual(['usta1', 'usta2', 'usta3'].map((u) => quote(u).status), ['not_selected', 'selected', 'not_selected']);
        strict_1.default.equal(notices[notices.length - 1].event, 'offerAccepted');
        await strict_1.default.rejects(pick('usta1', 1200), /atanmış/);
        await strict_1.default.rejects(price('usta1', 900), /atanmış/);
    });
    (0, node_test_1.it)('keeps five open requests at most and does not ask the same usta twice', async () => {
        await ask('usta1', 'usta2', 'usta3', 'usta4');
        await ask('usta1');
        strict_1.default.equal(quote('usta1').round, 1);
        const more = await ask('usta5', 'usta6');
        strict_1.default.deepEqual(more.results.map((r) => r.ok), [true, false]);
        await strict_1.default.rejects(ask('usta1', 'usta2', 'usta3', 'usta4', 'usta5', 'usta6'), /arasında/);
        await call(quotes.declineCleanzaQuote, 'usta1', {});
        strict_1.default.equal((await ask('usta6')).results[0].ok, true);
        await strict_1.default.rejects(price('usta1', 500), /artık fiyat almıyor/);
    });
    (0, node_test_1.it)('one unsuitable usta does not stop the others, and an owner never prices the own job', async () => {
        store.set('users/usta1', { unsuitable: true });
        store.set('jobs/is1', { ...job(), customerId: 'sb_usta5' });
        const { results } = await ask('usta1', 'usta5', 'usta2');
        strict_1.default.deepEqual(results.map((r) => r.ok), [false, false, true]);
        strict_1.default.equal(quote('usta5'), undefined);
    });
    (0, node_test_1.it)('refuses people who were not asked, bad amounts and staff without the permission', async () => {
        await ask('usta1');
        await strict_1.default.rejects(price('usta2', 1000), /istenmedi/);
        for (const bad of [0, -5, NaN])
            await strict_1.default.rejects(price('usta1', bad), /Geçerli/);
        await strict_1.default.rejects(call(quotes.requestCleanzaQuotes, 'usta1', { providerIds: ['usta1'] }), /permission/);
        await strict_1.default.rejects(call(quotes.selectCleanzaQuote, 'usta1', { providerId: 'usta1', expectedPrice: 1 }), /permission/);
    });
    (0, node_test_1.it)('picks nothing when the price moved, the usta is busy or cannot be paid', async () => {
        await ask('usta1');
        await strict_1.default.rejects(pick('usta1', 1000), /geçerli bir fiyatı yok/);
        await price('usta1', 1000);
        await price('usta1', 1300);
        await strict_1.default.rejects(pick('usta1', 1000), /değiştirdi/);
        store.set('users/usta1', { activeJobId: 'baska' });
        await strict_1.default.rejects(pick('usta1', 1300), /başka bir işi/);
        store.set('users/usta1', {});
        store.set('providerFinancePrivate/usta1', {});
        await strict_1.default.rejects(pick('usta1', 1300), /ödeme hesabı/);
        strict_1.default.equal(job().status, 'waiting_offers');
        strict_1.default.equal(quote('usta1').status, 'quoted');
    });
    (0, node_test_1.it)('a cancelled job takes no price and its open requests are closed', async () => {
        await ask('usta1', 'usta2');
        await price('usta1', 1000);
        store.set('jobs/is1', { ...job(), status: 'cancelled' });
        await strict_1.default.rejects(price('usta2', 900), /artık fiyat almıyor/);
        await strict_1.default.rejects(pick('usta1', 1000), /artık fiyat almıyor/);
        await quotes.closeOpenCleanzaQuotes('is1');
        strict_1.default.deepEqual([quote('usta1').status, quote('usta2').status], ['closed', 'closed']);
    });
    (0, node_test_1.it)('ordinary, corporate, invited and paid jobs are left alone', async () => {
        for (const change of [
            { cleanzaManaged: false }, { organizationId: 'org' }, { invitedProviderId: 'usta9' }, { paymentStatus: 'paid' },
        ]) {
            const before = { ...job() };
            store.set('jobs/is1', { ...before, ...change });
            await strict_1.default.rejects(ask('usta1'));
            store.set('jobs/is1', before);
        }
    });
});
