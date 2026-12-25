"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_crypto_1 = require("node:crypto");
const node_test_1 = require("node:test");
const DEL = '__delete__';
let store = new Map();
let accounts = new Map();
let autoId = 0;
let failProfileWrite = false;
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
        set: async (d, o) => {
            if (col === 'users' && failProfileWrite)
                throw new Error('write failed');
            write(path, d, o?.merge === true);
        },
    };
}
function query(col, filters, max) {
    return {
        where: (f, _op, v) => query(col, [...filters, [f, v]], max),
        limit: (n) => query(col, filters, n),
        orderBy: () => query(col, filters, max),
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
    collection: (col) => ({ ...query(col, [], 1000), doc: (id) => ref(col, id ?? `auto${++autoId}`) }),
    runTransaction: async (fn) => fn({ get: (r) => r.get(), set: (r, d, o) => r.set(d, o) }),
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
function assertFree(data, ownUid = '') {
    for (const a of accounts.values()) {
        if (a.uid === ownUid)
            continue;
        if (data.email && a.email === data.email)
            throw authError('auth/email-already-exists');
        if (data.phoneNumber && a.phoneNumber === data.phoneNumber)
            throw authError('auth/phone-number-already-exists');
    }
}
const auth = {
    createUser: async (data) => {
        assertFree(data);
        const uid = `uid${++autoId}`;
        accounts.set(uid, { ...data, uid });
        return accounts.get(uid);
    },
    updateUser: async (uid, data) => {
        assertFree(data, uid);
        const account = findBy('uid', uid);
        Object.assign(account, data);
        if (data.phoneNumber === null)
            delete account.phoneNumber;
        return account;
    },
    deleteUser: async (uid) => void accounts.delete(uid),
    getUser: async (uid) => findBy('uid', uid),
    getUserByEmail: async (email) => findBy('email', email),
    getUserByPhoneNumber: async (phone) => findBy('phoneNumber', phone),
};
const FieldValue = { serverTimestamp: () => new Date(), delete: () => DEL, increment: (n) => n };
Object.defineProperty(require('firebase-admin'), 'firestore', {
    configurable: true,
    get: () => Object.assign(() => db, { FieldValue }),
});
Object.defineProperty(require('firebase-admin'), 'auth', { configurable: true, get: () => () => auth });
require('../test_accounts/admin_sdk').adminFirestore = () => db;
const firestoreFieldValue = require('firebase-admin/firestore').FieldValue;
firestoreFieldValue.serverTimestamp = FieldValue.serverTimestamp;
firestoreFieldValue.delete = FieldValue.delete;
/* eslint-disable @typescript-eslint/no-var-requires */
const { createSignupLinkForLead, createProviderSignupLinkHandler, providerSignupLinkHandler, SIGNUP_LINK_TTL_MS, } = require('./provider_signup_link');
/* eslint-enable @typescript-eslint/no-var-requires */
const PHONE = '+905551110001';
let ip = 0;
const call = (data, authContext) => providerSignupLinkHandler({ data, auth: authContext, rawRequest: { ip: `10.1.0.${++ip}` } });
const register = (token, extra = {}) => call({ token, action: 'register', email: 'ali@gmail.com', password: 'uzun-sifre-1', ...extra });
const profiles = () => [...store].filter(([p]) => p.startsWith('users/'));
const open = (token) => call({ token, action: 'open' });
/** What the callable sees after the page signs in with Google. */
function googleSession(uid, email) {
    return { uid, token: { email, email_verified: true, firebase: { sign_in_provider: 'google.com' } } };
}
function addGoogleUser(uid = 'g1', email = 'ali@gmail.com') {
    accounts.set(uid, {
        uid,
        email,
        emailVerified: true,
        providerData: [{ providerId: 'google.com' }],
        metadata: { lastSignInTime: 'now' },
    });
    return googleSession(uid, email);
}
const googleRegister = (token, session) => call({ token, action: 'register', method: 'google', password: 'uzun-sifre-1' }, session);
/** The pending, passwordless account the application form opens. */
function addFormAccount(extra = {}, record = {}) {
    accounts.set('form1', { uid: 'form1', email: 'formdaki@gmail.com', phoneNumber: PHONE, providerData: [], ...record });
    store.set('users/form1', {
        uid: 'form1',
        email: 'formdaki@gmail.com',
        fullName: 'Ali Usta',
        phoneNumber: PHONE,
        phoneVerified: false,
        userType: 'provider',
        providerStatus: 'pending_review',
        signupSource: 'provider_lead_form',
        ...extra,
    });
    Object.assign(store.get('provider_quick_leads/lead1'), { status: 'registered', registeredUid: 'form1' });
}
async function newLink(nowMs = Date.now()) {
    const res = await createSignupLinkForLead('lead1', 'staff1', nowMs);
    strict_1.default.equal(res.created, true);
    return res.url.split('#')[1];
}
(0, node_test_1.beforeEach)(() => {
    store = new Map();
    accounts = new Map();
    failProfileWrite = false;
    store.set('provider_quick_leads/lead1', {
        fullName: 'Ali Usta',
        phone: PHONE,
        trades: ['Ürün satışı ve montajı', 'Elektrik'],
        status: 'new',
    });
});
(0, node_test_1.describe)('creating a sign-up link', () => {
    (0, node_test_1.it)('is short enough for one SMS and stores only the hash of the token', async () => {
        const res = await createSignupLinkForLead('lead1', 'staff1', 1000);
        strict_1.default.match(res.url, /^https:\/\/cleanza-app-35ca2\.web\.app\/u#[A-Za-z0-9_-]{16}$/);
        strict_1.default.equal(res.expiresAtMs, 1000 + SIGNUP_LINK_TTL_MS);
        const token = res.url.split('#')[1];
        strict_1.default.ok(store.has(`provider_signup_links/${(0, node_crypto_1.createHash)('sha256').update(token).digest('hex')}`));
        strict_1.default.ok(!JSON.stringify([...store]).includes(token));
    });
    (0, node_test_1.it)('refuses a lead that is missing or whose number has a real account', async () => {
        strict_1.default.equal((await createSignupLinkForLead('yok', 's')).reason, 'no_lead');
        accounts.set('x', { uid: 'x', phoneNumber: PHONE });
        strict_1.default.equal((await createSignupLinkForLead('lead1', 's')).reason, 'has_account');
    });
    (0, node_test_1.it)('is not open to the public', async () => {
        await strict_1.default.rejects(createProviderSignupLinkHandler({ data: { leadId: 'lead1' } }), /Giriş gerekli/);
    });
});
(0, node_test_1.describe)('e-mail path', () => {
    (0, node_test_1.it)('greets by first name and shows only the last digits', async () => {
        strict_1.default.deepEqual(await open(await newLink()), {
            ok: true,
            status: 'ready',
            firstName: 'Ali',
            phoneLast4: '0001',
        });
    });
    (0, node_test_1.it)('opens a pending usta account with the password and the phone of the link', async () => {
        const res = await register(await newLink(), { phone: '+905559999999' });
        strict_1.default.deepEqual(res, { ok: true, status: 'created', email: 'ali@gmail.com' });
        const [account] = accounts.values();
        strict_1.default.equal(account.phoneNumber, PHONE, 'a phone sent by the caller is ignored');
        strict_1.default.equal(account.password, 'uzun-sifre-1');
        strict_1.default.equal(account.emailVerified, false);
        const profile = store.get(`users/${account.uid}`);
        strict_1.default.equal(profile.userType, 'provider');
        strict_1.default.equal(profile.providerStatus, 'pending_review');
        strict_1.default.equal(profile.isProviderApproved, false);
        strict_1.default.equal(profile.canBid, false);
        // Needed by the app: e-mail sign-in is refused without a verified phone.
        strict_1.default.equal(profile.phoneVerified, true);
        strict_1.default.equal(profile.phoneProvenBeforeEmail, true);
        strict_1.default.equal(profile.signupSource, 'provider_signup_link');
        // A category sends the app to the usta home instead of the interview.
        strict_1.default.deepEqual(profile.serviceCategories, ['Elektrik']);
        strict_1.default.equal(profile.password, undefined);
        const lead = store.get('provider_quick_leads/lead1');
        strict_1.default.equal(lead.status, 'registered');
        strict_1.default.equal(lead.registeredUid, account.uid);
    });
    (0, node_test_1.it)('is used up only when the password is saved', async () => {
        const token = await newLink();
        await open(token);
        await open(token);
        await strict_1.default.rejects(register(token, { password: 'kisa' }), /en az 8 karakter/);
        strict_1.default.equal((await open(token)).status, 'ready');
        strict_1.default.equal((await register(token)).status, 'created');
        strict_1.default.equal((await open(token)).status, 'used');
        strict_1.default.equal((await register(token, { email: 'baska@gmail.com' })).status, 'used');
        strict_1.default.equal(accounts.size, 1);
        strict_1.default.equal(profiles().length, 1);
    });
    (0, node_test_1.it)('stops working after seven days', async () => {
        const token = await newLink(Date.now() - SIGNUP_LINK_TTL_MS - 1);
        await strict_1.default.rejects(register(token), /Bu link çalışmıyor/);
        strict_1.default.equal(accounts.size, 0);
    });
    (0, node_test_1.it)('rejects a made-up or cut-off token', async () => {
        await strict_1.default.rejects(open('a'.repeat(16)), /Bu link çalışmıyor/);
        await strict_1.default.rejects(open('kisa'), /Bu link çalışmıyor/);
        await strict_1.default.rejects(call({}), /Bu link çalışmıyor/);
    });
    (0, node_test_1.it)('does not touch an account that owns the e-mail, and the link stays usable', async () => {
        accounts.set('x', { uid: 'x', email: 'ali@gmail.com' });
        store.set('users/x', { userType: 'customer' });
        const token = await newLink();
        strict_1.default.equal((await register(token)).status, 'email_has_account');
        strict_1.default.deepEqual(store.get('users/x'), { userType: 'customer' });
        strict_1.default.equal(accounts.size, 1);
        strict_1.default.equal((await register(token, { email: 'yeni@gmail.com' })).status, 'created');
    });
    (0, node_test_1.it)('checks the e-mail and the password length', async () => {
        const token = await newLink();
        await strict_1.default.rejects(register(token, { email: 'ali' }), /Geçerli bir e-posta/);
        await strict_1.default.rejects(register(token, { email: 'a@cleanza.test' }), /Geçerli bir e-posta/);
        await strict_1.default.rejects(register(token, { password: '1234567' }), /en az 8 karakter/);
        strict_1.default.equal(accounts.size, 0);
    });
    (0, node_test_1.it)('leaves no half account when the profile cannot be written', async () => {
        const token = await newLink();
        failProfileWrite = true;
        await strict_1.default.rejects(register(token), /Hesap açılamadı/);
        strict_1.default.equal(accounts.size, 0);
        failProfileWrite = false;
        strict_1.default.equal((await register(token)).status, 'created');
    });
});
(0, node_test_1.describe)('a number that already has an account', () => {
    const cases = [
        ['an usta who already signs in', { userType: 'provider', providerStatus: 'pending_review' }, false],
        ['an approved usta', { userType: 'provider', providerStatus: 'approved', signupSource: 'provider_lead_form' }, false],
        ['a suspended usta', { userType: 'provider', providerStatus: 'suspended', signupSource: 'provider_lead_form' }, false],
        ['a customer', { userType: 'customer' }, false],
        ['a staff member', { userType: 'provider', providerStatus: 'pending_review', signupSource: 'provider_lead_form' }, true],
    ];
    for (const [name, user, staff] of cases) {
        (0, node_test_1.it)(`is told to sign in and is not changed: ${name}`, async () => {
            const token = await newLink();
            accounts.set('x', { uid: 'x', phoneNumber: PHONE, providerData: [] });
            store.set('users/x', { phoneNumber: PHONE, ...user });
            if (staff)
                store.set('staff/x', {});
            const before = JSON.stringify(store.get('users/x'));
            strict_1.default.equal((await open(token)).status, 'phone_has_account');
            strict_1.default.equal((await register(token)).status, 'phone_has_account');
            strict_1.default.equal(JSON.stringify(store.get('users/x')), before);
            strict_1.default.equal(accounts.get('x').password, undefined);
            strict_1.default.equal(accounts.size, 1);
        });
    }
});
(0, node_test_1.describe)('the account the application form opened', () => {
    (0, node_test_1.it)('gets the password and the typed e-mail, on the same uid', async () => {
        addFormAccount();
        const token = await newLink();
        strict_1.default.equal((await open(token)).status, 'ready');
        strict_1.default.equal((await register(token)).status, 'created');
        strict_1.default.equal(accounts.size, 1);
        strict_1.default.equal(accounts.get('form1').password, 'uzun-sifre-1');
        strict_1.default.equal(accounts.get('form1').email, 'ali@gmail.com');
        const profile = store.get('users/form1');
        strict_1.default.equal(profile.phoneVerified, true);
        strict_1.default.equal(profile.signupSource, 'provider_lead_form');
        strict_1.default.equal(profile.fullName, 'Ali Usta');
    });
    (0, node_test_1.it)('is left alone once somebody has signed in to it', async () => {
        addFormAccount({}, { metadata: { lastSignInTime: 'yesterday' } });
        strict_1.default.equal((await createSignupLinkForLead('lead1', 's')).reason, 'has_account');
    });
    (0, node_test_1.it)('can be saved again after a write that failed half way', async () => {
        addFormAccount();
        const token = await newLink();
        failProfileWrite = true;
        await strict_1.default.rejects(register(token), /Hesap açılamadı/);
        failProfileWrite = false;
        strict_1.default.equal((await register(token)).status, 'created');
        strict_1.default.equal(accounts.size, 1);
    });
});
(0, node_test_1.describe)('Google path', () => {
    (0, node_test_1.it)('adds the password to the same Google user and opens the usta profile', async () => {
        const token = await newLink();
        const session = addGoogleUser();
        strict_1.default.deepEqual(await call({ token, action: 'google' }, session), {
            ok: true,
            status: 'ready',
            email: 'ali@gmail.com',
        });
        strict_1.default.equal(profiles().length, 0, 'nothing is written before the password');
        strict_1.default.deepEqual(await googleRegister(token, session), { ok: true, status: 'created', email: 'ali@gmail.com' });
        strict_1.default.equal(accounts.size, 1);
        strict_1.default.equal(accounts.get('g1').password, 'uzun-sifre-1');
        strict_1.default.equal(accounts.get('g1').phoneNumber, PHONE);
        const profile = store.get('users/g1');
        strict_1.default.equal(profile.userType, 'provider');
        strict_1.default.equal(profile.providerStatus, 'pending_review');
        strict_1.default.equal(profile.phoneProvenBeforeEmail, false);
        strict_1.default.equal(store.get('provider_quick_leads/lead1').registeredUid, 'g1');
    });
    (0, node_test_1.it)('refuses a Google account that already has a profile or is staff', async () => {
        const token = await newLink();
        const session = addGoogleUser();
        store.set('users/g1', { userType: 'customer' });
        strict_1.default.equal((await call({ token, action: 'google' }, session)).status, 'email_has_account');
        strict_1.default.equal((await googleRegister(token, session)).status, 'email_has_account');
        strict_1.default.deepEqual(store.get('users/g1'), { userType: 'customer' });
        strict_1.default.equal(accounts.get('g1').password, undefined);
        store.delete('users/g1');
        store.set('staff/g1', {});
        strict_1.default.equal((await googleRegister(token, session)).status, 'email_has_account');
    });
    (0, node_test_1.it)('needs a real, verified Google session', async () => {
        const token = await newLink();
        await strict_1.default.rejects(call({ token, action: 'google' }), /Google girişi doğrulanamadı/);
        const password = { uid: 'p1', token: { email: 'a@gmail.com', email_verified: true, firebase: { sign_in_provider: 'password' } } };
        await strict_1.default.rejects(googleRegister(token, password), /Google girişi doğrulanamadı/);
    });
    (0, node_test_1.it)('takes over the form account when Google returns that same uid', async () => {
        addFormAccount({}, { providerData: [{ providerId: 'google.com' }], metadata: { lastSignInTime: 'now' }, emailVerified: true });
        // Firebase drops the phone from an unverified account on Google sign-in.
        delete accounts.get('form1').phoneNumber;
        // The link was sent before the Google sign-in happened.
        const session = googleSession('form1', 'formdaki@gmail.com');
        const token = 'abcdefghijklmnop';
        store.set(`provider_signup_links/${(0, node_crypto_1.createHash)('sha256').update(token).digest('hex')}`, {
            leadId: 'lead1',
            phone: PHONE,
            expiresAt: new Date(Date.now() + 60000),
        });
        strict_1.default.equal((await call({ token, action: 'google' }, session)).status, 'ready');
        strict_1.default.equal((await googleRegister(token, session)).status, 'created');
        strict_1.default.equal(accounts.size, 1);
        strict_1.default.equal(accounts.get('form1').password, 'uzun-sifre-1');
    });
    (0, node_test_1.it)('moves the number when the person picks another Google account than the form e-mail', async () => {
        addFormAccount();
        const token = await newLink();
        const session = addGoogleUser('g1', 'gercek@gmail.com');
        strict_1.default.equal((await googleRegister(token, session)).status, 'created');
        strict_1.default.equal(accounts.get('g1').phoneNumber, PHONE);
        strict_1.default.equal(accounts.get('form1').phoneNumber, undefined);
        strict_1.default.equal(store.get('users/form1').providerStatus, 'duplicate');
        strict_1.default.equal(store.get('users/g1').providerStatus, 'pending_review');
    });
});
