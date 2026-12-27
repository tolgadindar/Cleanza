import { strict as assert } from 'node:assert';
import { beforeEach, describe, it } from 'node:test';
import * as admin from 'firebase-admin';

const DELETE = Symbol('delete');
const store = new Map<string, Record<string, unknown>>();
function ref(path: string) {
  return {
    get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
    set: async (data: Record<string, unknown>) => {
      const next: Record<string, unknown> = { ...(store.get(path) ?? {}), ...data };
      for (const [key, value] of Object.entries(next)) if (value === DELETE) delete next[key];
      store.set(path, next);
    },
  };
}
const fakeDb = {
  collection: (name: string) => ({
    doc: (id: string) => ref(`${name}/${id}`),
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
const { setMyPaymentIdentityHandler } = require('./customer_payment_identity') as typeof import('./customer_payment_identity');

const input = {
  firstName: 'Ayşe',
  lastName: 'Kaya',
  identityNumber: '10000000146',
  verifiedAddress: 'Deneme Mahallesi 1. Sokak No 2',
  city: 'İzmir',
};
const save = (data: Record<string, unknown>) =>
  setMyPaymentIdentityHandler({ auth: { uid: 'u1' }, data } as never);

describe('setMyPaymentIdentity', () => {
  beforeEach(() => {
    store.clear();
    store.set('users/u1', { phoneNumber: '+905550000000' });
  });

  it('saves the identity number privately, so checkout can find it', async () => {
    await save(input);
    assert.equal(store.get('customerPaymentPrivate/u1')?.identityNumber, '10000000146');
    assert.equal(store.get('users/u1')?.identityNumber, undefined);
    assert.equal(store.get('users/u1')?.hasPaymentIdentity, true);
  });

  it('adds an e-mail only when the account has none', async () => {
    await save({ ...input, email: ' Deneme@Ornek-Posta.com ' });
    assert.equal(store.get('users/u1')?.email, 'deneme@ornek-posta.com');
    await save({ ...input, email: 'baska@ornek-posta.com' });
    assert.equal(store.get('users/u1')?.email, 'deneme@ornek-posta.com');
  });

  it('rejects a malformed e-mail without writing anything', async () => {
    await assert.rejects(save({ ...input, email: 'deneme@' }), { message: 'Geçerli bir e-posta adresi girin.' });
    assert.equal(store.get('users/u1')?.fullName, undefined);
    assert.equal(store.has('customerPaymentPrivate/u1'), false);
  });

  it('still asks for the identity number when it is not a product order', async () => {
    const { identityNumber: _none, ...withoutIdentity } = input;
    await assert.rejects(save(withoutIdentity), { message: 'TC Kimlik No zorunludur.' });
    await assert.rejects(save({ ...withoutIdentity, forProductOrder: 'true' }), { message: 'TC Kimlik No zorunludur.' });
    assert.equal(store.get('users/u1')?.fullName, undefined);
  });

  it('a product buyer saves name and address without an identity number, and none is invented', async () => {
    const { identityNumber: _none, ...withoutIdentity } = input;
    await save({ ...withoutIdentity, forProductOrder: true });
    assert.equal(store.get('users/u1')?.fullName, 'Ayşe Kaya');
    assert.equal(store.get('users/u1')?.verifiedAddress, 'Deneme Mahallesi 1. Sokak No 2');
    assert.equal(store.has('customerPaymentPrivate/u1'), false);
    assert.equal(store.get('users/u1')?.hasPaymentIdentity, undefined);
    assert.equal(store.get('users/u1')?.identityNumber, undefined);
  });

  it('a product order never wipes or replaces an identity number saved earlier', async () => {
    await save(input);
    const { identityNumber: _none, ...withoutIdentity } = input;
    await save({ ...withoutIdentity, forProductOrder: true, verifiedAddress: 'Yeni Mahalle 5. Sokak No 7' });
    assert.equal(store.get('customerPaymentPrivate/u1')?.identityNumber, '10000000146');
    assert.equal(store.get('users/u1')?.hasPaymentIdentity, true);
    assert.equal(store.get('users/u1')?.verifiedAddress, 'Yeni Mahalle 5. Sokak No 7');
  });

  it('the undeclared-buyer placeholder cannot be saved as a real identity', async () => {
    await assert.rejects(save({ ...input, identityNumber: '11111111111' }));
    await assert.rejects(save({ ...input, identityNumber: '11111111111', forProductOrder: true }));
    assert.equal(store.has('customerPaymentPrivate/u1'), false);
  });

  it('an usta buying a product keeps the name, address and city of the usta profile', async () => {
    store.set('users/u1', {
      userType: 'provider', fullName: 'Usta Adı Soyadı', firstName: 'Usta Adı', lastName: 'Soyadı',
      verifiedAddress: 'Usta Atölyesi Sokak No 9', city: 'İzmir',
    });
    await save({
      firstName: 'Başka', lastName: 'İsim', verifiedAddress: 'Müşterinin Evi Sokak No 3', city: 'Manisa',
      forProductOrder: true,
    });
    const user = store.get('users/u1') ?? {};
    assert.equal(user.userType, 'provider');
    assert.equal(user.fullName, 'Usta Adı Soyadı');
    assert.equal(user.verifiedAddress, 'Usta Atölyesi Sokak No 9');
    assert.equal(user.city, 'İzmir');
  });

  it('for an usta the order form only fills what the profile lacks', async () => {
    store.set('users/u1', { userType: 'provider', fullName: 'Usta Adı Soyadı' });
    await save({
      firstName: 'Başka', lastName: 'İsim', verifiedAddress: 'Müşterinin Evi Sokak No 3', city: 'İzmir',
      forProductOrder: true,
    });
    const user = store.get('users/u1') ?? {};
    assert.equal(user.fullName, 'Usta Adı Soyadı');
    assert.equal(user.verifiedAddress, 'Müşterinin Evi Sokak No 3');
    assert.equal(user.city, 'İzmir');
  });

  it('a customer buying a product still saves what was typed', async () => {
    store.set('users/u1', { userType: 'customer', fullName: 'Eski İsim', verifiedAddress: 'Eski Adres Sokak No 1', city: 'İzmir' });
    await save({ ...input, forProductOrder: true });
    assert.equal(store.get('users/u1')?.fullName, 'Ayşe Kaya');
    assert.equal(store.get('users/u1')?.verifiedAddress, 'Deneme Mahallesi 1. Sokak No 2');
  });
});

describe('setMyPaymentIdentity: the name', () => {
  it('is stored with capital first letters and a made-up one is refused', async () => {
    store.clear();
    store.set('users/u1', { userType: 'customer' });
    await save({ ...input, firstName: 'ayşe nur', lastName: 'KAYA' });
    assert.equal(store.get('users/u1')?.fullName, 'Ayşe Nur Kaya');
    await assert.rejects(save({ ...input, firstName: 'asdf', lastName: 'qwer' }), { code: 'invalid-argument' });
    assert.equal(store.get('users/u1')?.fullName, 'Ayşe Nur Kaya');
  });

  it('already on file never blocks a payment', async () => {
    store.clear();
    store.set('users/u1', { userType: 'customer', firstName: 'P', lastName: 'P' });
    await save({ ...input, firstName: '', lastName: '' });
    assert.equal(store.get('users/u1')?.fullName, 'P P');
  });
});
