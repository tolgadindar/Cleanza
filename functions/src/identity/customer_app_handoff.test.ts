import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

type Doc = Record<string, any>;
let store = new Map<string, Doc>();
let accounts = new Map<string, Doc>();
function ref(col: string, id: string): any {
  const path = `${col}/${id}`;
  return {
    id,
    get: async () => ({ id, exists: store.has(path), data: () => store.get(path) }),
    set: async (d: Doc, o?: { merge?: boolean }) => void store.set(path, o?.merge ? { ...(store.get(path) ?? {}), ...d } : d),
  };
}
const empty: any = { where: () => empty, limit: () => empty, get: async () => ({ empty: true, docs: [] }) };
const db = {
  collection: (col: string) => ({ ...empty, doc: (id: string) => ref(col, id) }),
  runTransaction: async (fn: (tx: any) => unknown) =>
    fn({ get: (r: any) => r.get(), set: (r: any, d: Doc, o: any) => r.set(d, o) }),
};
const auth = {
  getUser: async (uid: string) => {
    if (!accounts.has(uid)) throw Object.assign(new Error('x'), { code: 'auth/user-not-found' });
    return accounts.get(uid);
  },
  createCustomToken: async (uid: string) => `token-for-${uid}`,
};
const admin = require('firebase-admin');
Object.defineProperty(admin, 'firestore', { configurable: true, get: () => Object.assign(() => db, {}) });
Object.defineProperty(admin, 'auth', { configurable: true, get: () => () => auth });
require('../test_accounts/admin_sdk').adminFirestore = () => db;
/* eslint-disable @typescript-eslint/no-var-requires */
const { APP_HANDOFF_TTL_MS, createCustomerAppHandoffHandler, redeemCustomerAppHandoffHandler } = require('./customer_app_handoff');
/* eslint-enable @typescript-eslint/no-var-requires */

let ip = 0;
const create = (uid?: string) => createCustomerAppHandoffHandler({ data: {}, auth: uid ? { uid } : undefined });
const redeem = (token: unknown, action?: string) =>
  redeemCustomerAppHandoffHandler({ data: { token, action }, rawRequest: { ip: `10.2.${++ip}.1` } });
async function tokenFor(uid: string): Promise<string> {
  const { playUrl } = await create(uid);
  const referrer = new URL(playUrl).searchParams.get('referrer') ?? '';
  return new URLSearchParams(referrer).get('cz') ?? '';
}

beforeEach(() => {
  store = new Map<string, Doc>([
    ['system_settings/customerRequestLink', { enabled: true }],
    ['users/c1', { userType: 'customer', phoneNumberE164: '+905551110001' }],
    ['users/p1', { userType: 'provider' }],
    ['users/s1', { userType: 'customer' }],
    ['staff/s1', {}],
  ]);
  accounts = new Map(['c1', 'p1', 's1'].map((uid) => [uid, { uid }]));
});

describe('customer app handoff', () => {
  it('shows whose account it is, opens it once and stores no usable code', async () => {
    const token = await tokenFor('c1');
    assert.equal(token.length, 16);
    assert.equal(JSON.stringify([...store]).includes(token), false);
    assert.deepEqual(await redeem(token), { ok: true, phoneLast4: '0001' });
    assert.deepEqual(await redeem(token, 'redeem'), { ok: true, customToken: 'token-for-c1' });
    await assert.rejects(redeem(token, 'redeem'));
    await assert.rejects(redeem(token));
  });

  it('usta, staff, signed-out visitors and a switched-off feature get the plain Play page or nothing', async () => {
    await assert.rejects(create());
    for (const uid of ['p1', 's1', 'unknown']) {
      const result = await create(uid);
      assert.equal(result.signedIn, false);
      assert.doesNotMatch(result.playUrl, /referrer/);
    }
    store.set('system_settings/customerRequestLink', {});
    assert.equal((await create('c1')).signedIn, false);
  });

  it('an account that became usta, staff or disabled after the code was made stays closed', async () => {
    const token = await tokenFor('c1');
    store.set('users/c1', { userType: 'provider' });
    await assert.rejects(redeem(token, 'redeem'));
    store.set('users/c1', { userType: 'customer' });
    store.set('staff/c1', {});
    await assert.rejects(redeem(token, 'redeem'));
    store.delete('staff/c1');
    accounts.set('c1', { uid: 'c1', disabled: true });
    await assert.rejects(redeem(token, 'redeem'));
  });

  it('expires after an hour and refuses made-up codes', async () => {
    const token = await tokenFor('c1');
    const [path, data] = [...store].find(([p]) => p.startsWith('customer_app_handoffs/'))!;
    assert.ok(data.expiresAt.getTime() - Date.now() <= APP_HANDOFF_TTL_MS);
    store.set(path, { ...data, expiresAt: new Date(Date.now() - 1) });
    await assert.rejects(redeem(token, 'redeem'));
    for (const bad of [undefined, 'x', 'AAAAAAAAAAAAAAAA', {}]) await assert.rejects(redeem(bad, 'redeem'));
  });
});
