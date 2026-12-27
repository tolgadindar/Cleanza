"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
let store = new Map();
let accounts = new Map();
function ref(col, id) {
    const path = `${col}/${id}`;
    return {
        id,
        get: async () => ({ id, exists: store.has(path), data: () => store.get(path) }),
        set: async (d, o) => void store.set(path, o?.merge ? { ...(store.get(path) ?? {}), ...d } : d),
    };
}
const empty = { where: () => empty, limit: () => empty, get: async () => ({ empty: true, docs: [] }) };
const db = {
    collection: (col) => ({ ...empty, doc: (id) => ref(col, id) }),
    runTransaction: async (fn) => fn({ get: (r) => r.get(), set: (r, d, o) => r.set(d, o) }),
};
const auth = {
    getUser: async (uid) => {
        if (!accounts.has(uid))
            throw Object.assign(new Error('x'), { code: 'auth/user-not-found' });
        return accounts.get(uid);
    },
    createCustomToken: async (uid) => `token-for-${uid}`,
};
const admin = require('firebase-admin');
Object.defineProperty(admin, 'firestore', { configurable: true, get: () => Object.assign(() => db, {}) });
Object.defineProperty(admin, 'auth', { configurable: true, get: () => () => auth });
require('../test_accounts/admin_sdk').adminFirestore = () => db;
/* eslint-disable @typescript-eslint/no-var-requires */
const { APP_HANDOFF_TTL_MS, createCustomerAppHandoffHandler, redeemCustomerAppHandoffHandler } = require('./customer_app_handoff');
/* eslint-enable @typescript-eslint/no-var-requires */
let ip = 0;
const create = (uid) => createCustomerAppHandoffHandler({ data: {}, auth: uid ? { uid } : undefined });
const redeem = (token, action) => redeemCustomerAppHandoffHandler({ data: { token, action }, rawRequest: { ip: `10.2.${++ip}.1` } });
async function tokenFor(uid) {
    const { playUrl } = await create(uid);
    const referrer = new URL(playUrl).searchParams.get('referrer') ?? '';
    return new URLSearchParams(referrer).get('cz') ?? '';
}
(0, node_test_1.beforeEach)(() => {
    store = new Map([
        ['system_settings/customerRequestLink', { enabled: true }],
        ['users/c1', { userType: 'customer', phoneNumberE164: '+905551110001' }],
        ['users/p1', { userType: 'provider' }],
        ['users/s1', { userType: 'customer' }],
        ['staff/s1', {}],
    ]);
    accounts = new Map(['c1', 'p1', 's1'].map((uid) => [uid, { uid }]));
});
(0, node_test_1.describe)('customer app handoff', () => {
    (0, node_test_1.it)('shows whose account it is, opens it once and stores no usable code', async () => {
        const token = await tokenFor('c1');
        strict_1.default.equal(token.length, 16);
        strict_1.default.equal(JSON.stringify([...store]).includes(token), false);
        strict_1.default.deepEqual(await redeem(token), { ok: true, phoneLast4: '0001' });
        strict_1.default.deepEqual(await redeem(token, 'redeem'), { ok: true, customToken: 'token-for-c1' });
        await strict_1.default.rejects(redeem(token, 'redeem'));
        await strict_1.default.rejects(redeem(token));
    });
    (0, node_test_1.it)('usta, staff, signed-out visitors and a switched-off feature get the plain Play page or nothing', async () => {
        await strict_1.default.rejects(create());
        for (const uid of ['p1', 's1', 'unknown']) {
            const result = await create(uid);
            strict_1.default.equal(result.signedIn, false);
            strict_1.default.doesNotMatch(result.playUrl, /referrer/);
        }
        store.set('system_settings/customerRequestLink', {});
        strict_1.default.equal((await create('c1')).signedIn, false);
    });
    (0, node_test_1.it)('an account that became usta, staff or disabled after the code was made stays closed', async () => {
        const token = await tokenFor('c1');
        store.set('users/c1', { userType: 'provider' });
        await strict_1.default.rejects(redeem(token, 'redeem'));
        store.set('users/c1', { userType: 'customer' });
        store.set('staff/c1', {});
        await strict_1.default.rejects(redeem(token, 'redeem'));
        store.delete('staff/c1');
        accounts.set('c1', { uid: 'c1', disabled: true });
        await strict_1.default.rejects(redeem(token, 'redeem'));
    });
    (0, node_test_1.it)('expires after an hour and refuses made-up codes', async () => {
        const token = await tokenFor('c1');
        const [path, data] = [...store].find(([p]) => p.startsWith('customer_app_handoffs/'));
        strict_1.default.ok(data.expiresAt.getTime() - Date.now() <= APP_HANDOFF_TTL_MS);
        store.set(path, { ...data, expiresAt: new Date(Date.now() - 1) });
        await strict_1.default.rejects(redeem(token, 'redeem'));
        for (const bad of [undefined, 'x', 'AAAAAAAAAAAAAAAA', {}])
            await strict_1.default.rejects(redeem(bad, 'redeem'));
    });
});
