"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_crypto_1 = require("node:crypto");
const node_test_1 = require("node:test");
const PHONE = '+905551112233';
const CODE = '123456';
const claimId = (0, node_crypto_1.createHash)('sha256').update(PHONE).digest('hex');
let store;
let authUsers;
function docRef(path) {
    return {
        get: async () => ({
            exists: store.has(path),
            data: () => store.get(path),
            ref: docRef(path),
        }),
        set: async (value) => {
            store.set(path, { ...(store.get(path) ?? {}), ...value });
        },
        delete: async () => {
            store.delete(path);
        },
        update: async () => { },
    };
}
const noRows = { limit: () => noRows, get: async () => ({ empty: true, docs: [] }) };
const fakeFirestore = Object.assign(() => ({
    collection: (name) => ({ doc: (id) => docRef(`${name}/${id}`), where: () => noRows }),
    runTransaction: async (run) => run({
        get: (ref) => ref.get(),
        set: (ref, value) => void ref.set(value),
        update: (ref, value) => void ref.update(value),
    }),
}), {
    FieldValue: { serverTimestamp: () => 'now', increment: (n) => n },
    Timestamp: { fromMillis: (ms) => ms },
});
const fakeAuth = () => ({
    getUser: async (uid) => {
        const user = authUsers.get(uid);
        if (!user)
            throw Object.assign(new Error('auth/user-not-found'), { code: 'auth/user-not-found' });
        return user;
    },
    createCustomToken: async (uid) => `token-for-${uid}`,
});
const adminModule = require('firebase-admin');
Object.defineProperty(adminModule, 'firestore', { get: () => fakeFirestore, configurable: true });
Object.defineProperty(adminModule, 'auth', { get: () => fakeAuth, configurable: true });
const { evaluatePhoneAccountSwitch, verifyPhoneOtpHandler } = require('./phone_otp');
const NOW = Date.parse('2026-12-10T12:00:00Z');
const base = {
    phone: PHONE,
    nowMs: NOW,
    callerSignInProvider: 'google.com',
    callerCreatedAtMs: NOW - 60000,
    callerData: { userType: 'provider' },
    ownerAuthPhone: PHONE,
    ownerAuthDisabled: false,
    ownerData: { userType: 'provider', providerStatus: 'pending_review' },
    ownerIsStaff: false,
};
(0, node_test_1.describe)('second account from Google sign-in: when the session may move to the phone owner', () => {
    (0, node_test_1.it)('moves a brand-new Google usta to the usta account that signed up by phone', () => {
        strict_1.default.equal(evaluatePhoneAccountSwitch(base), true);
    });
    (0, node_test_1.it)('moves a brand-new Google customer to the customer account that signed up by phone', () => {
        strict_1.default.equal(evaluatePhoneAccountSwitch({
            ...base,
            callerData: { userType: 'customer' },
            ownerData: { userType: 'customer' },
        }), true);
    });
    const refusals = [
        ['a caller who did not sign in with Google', { callerSignInProvider: 'password' }],
        ['an account older than a day', { callerCreatedAtMs: NOW - 25 * 3600000 }],
        ['a caller that already has its own verified phone', { callerData: { userType: 'provider', phoneVerified: true } }],
        ['an owner whose Auth record does not hold the phone (claim only)', { ownerAuthPhone: '' }],
        ['a disabled owner', { ownerAuthDisabled: true }],
        ['an owner without a profile', { ownerData: undefined }],
        ['a staff owner', { ownerIsStaff: true }],
        ['an approved usta', { ownerData: { userType: 'provider', providerStatus: 'approved' } }],
        ['a suspended usta', { ownerData: { userType: 'provider', providerStatus: 'suspended' } }],
        ['a customer caller aiming at an usta account', { callerData: { userType: 'customer' } }],
        ['an usta caller aiming at a customer account', { ownerData: { userType: 'customer' } }],
    ];
    for (const [name, change] of refusals) {
        (0, node_test_1.it)(`refuses ${name}`, () => {
            strict_1.default.equal(evaluatePhoneAccountSwitch({ ...base, ...change }), false);
        });
    }
});
(0, node_test_1.describe)('verifyPhoneOtp with a Google session whose phone already has an account', () => {
    (0, node_test_1.beforeEach)(() => {
        store = new Map([
            [
                `phoneOtpChallenges/${PHONE}`,
                {
                    codeHash: (0, node_crypto_1.createHash)('sha256').update(`${PHONE}:${CODE}`).digest('hex'),
                    attempts: 0,
                    expiresAt: { toMillis: () => Date.now() + 60000 },
                },
            ],
            [`phone_identity_claims/${claimId}`, { uid: 'phoneUid' }],
            ['users/phoneUid', { userType: 'provider', providerStatus: 'pending_review' }],
            ['users/googleUid', { userType: 'provider' }],
        ]);
        authUsers = new Map([
            ['phoneUid', { phoneNumber: PHONE, metadata: { creationTime: '2026-10-12T00:00:00Z' } }],
            ['googleUid', { metadata: { creationTime: new Date().toUTCString() } }],
        ]);
    });
    const request = (data) => ({
        data: { phone: PHONE, code: CODE, ...data },
        auth: { uid: 'googleUid', token: { firebase: { sign_in_provider: 'google.com' } } },
    });
    (0, node_test_1.it)('returns the existing account session and only marks the new profile', async () => {
        const result = await verifyPhoneOtpHandler(request({ allowAccountSwitch: true }));
        strict_1.default.equal(result.switchedToExistingAccount, true);
        strict_1.default.equal(result.customToken, 'token-for-phoneUid');
        strict_1.default.equal(store.get('users/googleUid')?.duplicateOfUid, 'phoneUid');
        strict_1.default.equal(store.get('users/googleUid')?.phoneNumber, undefined);
        strict_1.default.equal(store.has(`phoneOtpChallenges/${PHONE}`), false);
    });
    (0, node_test_1.it)('never switches on a wrong code', async () => {
        await strict_1.default.rejects(verifyPhoneOtpHandler(request({ allowAccountSwitch: true, code: '000000' })), { code: 'invalid-argument' });
        strict_1.default.equal(store.get('users/googleUid')?.duplicateOfUid, undefined);
    });
});
