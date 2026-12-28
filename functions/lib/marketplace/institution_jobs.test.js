"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = require("node:assert");
const node_test_1 = require("node:test");
const store = new Map();
let auditSeq = 0;
function ref(path) {
    return {
        path,
        id: path.split('/')[1],
        get: async () => ({ exists: store.has(path), id: path.split('/')[1], data: () => store.get(path) }),
    };
}
function query(collection, filters = []) {
    return {
        where: (key, op, value) => query(collection, [...filters, (d) => (op === 'in' ? value.includes(d[key]) : d[key] === value)]),
        orderBy: () => query(collection, filters),
        limit: () => query(collection, filters),
        get: async () => ({
            docs: [...store.entries()]
                .filter(([path, data]) => path.startsWith(`${collection}/`) && filters.every((f) => f(data)))
                .map(([path, data]) => ({ id: path.split('/')[1], data: () => data })),
        }),
        doc: (id) => ref(`${collection}/${id ?? `auto${++auditSeq}`}`),
    };
}
const fakeDb = {
    collection: (name) => query(name),
    runTransaction: async (run) => run({
        get: (r) => r.get(),
        set: (r, data) => store.set(r.path, data),
        update: (r, data) => store.set(r.path, { ...store.get(r.path), ...data }),
    }),
};
/* eslint-disable @typescript-eslint/no-var-requires */
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFirestore = () => fakeDb;
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => 'now' });
const staff = require('../admin/staff_permissions');
let allowed = true;
staff.loadStaffContext = async () => ({ uid: 'muhasebe' });
staff.assertStaffPermission = (_, permission) => {
    node_assert_1.strict.equal(permission, 'accounting.review');
    if (!allowed)
        throw new Error('yetki yok');
};
const engine = require('../notifications/notification_engine');
const notices = [];
engine.createNotificationForUser = async (to, _type, copy) => {
    notices.push({ to, ...copy });
};
const institution = require('./institution_jobs');
/* eslint-enable @typescript-eslint/no-var-requires */
const institution_jobs_core_1 = require("./institution_jobs_core");
const saved = [];
institution.files.save = async (path) => void saved.push(path);
institution.files.link = async (path) => `https://link/${path}`;
const NOW = new Date('2026-12-28T12:00:00+03:00').getTime();
const DAY = '2026-12-28';
const PDF = Buffer.from('%PDF-1.7 deneme').toString('base64');
const IBAN = 'TR330006100519786457841326';
const call = (data) => institution.institutionJobsHandler({ data }, NOW);
const job = () => store.get('institutionJobs/is1');
const step = (data = {}) => call({ action: 'complete', id: 'is1', stage: job().stage, ...data });
const upload = (kind, fileBase64 = PDF) => call({ action: 'upload', id: 'is1', stage: job().stage, kind, fileBase64 });
const BID = { shareMinor: 1500000, customerWithholdingTenths: 4, ustaWithholdingTenths: 4, bidDate: DAY };
/** Walks the job, in order, until it waits at [target]. */
async function advanceTo(target) {
    const run = {
        usta_price: () => step({ ustaNetMinor: 10000000 }),
        bid: () => step(BID),
        contract: async () => {
            await upload('contract');
            return step({ ustaBasis: 'contract_allows', contractDate: DAY });
        },
        work: async () => {
            await upload('acceptance');
            return step({ acceptanceDate: DAY });
        },
        invoice: async () => {
            await upload('our_invoice');
            await upload('usta_invoice');
            return step({
                ourInvoiceNo: 'A1', ourInvoiceDate: DAY, ustaInvoiceNo: 'B1', ustaInvoiceDate: DAY, expectedPaymentDate: '2027-01-27',
            });
        },
        money: async () => {
            await upload('incoming_receipt');
            return step({ receivedMinor: 12880000, receivedDate: DAY });
        },
    };
    while (job().stage !== target)
        await run[job().stage]();
}
(0, node_test_1.describe)('institution job amounts', () => {
    const base = { ustaNetMinor: 10000000, shareMinor: 1500000, extraCostMinor: 0 };
    (0, node_test_1.it)('matches the examples shown to the owner', () => {
        const of = (customerWithholdingTenths) => {
            const a = (0, institution_jobs_core_1.institutionAmounts)({ ...base, customerWithholdingTenths, ustaWithholdingTenths: 4 });
            return [a.expectedIncomingMinor, a.ustaPayableMinor, a.cashLeftMinor, a.vatCreditMinor];
        };
        node_assert_1.strict.deepEqual(of(4), [12880000, 11200000, 880000, 620000]);
        node_assert_1.strict.deepEqual(of(7), [12190000, 11200000, 190000, 1310000]);
        node_assert_1.strict.deepEqual(of(9), [11730000, 11200000, -270000, 1770000]);
    });
    (0, node_test_1.it)('always leaves exactly the share, whatever the rounding', () => {
        for (let c = 0; c <= 10; c += 1) {
            for (let u = 0; u <= 10; u += 1) {
                const a = (0, institution_jobs_core_1.institutionAmounts)({
                    ustaNetMinor: 1234567, shareMinor: 76543, extraCostMinor: 1111, customerWithholdingTenths: c, ustaWithholdingTenths: u,
                });
                node_assert_1.strict.equal(a.cashLeftMinor + a.vatCreditMinor, 76543);
            }
        }
    });
});
(0, node_test_1.describe)('institution jobs callable', () => {
    (0, node_test_1.beforeEach)(async () => {
        store.clear();
        notices.length = 0;
        saved.length = 0;
        allowed = true;
        store.set('users/usta', { fullName: 'Deneme Usta', role: 'provider', providerStatus: 'approved', isProviderApproved: true });
        store.set('providerFinancePrivate/usta', {
            legalStatus: 'PRIVATE_COMPANY', registeredTitle: 'Deneme Yapı', iban: IBAN,
            taxOffice: 'Konak', taxNumber: '1234567890', verifiedAddress: 'Adres', email: 'usta@ornek.test', phoneNumber: '05550000000',
            reviewStatus: 'approved_for_invoice',
        });
        await call({ action: 'create', requestId: 'is1', institutionName: 'TCDD', title: 'Boya', providerId: 'usta' });
    });
    (0, node_test_1.it)('needs the accounting permission', async () => {
        allowed = false;
        await node_assert_1.strict.rejects(call({ action: 'list' }), /yetki yok/);
    });
    (0, node_test_1.it)('opens one job for a repeated tap and only with an approved usta', async () => {
        await call({ action: 'create', requestId: 'is1', institutionName: 'Başka', title: 'X', providerId: 'usta' });
        node_assert_1.strict.equal(job().institutionName, 'TCDD');
        store.set('users/yeni', { fullName: 'Yeni', role: 'provider', providerStatus: 'pending' });
        await node_assert_1.strict.rejects(call({ action: 'create', requestId: 'is2', institutionName: 'TCDD', title: 'X', providerId: 'yeni' }), /onaylı usta/);
    });
    (0, node_test_1.it)('runs from price to paid, tells the usta twice and leaves an audit trail', async () => {
        await advanceTo('payout');
        const [row] = (await call({ action: 'list' })).jobs;
        node_assert_1.strict.deepEqual(row.payoutAccount, { iban: IBAN, title: 'Deneme Yapı' });
        await node_assert_1.strict.rejects(step({ paidDate: DAY }), /dekont/);
        await upload('payout_receipt');
        await step({ paidDate: DAY });
        node_assert_1.strict.equal(job().stage, 'paid');
        node_assert_1.strict.deepEqual(notices.map((n) => n.title), ['Kurumun ödemesi geldi', 'Ödemeniz gönderildi']);
        // The usta never learns the institution's price.
        node_assert_1.strict.ok(!notices.some((n) => /\d/.test(n.body) || n.body.includes('TCDD')));
        const steps = [...store.values()].filter((v) => v.action === 'institution_job_step');
        node_assert_1.strict.equal(steps.length, institution_jobs_core_1.INSTITUTION_STAGES.length - 1);
    });
    (0, node_test_1.it)('shows the IBAN only at the payout step', async () => {
        await advanceTo('money');
        const [row] = (await call({ action: 'list' })).jobs;
        node_assert_1.strict.equal(row.payoutAccount, null);
        node_assert_1.strict.ok(!JSON.stringify(row).includes(IBAN));
        // Storage paths stay on the server; the screen gets kinds only.
        node_assert_1.strict.ok(!JSON.stringify(row).includes('institutionJobs/'));
    });
    (0, node_test_1.it)('refuses a step without its document, and a screen that is out of date', async () => {
        await advanceTo('contract');
        await node_assert_1.strict.rejects(step({ ustaBasis: 'contract_allows', contractDate: DAY }), /yükleyin/);
        await upload('contract');
        await node_assert_1.strict.rejects(step({ ustaBasis: 'institution_approved', contractDate: DAY }), /alt yüklenici onayını/);
        await node_assert_1.strict.rejects(step({ ustaBasis: 'own_payroll', contractDate: DAY }), /hangi izinle/);
        await node_assert_1.strict.rejects(call({ action: 'complete', id: 'is1', stage: 'payout', paidDate: DAY }), /az önce değişti/);
    });
    (0, node_test_1.it)('asks why when the incoming amount differs', async () => {
        await advanceTo('money');
        await upload('incoming_receipt');
        await node_assert_1.strict.rejects(step({ receivedMinor: 12000000, receivedDate: DAY }), /beklenenden farklı/);
        await node_assert_1.strict.rejects(step({ receivedMinor: 12880000, receivedDate: '2026-12-29' }), /İleri bir tarih/);
        await step({ receivedMinor: 12000000, receivedDate: DAY, differenceNote: 'Damga vergisi kesildi' });
        node_assert_1.strict.equal(job().stage, 'payout');
    });
    (0, node_test_1.it)('does not record a payout to an usta whose tax or IBAN record is not in order', async () => {
        await advanceTo('payout');
        await upload('payout_receipt');
        store.set('providerFinancePrivate/usta', { ...store.get('providerFinancePrivate/usta'), iban: 'TR00' });
        const [row] = (await call({ action: 'list' })).jobs;
        node_assert_1.strict.equal(row.payoutAccount, null);
        node_assert_1.strict.match(row.payoutBlocker, /IBAN/);
        await node_assert_1.strict.rejects(step({ paidDate: DAY }), /IBAN/);
    });
    (0, node_test_1.it)('cannot close a job once the money is here, and undo needs a reason', async () => {
        await advanceTo('payout');
        await node_assert_1.strict.rejects(call({ action: 'close', id: 'is1', stage: 'payout', result: 'cancelled', reason: 'x' }), /kapatılamaz/);
        await node_assert_1.strict.rejects(call({ action: 'undo', id: 'is1', stage: 'payout' }), /nedenini/);
        await call({ action: 'undo', id: 'is1', stage: 'payout', reason: 'yanlış tutar' });
        node_assert_1.strict.equal(job().stage, 'money');
        await call({ action: 'close', id: 'is1', stage: 'money', result: 'cancelled', reason: 'kurum vazgeçti' });
        await node_assert_1.strict.rejects(call({ action: 'undo', id: 'is1', stage: 'cancelled', reason: 'x' }), /geri alınamaz/);
    });
    (0, node_test_1.it)('takes only real PDF or image files, at the step they belong to', async () => {
        await advanceTo('contract');
        await node_assert_1.strict.rejects(upload('contract', Buffer.from('<html>').toString('base64')), /PDF, JPG/);
        await node_assert_1.strict.rejects(upload('contract', 'A'.repeat(7000004)), /5 MB/);
        await node_assert_1.strict.rejects(upload('payout_receipt'), /şu anki aşamada/);
        node_assert_1.strict.equal(saved.length, 0);
        await upload('contract');
        const { url } = await call({ action: 'document', id: 'is1', kind: 'contract' });
        node_assert_1.strict.equal(url, `https://link/${saved[0]}`);
    });
    (0, node_test_1.it)('previews the bid without saving it', async () => {
        await advanceTo('bid');
        const { amounts } = await call({ action: 'preview', id: 'is1', stage: 'bid', ...BID });
        node_assert_1.strict.equal(amounts.expectedIncomingMinor, 12880000);
        node_assert_1.strict.equal(job().stage, 'bid');
        node_assert_1.strict.equal(job().amounts, undefined);
        await node_assert_1.strict.rejects(step({ shareMinor: 1, bidDate: DAY }), /tevkifat oranlarını seçin/);
    });
    (0, node_test_1.it)('keeps test records apart and never alerts about them', async () => {
        await advanceTo('payout');
        const sent = [];
        const alert = (async (a) => sent.push(a.dedupeKey) > 0);
        node_assert_1.strict.equal(await institution.runInstitutionJobReminders(NOW, alert), 1);
        node_assert_1.strict.deepEqual(sent, [`institution_is1_usta_unpaid_${DAY}`]);
        job().isTestData = true;
        node_assert_1.strict.equal(await institution.runInstitutionJobReminders(NOW, alert), 0);
        node_assert_1.strict.equal((await call({ action: 'list' })).jobs.length, 0);
        node_assert_1.strict.equal((await call({ action: 'list', includeTest: true })).jobs.length, 1);
    });
    (0, node_test_1.it)('reminds about late money, the 60-day limit and the tax letter', () => {
        const waiting = {
            stage: 'money', institutionName: 'TCDD', title: 'Boya',
            expectedPaymentDate: '2027-01-27', ustaInvoiceDate: DAY, taxClearanceDate: '2027-01-20',
        };
        const keys = (today) => (0, institution_jobs_core_1.institutionAlerts)(waiting, today).map((a) => a.key);
        node_assert_1.strict.deepEqual(keys('2027-01-27'), []);
        node_assert_1.strict.deepEqual(keys('2027-01-28'), ['money_late']);
        node_assert_1.strict.deepEqual(keys('2027-02-19'), ['money_late', 'usta_limit', 'tax_clearance']);
    });
});
