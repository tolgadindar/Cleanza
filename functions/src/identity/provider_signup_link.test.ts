import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';

// In-memory Firestore + Auth. Both sign-up paths were also run against the real
// Auth and Firestore emulators when this was written.
type Doc = Record<string, unknown>;
const DEL = '__delete__';
let store = new Map<string, Doc>();
let accounts = new Map<string, Record<string, any>>();
let autoId = 0;
let failProfileWrite = false;

function write(path: string, data: Doc, merge: boolean) {
  const next: Doc = merge ? { ...(store.get(path) ?? {}) } : {};
  for (const [k, v] of Object.entries(data)) {
    if (v === DEL) delete next[k];
    else next[k] = v;
  }
  store.set(path, next);
}
function ref(col: string, id: string): any {
  const path = `${col}/${id}`;
  return {
    id,
    get: async () => ({ id, exists: store.has(path), data: () => store.get(path), ref: ref(col, id) }),
    set: async (d: Doc, o?: { merge?: boolean }) => {
      if (col === 'users' && failProfileWrite) throw new Error('write failed');
      write(path, d, o?.merge === true);
    },
  };
}
function query(col: string, filters: [string, unknown][], max: number): any {
  return {
    where: (f: string, _op: string, v: unknown) => query(col, [...filters, [f, v]], max),
    limit: (n: number) => query(col, filters, n),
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
  collection: (col: string) => ({ ...query(col, [], 1000), doc: (id?: string) => ref(col, id ?? `auto${++autoId}`) }),
  runTransaction: async (fn: (tx: any) => unknown) =>
    fn({ get: (r: any) => r.get(), set: (r: any, d: Doc, o: any) => r.set(d, o) }),
};

function authError(code: string) {
  return Object.assign(new Error(code), { code });
}
function findBy(field: string, value: unknown) {
  const found = [...accounts.values()].find((a) => a[field] === value);
  if (!found) throw authError('auth/user-not-found');
  return found;
}
function assertFree(data: Record<string, any>, ownUid = '') {
  for (const a of accounts.values()) {
    if (a.uid === ownUid) continue;
    if (data.email && a.email === data.email) throw authError('auth/email-already-exists');
    if (data.phoneNumber && a.phoneNumber === data.phoneNumber) throw authError('auth/phone-number-already-exists');
  }
}
const auth = {
  createUser: async (data: Record<string, any>) => {
    assertFree(data);
    const uid = `uid${++autoId}`;
    accounts.set(uid, { ...data, uid });
    return accounts.get(uid)!;
  },
  updateUser: async (uid: string, data: Record<string, any>) => {
    assertFree(data, uid);
    const account = findBy('uid', uid);
    Object.assign(account, data);
    if (data.phoneNumber === null) delete account.phoneNumber;
    return account;
  },
  deleteUser: async (uid: string) => void accounts.delete(uid),
  getUser: async (uid: string) => findBy('uid', uid),
  getUserByEmail: async (email: string) => findBy('email', email),
  getUserByPhoneNumber: async (phone: string) => findBy('phoneNumber', phone),
};

const FieldValue = { serverTimestamp: () => new Date(), delete: () => DEL, increment: (n: number) => n };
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
const {
  createSignupLinkForLead,
  createProviderSignupLinkHandler,
  providerSignupLinkHandler,
  SIGNUP_LINK_TTL_MS,
} = require('./provider_signup_link');
/* eslint-enable @typescript-eslint/no-var-requires */

const PHONE = '+905551110001';
let ip = 0;
const call = (data: Doc, authContext?: Doc) =>
  providerSignupLinkHandler({ data, auth: authContext, rawRequest: { ip: `10.1.0.${++ip}` } });
const register = (token: string, extra: Doc = {}) =>
  call({ token, action: 'register', email: 'ali@gmail.com', password: 'uzun-sifre-1', ...extra });
const profiles = () => [...store].filter(([p]) => p.startsWith('users/'));
const open = (token: string) => call({ token, action: 'open' });

/** What the callable sees after the page signs in with Google. */
function googleSession(uid: string, email: string) {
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
const googleRegister = (token: string, session: Doc) =>
  call({ token, action: 'register', method: 'google', password: 'uzun-sifre-1' }, session);

/** The pending, passwordless account the application form opens. */
function addFormAccount(extra: Doc = {}, record: Doc = {}) {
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
  Object.assign(store.get('provider_quick_leads/lead1')!, { status: 'registered', registeredUid: 'form1' });
}

async function newLink(nowMs = Date.now()): Promise<string> {
  const res = await createSignupLinkForLead('lead1', 'staff1', nowMs);
  assert.equal(res.created, true);
  return res.url.split('#')[1];
}

beforeEach(() => {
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

describe('creating a sign-up link', () => {
  it('is short enough for one SMS and stores only the hash of the token', async () => {
    const res = await createSignupLinkForLead('lead1', 'staff1', 1_000);
    assert.match(res.url, /^https:\/\/cleanza-app-35ca2\.web\.app\/u#[A-Za-z0-9_-]{16}$/);
    assert.equal(res.expiresAtMs, 1_000 + SIGNUP_LINK_TTL_MS);
    const token = res.url.split('#')[1];
    assert.ok(store.has(`provider_signup_links/${createHash('sha256').update(token).digest('hex')}`));
    assert.ok(!JSON.stringify([...store]).includes(token));
  });

  it('refuses a lead that is missing or whose number has a real account', async () => {
    assert.equal((await createSignupLinkForLead('yok', 's')).reason, 'no_lead');
    accounts.set('x', { uid: 'x', phoneNumber: PHONE });
    assert.equal((await createSignupLinkForLead('lead1', 's')).reason, 'has_account');
  });

  it('is not open to the public', async () => {
    await assert.rejects(createProviderSignupLinkHandler({ data: { leadId: 'lead1' } }), /Giriş gerekli/);
  });
});

describe('e-mail path', () => {
  it('greets by first name and shows only the last digits', async () => {
    assert.deepEqual(await open(await newLink()), {
      ok: true,
      status: 'ready',
      firstName: 'Ali',
      phoneLast4: '0001',
    });
  });

  it('opens a pending usta account with the password and the phone of the link', async () => {
    const res = await register(await newLink(), { phone: '+905559999999' });
    assert.deepEqual(res, { ok: true, status: 'created', email: 'ali@gmail.com' });
    const [account] = accounts.values();
    assert.equal(account.phoneNumber, PHONE, 'a phone sent by the caller is ignored');
    assert.equal(account.password, 'uzun-sifre-1');
    assert.equal(account.emailVerified, false);
    const profile = store.get(`users/${account.uid}`)!;
    assert.equal(profile.userType, 'provider');
    assert.equal(profile.providerStatus, 'pending_review');
    assert.equal(profile.isProviderApproved, false);
    assert.equal(profile.canBid, false);
    // Needed by the app: e-mail sign-in is refused without a verified phone.
    assert.equal(profile.phoneVerified, true);
    assert.equal(profile.phoneProvenBeforeEmail, true);
    assert.equal(profile.signupSource, 'provider_signup_link');
    // A category sends the app to the usta home instead of the interview.
    assert.deepEqual(profile.serviceCategories, ['Elektrik']);
    assert.equal(profile.password, undefined);
    const lead = store.get('provider_quick_leads/lead1')!;
    assert.equal(lead.status, 'registered');
    assert.equal(lead.registeredUid, account.uid);
  });

  it('is used up only when the password is saved', async () => {
    const token = await newLink();
    await open(token);
    await open(token);
    await assert.rejects(register(token, { password: 'kisa' }), /en az 8 karakter/);
    assert.equal((await open(token)).status, 'ready');
    assert.equal((await register(token)).status, 'created');
    assert.equal((await open(token)).status, 'used');
    assert.equal((await register(token, { email: 'baska@gmail.com' })).status, 'used');
    assert.equal(accounts.size, 1);
    assert.equal(profiles().length, 1);
  });

  it('stops working after seven days', async () => {
    const token = await newLink(Date.now() - SIGNUP_LINK_TTL_MS - 1);
    await assert.rejects(register(token), /Bu link çalışmıyor/);
    assert.equal(accounts.size, 0);
  });

  it('rejects a made-up or cut-off token', async () => {
    await assert.rejects(open('a'.repeat(16)), /Bu link çalışmıyor/);
    await assert.rejects(open('kisa'), /Bu link çalışmıyor/);
    await assert.rejects(call({}), /Bu link çalışmıyor/);
  });

  it('does not touch an account that owns the e-mail, and the link stays usable', async () => {
    accounts.set('x', { uid: 'x', email: 'ali@gmail.com' });
    store.set('users/x', { userType: 'customer' });
    const token = await newLink();
    assert.equal((await register(token)).status, 'email_has_account');
    assert.deepEqual(store.get('users/x'), { userType: 'customer' });
    assert.equal(accounts.size, 1);
    assert.equal((await register(token, { email: 'yeni@gmail.com' })).status, 'created');
  });

  it('checks the e-mail and the password length', async () => {
    const token = await newLink();
    await assert.rejects(register(token, { email: 'ali' }), /Geçerli bir e-posta/);
    await assert.rejects(register(token, { email: 'a@cleanza.test' }), /Geçerli bir e-posta/);
    await assert.rejects(register(token, { password: '1234567' }), /en az 8 karakter/);
    assert.equal(accounts.size, 0);
  });

  it('leaves no half account when the profile cannot be written', async () => {
    const token = await newLink();
    failProfileWrite = true;
    await assert.rejects(register(token), /Hesap açılamadı/);
    assert.equal(accounts.size, 0);
    failProfileWrite = false;
    assert.equal((await register(token)).status, 'created');
  });
});

describe('a number that already has an account', () => {
  const cases: [string, Doc, boolean][] = [
    ['an usta who already signs in', { userType: 'provider', providerStatus: 'pending_review' }, false],
    ['an approved usta', { userType: 'provider', providerStatus: 'approved', signupSource: 'provider_lead_form' }, false],
    ['a suspended usta', { userType: 'provider', providerStatus: 'suspended', signupSource: 'provider_lead_form' }, false],
    ['a customer', { userType: 'customer' }, false],
    ['a staff member', { userType: 'provider', providerStatus: 'pending_review', signupSource: 'provider_lead_form' }, true],
  ];
  for (const [name, user, staff] of cases) {
    it(`is told to sign in and is not changed: ${name}`, async () => {
      const token = await newLink();
      accounts.set('x', { uid: 'x', phoneNumber: PHONE, providerData: [] });
      store.set('users/x', { phoneNumber: PHONE, ...user });
      if (staff) store.set('staff/x', {});
      const before = JSON.stringify(store.get('users/x'));
      assert.equal((await open(token)).status, 'phone_has_account');
      assert.equal((await register(token)).status, 'phone_has_account');
      assert.equal(JSON.stringify(store.get('users/x')), before);
      assert.equal(accounts.get('x')!.password, undefined);
      assert.equal(accounts.size, 1);
    });
  }
});

describe('the account the application form opened', () => {
  it('gets the password and the typed e-mail, on the same uid', async () => {
    addFormAccount();
    const token = await newLink();
    assert.equal((await open(token)).status, 'ready');
    assert.equal((await register(token)).status, 'created');
    assert.equal(accounts.size, 1);
    assert.equal(accounts.get('form1')!.password, 'uzun-sifre-1');
    assert.equal(accounts.get('form1')!.email, 'ali@gmail.com');
    const profile = store.get('users/form1')!;
    assert.equal(profile.phoneVerified, true);
    assert.equal(profile.signupSource, 'provider_lead_form');
    assert.equal(profile.fullName, 'Ali Usta');
  });

  it('is left alone once somebody has signed in to it', async () => {
    addFormAccount({}, { metadata: { lastSignInTime: 'yesterday' } });
    assert.equal((await createSignupLinkForLead('lead1', 's')).reason, 'has_account');
  });

  it('can be saved again after a write that failed half way', async () => {
    addFormAccount();
    const token = await newLink();
    failProfileWrite = true;
    await assert.rejects(register(token), /Hesap açılamadı/);
    failProfileWrite = false;
    assert.equal((await register(token)).status, 'created');
    assert.equal(accounts.size, 1);
  });
});

describe('Google path', () => {
  it('adds the password to the same Google user and opens the usta profile', async () => {
    const token = await newLink();
    const session = addGoogleUser();
    assert.deepEqual(await call({ token, action: 'google' }, session), {
      ok: true,
      status: 'ready',
      email: 'ali@gmail.com',
    });
    assert.equal(profiles().length, 0, 'nothing is written before the password');
    assert.deepEqual(await googleRegister(token, session), { ok: true, status: 'created', email: 'ali@gmail.com' });
    assert.equal(accounts.size, 1);
    assert.equal(accounts.get('g1')!.password, 'uzun-sifre-1');
    assert.equal(accounts.get('g1')!.phoneNumber, PHONE);
    const profile = store.get('users/g1')!;
    assert.equal(profile.userType, 'provider');
    assert.equal(profile.providerStatus, 'pending_review');
    assert.equal(profile.phoneProvenBeforeEmail, false);
    assert.equal(store.get('provider_quick_leads/lead1')!.registeredUid, 'g1');
  });

  it('refuses a Google account that already has a profile or is staff', async () => {
    const token = await newLink();
    const session = addGoogleUser();
    store.set('users/g1', { userType: 'customer' });
    assert.equal((await call({ token, action: 'google' }, session)).status, 'email_has_account');
    assert.equal((await googleRegister(token, session)).status, 'email_has_account');
    assert.deepEqual(store.get('users/g1'), { userType: 'customer' });
    assert.equal(accounts.get('g1')!.password, undefined);
    store.delete('users/g1');
    store.set('staff/g1', {});
    assert.equal((await googleRegister(token, session)).status, 'email_has_account');
  });

  it('needs a real, verified Google session', async () => {
    const token = await newLink();
    await assert.rejects(call({ token, action: 'google' }), /Google girişi doğrulanamadı/);
    const password = { uid: 'p1', token: { email: 'a@gmail.com', email_verified: true, firebase: { sign_in_provider: 'password' } } };
    await assert.rejects(googleRegister(token, password), /Google girişi doğrulanamadı/);
  });

  it('takes over the form account when Google returns that same uid', async () => {
    addFormAccount({}, { providerData: [{ providerId: 'google.com' }], metadata: { lastSignInTime: 'now' }, emailVerified: true });
    // Firebase drops the phone from an unverified account on Google sign-in.
    delete accounts.get('form1')!.phoneNumber;
    // The link was sent before the Google sign-in happened.
    const session = googleSession('form1', 'formdaki@gmail.com');
    const token = 'abcdefghijklmnop';
    store.set(`provider_signup_links/${createHash('sha256').update(token).digest('hex')}`, {
      leadId: 'lead1',
      phone: PHONE,
      expiresAt: new Date(Date.now() + 60_000),
    });
    assert.equal((await call({ token, action: 'google' }, session)).status, 'ready');
    assert.equal((await googleRegister(token, session)).status, 'created');
    assert.equal(accounts.size, 1);
    assert.equal(accounts.get('form1')!.password, 'uzun-sifre-1');
  });

  it('moves the number when the person picks another Google account than the form e-mail', async () => {
    addFormAccount();
    const token = await newLink();
    const session = addGoogleUser('g1', 'gercek@gmail.com');
    assert.equal((await googleRegister(token, session)).status, 'created');
    assert.equal(accounts.get('g1')!.phoneNumber, PHONE);
    assert.equal(accounts.get('form1')!.phoneNumber, undefined);
    assert.equal(store.get('users/form1')!.providerStatus, 'duplicate');
    assert.equal(store.get('users/g1')!.providerStatus, 'pending_review');
  });
});
