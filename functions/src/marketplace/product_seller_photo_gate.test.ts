import { strict as assert } from 'node:assert';
import { beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// In-memory Firestore: just what the product_seller branch reads and writes.
const store = new Map<string, Record<string, unknown>>();
const fakeDb = {
  collection: (name: string) => ({
    doc: (id: string) => ({
      get: async () => ({ exists: store.has(`${name}/${id}`), data: () => store.get(`${name}/${id}`) }),
      set: async (data: Record<string, unknown>) =>
        void store.set(`${name}/${id}`, { ...(store.get(`${name}/${id}`) ?? {}), ...data }),
    }),
  }),
};
// eslint-disable-next-line @typescript-eslint/no-var-requires
require('../test_accounts/admin_sdk').adminFirestore = () => fakeDb;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const gate = require('./regulated_work_gate') as typeof import('./regulated_work_gate');

const USTA = { userType: 'provider', isProvider: true, providerStatus: 'approved', isProviderApproved: true };
const CAPABILITY = 'providerCapabilities/usta1_product_seller';
const ask = (uid = 'usta1') =>
  gate.submitProviderCapabilityRequest.run({ auth: { uid }, data: { categoryId: 'product_seller' } } as never);

describe('product photo upload: the record storage.rules asks for', () => {
  beforeEach(() => store.clear());

  it('storage.rules still lets a seller upload only with that approved record', () => {
    const rules = readFileSync(join(__dirname, '../../../storage.rules'), 'utf8');
    const block = rules.slice(rules.indexOf('match /productListings/{providerId}/'), rules.indexOf('match /productOrders/'));
    assert.match(block, /request\.auth\.uid == providerId\s*&& firestore\.get\(.*providerCapabilities\/\$\(providerId \+ '_product_seller'\)\)\.data\.status == 'approved'/);
    assert.match(block, /allow update: if false;/);
  });

  it('an approved usta with no record gets one, approved, from a single call', async () => {
    store.set('users/usta1', USTA);
    assert.equal(store.has(CAPABILITY), false);
    const result = await ask();
    assert.equal(result.requiresReview, false);
    assert.equal(store.get(CAPABILITY)?.status, 'approved');
    assert.equal(store.get(CAPABILITY)?.providerId, 'usta1');
  });

  it('calling again changes nothing', async () => {
    store.set('users/usta1', USTA);
    await ask();
    const first = { ...store.get(CAPABILITY) };
    assert.equal((await ask()).alreadyApproved, true);
    assert.deepEqual(store.get(CAPABILITY), first);
  });

  it('an usta still waiting for approval gets no upload right', async () => {
    store.set('users/usta1', { ...USTA, providerStatus: 'pending', isProviderApproved: false });
    assert.equal((await ask()).requiresReview, true);
    assert.equal(store.get(CAPABILITY)?.status, 'pending');
  });

  it('a seller the team blocked stays blocked', async () => {
    store.set('users/usta1', USTA);
    store.set(CAPABILITY, { status: 'suspended' });
    await assert.rejects(ask(), /durduruldu/);
    assert.equal(store.get(CAPABILITY)?.status, 'suspended');
  });

  it('a customer account gets nothing', async () => {
    store.set('users/usta1', { userType: 'customer' });
    await assert.rejects(ask(), /usta hesaplarına/);
    assert.equal(store.has(CAPABILITY), false);
  });
});
