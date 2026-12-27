import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

// In-memory Firestore and a fake SMS provider: nothing leaves the machine.
type Doc = Record<string, any>;
let store = new Map<string, Doc>();
let sent: { toPhones: string[]; message: string }[] = [];
let smsStatus = 'sent';
let accessCode = '00';

function ref(col: string, id: string): any {
  const path = `${col}/${id}`;
  return {
    id,
    get: async () => ({ id, exists: store.has(path), data: () => store.get(path) }),
    set: async (d: Doc) => {
      const old = store.get(path) ?? {};
      const out: Doc = { ...old };
      for (const [k, v] of Object.entries(d)) {
        out[k] = v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) ? { ...(old[k] ?? {}), ...v } : v;
      }
      store.set(path, out);
    },
    update: async (d: Doc) => void store.set(path, { ...(store.get(path) ?? {}), ...d }),
  };
}
function query(col: string, filters: [string, any][]): any {
  return {
    where: (f: string, _op: string, v: any) => query(col, [...filters, [f, v]]),
    limit: () => query(col, filters),
    get: async () => {
      const docs = [...store]
        .filter(([p, d]) => p.startsWith(`${col}/`) && filters.every(([f, v]) => d[f] === v))
        .map(([p, d]) => ({ id: p.split('/')[1], data: () => d }));
      return { empty: docs.length === 0, docs };
    },
  };
}
const db = {
  collection: (col: string) => ({ ...query(col, []), doc: (id: string) => ref(col, id) }),
  runTransaction: async (fn: (tx: any) => unknown) =>
    fn({ get: (r: any) => r.get(), set: (r: any, d: Doc) => r.set(d) }),
};
/* eslint-disable @typescript-eslint/no-var-requires */
require('../test_accounts/admin_sdk').adminFirestore = () => db;
const provider = require('../notifications/sms_provider');
provider.checkNetgsmAccess = async () => ({ ok: accessCode === '00', code: accessCode, senderFound: accessCode === '00' });
provider.sendInfoSmsBatch = async (p: { toPhones: string[]; message: string }) => {
  sent.push(p);
  return { status: smsStatus, jobId: smsStatus === 'sent' ? '99' : undefined };
};
let notified: { uid: string; options: Doc }[] = [];
let pushed: string[] = [];
let optedOut = new Set<string>();
require('../notifications/notification_engine').createNotificationForUser = async (
  uid: string,
  _event: string,
  _payload: Doc,
  options: Doc,
) => {
  if (optedOut.has(uid)) return null;
  notified.push({ uid, options });
  return options.notificationId;
};
require('../notifications/push_provider').sendPushToUser = async (uid: string) => {
  pushed.push(uid);
  return { status: uid === 'u1' ? 'sent' : 'no_token' };
};
const sms = require('./tax_info_sms') as typeof import('./tax_info_sms');
/* eslint-enable @typescript-eslint/no-var-requires */

/** 12:00 and 23:00 in Istanbul; SMS hours are 09:00-21:00. */
const NOON = Date.parse('2026-12-28T09:00:00Z');
const NIGHT = Date.parse('2026-12-28T20:00:00Z');

let nextPhone = 5321110000;
function usta(uid: string, user: Doc = {}, finance?: Doc) {
  nextPhone += 1;
  store.set(`users/${uid}`, { isProvider: true, providerStatus: 'approved', phoneNumber: `+90${nextPhone}`, ...user });
  if (finance) store.set(`providerFinancePrivate/${uid}`, finance);
}
const settings = (value: Doc) => store.set('system_settings/taxInfoSms', value);
const saved = () => store.get('system_settings/taxInfoSms') as Doc;

describe('tax and payment details SMS', () => {
  beforeEach(() => {
    store = new Map();
    sent = [];
    smsStatus = 'sent';
    accessCode = '00';
  });

  it('is the approved text, word for word', () => {
    assert.equal(
      sms.TAX_INFO_SMS,
      'Cleanza: Hesabinizda vergi ve odeme bilgisi (IBAN) eksik. Uygulamada Profil > Vergi & Odeme Bilgileri bolumunden tamamlayin. SMS istemezseniz 08503031235',
    );
  });

  it('does nothing until switched on, then only counts', async () => {
    usta('u1');
    assert.equal(await sms.runTaxInfoSms(NOON), null);
    settings({ enabled: true, uids: ['u1'] });
    const run = await sms.runTaxInfoSms(NOON);
    assert.deepEqual([run?.dryRun, run?.eligible, run?.status], [true, 1, 'counted']);
    assert.equal(sent.length, 0);
    assert.equal(saved().claimedAt, undefined);
    assert.equal(saved().enabled, false);
  });

  it('sends one request to the listed ustas and never runs again', async () => {
    usta('u1');
    usta('u2');
    usta('not-listed');
    settings({ enabled: true, dryRun: false, uids: ['u1', 'u2'] });
    assert.equal((await sms.runTaxInfoSms(NOON))?.status, 'sent');
    assert.equal(await sms.runTaxInfoSms(NOON + 600_000), null);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].toPhones.length, 2);
    assert.deepEqual(saved().claimedUids, ['u1', 'u2']);
    assert.equal(saved().lastRun.jobId, '99');
  });

  it('an unclear answer is never repeated', async () => {
    usta('u1');
    settings({ enabled: true, dryRun: false, uids: ['u1'] });
    smsStatus = 'unknown';
    assert.equal((await sms.runTaxInfoSms(NOON))?.status, 'unknown');
    assert.equal(await sms.runTaxInfoSms(NOON + 600_000), null);
    assert.equal(sent.length, 1);
  });

  it('a refused login sends nothing and keeps the attempt', async () => {
    usta('u1');
    settings({ enabled: true, dryRun: false, uids: ['u1'] });
    accessCode = '30';
    const run = await sms.runTaxInfoSms(NOON);
    assert.deepEqual(run?.netgsmAccess, { ok: false, code: '30', senderFound: false });
    assert.equal(sent.length, 0);
    assert.equal(saved().claimedAt, undefined);
    assert.equal(await sms.runTaxInfoSms(NOON + 600_000), null);
  });

  it('waits for 09:00-21:00', async () => {
    usta('u1');
    settings({ enabled: true, dryRun: false, uids: ['u1'] });
    await sms.runTaxInfoSms(NIGHT);
    assert.equal(sent.length, 0);
    await sms.runTaxInfoSms(NOON);
    assert.equal(sent.length, 1);
  });

  it('refuses a list longer than the approved one', async () => {
    const uids = Array.from({ length: 23 }, (_, i) => `u${i}`);
    uids.forEach((uid) => usta(uid));
    settings({ enabled: true, dryRun: false, uids });
    assert.equal((await sms.runTaxInfoSms(NOON))?.listOk, false);
    assert.equal(sent.length, 0);
  });

  it('leaves out everyone who should not get it', async () => {
    usta('ok', { phoneNumber: '+905329998877' }, { reviewStatus: 'draft' });
    usta('twin', { phoneNumber: '+905329998877' });
    usta('test', { isTestAccount: true });
    usta('closed', { providerStatus: 'suspended', isProviderApproved: true });
    usta('inactive', { isActive: false });
    usta('pending', { providerStatus: 'pending' });
    usta('optout', { outreachOptOut: true });
    usta('filled', {}, { reviewStatus: 'pending_document_review' });
    usta('done', {}, { reviewStatus: 'approved_for_invoice' });
    usta('landline', { phoneNumber: '+902321112233' });
    const uids = ['ok', 'twin', 'test', 'closed', 'inactive', 'pending', 'optout', 'filled', 'done', 'landline', 'gone'];
    settings({ enabled: true, uids });
    const run = await sms.runTaxInfoSms(NOON);
    assert.equal(run?.eligible, 1);
    assert.deepEqual(run?.skipped, {
      same_phone: 1,
      test: 1,
      closed: 2,
      not_approved: 1,
      opt_out: 1,
      already_filled: 2,
      no_phone: 1,
      no_account: 1,
    });
  });
});

describe('the same reminder as app notification and e-mail', () => {
  const reminder = (value: Doc) => store.set('system_settings/taxInfoReminder', value);
  beforeEach(() => {
    store = new Map();
    sent = [];
    notified = [];
    pushed = [];
    optedOut = new Set();
    usta('u1');
    usta('u2');
    usta('off');
    usta('filled', {}, { reviewStatus: 'approved_for_invoice' });
  });

  it('counts first and sends nothing', async () => {
    reminder({ enabled: true, uids: ['u1', 'u2', 'filled'] });
    const run = await sms.runTaxInfoReminder(NOON);
    assert.deepEqual([run?.status, run?.eligible], ['counted', 2]);
    assert.deepEqual([notified.length, pushed.length], [0, 0]);
    assert.equal(await sms.runTaxInfoReminder(NOON + 600_000), null);
  });

  it('goes out once, never as SMS, and respects switched-off notifications', async () => {
    optedOut.add('off');
    reminder({ enabled: true, dryRun: false, uids: ['u1', 'u2', 'off', 'filled'] });
    const run = await sms.runTaxInfoReminder(NOON);
    assert.deepEqual([run?.notified, run?.push], [2, { sent: 1, no_token: 1, failed: 0 }]);
    assert.deepEqual(pushed, ['u1', 'u2']);
    for (const n of notified) assert.deepEqual(n.options.channelAllowlist, ['inApp', 'email']);
    assert.equal(sent.length, 0);
    assert.equal(await sms.runTaxInfoReminder(NOON + 600_000), null);
  });

  it('waits for 09:00-21:00', async () => {
    reminder({ enabled: true, dryRun: false, uids: ['u1'] });
    await sms.runTaxInfoReminder(NIGHT);
    assert.equal(notified.length, 0);
    await sms.runTaxInfoReminder(NOON);
    assert.equal(notified.length, 1);
  });
});
