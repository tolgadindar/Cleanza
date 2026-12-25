"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = require("node:assert");
const node_test_1 = require("node:test");
// In-memory Firestore: just what the commission module reads and writes.
const store = new Map();
let auditSeq = 0;
function ref(path) {
    return {
        path,
        id: path.split('/')[1],
        get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
    };
}
function query(collection, filters = []) {
    const field = (data, key) => key.split('.').reduce((value, part) => value?.[part], data);
    return {
        where: (key, _op, value) => query(collection, [...filters, [key, value]]),
        limit: () => query(collection, filters),
        get: async () => ({
            docs: [...store.entries()]
                .filter(([path]) => path.startsWith(`${collection}/`))
                .filter(([, data]) => filters.every(([key, value]) => field(data, key) === value))
                .map(([path, data]) => ({ id: path.split('/')[1], data: () => data })),
        }),
        doc: (id) => ref(`${collection}/${id ?? `auto${++auditSeq}`}`),
    };
}
const fakeDb = {
    collection: (name) => query(name),
    runTransaction: async (run) => run({
        get: async (r) => ({ exists: store.has(r.path) }),
        set: (r, data) => store.set(r.path, data),
    }),
};
// eslint-disable-next-line @typescript-eslint/no-var-requires
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFirestore = () => fakeDb;
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => 'now' });
// eslint-disable-next-line @typescript-eslint/no-var-requires
const staff = require('../admin/staff_permissions');
let allowed = true;
staff.loadStaffContext = async () => ({ uid: 'muhasebe' });
staff.assertStaffPermission = (_, permission) => {
    node_assert_1.strict.equal(permission, 'accounting.review');
    if (!allowed)
        throw new Error('yetki yok');
};
// eslint-disable-next-line @typescript-eslint/no-var-requires
const commission = require('./commission_invoices');
const at = (iso) => ({ toMillis: () => new Date(iso).getTime() });
function seed(jobId, completedAt, state, over = {}) {
    store.set(`jobs/${jobId}`, {
        jobKind: 'product_install', acceptedProviderId: 'usta', title: `Avize ${jobId}`, isTestData: false,
        productOrder: { stage: 'completed', completedAt: at(completedAt) }, ...over,
    });
    store.set(`payments/pay_${jobId}`, {
        jobId, state, grossMinor: 316250, providerAmountMinor: 275000, platformFeeNetMinor: 34375, platformFeeVatMinor: 6875,
    });
}
const call = (data) => ({ data });
const DEC = new Date('2026-12-15T12:00:00+03:00').getTime();
const mark = (over = {}) => commission.markCommissionInvoiceHandler(call({ month: '2026-11', providerId: 'usta', invoiceNo: 'CLZ2026000001', invoiceDate: '2026-12-01', ...over }), DEC);
(0, node_test_1.describe)('monthly commission invoices (product sales)', () => {
    (0, node_test_1.beforeEach)(() => {
        store.clear();
        allowed = true;
        store.set('users/usta', { fullName: 'Deneme Usta' });
        store.set('providerFinancePrivate/usta', { registeredTitle: 'Deneme Elektrik', taxOffice: 'Konak', taxNumber: '1234567890' });
        seed('a', '2026-11-05T10:00:00+03:00', 'provider_release_approved');
        seed('b', '2026-11-30T23:30:00+03:00', 'paid_held');
        seed('iade', '2026-11-10T10:00:00+03:00', 'refunded');
        seed('aralik', '2026-12-01T00:30:00+03:00', 'paid_held');
        seed('test', '2026-11-06T10:00:00+03:00', 'paid_held', { isTestData: true });
    });
    (0, node_test_1.it)('bills completed, non-refunded product orders of the Istanbul month', async () => {
        const { rows } = await commission.listCommissionInvoicesHandler(call({ month: '2026-11' }));
        node_assert_1.strict.equal(rows.length, 1);
        node_assert_1.strict.deepEqual(rows[0].orders.map((o) => o.jobId), ['a', 'b']);
        node_assert_1.strict.equal(rows[0].net, 687.5);
        node_assert_1.strict.equal(rows[0].vat, 137.5);
        node_assert_1.strict.equal(rows[0].total, 825);
        node_assert_1.strict.equal(rows[0].taxNumber, '1234567890');
        node_assert_1.strict.equal(rows[0].issued, null);
    });
    (0, node_test_1.it)('marks a month once, with server amounts and an audit record', async () => {
        await mark({ netMinor: 1 });
        const record = store.get('commissionInvoices/2026-11_usta');
        node_assert_1.strict.equal(record.netMinor, 68750);
        node_assert_1.strict.deepEqual(record.jobIds, ['a', 'b']);
        node_assert_1.strict.ok([...store.values()].some((v) => v.action === 'commission_invoice_marked'));
        await node_assert_1.strict.rejects(mark({ invoiceNo: 'CLZ2026000002' }), /zaten kesildi/);
    });
    (0, node_test_1.it)('keeps sandbox orders and their marks apart from real ones', async () => {
        await mark({ includeTest: true });
        node_assert_1.strict.deepEqual(store.get('commissionInvoices/2026-11_usta_test').jobIds, ['test']);
        const { rows } = await commission.listCommissionInvoicesHandler(call({ month: '2026-11' }));
        node_assert_1.strict.equal(rows[0].issued, null);
    });
    (0, node_test_1.it)('refuses the running month, a missing number and staff without accounting permission', async () => {
        await node_assert_1.strict.rejects(mark({ month: '2026-12' }), /Ay bitmeden/);
        await node_assert_1.strict.rejects(mark({ invoiceNo: '' }), /Fatura numarası/);
        allowed = false;
        await node_assert_1.strict.rejects(commission.listCommissionInvoicesHandler(call({ month: '2026-11' })), /yetki yok/);
        await node_assert_1.strict.rejects(mark(), /yetki yok/);
    });
});
