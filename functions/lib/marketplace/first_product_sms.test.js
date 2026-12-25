"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
let store = new Map();
let sent = [];
let smsStatus = 'sent';
function ref(col, id) {
    const path = `${col}/${id}`;
    return {
        id,
        get: async () => ({ id, exists: store.has(path), data: () => store.get(path) }),
        set: async (d) => {
            const old = store.get(path) ?? {};
            const out = { ...old };
            for (const [k, v] of Object.entries(d)) {
                out[k] = v && typeof v === 'object' && !(v instanceof Date) ? { ...(old[k] ?? {}), ...v } : v;
            }
            store.set(path, out);
        },
        update: async (d) => void store.set(path, { ...(store.get(path) ?? {}), ...d }),
    };
}
function query(col, filters) {
    return {
        where: (f, _op, v) => query(col, [...filters, [f, v]]),
        limit: () => query(col, filters),
        get: async () => {
            const docs = [...store]
                .filter(([p, d]) => p.startsWith(`${col}/`) && filters.every(([f, v]) => d[f] === v))
                .map(([p, d]) => ({ id: p.split('/')[1], data: () => d }));
            return { empty: docs.length === 0, docs };
        },
    };
}
const db = {
    collection: (col) => ({ ...query(col, []), doc: (id) => ref(col, id) }),
    runTransaction: async (fn) => fn({ get: (r) => r.get(), set: (r, d) => r.set(d) }),
};
/* eslint-disable @typescript-eslint/no-var-requires */
require('../test_accounts/admin_sdk').adminFirestore = () => db;
require('../notifications/sms_provider').sendSmsNotification = async (p) => {
    if (smsStatus === 'sent')
        sent.push(p);
    return { status: smsStatus };
};
const sms = require('./first_product_sms');
const { SMS_MAX_CHARS } = require('./provider_document_nudge');
/* eslint-enable @typescript-eslint/no-var-requires */
/** 12:00 and 23:00 in Istanbul; SMS hours are 09:00-21:00. */
const NOON = Date.parse('2026-12-11T09:00:00Z');
const NIGHT = Date.parse('2026-12-11T20:00:00Z');
const FINANCE = {
    legalStatus: 'PRIVATE_COMPANY',
    reviewStatus: 'approved_for_invoice',
    registeredTitle: 'Ali Usta Elektrik',
    taxOffice: 'Bornova',
    taxNumber: '1234567890',
    iban: 'TR000000000000000000000001',
    verifiedAddress: 'Bornova, İzmir',
    email: 'ali@example.org',
    phoneNumber: '+905321112233',
};
const USER = { isProvider: true, providerStatus: 'approved', phoneNumber: '+905321112233', email: 'ali@example.org' };
function usta(uid, user = {}, finance = {}) {
    store.set(`users/${uid}`, { ...USER, ...user });
    store.set(`providerFinancePrivate/${uid}`, { ...FINANCE, ...finance });
}
const settings = (value) => store.set('system_settings/firstProductSms', value);
const lastRun = () => store.get('system_settings/firstProductSms')?.lastRun;
(0, node_test_1.describe)('"add your first product" SMS', () => {
    (0, node_test_1.beforeEach)(() => {
        store = new Map();
        sent = [];
        smsStatus = 'sent';
    });
    (0, node_test_1.it)('is the approved text and fits one SMS', () => {
        strict_1.default.equal(sms.FIRST_PRODUCT_SMS, "Cleanza: Hesabiniz onaylandi. Ilk urununuzu uygulamada Urunlerim'den ekleyin.");
        strict_1.default.ok(sms.FIRST_PRODUCT_SMS.length <= SMS_MAX_CHARS);
    });
    (0, node_test_1.it)('does nothing until it is switched on', async () => {
        usta('u1');
        strict_1.default.equal(await sms.runFirstProductSms(NOON), null);
        settings({ enabled: false, dryRun: false });
        strict_1.default.equal(await sms.runFirstProductSms(NOON), null);
        strict_1.default.equal(sent.length, 0);
    });
    (0, node_test_1.it)('switched on, it only counts until dryRun is turned off', async () => {
        usta('u1');
        settings({ enabled: true });
        const run = await sms.runFirstProductSms(NOON);
        strict_1.default.deepEqual([run?.dryRun, run?.eligible, run?.sent], [true, 1, 0]);
        strict_1.default.equal(sent.length, 0);
        strict_1.default.equal(lastRun().eligible, 1);
        strict_1.default.equal(store.get('providerFinancePrivate/u1')?.firstProductSms, undefined);
    });
    (0, node_test_1.it)('sends once, and never again', async () => {
        usta('u1');
        settings({ enabled: true, dryRun: false });
        strict_1.default.equal((await sms.runFirstProductSms(NOON))?.sent, 1);
        strict_1.default.deepEqual(sent, [{ toPhone: '+905321112233', message: sms.FIRST_PRODUCT_SMS }]);
        const again = await sms.runFirstProductSms(NOON + 3600000);
        strict_1.default.deepEqual([again?.sent, again?.skipped], [0, { already_sent: 1 }]);
        strict_1.default.equal(sent.length, 1);
    });
    (0, node_test_1.it)('a failed send is not repeated either', async () => {
        usta('u1');
        settings({ enabled: true, dryRun: false });
        smsStatus = 'failed';
        strict_1.default.equal((await sms.runFirstProductSms(NOON))?.sent, 0);
        strict_1.default.equal(store.get('providerFinancePrivate/u1')?.firstProductSms.status, 'failed');
        smsStatus = 'sent';
        strict_1.default.equal((await sms.runFirstProductSms(NOON + 3600000))?.sent, 0);
    });
    (0, node_test_1.it)('waits for 09:00-21:00', async () => {
        usta('u1');
        settings({ enabled: true, dryRun: false });
        const night = await sms.runFirstProductSms(NIGHT);
        strict_1.default.deepEqual([night?.eligible, night?.sent], [1, 0]);
        strict_1.default.equal((await sms.runFirstProductSms(NOON))?.sent, 1);
    });
    (0, node_test_1.it)('only an approved usta with an invoice-approved profile and no product', async () => {
        usta('ok');
        usta('pending', { providerStatus: 'pending' });
        usta('suspended', { providerStatus: 'suspended', isProviderApproved: true });
        usta('voucher', {}, { reviewStatus: 'approved_for_expense_voucher' });
        usta('incomplete', {}, { taxNumber: '' });
        usta('seller');
        store.set('productListings/p1', { providerId: 'seller', status: 'rejected' });
        usta('optout', { outreachOptOut: true });
        usta('test', { isTestAccount: true });
        usta('testfinance', {}, { isTestData: true });
        usta('nophone', { phoneNumber: '' });
        settings({ enabled: true, dryRun: false });
        const run = await sms.runFirstProductSms(NOON);
        strict_1.default.equal(run?.sent, 1);
        strict_1.default.deepEqual(sent.map((s) => s.toPhone), ['+905321112233']);
        strict_1.default.equal(store.get('providerFinancePrivate/ok')?.firstProductSms.status, 'sent');
        strict_1.default.deepEqual(run?.skipped, { not_approved: 3, has_listing: 1, opt_out: 1, test: 2, no_phone: 1 });
    });
});
