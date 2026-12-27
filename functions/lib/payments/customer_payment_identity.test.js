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
const admin = __importStar(require("firebase-admin"));
const DELETE = Symbol('delete');
const store = new Map();
function ref(path) {
    return {
        get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
        set: async (data) => {
            const next = { ...(store.get(path) ?? {}), ...data };
            for (const [key, value] of Object.entries(next))
                if (value === DELETE)
                    delete next[key];
            store.set(path, next);
        },
    };
}
const fakeDb = {
    collection: (name) => ({
        doc: (id) => ref(`${name}/${id}`),
        add: async () => undefined,
    }),
};
Object.defineProperty(admin, 'firestore', {
    value: Object.assign(() => fakeDb, {
        FieldValue: { serverTimestamp: () => 'now', delete: () => DELETE },
    }),
    configurable: true,
});
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { setMyPaymentIdentityHandler } = require('./customer_payment_identity');
const input = {
    firstName: 'Ayşe',
    lastName: 'Kaya',
    identityNumber: '10000000146',
    verifiedAddress: 'Deneme Mahallesi 1. Sokak No 2',
    city: 'İzmir',
};
const save = (data) => setMyPaymentIdentityHandler({ auth: { uid: 'u1' }, data });
(0, node_test_1.describe)('setMyPaymentIdentity', () => {
    (0, node_test_1.beforeEach)(() => {
        store.clear();
        store.set('users/u1', { phoneNumber: '+905550000000' });
    });
    (0, node_test_1.it)('saves the identity number privately, so checkout can find it', async () => {
        await save(input);
        node_assert_1.strict.equal(store.get('customerPaymentPrivate/u1')?.identityNumber, '10000000146');
        node_assert_1.strict.equal(store.get('users/u1')?.identityNumber, undefined);
        node_assert_1.strict.equal(store.get('users/u1')?.hasPaymentIdentity, true);
    });
    (0, node_test_1.it)('adds an e-mail only when the account has none', async () => {
        await save({ ...input, email: ' Deneme@Ornek-Posta.com ' });
        node_assert_1.strict.equal(store.get('users/u1')?.email, 'deneme@ornek-posta.com');
        await save({ ...input, email: 'baska@ornek-posta.com' });
        node_assert_1.strict.equal(store.get('users/u1')?.email, 'deneme@ornek-posta.com');
    });
    (0, node_test_1.it)('rejects a malformed e-mail without writing anything', async () => {
        await node_assert_1.strict.rejects(save({ ...input, email: 'deneme@' }), { message: 'Geçerli bir e-posta adresi girin.' });
        node_assert_1.strict.equal(store.get('users/u1')?.fullName, undefined);
        node_assert_1.strict.equal(store.has('customerPaymentPrivate/u1'), false);
    });
    (0, node_test_1.it)('still asks for the identity number when it is not a product order', async () => {
        const { identityNumber: _none, ...withoutIdentity } = input;
        await node_assert_1.strict.rejects(save(withoutIdentity), { message: 'TC Kimlik No zorunludur.' });
        await node_assert_1.strict.rejects(save({ ...withoutIdentity, forProductOrder: 'true' }), { message: 'TC Kimlik No zorunludur.' });
        node_assert_1.strict.equal(store.get('users/u1')?.fullName, undefined);
    });
    (0, node_test_1.it)('a product buyer saves name and address without an identity number, and none is invented', async () => {
        const { identityNumber: _none, ...withoutIdentity } = input;
        await save({ ...withoutIdentity, forProductOrder: true });
        node_assert_1.strict.equal(store.get('users/u1')?.fullName, 'Ayşe Kaya');
        node_assert_1.strict.equal(store.get('users/u1')?.verifiedAddress, 'Deneme Mahallesi 1. Sokak No 2');
        node_assert_1.strict.equal(store.has('customerPaymentPrivate/u1'), false);
        node_assert_1.strict.equal(store.get('users/u1')?.hasPaymentIdentity, undefined);
        node_assert_1.strict.equal(store.get('users/u1')?.identityNumber, undefined);
    });
    (0, node_test_1.it)('a product order never wipes or replaces an identity number saved earlier', async () => {
        await save(input);
        const { identityNumber: _none, ...withoutIdentity } = input;
        await save({ ...withoutIdentity, forProductOrder: true, verifiedAddress: 'Yeni Mahalle 5. Sokak No 7' });
        node_assert_1.strict.equal(store.get('customerPaymentPrivate/u1')?.identityNumber, '10000000146');
        node_assert_1.strict.equal(store.get('users/u1')?.hasPaymentIdentity, true);
        node_assert_1.strict.equal(store.get('users/u1')?.verifiedAddress, 'Yeni Mahalle 5. Sokak No 7');
    });
    (0, node_test_1.it)('the undeclared-buyer placeholder cannot be saved as a real identity', async () => {
        await node_assert_1.strict.rejects(save({ ...input, identityNumber: '11111111111' }));
        await node_assert_1.strict.rejects(save({ ...input, identityNumber: '11111111111', forProductOrder: true }));
        node_assert_1.strict.equal(store.has('customerPaymentPrivate/u1'), false);
    });
    (0, node_test_1.it)('an usta buying a product keeps the name, address and city of the usta profile', async () => {
        store.set('users/u1', {
            userType: 'provider', fullName: 'Usta Adı Soyadı', firstName: 'Usta Adı', lastName: 'Soyadı',
            verifiedAddress: 'Usta Atölyesi Sokak No 9', city: 'İzmir',
        });
        await save({
            firstName: 'Başka', lastName: 'İsim', verifiedAddress: 'Müşterinin Evi Sokak No 3', city: 'Manisa',
            forProductOrder: true,
        });
        const user = store.get('users/u1') ?? {};
        node_assert_1.strict.equal(user.userType, 'provider');
        node_assert_1.strict.equal(user.fullName, 'Usta Adı Soyadı');
        node_assert_1.strict.equal(user.verifiedAddress, 'Usta Atölyesi Sokak No 9');
        node_assert_1.strict.equal(user.city, 'İzmir');
    });
    (0, node_test_1.it)('for an usta the order form only fills what the profile lacks', async () => {
        store.set('users/u1', { userType: 'provider', fullName: 'Usta Adı Soyadı' });
        await save({
            firstName: 'Başka', lastName: 'İsim', verifiedAddress: 'Müşterinin Evi Sokak No 3', city: 'İzmir',
            forProductOrder: true,
        });
        const user = store.get('users/u1') ?? {};
        node_assert_1.strict.equal(user.fullName, 'Usta Adı Soyadı');
        node_assert_1.strict.equal(user.verifiedAddress, 'Müşterinin Evi Sokak No 3');
        node_assert_1.strict.equal(user.city, 'İzmir');
    });
    (0, node_test_1.it)('a customer buying a product still saves what was typed', async () => {
        store.set('users/u1', { userType: 'customer', fullName: 'Eski İsim', verifiedAddress: 'Eski Adres Sokak No 1', city: 'İzmir' });
        await save({ ...input, forProductOrder: true });
        node_assert_1.strict.equal(store.get('users/u1')?.fullName, 'Ayşe Kaya');
        node_assert_1.strict.equal(store.get('users/u1')?.verifiedAddress, 'Deneme Mahallesi 1. Sokak No 2');
    });
});
(0, node_test_1.describe)('setMyPaymentIdentity: the name', () => {
    (0, node_test_1.it)('is stored with capital first letters and a made-up one is refused', async () => {
        store.clear();
        store.set('users/u1', { userType: 'customer' });
        await save({ ...input, firstName: 'ayşe nur', lastName: 'KAYA' });
        node_assert_1.strict.equal(store.get('users/u1')?.fullName, 'Ayşe Nur Kaya');
        await node_assert_1.strict.rejects(save({ ...input, firstName: 'asdf', lastName: 'qwer' }), { code: 'invalid-argument' });
        node_assert_1.strict.equal(store.get('users/u1')?.fullName, 'Ayşe Nur Kaya');
    });
    (0, node_test_1.it)('already on file never blocks a payment', async () => {
        store.clear();
        store.set('users/u1', { userType: 'customer', firstName: 'P', lastName: 'P' });
        await save({ ...input, firstName: '', lastName: '' });
        node_assert_1.strict.equal(store.get('users/u1')?.fullName, 'P P');
    });
});
