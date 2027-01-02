import { strict as assert } from 'node:assert';
import { beforeEach, describe, it } from 'node:test';

const store = new Map<string, Record<string, unknown>>();
/* eslint-disable @typescript-eslint/no-var-requires */
const admin = require('firebase-admin');
const fakeDb = {
  collection: (name: string) => ({
    doc: (id: string) => ({
      get: async () => ({ exists: store.has(`${name}/${id}`), data: () => store.get(`${name}/${id}`) }),
      set: async (data: Record<string, unknown>) =>
        void store.set(`${name}/${id}`, { ...store.get(`${name}/${id}`), ...data }),
    }),
  }),
};
const firestore = Object.assign(() => fakeDb, { FieldValue: { serverTimestamp: () => 'now' } });
Object.defineProperty(admin, 'firestore', { value: firestore, configurable: true });
const alerts: { title: string; body: string }[] = [];
require('./staff_alert').notifyStaffOfEvent = async (title: string, body: string) => void alerts.push({ title, body });

const alert = require('./provider_submission_alert') as typeof import('./provider_submission_alert');
const { saveProviderFinanceProfileHandler } =
  require('../payments/provider_finance_profile') as typeof import('../payments/provider_finance_profile');
/* eslint-enable @typescript-eslint/no-var-requires */

const MIN = 60_000;
const T = Date.parse('2026-12-29T12:00:00Z');
const doc = (ms: number, status = 'pending') => ({ status, uploadedAt: { toMillis: () => ms } });
const usta = (verificationDocuments: Record<string, unknown>, extra = {}) =>
  ({ displayName: 'Mehmet Kaya', verificationDocuments, ...extra });

beforeEach(() => {
  store.clear();
  alerts.length = 0;
});

describe('documents handed in', () => {
  it('announces the first upload with its Turkish name', async () => {
    await alert.notifyStaffOfProviderDocuments('u1', { displayName: 'Mehmet Kaya' }, usta({ identity_document: doc(T) }));
    assert.deepEqual(alerts, [{ title: 'Usta belge yükledi', body: 'Mehmet Kaya: Kimlik Belgesi' }]);
  });

  it('stays quiet for the rest of one sitting, speaks again for a later upload', () => {
    const first = { identity_document: doc(T) };
    const next = (ms: number) => alert.documentsToAnnounce(usta(first), usta({ ...first, criminal_record_document: doc(ms) }));
    assert.deepEqual(next(T + 5 * MIN), []);
    assert.deepEqual(next(T + 31 * MIN), ['Adli Sicil Kaydı']);
  });

  it('announces a rejected document that is uploaded again', () => {
    assert.deepEqual(
      alert.documentsToAnnounce(usta({ identity_document: doc(T, 'rejected') }), usta({ identity_document: doc(T + MIN) })),
      ['Kimlik Belgesi'],
    );
  });

  it('ignores other profile saves, staff decisions and test accounts', () => {
    const waiting = usta({ identity_document: doc(T) });
    assert.deepEqual(alert.documentsToAnnounce(waiting, { ...waiting, city: 'İzmir' }), []);
    assert.deepEqual(alert.documentsToAnnounce(waiting, usta({ identity_document: doc(T, 'approved') })), []);
    assert.deepEqual(alert.documentsToAnnounce({}, {}), []);
    assert.deepEqual(alert.documentsToAnnounce({}, { ...waiting, isTestData: true }), []);
    assert.deepEqual(alert.documentsToAnnounce({}, { ...waiting, isTestAccount: true }), []);
  });
});

describe('IBAN and tax details handed in', () => {
  const complete = {
    legalStatus: 'PRIVATE_COMPANY', registeredTitle: 'Kaya Elektrik', taxOffice: 'Konak', taxNumber: '1234567890',
    iban: 'TR330006100519786457841326', verifiedAddress: 'İzmir', email: 'a@example.com', phoneNumber: '05000000000',
  };
  const save = (data: Record<string, unknown>) =>
    saveProviderFinanceProfileHandler({ auth: { uid: 'u1' }, data } as never);

  it('alerts once per review, again after a decision, never with the IBAN in the text', async () => {
    store.set('users/u1', { displayName: 'Mehmet Kaya', isProviderApproved: true });
    await save({ ...complete, iban: '' });
    assert.equal(alerts.length, 0, 'an incomplete form is not in front of staff yet');
    await save(complete);
    await save({ ...complete, taxOffice: 'Bornova' });
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].title, 'Usta ödeme bilgilerini girdi');
    assert.ok(!alerts[0].body.includes('TR33'));
    store.set('providerFinancePrivate/u1', { ...store.get('providerFinancePrivate/u1'), reviewStatus: 'approved_for_invoice' });
    await save({ ...complete, taxOffice: 'Buca' });
    assert.equal(alerts.length, 2, 'a changed profile needs a new decision');
  });

  it('stores names without decorated letters', async () => {
    store.set('users/u1', { displayName: 'Mehmet Kaya', isProviderApproved: true });
    await save({ ...complete, registeredTitle: '𝐊𝐀𝐘𝐀 𝐄𝐥𝐞𝐤𝐭𝐫𝐢𝐤' });
    assert.equal(store.get('providerFinancePrivate/u1')?.registeredTitle, 'KAYA Elektrik');
  });

  it('never alerts for a test account', async () => {
    store.set('users/u1', { isProviderApproved: true, isTestData: true, activeSuperTestRunId: 'run' });
    await save(complete);
    assert.equal(alerts.length, 0);
  });
});
