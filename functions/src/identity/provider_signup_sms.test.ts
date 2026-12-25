import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

// In-memory Firestore + Auth and a fake SMS provider: nothing leaves the machine.
type Doc = Record<string, any>;
let store = new Map<string, Doc>();
let sent: { toPhone: string; message: string }[] = [];
let smsStatus = 'sent';

function merge(into: Doc, from: Doc): Doc {
  const out: Doc = { ...into };
  for (const [k, v] of Object.entries(from)) {
    const plain = v && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v);
    out[k] = plain ? merge(out[k] ?? {}, v) : v;
  }
  return out;
}
function ref(col: string, id: string): any {
  const path = `${col}/${id}`;
  return {
    id,
    get: async () => ({ id, exists: store.has(path), data: () => store.get(path) }),
    set: async (d: Doc, o?: { merge?: boolean }) => {
      store.set(path, o?.merge ? merge(store.get(path) ?? {}, d) : d);
    },
  };
}
function query(col: string, filters: [string, string, any][], newestFirst: boolean): any {
  return {
    where: (f: string, op: string, v: any) => query(col, [...filters, [f, op, v]], newestFirst),
    orderBy: () => query(col, filters, true),
    limit: () => query(col, filters, newestFirst),
    get: async () => {
      let rows = [...store].filter(
        ([p, d]) =>
          p.startsWith(`${col}/`) && filters.every(([f, op, v]) => (op === '>=' ? d[f] >= v : d[f] === v)),
      );
      if (newestFirst) rows = rows.sort((a, b) => +b[1].createdAt - +a[1].createdAt);
      const docs = rows.map(([p, d]) => ({ id: p.split('/')[1], data: () => d }));
      return { empty: docs.length === 0, docs, size: docs.length };
    },
  };
}
const db = {
  collection: (col: string) => ({ ...query(col, [], false), doc: (id?: string) => ref(col, id ?? `auto${store.size}`) }),
  runTransaction: async (fn: (tx: any) => unknown) =>
    fn({ get: (r: any) => r.get(), set: (r: any, d: Doc, o: any) => r.set(d, o) }),
};
const notFound = async () => {
  throw Object.assign(new Error('auth/user-not-found'), { code: 'auth/user-not-found' });
};
let authAccounts: Doc[] = [];
const find = (field: string, value: unknown) => {
  const found = authAccounts.find((a) => a[field] === value);
  return found ? Promise.resolve(found) : notFound();
};
const auth = {
  getUser: (uid: string) => find('uid', uid),
  getUserByEmail: (email: string) => find('email', email),
  getUserByPhoneNumber: (phone: string) => find('phoneNumber', phone),
};

const FieldValue = { serverTimestamp: () => new Date(), delete: () => undefined, increment: (n: number) => n };
Object.defineProperty(require('firebase-admin'), 'firestore', {
  configurable: true,
  get: () => Object.assign(() => db, { FieldValue }),
});
Object.defineProperty(require('firebase-admin'), 'auth', { configurable: true, get: () => () => auth });
require('../test_accounts/admin_sdk').adminFirestore = () => db;
require('firebase-admin/firestore').FieldValue.serverTimestamp = FieldValue.serverTimestamp;
require('../notifications/sms_provider').sendSmsNotification = async (p: { toPhone: string; message: string }) => {
  if (smsStatus === 'sent') sent.push(p);
  return { status: smsStatus };
};

/* eslint-disable @typescript-eslint/no-var-requires */
const {
  planSignupSms,
  queueSignupSmsForApplication,
  sendProviderSignupSmsHandler,
  sendQueuedSignupSms,
  signupSmsText,
} = require('./provider_signup_sms');
const { SMS_MAX_CHARS } = require('../marketplace/provider_document_nudge');
/* eslint-enable @typescript-eslint/no-var-requires */

/** 12:00 in Istanbul; SMS hours are 09:00-21:00. */
const NOON = Date.parse('2026-12-11T09:00:00Z');
const NIGHT = Date.parse('2026-12-11T20:00:00Z');
const URL = 'https://cleanza-app-35ca2.web.app/u#abcdefghijklmnop';

function lead(id: string, phone: string, extra: Doc = {}) {
  store.set(`provider_quick_leads/${id}`, {
    fullName: 'Ali Usta',
    phone,
    status: 'new',
    createdAt: new Date(NOON - 60_000),
    ...extra,
  });
}
const staffCall = (data: Doc = {}) => sendProviderSignupSmsHandler({ data, auth: { uid: 'boss', token: {} } });

beforeEach(() => {
  store = new Map();
  authAccounts = [];
  sent = [];
  smsStatus = 'sent';
  store.set('staff/boss', { employmentStatus: 'active', isProtectedSuperAdmin: true });
});

describe('SMS text', () => {
  it('fits in one SMS and carries the link', () => {
    const text = signupSmsText('Abdurrahman', URL);
    assert.ok(text.length <= SMS_MAX_CHARS, `${text.length}`);
    assert.equal(text, `Cleanza: Merhaba Abdurrahman, usta başvurunuz alınmıştır. Devam etmek için tıklayın: ${URL}`);
  });
  it('drops a very long name rather than the link', () => {
    const text = signupSmsText('A'.repeat(40), URL);
    assert.ok(text.length <= SMS_MAX_CHARS);
    assert.ok(text.endsWith(URL));
    assert.ok(!text.includes('AAAA'));
  });
});

describe('who gets it', () => {
  it('counts each number once and leaves out accounts, tests and opt-outs', async () => {
    lead('a', '+905551110001');
    lead('a2', '+905551110001');
    lead('b', '+905551110002');
    lead('test', '+905551110003', { isTestData: true });
    lead('stop', '+905551110004', { followUp: { optOut: true } });
    lead('has', '+905551110005');
    authAccounts.push({ uid: 'x', phoneNumber: '+905551110005' });
    lead('bad', '123');
    const plan = await planSignupSms(NOON);
    assert.equal(plan.applications, 7);
    assert.equal(plan.targets.length, 2);
    assert.deepEqual(plan.skipped, { no_phone: 1, test: 1, opt_out: 1, has_account: 1 });
  });
});

describe('staff send', () => {
  it('only counts by default and writes nothing', async () => {
    lead('a', '+905551110001');
    const before = JSON.stringify([...store]);
    const res = await staffCall();
    assert.equal(res.dryRun, true);
    assert.equal(res.eligible, 1);
    assert.equal(sent.length, 0);
    assert.equal(JSON.stringify([...store]), before);
  });

  it('sends once a day, at most three times', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: NOON });
    lead('a', '+905551110001');
    assert.equal((await staffCall({ dryRun: false })).sent, 1);
    assert.match(sent[0].message, /\/u#[A-Za-z0-9_-]{16}$/);
    assert.equal(store.get('provider_quick_leads/a')!.documentNudge.state, 'done', 'the older SMS stands down');
    assert.equal((await staffCall({ dryRun: false })).sent, 0);
    for (let day = 1; day <= 4; day += 1) {
      t.mock.timers.setTime(NOON + day * 25 * 60 * 60 * 1000);
      await staffCall({ dryRun: false });
    }
    assert.equal(sent.length, 3);
    assert.equal((await staffCall()).skipped.limit_reached, 1);
  });

  it('does not use up a turn when the SMS never left', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: NOON });
    lead('a', '+905551110001');
    smsStatus = 'config_missing';
    assert.equal((await staffCall({ dryRun: false })).failed, 1);
    const [state] = [...store].filter(([p]) => p.startsWith('provider_signup_sms/'));
    assert.equal(state[1].count, 0);
  });

  it('does not send at night', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: NIGHT });
    lead('a', '+905551110001');
    await assert.rejects(staffCall({ dryRun: false }), /09\.00 ile 21\.00/);
    assert.equal(sent.length, 0);
  });

  it('is closed to everyone but staff', async () => {
    await assert.rejects(sendProviderSignupSmsHandler({ data: {} }), /Giriş gerekli/);
    await assert.rejects(sendProviderSignupSmsHandler({ data: {}, auth: { uid: 'stranger', token: {} } }), /Personel/);
  });
});

describe('new applications', () => {
  it('sends nothing until staff switch it on', async () => {
    lead('a', '+905551110001');
    await queueSignupSmsForApplication('a', NOON);
    assert.equal(sent.length, 0);
    assert.equal(store.get('provider_quick_leads/a')!.documentNudge, undefined);
  });

  it('sends at once in SMS hours', async () => {
    store.set('system_settings/providerSignupSms', { enabled: true });
    lead('a', '+905551110001');
    await queueSignupSmsForApplication('a', NOON);
    assert.equal(sent.length, 1);
  });

  it('keeps a night application for the morning', async () => {
    store.set('system_settings/providerSignupSms', { enabled: true });
    lead('a', '+905551110001', { createdAt: new Date(NIGHT) });
    await queueSignupSmsForApplication('a', NIGHT);
    assert.equal(sent.length, 0);
    assert.equal(await sendQueuedSignupSms(NIGHT), 0);
    assert.equal(await sendQueuedSignupSms(NIGHT + 14 * 60 * 60 * 1000), 1);
    assert.equal(await sendQueuedSignupSms(NIGHT + 15 * 60 * 60 * 1000), 0);
  });
});
