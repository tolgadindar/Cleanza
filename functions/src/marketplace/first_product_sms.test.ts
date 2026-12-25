import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

// In-memory Firestore and a fake SMS provider: nothing leaves the machine.
type Doc = Record<string, any>;
let store = new Map<string, Doc>();
let sent: { toPhone: string; message: string }[] = [];
let smsStatus = 'sent';

function ref(col: string, id: string): any {
  const path = `${col}/${id}`;
  return {
    id,
    get: async () => ({ id, exists: store.has(path), data: () => store.get(path) }),
    set: async (d: Doc) => {
      const old = store.get(path) ?? {};
      const out: Doc = { ...old };
      for (const [k, v] of Object.entries(d)) {
        out[k] = v && typeof v === 'object' && !(v instanceof Date) ? { ...(old[k] ?? {}), ...v } : v;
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
require('../notifications/sms_provider').sendSmsNotification = async (p: { toPhone: string; message: string }) => {
  if (smsStatus === 'sent') sent.push(p);
  return { status: smsStatus };
};
const sms = require('./first_product_sms') as typeof import('./first_product_sms');
const { SMS_MAX_CHARS } = require('./provider_document_nudge');
/* eslint-enable @typescript-eslint/no-var-requires */

/** 12:00 and 23:00 in Istanbul; SMS hours are 09:00-21:00. */
const NOON = Date.parse('2026-12-11T09:00:00Z');
const NIGHT = Date.parse('2026-12-11T20:00:00Z');

const FINANCE = {
  legalStatus: 'PRIVATE_COMPANY',
  reviewStatus: 'approved_for_invoice',
  registeredTitle: 'Ali Usta Elektrik',
  taxOffice: 'Bornova',
  taxNumber: '1234567890',
  iban: 'TR000000000000000000000001',
  verifiedAddress: 'Bornova, İzmir',
  email: 'ali@example.org',
  phoneNumber: '+905321112233',
};
const USER = { isProvider: true, providerStatus: 'approved', phoneNumber: '+905321112233', email: 'ali@example.org' };

function usta(uid: string, user: Doc = {}, finance: Doc = {}) {
  store.set(`users/${uid}`, { ...USER, ...user });
  store.set(`providerFinancePrivate/${uid}`, { ...FINANCE, ...finance });
}
const settings = (value: Doc) => store.set('system_settings/firstProductSms', value);
const lastRun = () => store.get('system_settings/firstProductSms')?.lastRun;

describe('"add your first product" SMS', () => {
  beforeEach(() => {
    store = new Map();
    sent = [];
    smsStatus = 'sent';
  });

  it('is the approved text and fits one SMS', () => {
    assert.equal(sms.FIRST_PRODUCT_SMS, "Cleanza: Hesabiniz onaylandi. Ilk urununuzu uygulamada Urunlerim'den ekleyin.");
    assert.ok(sms.FIRST_PRODUCT_SMS.length <= SMS_MAX_CHARS);
  });

  it('does nothing until it is switched on', async () => {
    usta('u1');
    assert.equal(await sms.runFirstProductSms(NOON), null);
    settings({ enabled: false, dryRun: false });
    assert.equal(await sms.runFirstProductSms(NOON), null);
    assert.equal(sent.length, 0);
  });

  it('switched on, it only counts until dryRun is turned off', async () => {
    usta('u1');
    settings({ enabled: true });
    const run = await sms.runFirstProductSms(NOON);
    assert.deepEqual([run?.dryRun, run?.eligible, run?.sent], [true, 1, 0]);
    assert.equal(sent.length, 0);
    assert.equal(lastRun().eligible, 1);
    assert.equal(store.get('providerFinancePrivate/u1')?.firstProductSms, undefined);
  });

  it('sends once, and never again', async () => {
    usta('u1');
    settings({ enabled: true, dryRun: false });
    assert.equal((await sms.runFirstProductSms(NOON))?.sent, 1);
    assert.deepEqual(sent, [{ toPhone: '+905321112233', message: sms.FIRST_PRODUCT_SMS }]);
    const again = await sms.runFirstProductSms(NOON + 3_600_000);
    assert.deepEqual([again?.sent, again?.skipped], [0, { already_sent: 1 }]);
    assert.equal(sent.length, 1);
  });

  it('a failed send is not repeated either', async () => {
    usta('u1');
    settings({ enabled: true, dryRun: false });
    smsStatus = 'failed';
    assert.equal((await sms.runFirstProductSms(NOON))?.sent, 0);
    assert.equal(store.get('providerFinancePrivate/u1')?.firstProductSms.status, 'failed');
    smsStatus = 'sent';
    assert.equal((await sms.runFirstProductSms(NOON + 3_600_000))?.sent, 0);
  });

  it('waits for 09:00-21:00', async () => {
    usta('u1');
    settings({ enabled: true, dryRun: false });
    const night = await sms.runFirstProductSms(NIGHT);
    assert.deepEqual([night?.eligible, night?.sent], [1, 0]);
    assert.equal((await sms.runFirstProductSms(NOON))?.sent, 1);
  });

  it('only an approved usta with an invoice-approved profile and no product', async () => {
    usta('ok');
    usta('pending', { providerStatus: 'pending' });
    usta('suspended', { providerStatus: 'suspended', isProviderApproved: true });
    usta('voucher', {}, { reviewStatus: 'approved_for_expense_voucher' });
    usta('incomplete', {}, { taxNumber: '' });
    usta('seller');
    store.set('productListings/p1', { providerId: 'seller', status: 'rejected' });
    usta('optout', { outreachOptOut: true });
    usta('test', { isTestAccount: true });
    usta('testfinance', {}, { isTestData: true });
    usta('nophone', { phoneNumber: '' });
    settings({ enabled: true, dryRun: false });
    const run = await sms.runFirstProductSms(NOON);
    assert.equal(run?.sent, 1);
    assert.deepEqual(sent.map((s) => s.toPhone), ['+905321112233']);
    assert.equal(store.get('providerFinancePrivate/ok')?.firstProductSms.status, 'sent');
    assert.deepEqual(run?.skipped, { not_approved: 3, has_listing: 1, opt_out: 1, test: 2, no_phone: 1 });
  });
});
