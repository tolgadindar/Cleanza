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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_crypto_1 = require("node:crypto");
const node_test_1 = require("node:test");
const adminSdk = __importStar(require("firebase-admin"));
const DEL = '__delete__';
let store = new Map();
let accounts = new Map();
let autoId = 0;
function write(path, data, merge) {
    const next = merge ? { ...(store.get(path) ?? {}) } : {};
    for (const [k, v] of Object.entries(data)) {
        if (v === DEL)
            delete next[k];
        else
            next[k] = v;
    }
    store.set(path, next);
}
function ref(col, id) {
    const path = `${col}/${id}`;
    return {
        id,
        get: async () => ({ id, exists: store.has(path), data: () => store.get(path), ref: ref(col, id) }),
        set: async (d, o) => write(path, d, o?.merge === true),
        update: async (d) => write(path, d, true),
        delete: async () => void store.delete(path),
    };
}
function query(col, filters, max) {
    return {
        where: (f, _op, v) => query(col, [...filters, [f, v]], max),
        limit: (n) => query(col, filters, n),
        get: async () => {
            const docs = [...store]
                .filter(([p, d]) => p.startsWith(`${col}/`) && filters.every(([f, v]) => d[f] === v))
                .slice(0, max)
                .map(([p, d]) => ({ id: p.split('/')[1], data: () => d, ref: ref(col, p.split('/')[1]) }));
            return { empty: docs.length === 0, docs, size: docs.length };
        },
    };
}
const db = {
    collection: (col) => ({
        ...query(col, [], 1000),
        doc: (id) => ref(col, id ?? `auto${++autoId}`),
        add: async (d) => {
            const r = ref(col, `auto${++autoId}`);
            await r.set(d);
            return r;
        },
    }),
    runTransaction: async (fn) => fn({ get: (r) => r.get(), set: (r, d, o) => r.set(d, o) }),
    batch: () => {
        const ops = [];
        return {
            set: (r, d, o) => ops.push(() => r.set(d, o)),
            delete: (r) => ops.push(() => r.delete()),
            commit: async () => {
                for (const op of ops)
                    await op();
            },
        };
    },
};
function authError(code) {
    return Object.assign(new Error(code), { code });
}
function findBy(field, value) {
    const found = [...accounts.values()].find((a) => a[field] === value);
    if (!found)
        throw authError('auth/user-not-found');
    return found;
}
function assertFree(uid, data) {
    for (const a of accounts.values()) {
        if (a.uid === uid)
            continue;
        if (data.email && a.email === data.email)
            throw authError('auth/email-already-exists');
        if (data.phoneNumber && a.phoneNumber === data.phoneNumber)
            throw authError('auth/phone-number-already-exists');
    }
}
const auth = {
    createUser: async (data) => {
        const uid = data.uid ?? `uid${++autoId}`;
        assertFree(uid, data);
        const record = { ...data, uid };
        accounts.set(uid, record);
        return record;
    },
    updateUser: async (uid, data) => {
        assertFree(uid, data);
        const record = { ...accounts.get(uid), ...data };
        if (data.phoneNumber === null)
            delete record.phoneNumber;
        accounts.set(uid, record);
        return record;
    },
    deleteUser: async (uid) => void accounts.delete(uid),
    getUser: async (uid) => findBy('uid', uid),
    getUserByEmail: async (email) => findBy('email', email),
    getUserByPhoneNumber: async (phone) => findBy('phoneNumber', phone),
    createCustomToken: async (uid) => `token:${uid}`,
};
const FieldValue = { serverTimestamp: () => new Date(), delete: () => DEL, increment: (n) => n };
Object.defineProperty(require('firebase-admin'), 'firestore', {
    configurable: true,
    get: () => Object.assign(() => db, { FieldValue, Timestamp: { fromMillis: (ms) => ms } }),
});
Object.defineProperty(require('firebase-admin'), 'auth', { configurable: true, get: () => () => auth });
// eslint-disable-next-line @typescript-eslint/no-var-requires
require('../test_accounts/admin_sdk').adminFirestore = () => db;
const firestoreFieldValue = require('firebase-admin/firestore').FieldValue;
firestoreFieldValue.serverTimestamp = FieldValue.serverTimestamp;
firestoreFieldValue.delete = FieldValue.delete;
/* eslint-disable @typescript-eslint/no-var-requires */
const { normalizeEmail } = require('./provider_form_account');
const { submitProviderQuickLeadHandler } = require('../marketplace/provider_quick_lead');
const { verifyPhoneOtpHandler } = require('./phone_otp');
/* eslint-enable @typescript-eslint/no-var-requires */
void adminSdk;
let ip = 0;
const submit = (data, from = `10.0.0.${++ip}`) => submitProviderQuickLeadHandler({
    data: { fullName: 'Ali Usta', trades: ['Elektrik'], ...data },
    rawRequest: { ip: from },
});
async function smsSignIn(phone, extra = {}) {
    store.set(`phoneOtpChallenges/${phone}`, {
        codeHash: (0, node_crypto_1.createHash)('sha256').update(`${phone}:123456`).digest('hex'),
        attempts: 0,
        expiresAt: { toMillis: () => Date.now() + 60000 },
    });
    return verifyPhoneOtpHandler({ data: { phone, code: '123456', role: 'provider', ...extra } });
}
const PHONE = '+905551110001';
const users = () => [...store].filter(([p]) => p.startsWith('users/'));
const lead = () => [...store].find(([p]) => p.startsWith('provider_quick_leads/'))[1];
(0, node_test_1.beforeEach)(() => {
    store = new Map();
    accounts = new Map();
});
(0, node_test_1.describe)('usta form = account', () => {
    (0, node_test_1.it)('accepts real addresses only', () => {
        strict_1.default.equal(normalizeEmail('  Ali.Usta@Gmail.com '), 'ali.usta@gmail.com');
        for (const bad of ['', 'ali', 'ali@', 'ali@gmail', 'a li@gmail.com', 7, undefined]) {
            strict_1.default.equal(normalizeEmail(bad), '');
        }
    });
    (0, node_test_1.it)('opens a pending, unverified, passwordless usta account and links the lead', async () => {
        const res = await submit({ phone: PHONE, email: 'ali@gmail.com' });
        strict_1.default.equal(res.accountReady, true);
        strict_1.default.equal(accounts.size, 1);
        const [account] = accounts.values();
        strict_1.default.equal(account.email, 'ali@gmail.com');
        strict_1.default.equal(account.phoneNumber, PHONE);
        strict_1.default.equal(account.emailVerified, false);
        strict_1.default.equal(account.password, undefined);
        const profile = store.get(`users/${account.uid}`);
        strict_1.default.equal(profile.userType, 'provider');
        strict_1.default.equal(profile.providerStatus, 'pending_review');
        strict_1.default.equal(profile.phoneVerified, false);
        strict_1.default.equal(profile.isProviderApproved, undefined);
        strict_1.default.equal(lead().registeredUid, account.uid);
        // The public form never hands out a session.
        strict_1.default.deepEqual(Object.keys(res).sort(), ['accountReady', 'duplicate', 'leadId']);
    });
    (0, node_test_1.it)('never opens a second account for the same phone or e-mail', async () => {
        await submit({ phone: PHONE, email: 'ali@gmail.com' });
        await submit({ phone: PHONE, email: 'ali@gmail.com' });
        await submit({ phone: PHONE, email: 'baska@gmail.com' });
        await submit({ phone: '+905551110099', email: 'ali@gmail.com' });
        strict_1.default.equal(accounts.size, 1);
        strict_1.default.equal(users().length, 1);
    });
    (0, node_test_1.it)('opens the account when an older lead is sent again with an e-mail', async () => {
        await submit({ phone: PHONE });
        strict_1.default.equal(accounts.size, 0, 'no account without an e-mail');
        await submit({ phone: PHONE, email: 'ali@gmail.com' });
        strict_1.default.equal(accounts.size, 1);
    });
    for (const [label, profile, isStaff] of [
        ['customer', { userType: 'customer' }, false],
        ['staff', { userType: 'provider' }, true],
    ]) {
        (0, node_test_1.it)(`gives a ${label} account no usta role and writes nothing on it`, async () => {
            accounts.set('x', { uid: 'x', email: 'ali@gmail.com' });
            store.set('users/x', { ...profile });
            if (isStaff)
                store.set('staff/x', { active: true });
            await submit({ phone: PHONE, email: 'ali@gmail.com' });
            strict_1.default.equal(accounts.size, 1);
            strict_1.default.deepEqual(store.get('users/x'), { ...profile });
            strict_1.default.equal(lead().status, 'new');
            strict_1.default.equal(lead().accountUid, 'x');
        });
    }
    (0, node_test_1.it)('opens no account for internal or test domains', async () => {
        const res = await submit({ phone: PHONE, email: 'biri@cleanza.com.tr' });
        strict_1.default.equal(res.accountReady, false);
        strict_1.default.equal(accounts.size, 0);
    });
    (0, node_test_1.it)('rejects a broken e-mail and limits one caller per hour', async () => {
        await strict_1.default.rejects(submit({ phone: PHONE, email: 'ali@' }), /e-posta/);
        for (let i = 0; i < 10; i++) {
            await submit({ phone: `+9055511100${10 + i}`, email: `u${i}@gmail.com` }, '9.9.9.9');
        }
        await strict_1.default.rejects(submit({ phone: PHONE, email: 'son@gmail.com' }, '9.9.9.9'), /Çok fazla istek/);
    });
});
(0, node_test_1.describe)('SMS sign-in on a form account', () => {
    (0, node_test_1.it)('signs into the same account and keeps the e-mail the person typed again', async () => {
        await submit({ phone: PHONE, email: 'ali@gmail.com' });
        const [uid] = accounts.keys();
        const res = await smsSignIn(PHONE, { email: 'ali@gmail.com' });
        strict_1.default.equal(res.customToken, `token:${uid}`);
        strict_1.default.equal(accounts.get(uid).email, 'ali@gmail.com');
        strict_1.default.equal(store.get(`users/${uid}`).phoneVerified, true);
    });
    (0, node_test_1.it)('replaces an e-mail the number owner did not type', async () => {
        await submit({ phone: PHONE, email: 'yabanci@gmail.com' });
        const [uid] = accounts.keys();
        await smsSignIn(PHONE, { email: 'sahibi@gmail.com' });
        strict_1.default.equal(accounts.get(uid).email, 'sahibi@gmail.com');
        strict_1.default.equal(store.get(`users/${uid}`).email, 'sahibi@gmail.com');
    });
    (0, node_test_1.it)('removes it when an older app sends no e-mail, keeping the uid and phone', async () => {
        await submit({ phone: PHONE, email: 'yabanci@gmail.com' });
        const [uid] = accounts.keys();
        const res = await smsSignIn(PHONE);
        strict_1.default.equal(res.customToken, `token:${uid}`);
        strict_1.default.equal(accounts.get(uid).email, undefined);
        strict_1.default.equal(accounts.get(uid).phoneNumber, PHONE);
        strict_1.default.equal(store.get(`users/${uid}`).email, undefined);
    });
    (0, node_test_1.it)('leaves the e-mail of an already proven account alone', async () => {
        await submit({ phone: PHONE, email: 'ali@gmail.com' });
        const [uid] = accounts.keys();
        await smsSignIn(PHONE, { email: 'ali@gmail.com' });
        await smsSignIn(PHONE, { email: 'baska@gmail.com' });
        strict_1.default.equal(accounts.get(uid).email, 'ali@gmail.com');
    });
    (0, node_test_1.it)('opens nothing when the typed e-mail belongs to another account', async () => {
        accounts.set('g', { uid: 'g', email: 'ali@gmail.com' });
        await strict_1.default.rejects(smsSignIn(PHONE, { email: 'ali@gmail.com' }), /zaten bir hesap var/);
        strict_1.default.equal(accounts.size, 1);
    });
    (0, node_test_1.it)('gives a phone-only sign-up the typed e-mail', async () => {
        await smsSignIn(PHONE, { email: 'yeni@gmail.com' });
        const [account] = accounts.values();
        strict_1.default.equal(account.email, 'yeni@gmail.com');
        strict_1.default.equal(store.get(`users/${account.uid}`).email, 'yeni@gmail.com');
    });
});
(0, node_test_1.describe)('own phone, someone else e-mail', () => {
    /** What Firebase does when the address owner signs in with Google. */
    function emailOwnerSignsInWithGoogle(uid) {
        const record = accounts.get(uid);
        delete record.phoneNumber;
        record.emailVerified = true;
        record.providerData = [{ providerId: 'google.com' }];
    }
    async function verifyInSession(uid, phone, signInProvider) {
        store.set(`phoneOtpChallenges/${phone}`, {
            codeHash: (0, node_crypto_1.createHash)('sha256').update(`${phone}:123456`).digest('hex'),
            attempts: 0,
            expiresAt: { toMillis: () => Date.now() + 60000 },
        });
        return verifyPhoneOtpHandler({
            data: { phone, code: '123456' },
            auth: { uid, token: { firebase: { sign_in_provider: signInProvider } } },
        });
    }
    (0, node_test_1.it)('the earlier number no longer opens the account once Google proved the e-mail', async () => {
        await submit({ phone: PHONE, email: 'kurban@gmail.com' });
        const [uid] = accounts.keys();
        await smsSignIn(PHONE, { email: 'kurban@gmail.com' });
        emailOwnerSignsInWithGoogle(uid);
        await strict_1.default.rejects(smsSignIn(PHONE, { email: 'kurban@gmail.com' }), /telefonunuzu bir kez daha/);
        strict_1.default.equal(store.get(`users/${uid}`).phoneVerified, false);
    });
    (0, node_test_1.it)('verifying from the Google session restores SMS sign-in; an SMS session cannot', async () => {
        await submit({ phone: PHONE, email: 'ali@gmail.com' });
        const [uid] = accounts.keys();
        await smsSignIn(PHONE, { email: 'ali@gmail.com' });
        emailOwnerSignsInWithGoogle(uid);
        await verifyInSession(uid, PHONE, 'custom');
        strict_1.default.equal(store.get(`users/${uid}`).phoneProvenBeforeEmail, true);
        await verifyInSession(uid, PHONE, 'google.com');
        const res = await smsSignIn(PHONE, { email: 'ali@gmail.com' });
        strict_1.default.equal(res.customToken, `token:${uid}`);
    });
    (0, node_test_1.it)('confirming a different number drops the earlier claim', async () => {
        await submit({ phone: PHONE, email: 'kurban@gmail.com' });
        const [uid] = accounts.keys();
        await smsSignIn(PHONE, { email: 'kurban@gmail.com' });
        emailOwnerSignsInWithGoogle(uid);
        await verifyInSession(uid, '+905551110077', 'google.com');
        const claims = [...store]
            .filter(([p, d]) => p.startsWith('phone_identity_claims/') && d.uid === uid)
            .map(([, d]) => d.phoneLast4);
        strict_1.default.deepEqual(claims, ['0077']);
    });
});
(0, node_test_1.describe)('the number is proven elsewhere', () => {
    (0, node_test_1.it)('another usta account verifying it sets the unused form account aside', async () => {
        await submit({ phone: PHONE, email: 'eski@gmail.com' });
        const [formUid] = accounts.keys();
        accounts.set('g', { uid: 'g', email: 'yeni@gmail.com' });
        store.set('users/g', { userType: 'provider' });
        store.set(`phoneOtpChallenges/${PHONE}`, {
            codeHash: (0, node_crypto_1.createHash)('sha256').update(`${PHONE}:123456`).digest('hex'),
            attempts: 0,
            expiresAt: { toMillis: () => Date.now() + 60000 },
        });
        await verifyPhoneOtpHandler({ data: { phone: PHONE, code: '123456' }, auth: { uid: 'g', token: {} } });
        strict_1.default.equal(accounts.get(formUid).phoneNumber, undefined);
        strict_1.default.equal(store.get(`users/${formUid}`).providerStatus, 'duplicate');
        strict_1.default.equal(store.get(`users/${formUid}`).duplicateOfUid, 'g');
    });
    (0, node_test_1.it)('does not shut its owner out of the customer flow', async () => {
        await submit({ phone: PHONE, email: 'yabanci@gmail.com' });
        store.set(`phoneOtpChallenges/${PHONE}`, {
            codeHash: (0, node_crypto_1.createHash)('sha256').update(`${PHONE}:123456`).digest('hex'),
            attempts: 0,
            expiresAt: { toMillis: () => Date.now() + 60000 },
        });
        const res = await verifyPhoneOtpHandler({ data: { phone: PHONE, code: '123456' } });
        strict_1.default.ok(res.customToken);
        strict_1.default.equal(accounts.size, 2);
    });
});
