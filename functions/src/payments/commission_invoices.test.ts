import { strict as assert } from 'node:assert';
import { beforeEach, describe, it } from 'node:test';

// In-memory Firestore: just what the commission module reads and writes.
const store = new Map<string, Record<string, unknown>>();
let auditSeq = 0;
function ref(path: string): any {
  return {
    path,
    id: path.split('/')[1],
    get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
  };
}
function query(collection: string, filters: [string, unknown][] = []): any {
  const field = (data: any, key: string) => key.split('.').reduce((value, part) => value?.[part], data);
  return {
    where: (key: string, _op: string, value: unknown) => query(collection, [...filters, [key, value]]),
    limit: () => query(collection, filters),
    get: async () => ({
      docs: [...store.entries()]
        .filter(([path]) => path.startsWith(`${collection}/`))
        .filter(([, data]) => filters.every(([key, value]) => field(data, key) === value))
        .map(([path, data]) => ({ id: path.split('/')[1], data: () => data })),
    }),
    doc: (id?: string) => ref(`${collection}/${id ?? `auto${++auditSeq}`}`),
  };
}
const fakeDb = {
  collection: (name: string) => query(name),
  runTransaction: async (run: (tx: unknown) => unknown) =>
    run({
      get: async (r: { path: string }) => ({ exists: store.has(r.path) }),
      set: (r: { path: string }, data: Record<string, unknown>) => store.set(r.path, data),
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
staff.assertStaffPermission = (_: unknown, permission: string) => {
  assert.equal(permission, 'accounting.review');
  if (!allowed) throw new Error('yetki yok');
};

// eslint-disable-next-line @typescript-eslint/no-var-requires
const commission = require('./commission_invoices') as typeof import('./commission_invoices');

const at = (iso: string) => ({ toMillis: () => new Date(iso).getTime() });
function seed(jobId: string, completedAt: string, state: string, over: Record<string, unknown> = {}) {
  store.set(`jobs/${jobId}`, {
    jobKind: 'product_install', acceptedProviderId: 'usta', title: `Avize ${jobId}`, isTestData: false,
    productOrder: { stage: 'completed', completedAt: at(completedAt) }, ...over,
  });
  store.set(`payments/pay_${jobId}`, {
    jobId, state, grossMinor: 316250, providerAmountMinor: 275000, platformFeeNetMinor: 34375, platformFeeVatMinor: 6875,
  });
}
const call = (data: Record<string, unknown>) => ({ data }) as never;
const DEC = new Date('2026-12-15T12:00:00+03:00').getTime();
const mark = (over: Record<string, unknown> = {}) =>
  commission.markCommissionInvoiceHandler(
    call({ month: '2026-11', providerId: 'usta', invoiceNo: 'CLZ2026000001', invoiceDate: '2026-12-01', ...over }),
    DEC,
  );

describe('monthly commission invoices (product sales)', () => {
  beforeEach(() => {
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

  it('bills completed, non-refunded product orders of the Istanbul month', async () => {
    const { rows } = await commission.listCommissionInvoicesHandler(call({ month: '2026-11' }));
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0].orders.map((o) => o.jobId), ['a', 'b']);
    assert.equal(rows[0].net, 687.5);
    assert.equal(rows[0].vat, 137.5);
    assert.equal(rows[0].total, 825);
    assert.equal(rows[0].taxNumber, '1234567890');
    assert.equal(rows[0].issued, null);
  });

  it('marks a month once, with server amounts and an audit record', async () => {
    await mark({ netMinor: 1 });
    const record = store.get('commissionInvoices/2026-11_usta')!;
    assert.equal(record.netMinor, 68750);
    assert.deepEqual(record.jobIds, ['a', 'b']);
    assert.ok([...store.values()].some((v) => v.action === 'commission_invoice_marked'));
    await assert.rejects(mark({ invoiceNo: 'CLZ2026000002' }), /zaten kesildi/);
  });

  it('keeps sandbox orders and their marks apart from real ones', async () => {
    await mark({ includeTest: true });
    assert.deepEqual(store.get('commissionInvoices/2026-11_usta_test')!.jobIds, ['test']);
    const { rows } = await commission.listCommissionInvoicesHandler(call({ month: '2026-11' }));
    assert.equal(rows[0].issued, null);
  });

  it('refuses the running month, a missing number and staff without accounting permission', async () => {
    await assert.rejects(mark({ month: '2026-12' }), /Ay bitmeden/);
    await assert.rejects(mark({ invoiceNo: '' }), /Fatura numarası/);
    allowed = false;
    await assert.rejects(commission.listCommissionInvoicesHandler(call({ month: '2026-11' })), /yetki yok/);
    await assert.rejects(mark(), /yetki yok/);
  });
});
