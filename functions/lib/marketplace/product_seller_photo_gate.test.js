"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = require("node:assert");
const node_test_1 = require("node:test");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
// In-memory Firestore: just what the product_seller branch reads and writes.
const store = new Map();
const fakeDb = {
    collection: (name) => ({
        doc: (id) => ({
            get: async () => ({ exists: store.has(`${name}/${id}`), data: () => store.get(`${name}/${id}`) }),
            set: async (data) => void store.set(`${name}/${id}`, { ...(store.get(`${name}/${id}`) ?? {}), ...data }),
        }),
    }),
};
// eslint-disable-next-line @typescript-eslint/no-var-requires
require('../test_accounts/admin_sdk').adminFirestore = () => fakeDb;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const gate = require('./regulated_work_gate');
const USTA = { userType: 'provider', isProvider: true, providerStatus: 'approved', isProviderApproved: true };
const CAPABILITY = 'providerCapabilities/usta1_product_seller';
const ask = (uid = 'usta1') => gate.submitProviderCapabilityRequest.run({ auth: { uid }, data: { categoryId: 'product_seller' } });
(0, node_test_1.describe)('product photo upload: the record storage.rules asks for', () => {
    (0, node_test_1.beforeEach)(() => store.clear());
    (0, node_test_1.it)('storage.rules still lets a seller upload only with that approved record', () => {
        const rules = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '../../../storage.rules'), 'utf8');
        const block = rules.slice(rules.indexOf('match /productListings/{providerId}/'), rules.indexOf('match /productOrders/'));
        node_assert_1.strict.match(block, /request\.auth\.uid == providerId\s*&& firestore\.get\(.*providerCapabilities\/\$\(providerId \+ '_product_seller'\)\)\.data\.status == 'approved'/);
        node_assert_1.strict.match(block, /allow update: if false;/);
    });
    (0, node_test_1.it)('an approved usta with no record gets one, approved, from a single call', async () => {
        store.set('users/usta1', USTA);
        node_assert_1.strict.equal(store.has(CAPABILITY), false);
        const result = await ask();
        node_assert_1.strict.equal(result.requiresReview, false);
        node_assert_1.strict.equal(store.get(CAPABILITY)?.status, 'approved');
        node_assert_1.strict.equal(store.get(CAPABILITY)?.providerId, 'usta1');
    });
    (0, node_test_1.it)('calling again changes nothing', async () => {
        store.set('users/usta1', USTA);
        await ask();
        const first = { ...store.get(CAPABILITY) };
        node_assert_1.strict.equal((await ask()).alreadyApproved, true);
        node_assert_1.strict.deepEqual(store.get(CAPABILITY), first);
    });
    (0, node_test_1.it)('an usta still waiting for approval gets no upload right', async () => {
        store.set('users/usta1', { ...USTA, providerStatus: 'pending', isProviderApproved: false });
        node_assert_1.strict.equal((await ask()).requiresReview, true);
        node_assert_1.strict.equal(store.get(CAPABILITY)?.status, 'pending');
    });
    (0, node_test_1.it)('a seller the team blocked stays blocked', async () => {
        store.set('users/usta1', USTA);
        store.set(CAPABILITY, { status: 'suspended' });
        await node_assert_1.strict.rejects(ask(), /durduruldu/);
        node_assert_1.strict.equal(store.get(CAPABILITY)?.status, 'suspended');
    });
    (0, node_test_1.it)('a customer account gets nothing', async () => {
        store.set('users/usta1', { userType: 'customer' });
        await node_assert_1.strict.rejects(ask(), /usta hesaplarına/);
        node_assert_1.strict.equal(store.has(CAPABILITY), false);
    });
});
