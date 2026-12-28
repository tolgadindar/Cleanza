"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_crypto_1 = require("node:crypto");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const PHONE = '+905551112233';
const CODE = '123456';
const claimPath = `phone_identity_claims/${(0, node_crypto_1.createHash)('sha256').update(PHONE).digest('hex')}`;
let store;
let authUsers;
let createdAuthUsers;
let authChanges;
function docRef(path) {
    return {
        path,
        get: async () => ({ exists: store.has(path), data: () => store.get(path), ref: docRef(path) }),
        set: async (value) => {
            const next = { ...(store.get(path) ?? {}), ...value };
            // FieldValue.delete() from the real SDK (phone_identity_registry releases a claim with it).
            for (const key of Object.keys(next)) {
                if (next[key]?.constructor?.name === 'DeleteTransform')
                    delete next[key];
            }
            store.set(path, next);
        },
        delete: async () => {
            store.delete(path);
        },
        // FieldValue.increment(n) is n here, so a number is added to the number already there.
        update: async (value) => {
            const next = { ...(store.get(path) ?? {}) };
            for (const [key, v] of Object.entries(value)) {
                next[key] = typeof v === 'number' && typeof next[key] === 'number' ? next[key] + v : v;
            }
            store.set(path, next);
        },
    };
}
function rows(name, field, value) {
    return {
        limit: () => rows(name, field, value),
        get: async () => {
            const docs = [...store.entries()]
                .filter(([path, doc]) => path.startsWith(`${name}/`) && doc[field] === value)
                .map(([path, doc]) => ({ id: path.slice(name.length + 1), data: () => doc }));
            return { empty: docs.length === 0, docs };
        },
    };
}
// One transaction at a time, as Firestore does for transactions on the same document.
let transactions = Promise.resolve();
const fakeDb = {
    collection: (name) => ({
        doc: (id) => docRef(`${name}/${id}`),
        where: (field, _op, value) => rows(name, field, value),
    }),
    batch: () => {
        const writes = [];
        return {
            set: (ref, value) => void writes.push(() => ref.set(value)),
            delete: (ref) => void writes.push(() => ref.delete()),
            commit: async () => {
                for (const write of writes)
                    await write();
            },
        };
    },
    runTransaction: (run) => {
        const result = transactions.then(() => run({
            get: (ref) => ref.get(),
            set: (ref, value) => void ref.set(value),
            update: (ref, value) => void ref.update(value),
        }));
        transactions = result.catch(() => undefined);
        return result;
    },
};
const fakeFirestore = Object.assign(() => fakeDb, {
    FieldValue: { serverTimestamp: () => 'now', increment: (n) => n },
    Timestamp: { fromMillis: (ms) => ms },
});
const fakeAuth = () => ({
    getUser: async (uid) => {
        const user = authUsers.get(uid);
        if (!user)
            throw Object.assign(new Error('no user'), { code: 'auth/user-not-found' });
        return user;
    },
    getUserByPhoneNumber: async (phone) => {
        const user = [...authUsers.values()].find((u) => u.phoneNumber === phone);
        if (!user)
            throw Object.assign(new Error('no user'), { code: 'auth/user-not-found' });
        return user;
    },
    createUser: async (props = {}) => {
        const uid = String(props.uid ?? 'yeni_misafir');
        if (authUsers.has(uid))
            throw Object.assign(new Error('exists'), { code: 'auth/uid-already-exists' });
        if (props.phoneNumber && [...authUsers.values()].some((u) => u.phoneNumber === props.phoneNumber)) {
            throw Object.assign(new Error('phone taken'), { code: 'auth/phone-number-already-exists' });
        }
        createdAuthUsers.push(props);
        authUsers.set(uid, { uid, ...props });
        return { uid };
    },
    setCustomUserClaims: async () => void (authChanges += 1),
    updateUser: async () => void (authChanges += 1),
    deleteUser: async () => void (authChanges += 1),
    createCustomToken: async (uid) => `token-for-${uid}`,
});
/* eslint-disable @typescript-eslint/no-var-requires */
const adminModule = require('firebase-admin');
Object.defineProperty(adminModule, 'firestore', { get: () => fakeFirestore, configurable: true });
Object.defineProperty(adminModule, 'auth', { get: () => fakeAuth, configurable: true });
require('../test_accounts/admin_sdk').adminFirestore = () => fakeDb;
require('../security/abuse_rate_limit').assertUserRateLimit = async () => undefined;
const { evaluateProductOrderPhoneAccount, evaluateProviderPhoneAccount, isPrivilegedAccount, verifyPhoneOtpHandler } = require('./phone_otp');
const { claimVerifiedPhoneHandler, isPhoneClaimProven, isSeparateBuyerUid, separateBuyerOwnerUid, separateBuyerUid } = require('./phone_identity_registry');
const { PROTECTED_SUPER_ADMIN_UID } = require('../admin/staff_permissions');
/* eslint-enable @typescript-eslint/no-var-requires */
/** The code was just sent to PHONE. */
function challenge() {
    store.set(`phoneOtpChallenges/${PHONE}`, {
        codeHash: (0, node_crypto_1.createHash)('sha256').update(`${PHONE}:${CODE}`).digest('hex'),
        attempts: 0,
        expiresAt: { toMillis: () => Date.now() + 60000 },
    });
}
/** The code was just sent to PHONE; nobody is signed in (the product page). */
function verify(extra = {}) {
    challenge();
    return verifyPhoneOtpHandler({ data: { phone: PHONE, code: CODE, ...extra } });
}
/** The account that proved PHONE with an SMS code. */
function owner(uid, profile) {
    store.set(claimPath, { uid, roles: ['provider'], status: 'active', proven: true });
    store.set(`users/${uid}`, { uid, ...profile });
}
const ONBOARDING_USTA = { userType: 'provider', roles: ['provider'], isProvider: true, isCustomer: false, providerStatus: 'pending_review' };
const APPROVED_USTA = { ...ONBOARDING_USTA, providerStatus: 'approved', isProviderApproved: true };
const PRODUCT = { purpose: 'product_order' };
async function refused(run) {
    try {
        await run;
    }
    catch (error) {
        const e = error;
        return { message: e.message, details: e.details ?? {} };
    }
    throw new Error('expected a refusal, got a session');
}
(0, node_test_1.describe)('the product page: which account one SMS code opens', () => {
    const quiet = console.error;
    (0, node_test_1.beforeEach)(() => {
        store = new Map();
        authUsers = new Map();
        createdAuthUsers = [];
        authChanges = 0;
        // The CRM lead link after an usta sign-in is best effort and has no data here.
        console.error = () => undefined;
    });
    node_test_1.it.after?.(() => { console.error = quiet; });
    (0, node_test_1.it)('an usta still onboarding, or one whose account was closed, buys from a separate customer account too', async () => {
        for (const profile of [ONBOARDING_USTA, { ...APPROVED_USTA, providerStatus: 'closed', isProviderApproved: false }]) {
            store = new Map();
            authUsers = new Map();
            owner('usta1', profile);
            const result = await verify(PRODUCT);
            strict_1.default.equal(result.customToken, `token-for-${separateBuyerUid(PHONE, 'usta1')}`);
            strict_1.default.deepEqual(store.get('users/usta1'), { uid: 'usta1', ...profile }, 'the usta profile is not written');
            strict_1.default.deepEqual(store.get(claimPath), { uid: 'usta1', roles: ['provider'], status: 'active', proven: true });
        }
    });
    (0, node_test_1.describe)('a number an account only typed in, never proved (the old claimVerifiedPhone)', () => {
        const typedOnly = (profile) => {
            store.set(claimPath, { uid: 'saldirgan', roles: ['customer'], status: 'active' });
            store.set('users/saldirgan', { uid: 'saldirgan', phoneNumber: PHONE, ...profile });
            authUsers.set('saldirgan', { uid: 'saldirgan', email: 'saldirgan@ornek.test' });
        };
        (0, node_test_1.it)('never lets the number\'s real holder into that account: they get their own, and the claim', async () => {
            for (const profile of [{ userType: 'customer' }, ONBOARDING_USTA]) {
                for (const extra of [{}, PRODUCT, { role: 'provider' }]) {
                    store = new Map();
                    authUsers = new Map();
                    typedOnly(profile);
                    const before = JSON.stringify(store.get('users/saldirgan'));
                    const result = await verify(extra);
                    strict_1.default.equal(result.customToken, 'token-for-yeni_misafir');
                    strict_1.default.equal(JSON.stringify(store.get('users/saldirgan')), before, 'nothing of the holder is written onto it');
                    strict_1.default.equal(store.get(claimPath)?.uid, 'yeni_misafir');
                    strict_1.default.equal(store.get(claimPath)?.proven, true);
                }
            }
        });
        (0, node_test_1.it)('does not keep the number from the signed-in account that proves it', async () => {
            typedOnly({ userType: 'customer' });
            store.set('users/gercek', { uid: 'gercek', userType: 'customer' });
            authUsers.set('gercek', { uid: 'gercek', email: 'gercek@ornek.test' });
            challenge();
            await verifyPhoneOtpHandler({ auth: { uid: 'gercek', token: {} }, data: { phone: PHONE, code: CODE } });
            strict_1.default.equal(store.get(claimPath)?.uid, 'gercek');
            strict_1.default.equal(store.get(claimPath)?.proven, true);
            strict_1.default.equal(store.get('users/gercek')?.phoneVerified, true);
        });
        (0, node_test_1.it)('a number another account did prove still cannot be taken by a signed-in one', async () => {
            owner('musteri1', { userType: 'customer' });
            store.set('users/gercek', { uid: 'gercek', userType: 'customer' });
            authUsers.set('gercek', { uid: 'gercek' });
            challenge();
            const { details } = await refused(verifyPhoneOtpHandler({ auth: { uid: 'gercek', token: {} }, data: { phone: PHONE, code: CODE } }));
            strict_1.default.equal(details.reasonCode, 'phone_identity_conflict');
            strict_1.default.equal(store.get(claimPath)?.uid, 'musteri1');
        });
        (0, node_test_1.it)('an older claim still counts when the sign-in record holds the phone or the profile was verified for it', async () => {
            const claim = { uid: 'a', status: 'active' };
            strict_1.default.equal(isPhoneClaimProven({ claim: { ...claim, proven: true }, phone: PHONE, authPhone: '', user: undefined }), true);
            strict_1.default.equal(isPhoneClaimProven({ claim, phone: PHONE, authPhone: PHONE, user: undefined }), true);
            strict_1.default.equal(isPhoneClaimProven({ claim, phone: PHONE, authPhone: '', user: { phoneVerified: true, phoneNumber: PHONE } }), true);
            strict_1.default.equal(isPhoneClaimProven({ claim, phone: PHONE, authPhone: '', user: { phoneVerified: true, phoneNumber: '+905550000000' } }), false);
            strict_1.default.equal(isPhoneClaimProven({ claim, phone: PHONE, authPhone: '', user: { phoneVerified: false, phoneNumber: PHONE } }), false);
            // Proven by SMS before Google took the account over: still asked to use Google, never handed to a new account.
            strict_1.default.equal(isPhoneClaimProven({ claim, phone: PHONE, authPhone: '', user: { phoneVerified: false, phoneProvenBeforeEmail: true, phoneNumber: PHONE } }), true);
            strict_1.default.equal(isPhoneClaimProven({ claim, phone: PHONE, authPhone: '+905550000000', user: undefined }), false);
            // A customer who verified in the app before claims carried the mark: signed in as before.
            store.set(claimPath, { uid: 'eski', roles: ['customer'], status: 'active' });
            store.set('users/eski', { uid: 'eski', userType: 'customer', phoneVerified: true, phoneNumberE164: PHONE });
            authUsers.set('eski', { uid: 'eski', email: 'eski@ornek.test' });
            strict_1.default.equal((await verify()).customToken, 'token-for-eski');
        });
        (0, node_test_1.it)('claimVerifiedPhone no longer ties a number to anybody', async () => {
            const call = (uid, data, token = {}) => claimVerifiedPhoneHandler({ auth: { uid, token }, data });
            const none = await refused(call('saldirgan', { phoneE164: PHONE, roles: ['provider'] }));
            strict_1.default.equal(none.details.reasonCode, 'phone_proof_required');
            strict_1.default.equal(store.has(claimPath), false);
            owner('musteri1', { userType: 'customer' });
            const taken = await refused(call('saldirgan', { phoneE164: PHONE }));
            strict_1.default.equal(taken.details.reasonCode, 'phone_proof_required');
            strict_1.default.equal(store.get(claimPath)?.uid, 'musteri1');
            const own = await call('musteri1', { phoneE164: PHONE });
            strict_1.default.equal(own.ok, true);
            strict_1.default.deepEqual(store.get(claimPath), { uid: 'musteri1', roles: ['provider'], status: 'active', proven: true });
        });
    });
    (0, node_test_1.describe)('an account with staff or admin power that has no staff document of its own', () => {
        const powers = [
            ['an admins document', 'yonetici', () => store.set('admins/yonetici', { isActive: true })],
            ['the admin whitelist, by e-mail', 'yonetici', () => store.set('admin_whitelist/yonetici@ornek.test', { isActive: true })],
            ['a staff record under another id, by e-mail', 'yonetici', () => store.set('staff/eski_kayit', { email: 'yonetici@ornek.test' })],
            ['a staff record under another id, by work e-mail', 'yonetici', () => store.set('staff/eski_kayit', { corporateEmail: 'yonetici@ornek.test' })],
            ['the protected owner uid', PROTECTED_SUPER_ADMIN_UID, () => undefined],
        ];
        (0, node_test_1.it)('is never opened by SMS: refused as staff is, and given a buyer account on the product page', async () => {
            for (const [what, uid, grant] of powers) {
                store = new Map();
                authUsers = new Map();
                owner(uid, { userType: 'customer', isCustomer: true });
                authUsers.set(uid, { uid, email: 'Yonetici@ornek.test', phoneNumber: PHONE });
                grant();
                strict_1.default.equal(await isPrivilegedAccount(uid), true, what);
                const { details } = await refused(verify());
                strict_1.default.deepEqual(details, { reasonCode: 'guest_phone_non_customer_account' }, what);
                const usta = await refused(verify({ role: 'provider' }));
                strict_1.default.equal(usta.details.reasonCode, 'provider_signup_phone_conflict', what);
                const result = await verify(PRODUCT);
                strict_1.default.equal(result.customToken, `token-for-${separateBuyerUid(PHONE, uid)}`, what);
                strict_1.default.equal(store.get(`separate_buyer_accounts/${separateBuyerUid(PHONE, uid)}`)?.ownerKind, 'staff', what);
            }
        });
        (0, node_test_1.it)('an ordinary customer, with or without an e-mail, is not taken for one', async () => {
            store.set('staff/baskasi', { email: 'baskasi@ornek.test' });
            authUsers.set('musteri1', { uid: 'musteri1', email: 'musteri@ornek.test' });
            strict_1.default.equal(await isPrivilegedAccount('musteri1'), false);
            strict_1.default.equal(await isPrivilegedAccount('hesabi_olmayan'), false);
            strict_1.default.equal(await isPrivilegedAccount(''), false);
        });
    });
    (0, node_test_1.describe)('guessing the code', () => {
        const guess = (code) => verifyPhoneOtpHandler({ data: { phone: PHONE, code } });
        (0, node_test_1.it)('guesses sent side by side are each counted, and the fifth wrong one locks the code', async () => {
            challenge();
            const wrong = ['000001', '000002', '000003', '000004', '000005', '000006', '000007', '000008'];
            const results = await Promise.all(wrong.map((code) => refused(guess(code))));
            strict_1.default.equal(results.filter((r) => r.message === 'Kod hatalı.').length, 5);
            strict_1.default.equal(results.filter((r) => r.message === 'Deneme limiti aşıldı. Yeni kod isteyin.').length, 3);
            strict_1.default.equal(store.get(`phoneOtpChallenges/${PHONE}`)?.attempts, 5);
            strict_1.default.equal((await refused(guess(CODE))).message, 'Deneme limiti aşıldı. Yeni kod isteyin.');
            strict_1.default.equal(createdAuthUsers.length, 0);
        });
        (0, node_test_1.it)('a wrong guess before the right code does not spend it', async () => {
            challenge();
            await refused(guess('000001'));
            strict_1.default.equal((await guess(CODE)).customToken, 'token-for-yeni_misafir');
        });
        (0, node_test_1.it)('no code asked for, or one that ran out, is refused as before', async () => {
            strict_1.default.equal((await refused(guess(CODE))).message, 'Önce doğrulama kodu isteyin.');
            challenge();
            store.set(`phoneOtpChallenges/${PHONE}`, { ...store.get(`phoneOtpChallenges/${PHONE}`), expiresAt: { toMillis: () => Date.now() - 1 } });
            strict_1.default.equal((await refused(guess(CODE))).message, 'Kodun süresi doldu. Yeni kod isteyin.');
        });
    });
    (0, node_test_1.describe)('the usta sign-up by SMS', () => {
        (0, node_test_1.it)('does not open an account that was closed', async () => {
            owner('usta1', { ...APPROVED_USTA, providerStatus: 'closed', isProviderApproved: false });
            const { details } = await refused(verify({ role: 'provider' }));
            strict_1.default.deepEqual(details, { reasonCode: 'provider_signup_phone_conflict', reason: 'blocked' });
        });
        (0, node_test_1.it)('reads "approved" as the marketplace does', () => {
            const usta = { userType: 'provider' };
            for (const approved of [
                { providerStatus: 'Approved' },
                { status: 'approved' },
                { isProviderApproved: 'true' },
                { canReceiveJobs: 1, canSubmitOffers: 'true' },
                { providerTier: 'approved' },
            ]) {
                strict_1.default.equal(evaluateProviderPhoneAccount({ ...usta, ...approved }, false).reason, 'approved', JSON.stringify(approved));
            }
            for (const blocked of [{ providerStatus: 'closed' }, { providerStatus: 'Suspended' }, { status: 'rejected' }]) {
                strict_1.default.equal(evaluateProviderPhoneAccount({ ...usta, ...blocked }, false).reason, 'blocked', JSON.stringify(blocked));
            }
            for (const onboarding of [{}, { providerStatus: 'pending_review' }, { providerStatus: 'pending' }, { providerStatus: 'duplicate' }]) {
                strict_1.default.equal(evaluateProviderPhoneAccount({ ...usta, ...onboarding }, false).allowed, true, JSON.stringify(onboarding));
            }
        });
    });
    (0, node_test_1.it)('a number typed into the usta form stays with that application; its holder gets a buyer account', async () => {
        store.set('users/form1', { uid: 'form1', ...ONBOARDING_USTA, signupSource: 'provider_form' });
        authUsers.set('form1', { uid: 'form1', phoneNumber: PHONE });
        const result = await verify(PRODUCT);
        strict_1.default.equal(result.customToken, `token-for-${separateBuyerUid(PHONE, 'form1')}`);
        strict_1.default.equal(authUsers.get('form1')?.phoneNumber, PHONE);
        strict_1.default.equal(authChanges, 0, 'the form account is not released or edited');
        strict_1.default.equal(store.has(claimPath), false, 'and no claim is taken from it');
    });
    (0, node_test_1.it)('a buyer account cannot take a second phone', async () => {
        const buyer = separateBuyerUid(PHONE, 'usta1');
        store.set(`phoneOtpChallenges/${PHONE}`, {
            codeHash: (0, node_crypto_1.createHash)('sha256').update(`${PHONE}:${CODE}`).digest('hex'),
            attempts: 0,
            expiresAt: { toMillis: () => Date.now() + 60000 },
        });
        const { details } = await refused(verifyPhoneOtpHandler({ auth: { uid: buyer, token: {} }, data: { phone: PHONE, code: CODE, allowAccountSwitch: true } }));
        strict_1.default.equal(details.reasonCode, 'separate_buyer_phone_locked');
        strict_1.default.equal(store.has(claimPath), false);
        strict_1.default.equal(store.has(`users/${buyer}`), false);
    });
    (0, node_test_1.it)('without the product-order purpose an usta is refused exactly as before', async () => {
        owner('usta1', ONBOARDING_USTA);
        const { message, details } = await refused(verify());
        strict_1.default.equal(message, 'Bu telefon numarası bir usta veya personel hesabına bağlı. Lütfen e-posta ve şifrenizle giriş yapın.');
        strict_1.default.deepEqual(details, { reasonCode: 'guest_phone_non_customer_account' });
        strict_1.default.deepEqual(store.get('users/usta1'), { uid: 'usta1', ...ONBOARDING_USTA });
        await refused(verify({ purpose: 'halletsin' }));
        await refused(verify({ purpose: ['product_order'] }));
    });
    (0, node_test_1.describe)('a staff member', () => {
        const BUYER = separateBuyerUid(PHONE, 'personel1');
        const staffAuth = () => ({ uid: 'personel1', email: 'personel@ornek.test', phoneNumber: PHONE, customClaims: { roles: ['admin'] } });
        const staffSide = () => JSON.stringify([
            store.get('users/personel1'), store.get('staff/personel1'), store.get(claimPath), authUsers.get('personel1'),
        ]);
        (0, node_test_1.beforeEach)(() => {
            owner('personel1', { userType: 'customer', fullName: 'Deneme Personel' });
            store.set(claimPath, { uid: 'personel1', roles: ['customer'], status: 'active' });
            store.set('staff/personel1', { role: 'owner', status: 'active' });
            authUsers.set('personel1', staffAuth());
        });
        (0, node_test_1.it)('buys from a separate customer account; the staff account is never opened or changed', async () => {
            const before = staffSide();
            const result = await verify(PRODUCT);
            strict_1.default.equal(result.customToken, `token-for-${BUYER}`);
            strict_1.default.notEqual(BUYER, 'personel1');
            strict_1.default.match(BUYER, /^sb_[0-9a-f]{25}$/);
            strict_1.default.equal(staffSide(), before, 'profile, staff document, phone claim and sign-in record untouched');
            strict_1.default.equal(authChanges, 0, 'no claims are set and no sign-in record is edited');
            strict_1.default.deepEqual(createdAuthUsers, [{ uid: BUYER }], 'no phone, no e-mail on the buyer sign-in record');
            strict_1.default.equal(store.has(`staff/${BUYER}`), false);
            const user = store.get(`users/${BUYER}`) ?? {};
            strict_1.default.equal(user.userType, 'customer');
            strict_1.default.equal(user.isCustomer, true);
            strict_1.default.equal(user.phoneNumber, PHONE);
            strict_1.default.equal(user.phoneVerified, true);
            strict_1.default.equal(user.linkedOwnerUid, 'personel1');
            strict_1.default.equal(user.linkedOwnerKind, 'staff');
            for (const key of ['roles', 'role', 'isProvider', 'isStaff', 'isAdmin', 'email', 'fullName']) {
                strict_1.default.equal(key in user, false, key);
            }
            strict_1.default.deepEqual({ ...store.get(`separate_buyer_accounts/${BUYER}`), updatedAt: 0 }, { uid: BUYER, ownerUid: 'personel1', ownerKind: 'staff', phoneKey: claimPath.split('/')[1], phoneLast4: '2233', updatedAt: 0 });
        });
        (0, node_test_1.it)('gets the same buyer account on every order', async () => {
            const first = await verify(PRODUCT);
            store.set(`users/${BUYER}`, { ...store.get(`users/${BUYER}`), fullName: 'Formdaki Ad', verifiedAddress: 'Sokak 1' });
            const second = await verify(PRODUCT);
            strict_1.default.equal(second.customToken, first.customToken);
            strict_1.default.equal(createdAuthUsers.length, 1);
            strict_1.default.equal(store.get(`users/${BUYER}`)?.fullName, 'Formdaki Ad');
        });
        (0, node_test_1.it)('asks for a service in the job form from that same customer account', async () => {
            const before = staffSide();
            const result = await verify({ purpose: 'customer_request' });
            strict_1.default.equal(result.customToken, `token-for-${BUYER}`);
            strict_1.default.equal(staffSide(), before);
            strict_1.default.equal(await separateBuyerOwnerUid(BUYER), 'personel1');
            strict_1.default.equal(await separateBuyerOwnerUid('personel1'), '');
        });
        (0, node_test_1.it)('comes back by phone at the customer sign-in only once that account exists', async () => {
            const before = staffSide();
            const { details } = await refused(verify({ purpose: 'customer_login' }));
            strict_1.default.deepEqual(details, { reasonCode: 'guest_phone_non_customer_account' });
            strict_1.default.equal(createdAuthUsers.length, 0);
            await verify({ purpose: 'customer_request' });
            const back = await verify({ purpose: 'customer_login' });
            strict_1.default.equal(back.customToken, `token-for-${BUYER}`);
            strict_1.default.equal(staffSide(), before);
        });
        (0, node_test_1.it)('comes back from an app version that sends no purpose, also only once that account exists', async () => {
            const before = staffSide();
            await refused(verify());
            await verify({ purpose: 'customer_request' });
            const back = await verify();
            strict_1.default.equal(back.customToken, `token-for-${BUYER}`);
            strict_1.default.equal(staffSide(), before);
            await refused(verify({ purpose: 'baska' }));
        });
        (0, node_test_1.it)('is still refused without the product-order purpose, and nothing is opened for it', async () => {
            const before = staffSide();
            const { message, details } = await refused(verify());
            strict_1.default.equal(message, 'Bu telefon numarası bir usta veya personel hesabına bağlı. Lütfen e-posta ve şifrenizle giriş yapın.');
            strict_1.default.deepEqual(details, { reasonCode: 'guest_phone_non_customer_account' });
            strict_1.default.equal(staffSide(), before);
            strict_1.default.equal(createdAuthUsers.length, 0);
            strict_1.default.equal([...store.keys()].some((path) => path.includes(BUYER)), false);
        });
        (0, node_test_1.it)('who is also an usta is treated as staff: the usta account is not opened either', async () => {
            store.set('users/personel1', { uid: 'personel1', ...ONBOARDING_USTA });
            const result = await verify(PRODUCT);
            strict_1.default.equal(result.customToken, `token-for-${BUYER}`);
            strict_1.default.equal(store.get('users/personel1')?.phoneVerified, undefined);
        });
        (0, node_test_1.it)('is refused if the buyer account was ever given more than a customer has', async () => {
            const spoiled = [
                ['claims', () => authUsers.set(BUYER, { uid: BUYER, customClaims: { roles: ['admin'] } })],
                ['an e-mail to sign in with', () => authUsers.set(BUYER, { uid: BUYER, email: 'biri@ornek.test' })],
                ['disabled', () => authUsers.set(BUYER, { uid: BUYER, disabled: true })],
                ['a staff document', () => store.set(`staff/${BUYER}`, { role: 'support' })],
                ['an usta profile', () => store.set(`users/${BUYER}`, { userType: 'provider' })],
            ];
            for (const [what, spoil] of spoiled) {
                authUsers.delete(BUYER);
                store.delete(`staff/${BUYER}`);
                store.delete(`users/${BUYER}`);
                spoil();
                const { details } = await refused(verify(PRODUCT));
                strict_1.default.equal(details.reasonCode, 'guest_phone_non_customer_account', what);
            }
        });
        (0, node_test_1.it)('whose staff sign-in is disabled gets no buyer account', async () => {
            authUsers.set('personel1', { ...staffAuth(), disabled: true });
            const { details } = await refused(verify(PRODUCT));
            strict_1.default.deepEqual(details, { reasonCode: 'guest_phone_non_customer_account', accountKind: 'staff' });
            strict_1.default.equal(createdAuthUsers.length, 0);
        });
        (0, node_test_1.it)('another phone or another staff member never lands on this buyer account', () => {
            strict_1.default.notEqual(separateBuyerUid('+905551112234', 'personel1'), BUYER);
            strict_1.default.notEqual(separateBuyerUid(PHONE, 'personel2'), BUYER);
            strict_1.default.equal(separateBuyerUid(PHONE, 'personel1'), BUYER);
        });
    });
    (0, node_test_1.describe)('an approved usta', () => {
        const BUYER = separateBuyerUid(PHONE, 'usta1');
        const ustaAuth = () => ({ uid: 'usta1', email: 'usta@ornek.test', phoneNumber: PHONE, customClaims: { provider: true } });
        const ustaSide = () => JSON.stringify([store.get('users/usta1'), store.get(claimPath), authUsers.get('usta1')]);
        (0, node_test_1.beforeEach)(() => {
            owner('usta1', APPROVED_USTA);
            store.set(claimPath, { uid: 'usta1', roles: ['provider'], status: 'active' });
            authUsers.set('usta1', ustaAuth());
        });
        (0, node_test_1.it)('buys from a separate customer account; the usta account is never opened or changed', async () => {
            const before = ustaSide();
            const result = await verify(PRODUCT);
            strict_1.default.equal(result.customToken, `token-for-${BUYER}`);
            strict_1.default.notEqual(BUYER, 'usta1');
            strict_1.default.equal(ustaSide(), before, 'usta profile (userType, status), phone claim and sign-in record untouched');
            strict_1.default.equal(authChanges, 0, 'no claims are set and no sign-in record is edited');
            strict_1.default.deepEqual(createdAuthUsers, [{ uid: BUYER }]);
            const user = store.get(`users/${BUYER}`) ?? {};
            strict_1.default.equal(user.userType, 'customer');
            strict_1.default.equal(user.linkedOwnerUid, 'usta1');
            strict_1.default.equal(user.linkedOwnerKind, 'provider');
            for (const key of ['roles', 'isProvider', 'providerStatus', 'isProviderApproved', 'canReceiveJobs', 'email']) {
                strict_1.default.equal(key in user, false, key);
            }
            const link = store.get(`separate_buyer_accounts/${BUYER}`) ?? {};
            strict_1.default.equal(link.ownerUid, 'usta1');
            strict_1.default.equal(link.ownerKind, 'provider');
        });
        (0, node_test_1.it)('gets the same buyer account on every order', async () => {
            const first = await verify(PRODUCT);
            const second = await verify(PRODUCT);
            strict_1.default.equal(second.customToken, first.customToken);
            strict_1.default.equal(createdAuthUsers.length, 1);
        });
        (0, node_test_1.it)('is still refused without the product-order purpose', async () => {
            const before = ustaSide();
            const { details } = await refused(verify());
            strict_1.default.deepEqual(details, { reasonCode: 'guest_phone_non_customer_account' });
            strict_1.default.equal(ustaSide(), before);
            strict_1.default.equal(createdAuthUsers.length, 0);
        });
        (0, node_test_1.it)('asks for a service at home from that customer account; the usta account stays shut', async () => {
            const result = await verify({ purpose: 'customer_request' });
            strict_1.default.match(result.customToken, /^token-for-sb_[0-9a-f]{25}$/);
        });
        (0, node_test_1.it)('whose sign-in is disabled gets no buyer account', async () => {
            authUsers.set('usta1', { ...ustaAuth(), disabled: true });
            const { details } = await refused(verify(PRODUCT));
            strict_1.default.deepEqual(details, { reasonCode: 'guest_phone_non_customer_account', accountKind: 'provider' });
            strict_1.default.equal(createdAuthUsers.length, 0);
        });
    });
    (0, node_test_1.it)('a suspended or rejected usta is not opened, and gets no buyer account', async () => {
        for (const providerStatus of ['suspended', 'rejected']) {
            owner('usta1', { ...APPROVED_USTA, providerStatus });
            const { details, message } = await refused(verify(PRODUCT));
            strict_1.default.deepEqual(details, { reasonCode: 'guest_phone_non_customer_account', accountKind: 'provider' });
            strict_1.default.match(message, /şu anda kullanılamıyor/);
            strict_1.default.equal(createdAuthUsers.length, 0);
        }
    });
    (0, node_test_1.it)('a customer is signed in as before, with or without the purpose', async () => {
        for (const extra of [{}, PRODUCT]) {
            store = new Map();
            owner('musteri1', { userType: 'customer', isCustomer: true, fullName: 'Deneme Müşteri' });
            const result = await verify(extra);
            strict_1.default.equal(result.customToken, 'token-for-musteri1');
            const user = store.get('users/musteri1') ?? {};
            strict_1.default.equal(user.userType, 'customer');
            strict_1.default.equal(user.guestCreated, true);
            strict_1.default.equal(user.fullName, 'Deneme Müşteri');
            strict_1.default.deepEqual(store.get(claimPath)?.roles, ['customer']);
        }
    });
    (0, node_test_1.it)('a new number becomes a customer guest: the purpose never opens an usta account', async () => {
        const result = await verify(PRODUCT);
        strict_1.default.equal(result.customToken, 'token-for-yeni_misafir');
        strict_1.default.deepEqual(createdAuthUsers, [{ phoneNumber: PHONE }]);
        const user = store.get('users/yeni_misafir') ?? {};
        strict_1.default.equal(user.userType, 'customer');
        strict_1.default.equal(user.isCustomer, true);
        strict_1.default.equal('isProvider' in user, false);
        strict_1.default.equal('providerStatus' in user, false);
    });
    (0, node_test_1.it)('the rule in one place', () => {
        strict_1.default.deepEqual(evaluateProductOrderPhoneAccount(undefined, false), { open: 'guest' });
        strict_1.default.deepEqual(evaluateProductOrderPhoneAccount({ userType: 'customer' }, false), { open: 'guest' });
        strict_1.default.deepEqual(evaluateProductOrderPhoneAccount(ONBOARDING_USTA, false), { open: 'separate_buyer', ownerKind: 'provider' });
        strict_1.default.deepEqual(evaluateProductOrderPhoneAccount({ userType: 'customer', isProvider: true }, false), { open: 'separate_buyer', ownerKind: 'provider' });
        strict_1.default.deepEqual(evaluateProductOrderPhoneAccount({ ...ONBOARDING_USTA, providerStatus: 'closed' }, false), { open: 'separate_buyer', ownerKind: 'provider' });
        const ustaBuyer = { open: 'separate_buyer', ownerKind: 'provider' };
        const staffBuyer = { open: 'separate_buyer', ownerKind: 'staff' };
        strict_1.default.deepEqual(evaluateProductOrderPhoneAccount(APPROVED_USTA, false), ustaBuyer);
        strict_1.default.deepEqual(evaluateProductOrderPhoneAccount({ userType: 'provider', canReceiveJobs: true, canSubmitOffers: true }, false), ustaBuyer);
        for (const providerStatus of ['suspended', 'rejected']) {
            strict_1.default.deepEqual(evaluateProductOrderPhoneAccount({ ...APPROVED_USTA, providerStatus }, false), { open: 'none' });
        }
        strict_1.default.deepEqual(evaluateProductOrderPhoneAccount(undefined, true), staffBuyer);
        strict_1.default.deepEqual(evaluateProductOrderPhoneAccount(ONBOARDING_USTA, true), staffBuyer);
        strict_1.default.deepEqual(evaluateProductOrderPhoneAccount(APPROVED_USTA, true), staffBuyer);
    });
});
(0, node_test_1.describe)('the same phone on two profiles', () => {
    (0, node_test_1.it)('a buyer account is told apart by its uid, which only the server chooses', () => {
        strict_1.default.equal(isSeparateBuyerUid(separateBuyerUid(PHONE, 'usta1')), true);
        for (const uid of ['usta1', 'sb_', 'sb_kisa', 'xsb_0123456789abcdef012345678', 'Xk3pQ9vT2mLr8sYwZb1cD4eF5gH6', '']) {
            strict_1.default.equal(isSeparateBuyerUid(uid), false, uid);
        }
    });
    (0, node_test_1.it)('a team invite by phone picks the usta, not the buyer account', () => {
        const team = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'marketplace', 'team_system.ts'), 'utf8');
        strict_1.default.match(team, /\.where\('phoneNumber', '==', invitedPhone\)\s*\.limit\(5\)/);
        strict_1.default.match(team, /phoneSnap\.docs\.find\(\(doc\) => !isSeparateBuyerUid\(doc\.id\)\)/);
    });
});
(0, node_test_1.describe)('the product page asks for it and explains a refusal', () => {
    const html = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', '..', 'web', 'go', 'urun.html'), 'utf8');
    (0, node_test_1.it)('sends the product-order purpose with the code', () => {
        strict_1.default.match(html, /fb\.call\('verifyPhoneOtp', \{ phone: '\+90' \+ form\.phone, code, purpose: 'product_order' \}\)/);
    });
    (0, node_test_1.it)('keeps a message for the refusals that remain, and the old text for a server from before', () => {
        strict_1.default.doesNotMatch(html, /Bu numara bir personel hesabına kayıtlı/);
        strict_1.default.match(html, /error\.details\.accountKind\s*\? messageOf\(error\)/);
        strict_1.default.match(html, /Bu numara bir usta ya da personel hesabına kayıtlı\. Sipariş için başka bir cep numarası yazın\./);
    });
    (0, node_test_1.it)('signs out whatever session is there before the code is checked, and needs a token back', () => {
        strict_1.default.match(html, /if \(fb\.auth\.currentUser\) await fb\.authSdk\.signOut\(fb\.auth\);\s*\/\/[^\n]*\n\s*const result = await fb\.call\('verifyPhoneOtp'/);
        strict_1.default.match(html, /if \(!result \|\| !result\.customToken\) throw new Error/);
    });
    (0, node_test_1.it)('does not ask a staff buyer for a second code in the same visit', () => {
        strict_1.default.match(html, /user\.phoneNumber === '\+90' \+ phone \|\| sessionPhone === phone/);
        strict_1.default.match(html, /signInWithCustomToken\(fb\.auth, result\.customToken\);\s*sessionPhone = form\.phone;/);
        strict_1.default.doesNotMatch(html, /provider_signup_/);
    });
});
