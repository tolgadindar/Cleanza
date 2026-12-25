import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import * as adminSdk from 'firebase-admin';

// In-memory Firestore + Auth. The Google-sign-in side of the promise (same uid,
// phone dropped from an unverified account) is Firebase behaviour, checked
// against the Auth emulator when this was written, not re-modelled here.
type Doc = Record<string, unknown>;
const DEL = '__delete__';
let store = new Map<string, Doc>();
let accounts = new Map<string, Record<string, any>>();
let autoId = 0;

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
    set: async (d: Doc, o?: { merge?: boolean }) => write(path, d, o?.merge === true),
    update: async (d: Doc) => write(path, d, true),
    delete: async () => void store.delete(path),
  };
}
function query(col: string, filters: [string, unknown][], max: number): any {
  return {
    where: (f: string, _op: string, v: unknown) => query(col, [...filters, [f, v]], max),
    limit: (n: number) => query(col, filters, n),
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
  collection: (col: string) => ({
    ...query(col, [], 1000),
    doc: (id?: string) => ref(col, id ?? `auto${++autoId}`),
    add: async (d: Doc) => {
      const r = ref(col, `auto${++autoId}`);
      await r.set(d);
      return r;
    },
  }),
  runTransaction: async (fn: (tx: any) => unknown) =>
    fn({ get: (r: any) => r.get(), set: (r: any, d: Doc, o: any) => r.set(d, o) }),
  batch: () => {
    const ops: (() => Promise<void>)[] = [];
    return {
      set: (r: any, d: Doc, o: any) => ops.push(() => r.set(d, o)),
      delete: (r: any) => ops.push(() => r.delete()),
      commit: async () => {
        for (const op of ops) await op();
      },
    };
  },
};

function authError(code: string) {
  return Object.assign(new Error(code), { code });
}
function findBy(field: string, value: unknown) {
  const found = [...accounts.values()].find((a) => a[field] === value);
  if (!found) throw authError('auth/user-not-found');
  return found;
}
function assertFree(uid: string, data: Record<string, unknown>) {
  for (const a of accounts.values()) {
    if (a.uid === uid) continue;
    if (data.email && a.email === data.email) throw authError('auth/email-already-exists');
    if (data.phoneNumber && a.phoneNumber === data.phoneNumber) throw authError('auth/phone-number-already-exists');
  }
}
const auth = {
  createUser: async (data: Record<string, any>) => {
    const uid = data.uid ?? `uid${++autoId}`;
    assertFree(uid, data);
    const record = { ...data, uid };
    accounts.set(uid, record);
    return record;
  },
  updateUser: async (uid: string, data: Record<string, any>) => {
    assertFree(uid, data);
    const record = { ...accounts.get(uid)!, ...data };
    if (data.phoneNumber === null) delete record.phoneNumber;
    accounts.set(uid, record);
    return record;
  },
  deleteUser: async (uid: string) => void accounts.delete(uid),
  getUser: async (uid: string) => findBy('uid', uid),
  getUserByEmail: async (email: string) => findBy('email', email),
  getUserByPhoneNumber: async (phone: string) => findBy('phoneNumber', phone),
  createCustomToken: async (uid: string) => `token:${uid}`,
};

const FieldValue = { serverTimestamp: () => new Date(), delete: () => DEL, increment: (n: number) => n };
Object.defineProperty(require('firebase-admin'), 'firestore', {
  configurable: true,
  get: () => Object.assign(() => db, { FieldValue, Timestamp: { fromMillis: (ms: number) => ms } }),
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
const submit = (data: Doc, from = `10.0.0.${++ip}`) =>
  submitProviderQuickLeadHandler({
    data: { fullName: 'Ali Usta', trades: ['Elektrik'], ...data },
    rawRequest: { ip: from },
  });

async function smsSignIn(phone: string, extra: Doc = {}) {
  store.set(`phoneOtpChallenges/${phone}`, {
    codeHash: createHash('sha256').update(`${phone}:123456`).digest('hex'),
    attempts: 0,
    expiresAt: { toMillis: () => Date.now() + 60_000 },
  });
  return verifyPhoneOtpHandler({ data: { phone, code: '123456', role: 'provider', ...extra } });
}

const PHONE = '+905551110001';
const users = () => [...store].filter(([p]) => p.startsWith('users/'));
const lead = () => [...store].find(([p]) => p.startsWith('provider_quick_leads/'))![1];

beforeEach(() => {
  store = new Map();
  accounts = new Map();
});

describe('usta form = account', () => {
  it('accepts real addresses only', () => {
    assert.equal(normalizeEmail('  Ali.Usta@Gmail.com '), 'ali.usta@gmail.com');
    for (const bad of ['', 'ali', 'ali@', 'ali@gmail', 'a li@gmail.com', 7, undefined]) {
      assert.equal(normalizeEmail(bad), '');
    }
  });

  it('opens a pending, unverified, passwordless usta account and links the lead', async () => {
    const res = await submit({ phone: PHONE, email: 'ali@gmail.com' });
    assert.equal(res.accountReady, true);
    assert.equal(accounts.size, 1);
    const [account] = accounts.values();
    assert.equal(account.email, 'ali@gmail.com');
    assert.equal(account.phoneNumber, PHONE);
    assert.equal(account.emailVerified, false);
    assert.equal(account.password, undefined);
    const profile = store.get(`users/${account.uid}`)!;
    assert.equal(profile.userType, 'provider');
    assert.equal(profile.providerStatus, 'pending_review');
    assert.equal(profile.phoneVerified, false);
    assert.equal(profile.isProviderApproved, undefined);
    assert.equal(lead().registeredUid, account.uid);
    // The public form never hands out a session.
    assert.deepEqual(Object.keys(res).sort(), ['accountReady', 'duplicate', 'leadId']);
  });

  it('never opens a second account for the same phone or e-mail', async () => {
    await submit({ phone: PHONE, email: 'ali@gmail.com' });
    await submit({ phone: PHONE, email: 'ali@gmail.com' });
    await submit({ phone: PHONE, email: 'baska@gmail.com' });
    await submit({ phone: '+905551110099', email: 'ali@gmail.com' });
    assert.equal(accounts.size, 1);
    assert.equal(users().length, 1);
  });

  it('opens the account when an older lead is sent again with an e-mail', async () => {
    await submit({ phone: PHONE });
    assert.equal(accounts.size, 0, 'no account without an e-mail');
    await submit({ phone: PHONE, email: 'ali@gmail.com' });
    assert.equal(accounts.size, 1);
  });

  for (const [label, profile, isStaff] of [
    ['customer', { userType: 'customer' }, false],
    ['staff', { userType: 'provider' }, true],
  ] as const) {
    it(`gives a ${label} account no usta role and writes nothing on it`, async () => {
      accounts.set('x', { uid: 'x', email: 'ali@gmail.com' });
      store.set('users/x', { ...profile });
      if (isStaff) store.set('staff/x', { active: true });
      await submit({ phone: PHONE, email: 'ali@gmail.com' });
      assert.equal(accounts.size, 1);
      assert.deepEqual(store.get('users/x'), { ...profile });
      assert.equal(lead().status, 'new');
      assert.equal(lead().accountUid, 'x');
    });
  }

  it('opens no account for internal or test domains', async () => {
    const res = await submit({ phone: PHONE, email: 'biri@cleanza.com.tr' });
    assert.equal(res.accountReady, false);
    assert.equal(accounts.size, 0);
  });

  it('rejects a broken e-mail and limits one caller per hour', async () => {
    await assert.rejects(submit({ phone: PHONE, email: 'ali@' }), /e-posta/);
    for (let i = 0; i < 10; i++) {
      await submit({ phone: `+9055511100${10 + i}`, email: `u${i}@gmail.com` }, '9.9.9.9');
    }
    await assert.rejects(submit({ phone: PHONE, email: 'son@gmail.com' }, '9.9.9.9'), /Çok fazla istek/);
  });
});

describe('SMS sign-in on a form account', () => {
  it('signs into the same account and keeps the e-mail the person typed again', async () => {
    await submit({ phone: PHONE, email: 'ali@gmail.com' });
    const [uid] = accounts.keys();
    const res = await smsSignIn(PHONE, { email: 'ali@gmail.com' });
    assert.equal(res.customToken, `token:${uid}`);
    assert.equal(accounts.get(uid)!.email, 'ali@gmail.com');
    assert.equal(store.get(`users/${uid}`)!.phoneVerified, true);
  });

  it('replaces an e-mail the number owner did not type', async () => {
    await submit({ phone: PHONE, email: 'yabanci@gmail.com' });
    const [uid] = accounts.keys();
    await smsSignIn(PHONE, { email: 'sahibi@gmail.com' });
    assert.equal(accounts.get(uid)!.email, 'sahibi@gmail.com');
    assert.equal(store.get(`users/${uid}`)!.email, 'sahibi@gmail.com');
  });

  it('removes it when an older app sends no e-mail, keeping the uid and phone', async () => {
    await submit({ phone: PHONE, email: 'yabanci@gmail.com' });
    const [uid] = accounts.keys();
    const res = await smsSignIn(PHONE);
    assert.equal(res.customToken, `token:${uid}`);
    assert.equal(accounts.get(uid)!.email, undefined);
    assert.equal(accounts.get(uid)!.phoneNumber, PHONE);
    assert.equal(store.get(`users/${uid}`)!.email, undefined);
  });

  it('leaves the e-mail of an already proven account alone', async () => {
    await submit({ phone: PHONE, email: 'ali@gmail.com' });
    const [uid] = accounts.keys();
    await smsSignIn(PHONE, { email: 'ali@gmail.com' });
    await smsSignIn(PHONE, { email: 'baska@gmail.com' });
    assert.equal(accounts.get(uid)!.email, 'ali@gmail.com');
  });

  it('opens nothing when the typed e-mail belongs to another account', async () => {
    accounts.set('g', { uid: 'g', email: 'ali@gmail.com' });
    await assert.rejects(smsSignIn(PHONE, { email: 'ali@gmail.com' }), /zaten bir hesap var/);
    assert.equal(accounts.size, 1);
  });

  it('gives a phone-only sign-up the typed e-mail', async () => {
    await smsSignIn(PHONE, { email: 'yeni@gmail.com' });
    const [account] = accounts.values();
    assert.equal(account.email, 'yeni@gmail.com');
    assert.equal(store.get(`users/${account.uid}`)!.email, 'yeni@gmail.com');
  });
});

describe('own phone, someone else e-mail', () => {
  /** What Firebase does when the address owner signs in with Google. */
  function emailOwnerSignsInWithGoogle(uid: string) {
    const record = accounts.get(uid)!;
    delete record.phoneNumber;
    record.emailVerified = true;
    record.providerData = [{ providerId: 'google.com' }];
  }
  async function verifyInSession(uid: string, phone: string, signInProvider: string) {
    store.set(`phoneOtpChallenges/${phone}`, {
      codeHash: createHash('sha256').update(`${phone}:123456`).digest('hex'),
      attempts: 0,
      expiresAt: { toMillis: () => Date.now() + 60_000 },
    });
    return verifyPhoneOtpHandler({
      data: { phone, code: '123456' },
      auth: { uid, token: { firebase: { sign_in_provider: signInProvider } } },
    });
  }

  it('the earlier number no longer opens the account once Google proved the e-mail', async () => {
    await submit({ phone: PHONE, email: 'kurban@gmail.com' });
    const [uid] = accounts.keys();
    await smsSignIn(PHONE, { email: 'kurban@gmail.com' });
    emailOwnerSignsInWithGoogle(uid);
    await assert.rejects(smsSignIn(PHONE, { email: 'kurban@gmail.com' }), /telefonunuzu bir kez daha/);
    assert.equal(store.get(`users/${uid}`)!.phoneVerified, false);
  });

  it('verifying from the Google session restores SMS sign-in; an SMS session cannot', async () => {
    await submit({ phone: PHONE, email: 'ali@gmail.com' });
    const [uid] = accounts.keys();
    await smsSignIn(PHONE, { email: 'ali@gmail.com' });
    emailOwnerSignsInWithGoogle(uid);
    await verifyInSession(uid, PHONE, 'custom');
    assert.equal(store.get(`users/${uid}`)!.phoneProvenBeforeEmail, true);
    await verifyInSession(uid, PHONE, 'google.com');
    const res = await smsSignIn(PHONE, { email: 'ali@gmail.com' });
    assert.equal(res.customToken, `token:${uid}`);
  });

  it('confirming a different number drops the earlier claim', async () => {
    await submit({ phone: PHONE, email: 'kurban@gmail.com' });
    const [uid] = accounts.keys();
    await smsSignIn(PHONE, { email: 'kurban@gmail.com' });
    emailOwnerSignsInWithGoogle(uid);
    await verifyInSession(uid, '+905551110077', 'google.com');
    const claims = [...store]
      .filter(([p, d]) => p.startsWith('phone_identity_claims/') && d.uid === uid)
      .map(([, d]) => d.phoneLast4);
    assert.deepEqual(claims, ['0077']);
  });
});

describe('the number is proven elsewhere', () => {
  it('another usta account verifying it sets the unused form account aside', async () => {
    await submit({ phone: PHONE, email: 'eski@gmail.com' });
    const [formUid] = accounts.keys();
    accounts.set('g', { uid: 'g', email: 'yeni@gmail.com' });
    store.set('users/g', { userType: 'provider' });
    store.set(`phoneOtpChallenges/${PHONE}`, {
      codeHash: createHash('sha256').update(`${PHONE}:123456`).digest('hex'),
      attempts: 0,
      expiresAt: { toMillis: () => Date.now() + 60_000 },
    });
    await verifyPhoneOtpHandler({ data: { phone: PHONE, code: '123456' }, auth: { uid: 'g', token: {} } });
    assert.equal(accounts.get(formUid)!.phoneNumber, undefined);
    assert.equal(store.get(`users/${formUid}`)!.providerStatus, 'duplicate');
    assert.equal(store.get(`users/${formUid}`)!.duplicateOfUid, 'g');
  });

  it('does not shut its owner out of the customer flow', async () => {
    await submit({ phone: PHONE, email: 'yabanci@gmail.com' });
    store.set(`phoneOtpChallenges/${PHONE}`, {
      codeHash: createHash('sha256').update(`${PHONE}:123456`).digest('hex'),
      attempts: 0,
      expiresAt: { toMillis: () => Date.now() + 60_000 },
    });
    const res = await verifyPhoneOtpHandler({ data: { phone: PHONE, code: '123456' } });
    assert.ok(res.customToken);
    assert.equal(accounts.size, 2);
  });
});
