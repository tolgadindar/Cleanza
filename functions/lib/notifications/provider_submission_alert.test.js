"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = require("node:assert");
const node_test_1 = require("node:test");
const store = new Map();
/* eslint-disable @typescript-eslint/no-var-requires */
const admin = require('firebase-admin');
const fakeDb = {
    collection: (name) => ({
        doc: (id) => ({
            get: async () => ({ exists: store.has(`${name}/${id}`), data: () => store.get(`${name}/${id}`) }),
            set: async (data) => void store.set(`${name}/${id}`, { ...store.get(`${name}/${id}`), ...data }),
        }),
    }),
};
const firestore = Object.assign(() => fakeDb, { FieldValue: { serverTimestamp: () => 'now' } });
Object.defineProperty(admin, 'firestore', { value: firestore, configurable: true });
const alerts = [];
require('./staff_alert').notifyStaffOfEvent = async (title, body) => void alerts.push({ title, body });
const alert = require('./provider_submission_alert');
const { saveProviderFinanceProfileHandler } = require('../payments/provider_finance_profile');
/* eslint-enable @typescript-eslint/no-var-requires */
const MIN = 60000;
const T = Date.parse('2026-12-29T12:00:00Z');
const doc = (ms, status = 'pending') => ({ status, uploadedAt: { toMillis: () => ms } });
const usta = (verificationDocuments, extra = {}) => ({ displayName: 'Mehmet Kaya', verificationDocuments, ...extra });
(0, node_test_1.beforeEach)(() => {
    store.clear();
    alerts.length = 0;
});
(0, node_test_1.describe)('documents handed in', () => {
    (0, node_test_1.it)('announces the first upload with its Turkish name', async () => {
        await alert.notifyStaffOfProviderDocuments('u1', { displayName: 'Mehmet Kaya' }, usta({ identity_document: doc(T) }));
        node_assert_1.strict.deepEqual(alerts, [{ title: 'Usta belge yükledi', body: 'Mehmet Kaya: Kimlik Belgesi' }]);
    });
    (0, node_test_1.it)('stays quiet for the rest of one sitting, speaks again for a later upload', () => {
        const first = { identity_document: doc(T) };
        const next = (ms) => alert.documentsToAnnounce(usta(first), usta({ ...first, criminal_record_document: doc(ms) }));
        node_assert_1.strict.deepEqual(next(T + 5 * MIN), []);
        node_assert_1.strict.deepEqual(next(T + 31 * MIN), ['Adli Sicil Kaydı']);
    });
    (0, node_test_1.it)('announces a rejected document that is uploaded again', () => {
        node_assert_1.strict.deepEqual(alert.documentsToAnnounce(usta({ identity_document: doc(T, 'rejected') }), usta({ identity_document: doc(T + MIN) })), ['Kimlik Belgesi']);
    });
    (0, node_test_1.it)('ignores other profile saves, staff decisions and test accounts', () => {
        const waiting = usta({ identity_document: doc(T) });
        node_assert_1.strict.deepEqual(alert.documentsToAnnounce(waiting, { ...waiting, city: 'İzmir' }), []);
        node_assert_1.strict.deepEqual(alert.documentsToAnnounce(waiting, usta({ identity_document: doc(T, 'approved') })), []);
        node_assert_1.strict.deepEqual(alert.documentsToAnnounce({}, {}), []);
        node_assert_1.strict.deepEqual(alert.documentsToAnnounce({}, { ...waiting, isTestData: true }), []);
        node_assert_1.strict.deepEqual(alert.documentsToAnnounce({}, { ...waiting, isTestAccount: true }), []);
    });
});
(0, node_test_1.describe)('IBAN and tax details handed in', () => {
    const complete = {
        legalStatus: 'PRIVATE_COMPANY', registeredTitle: 'Kaya Elektrik', taxOffice: 'Konak', taxNumber: '1234567890',
        iban: 'TR330006100519786457841326', verifiedAddress: 'İzmir', email: 'a@example.com', phoneNumber: '05000000000',
    };
    const save = (data) => saveProviderFinanceProfileHandler({ auth: { uid: 'u1' }, data });
    (0, node_test_1.it)('alerts once per review, again after a decision, never with the IBAN in the text', async () => {
        store.set('users/u1', { displayName: 'Mehmet Kaya', isProviderApproved: true });
        await save({ ...complete, iban: '' });
        node_assert_1.strict.equal(alerts.length, 0, 'an incomplete form is not in front of staff yet');
        await save(complete);
        await save({ ...complete, taxOffice: 'Bornova' });
        node_assert_1.strict.equal(alerts.length, 1);
        node_assert_1.strict.equal(alerts[0].title, 'Usta ödeme bilgilerini girdi');
        node_assert_1.strict.ok(!alerts[0].body.includes('TR33'));
        store.set('providerFinancePrivate/u1', { ...store.get('providerFinancePrivate/u1'), reviewStatus: 'approved_for_invoice' });
        await save({ ...complete, taxOffice: 'Buca' });
        node_assert_1.strict.equal(alerts.length, 2, 'a changed profile needs a new decision');
    });
    (0, node_test_1.it)('stores names without decorated letters', async () => {
        store.set('users/u1', { displayName: 'Mehmet Kaya', isProviderApproved: true });
        await save({ ...complete, registeredTitle: '𝐊𝐀𝐘𝐀 𝐄𝐥𝐞𝐤𝐭𝐫𝐢𝐤' });
        node_assert_1.strict.equal(store.get('providerFinancePrivate/u1')?.registeredTitle, 'KAYA Elektrik');
    });
    (0, node_test_1.it)('never alerts for a test account', async () => {
        store.set('users/u1', { isProviderApproved: true, isTestData: true, activeSuperTestRunId: 'run' });
        await save(complete);
        node_assert_1.strict.equal(alerts.length, 0);
    });
});
