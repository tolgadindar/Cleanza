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
function merge(into, from) {
    const out = { ...into };
    for (const [k, v] of Object.entries(from)) {
        const plain = v && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v);
        out[k] = plain ? merge(out[k] ?? {}, v) : v;
    }
    return out;
}
function ref(col, id) {
    const path = `${col}/${id}`;
    return {
        id,
        get: async () => ({ id, exists: store.has(path), data: () => store.get(path) }),
        set: async (d, o) => {
            store.set(path, o?.merge ? merge(store.get(path) ?? {}, d) : d);
        },
    };
}
function query(col, filters, newestFirst) {
    return {
        where: (f, op, v) => query(col, [...filters, [f, op, v]], newestFirst),
        orderBy: () => query(col, filters, true),
        limit: () => query(col, filters, newestFirst),
        get: async () => {
            let rows = [...store].filter(([p, d]) => p.startsWith(`${col}/`) && filters.every(([f, op, v]) => (op === '>=' ? d[f] >= v : d[f] === v)));
            if (newestFirst)
                rows = rows.sort((a, b) => +b[1].createdAt - +a[1].createdAt);
            const docs = rows.map(([p, d]) => ({ id: p.split('/')[1], data: () => d }));
            return { empty: docs.length === 0, docs, size: docs.length };
        },
    };
}
const db = {
    collection: (col) => ({ ...query(col, [], false), doc: (id) => ref(col, id ?? `auto${store.size}`) }),
    runTransaction: async (fn) => fn({ get: (r) => r.get(), set: (r, d, o) => r.set(d, o) }),
};
const notFound = async () => {
    throw Object.assign(new Error('auth/user-not-found'), { code: 'auth/user-not-found' });
};
let authAccounts = [];
const find = (field, value) => {
    const found = authAccounts.find((a) => a[field] === value);
    return found ? Promise.resolve(found) : notFound();
};
const auth = {
    getUser: (uid) => find('uid', uid),
    getUserByEmail: (email) => find('email', email),
    getUserByPhoneNumber: (phone) => find('phoneNumber', phone),
};
const FieldValue = { serverTimestamp: () => new Date(), delete: () => undefined, increment: (n) => n };
Object.defineProperty(require('firebase-admin'), 'firestore', {
    configurable: true,
    get: () => Object.assign(() => db, { FieldValue }),
});
Object.defineProperty(require('firebase-admin'), 'auth', { configurable: true, get: () => () => auth });
require('../test_accounts/admin_sdk').adminFirestore = () => db;
require('firebase-admin/firestore').FieldValue.serverTimestamp = FieldValue.serverTimestamp;
require('../notifications/sms_provider').sendSmsNotification = async (p) => {
    if (smsStatus === 'sent')
        sent.push(p);
    return { status: smsStatus };
};
/* eslint-disable @typescript-eslint/no-var-requires */
const { planSignupSms, queueSignupSmsForApplication, sendProviderSignupSmsHandler, sendQueuedSignupSms, signupSmsText, } = require('./provider_signup_sms');
const { SMS_MAX_CHARS } = require('../marketplace/provider_document_nudge');
/* eslint-enable @typescript-eslint/no-var-requires */
/** 12:00 in Istanbul; SMS hours are 09:00-21:00. */
const NOON = Date.parse('2026-12-11T09:00:00Z');
const NIGHT = Date.parse('2026-12-11T20:00:00Z');
const URL = 'https://cleanza-app-35ca2.web.app/u#abcdefghijklmnop';
function lead(id, phone, extra = {}) {
    store.set(`provider_quick_leads/${id}`, {
        fullName: 'Ali Usta',
        phone,
        status: 'new',
        createdAt: new Date(NOON - 60000),
        ...extra,
    });
}
const staffCall = (data = {}) => sendProviderSignupSmsHandler({ data, auth: { uid: 'boss', token: {} } });
(0, node_test_1.beforeEach)(() => {
    store = new Map();
    authAccounts = [];
    sent = [];
    smsStatus = 'sent';
    store.set('staff/boss', { employmentStatus: 'active', isProtectedSuperAdmin: true });
});
(0, node_test_1.describe)('SMS text', () => {
    (0, node_test_1.it)('fits in one SMS and carries the link', () => {
        const text = signupSmsText('Abdurrahman', URL);
        strict_1.default.ok(text.length <= SMS_MAX_CHARS, `${text.length}`);
        strict_1.default.equal(text, `Cleanza: Merhaba Abdurrahman, usta başvurunuz alınmıştır. Devam etmek için tıklayın: ${URL}`);
    });
    (0, node_test_1.it)('drops a very long name rather than the link', () => {
        const text = signupSmsText('A'.repeat(40), URL);
        strict_1.default.ok(text.length <= SMS_MAX_CHARS);
        strict_1.default.ok(text.endsWith(URL));
        strict_1.default.ok(!text.includes('AAAA'));
    });
});
(0, node_test_1.describe)('who gets it', () => {
    (0, node_test_1.it)('counts each number once and leaves out accounts, tests and opt-outs', async () => {
        lead('a', '+905551110001');
        lead('a2', '+905551110001');
        lead('b', '+905551110002');
        lead('test', '+905551110003', { isTestData: true });
        lead('stop', '+905551110004', { followUp: { optOut: true } });
        lead('has', '+905551110005');
        authAccounts.push({ uid: 'x', phoneNumber: '+905551110005' });
        lead('bad', '123');
        const plan = await planSignupSms(NOON);
        strict_1.default.equal(plan.applications, 7);
        strict_1.default.equal(plan.targets.length, 2);
        strict_1.default.deepEqual(plan.skipped, { no_phone: 1, test: 1, opt_out: 1, has_account: 1 });
    });
});
(0, node_test_1.describe)('staff send', () => {
    (0, node_test_1.it)('only counts by default and writes nothing', async () => {
        lead('a', '+905551110001');
        const before = JSON.stringify([...store]);
        const res = await staffCall();
        strict_1.default.equal(res.dryRun, true);
        strict_1.default.equal(res.eligible, 1);
        strict_1.default.equal(sent.length, 0);
        strict_1.default.equal(JSON.stringify([...store]), before);
    });
    (0, node_test_1.it)('sends once a day, at most three times', async (t) => {
        t.mock.timers.enable({ apis: ['Date'], now: NOON });
        lead('a', '+905551110001');
        strict_1.default.equal((await staffCall({ dryRun: false })).sent, 1);
        strict_1.default.match(sent[0].message, /\/u#[A-Za-z0-9_-]{16}$/);
        strict_1.default.equal(store.get('provider_quick_leads/a').documentNudge.state, 'done', 'the older SMS stands down');
        strict_1.default.equal((await staffCall({ dryRun: false })).sent, 0);
        for (let day = 1; day <= 4; day += 1) {
            t.mock.timers.setTime(NOON + day * 25 * 60 * 60 * 1000);
            await staffCall({ dryRun: false });
        }
        strict_1.default.equal(sent.length, 3);
        strict_1.default.equal((await staffCall()).skipped.limit_reached, 1);
    });
    (0, node_test_1.it)('does not use up a turn when the SMS never left', async (t) => {
        t.mock.timers.enable({ apis: ['Date'], now: NOON });
        lead('a', '+905551110001');
        smsStatus = 'config_missing';
        strict_1.default.equal((await staffCall({ dryRun: false })).failed, 1);
        const [state] = [...store].filter(([p]) => p.startsWith('provider_signup_sms/'));
        strict_1.default.equal(state[1].count, 0);
    });
    (0, node_test_1.it)('does not send at night', async (t) => {
        t.mock.timers.enable({ apis: ['Date'], now: NIGHT });
        lead('a', '+905551110001');
        await strict_1.default.rejects(staffCall({ dryRun: false }), /09\.00 ile 21\.00/);
        strict_1.default.equal(sent.length, 0);
    });
    (0, node_test_1.it)('is closed to everyone but staff', async () => {
        await strict_1.default.rejects(sendProviderSignupSmsHandler({ data: {} }), /Giriş gerekli/);
        await strict_1.default.rejects(sendProviderSignupSmsHandler({ data: {}, auth: { uid: 'stranger', token: {} } }), /Personel/);
    });
});
(0, node_test_1.describe)('new applications', () => {
    (0, node_test_1.it)('sends nothing until staff switch it on', async () => {
        lead('a', '+905551110001');
        await queueSignupSmsForApplication('a', NOON);
        strict_1.default.equal(sent.length, 0);
        strict_1.default.equal(store.get('provider_quick_leads/a').documentNudge, undefined);
    });
    (0, node_test_1.it)('sends at once in SMS hours', async () => {
        store.set('system_settings/providerSignupSms', { enabled: true });
        lead('a', '+905551110001');
        await queueSignupSmsForApplication('a', NOON);
        strict_1.default.equal(sent.length, 1);
    });
    (0, node_test_1.it)('keeps a night application for the morning', async () => {
        store.set('system_settings/providerSignupSms', { enabled: true });
        lead('a', '+905551110001', { createdAt: new Date(NIGHT) });
        await queueSignupSmsForApplication('a', NIGHT);
        strict_1.default.equal(sent.length, 0);
        strict_1.default.equal(await sendQueuedSignupSms(NIGHT), 0);
        strict_1.default.equal(await sendQueuedSignupSms(NIGHT + 14 * 60 * 60 * 1000), 1);
        strict_1.default.equal(await sendQueuedSignupSms(NIGHT + 15 * 60 * 60 * 1000), 0);
    });
});
