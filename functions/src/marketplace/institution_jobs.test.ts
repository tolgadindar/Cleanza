import { strict as assert } from 'node:assert';
import { beforeEach, describe, it } from 'node:test';

// In-memory Firestore: just what the institution module reads and writes.
type Doc = Record<string, any>;
const store = new Map<string, Doc>();
let auditSeq = 0;
function ref(path: string): any {
  return {
    path,
    id: path.split('/')[1],
    get: async () => ({ exists: store.has(path), id: path.split('/')[1], data: () => store.get(path) }),
  };
}
function query(collection: string, filters: ((data: Doc) => boolean)[] = []): any {
  return {
    where: (key: string, op: string, value: any) =>
      query(collection, [...filters, (d) => (op === 'in' ? value.includes(d[key]) : d[key] === value)]),
    orderBy: () => query(collection, filters),
    limit: () => query(collection, filters),
    get: async () => ({
      docs: [...store.entries()]
        .filter(([path, data]) => path.startsWith(`${collection}/`) && filters.every((f) => f(data)))
        .map(([path, data]) => ({ id: path.split('/')[1], data: () => data })),
    }),
    doc: (id?: string) => ref(`${collection}/${id ?? `auto${++auditSeq}`}`),
  };
}
const fakeDb = {
  collection: (name: string) => query(name),
  runTransaction: async (run: (tx: unknown) => unknown) =>
    run({
      get: (r: any) => r.get(),
      set: (r: { path: string }, data: Doc) => store.set(r.path, data),
      update: (r: { path: string }, data: Doc) => store.set(r.path, { ...store.get(r.path), ...data }),
    }),
};
/* eslint-disable @typescript-eslint/no-var-requires */
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFirestore = () => fakeDb;
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => 'now' });
const staff = require('../admin/staff_permissions');
let allowed = true;
staff.loadStaffContext = async () => ({ uid: 'muhasebe' });
staff.assertStaffPermission = (_: unknown, permission: string) => {
  assert.equal(permission, 'accounting.review');
  if (!allowed) throw new Error('yetki yok');
};
const engine = require('../notifications/notification_engine');
const notices: { to: string; title: string; body: string }[] = [];
engine.createNotificationForUser = async (to: string, _type: string, copy: { title: string; body: string }) => {
  notices.push({ to, ...copy });
};
const institution = require('./institution_jobs') as typeof import('./institution_jobs');
/* eslint-enable @typescript-eslint/no-var-requires */
import { INSTITUTION_STAGES, institutionAlerts, institutionAmounts } from './institution_jobs_core';

const saved: string[] = [];
institution.files.save = async (path) => void saved.push(path);
institution.files.link = async (path) => `https://link/${path}`;

const NOW = new Date('2026-12-28T12:00:00+03:00').getTime();
const DAY = '2026-12-28';
const PDF = Buffer.from('%PDF-1.7 deneme').toString('base64');
const IBAN = 'TR330006100519786457841326';
const call = (data: Doc): Promise<any> => institution.institutionJobsHandler({ data } as never, NOW);
const job = () => store.get('institutionJobs/is1')!;
const step = (data: Doc = {}) => call({ action: 'complete', id: 'is1', stage: job().stage, ...data });
const upload = (kind: string, fileBase64 = PDF) =>
  call({ action: 'upload', id: 'is1', stage: job().stage, kind, fileBase64 });
const BID = { shareMinor: 1_500_000, customerWithholdingTenths: 4, ustaWithholdingTenths: 4, bidDate: DAY };

/** Walks the job, in order, until it waits at [target]. */
async function advanceTo(target: string) {
  const run: Record<string, () => Promise<unknown>> = {
    usta_price: () => step({ ustaNetMinor: 10_000_000 }),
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
      return step({ receivedMinor: 12_880_000, receivedDate: DAY });
    },
  };
  while (job().stage !== target) await run[job().stage]();
}

describe('institution job amounts', () => {
  const base = { ustaNetMinor: 10_000_000, shareMinor: 1_500_000, extraCostMinor: 0 };

  it('matches the examples shown to the owner', () => {
    const of = (customerWithholdingTenths: number) => {
      const a = institutionAmounts({ ...base, customerWithholdingTenths, ustaWithholdingTenths: 4 });
      return [a.expectedIncomingMinor, a.ustaPayableMinor, a.cashLeftMinor, a.vatCreditMinor];
    };
    assert.deepEqual(of(4), [12_880_000, 11_200_000, 880_000, 620_000]);
    assert.deepEqual(of(7), [12_190_000, 11_200_000, 190_000, 1_310_000]);
    assert.deepEqual(of(9), [11_730_000, 11_200_000, -270_000, 1_770_000]);
  });

  it('always leaves exactly the share, whatever the rounding', () => {
    for (let c = 0; c <= 10; c += 1) {
      for (let u = 0; u <= 10; u += 1) {
        const a = institutionAmounts({
          ustaNetMinor: 1_234_567, shareMinor: 76_543, extraCostMinor: 1_111, customerWithholdingTenths: c, ustaWithholdingTenths: u,
        });
        assert.equal(a.cashLeftMinor + a.vatCreditMinor, 76_543);
      }
    }
  });
});

describe('institution jobs callable', () => {
  beforeEach(async () => {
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

  it('needs the accounting permission', async () => {
    allowed = false;
    await assert.rejects(call({ action: 'list' }), /yetki yok/);
  });

  it('opens one job for a repeated tap and only with an approved usta', async () => {
    await call({ action: 'create', requestId: 'is1', institutionName: 'Başka', title: 'X', providerId: 'usta' });
    assert.equal(job().institutionName, 'TCDD');
    store.set('users/yeni', { fullName: 'Yeni', role: 'provider', providerStatus: 'pending' });
    await assert.rejects(
      call({ action: 'create', requestId: 'is2', institutionName: 'TCDD', title: 'X', providerId: 'yeni' }), /onaylı usta/,
    );
  });

  it('runs from price to paid, tells the usta twice and leaves an audit trail', async () => {
    await advanceTo('payout');
    const [row] = (await call({ action: 'list' })).jobs;
    assert.deepEqual(row.payoutAccount, { iban: IBAN, title: 'Deneme Yapı' });
    await assert.rejects(step({ paidDate: DAY }), /dekont/);
    await upload('payout_receipt');
    await step({ paidDate: DAY });
    assert.equal(job().stage, 'paid');
    assert.deepEqual(notices.map((n) => n.title), ['Kurumun ödemesi geldi', 'Ödemeniz gönderildi']);
    // The usta never learns the institution's price.
    assert.ok(!notices.some((n) => /\d/.test(n.body) || n.body.includes('TCDD')));
    const steps = [...store.values()].filter((v) => v.action === 'institution_job_step');
    assert.equal(steps.length, INSTITUTION_STAGES.length - 1);
  });

  it('shows the IBAN only at the payout step', async () => {
    await advanceTo('money');
    const [row] = (await call({ action: 'list' })).jobs;
    assert.equal(row.payoutAccount, null);
    assert.ok(!JSON.stringify(row).includes(IBAN));
    // Storage paths stay on the server; the screen gets kinds only.
    assert.ok(!JSON.stringify(row).includes('institutionJobs/'));
  });

  it('refuses a step without its document, and a screen that is out of date', async () => {
    await advanceTo('contract');
    await assert.rejects(step({ ustaBasis: 'contract_allows', contractDate: DAY }), /yükleyin/);
    await upload('contract');
    await assert.rejects(step({ ustaBasis: 'institution_approved', contractDate: DAY }), /alt yüklenici onayını/);
    await assert.rejects(step({ ustaBasis: 'own_payroll', contractDate: DAY }), /hangi izinle/);
    await assert.rejects(call({ action: 'complete', id: 'is1', stage: 'payout', paidDate: DAY }), /az önce değişti/);
  });

  it('asks why when the incoming amount differs', async () => {
    await advanceTo('money');
    await upload('incoming_receipt');
    await assert.rejects(step({ receivedMinor: 12_000_000, receivedDate: DAY }), /beklenenden farklı/);
    await assert.rejects(step({ receivedMinor: 12_880_000, receivedDate: '2026-12-29' }), /İleri bir tarih/);
    await step({ receivedMinor: 12_000_000, receivedDate: DAY, differenceNote: 'Damga vergisi kesildi' });
    assert.equal(job().stage, 'payout');
  });

  it('does not record a payout to an usta whose tax or IBAN record is not in order', async () => {
    await advanceTo('payout');
    await upload('payout_receipt');
    store.set('providerFinancePrivate/usta', { ...store.get('providerFinancePrivate/usta'), iban: 'TR00' });
    const [row] = (await call({ action: 'list' })).jobs;
    assert.equal(row.payoutAccount, null);
    assert.match(row.payoutBlocker, /IBAN/);
    await assert.rejects(step({ paidDate: DAY }), /IBAN/);
  });

  it('cannot close a job once the money is here, and undo needs a reason', async () => {
    await advanceTo('payout');
    await assert.rejects(call({ action: 'close', id: 'is1', stage: 'payout', result: 'cancelled', reason: 'x' }), /kapatılamaz/);
    await assert.rejects(call({ action: 'undo', id: 'is1', stage: 'payout' }), /nedenini/);
    await call({ action: 'undo', id: 'is1', stage: 'payout', reason: 'yanlış tutar' });
    assert.equal(job().stage, 'money');
    await call({ action: 'close', id: 'is1', stage: 'money', result: 'cancelled', reason: 'kurum vazgeçti' });
    await assert.rejects(call({ action: 'undo', id: 'is1', stage: 'cancelled', reason: 'x' }), /geri alınamaz/);
  });

  it('takes only real PDF or image files, at the step they belong to', async () => {
    await advanceTo('contract');
    await assert.rejects(upload('contract', Buffer.from('<html>').toString('base64')), /PDF, JPG/);
    await assert.rejects(upload('contract', 'A'.repeat(7_000_004)), /5 MB/);
    await assert.rejects(upload('payout_receipt'), /şu anki aşamada/);
    assert.equal(saved.length, 0);
    await upload('contract');
    const { url } = await call({ action: 'document', id: 'is1', kind: 'contract' });
    assert.equal(url, `https://link/${saved[0]}`);
  });

  it('previews the bid without saving it', async () => {
    await advanceTo('bid');
    const { amounts } = await call({ action: 'preview', id: 'is1', stage: 'bid', ...BID });
    assert.equal(amounts.expectedIncomingMinor, 12_880_000);
    assert.equal(job().stage, 'bid');
    assert.equal(job().amounts, undefined);
    await assert.rejects(step({ shareMinor: 1, bidDate: DAY }), /tevkifat oranlarını seçin/);
  });

  it('keeps test records apart and never alerts about them', async () => {
    await advanceTo('payout');
    const sent: string[] = [];
    const alert = (async (a: { dedupeKey: string }) => sent.push(a.dedupeKey) > 0) as never;
    assert.equal(await institution.runInstitutionJobReminders(NOW, alert), 1);
    assert.deepEqual(sent, [`institution_is1_usta_unpaid_${DAY}`]);
    job().isTestData = true;
    assert.equal(await institution.runInstitutionJobReminders(NOW, alert), 0);
    assert.equal((await call({ action: 'list' })).jobs.length, 0);
    assert.equal((await call({ action: 'list', includeTest: true })).jobs.length, 1);
  });

  it('reminds about late money, the 60-day limit and the tax letter', () => {
    const waiting = {
      stage: 'money', institutionName: 'TCDD', title: 'Boya',
      expectedPaymentDate: '2027-01-27', ustaInvoiceDate: DAY, taxClearanceDate: '2027-01-20',
    };
    const keys = (today: string) => institutionAlerts(waiting, today).map((a) => a.key);
    assert.deepEqual(keys('2027-01-27'), []);
    assert.deepEqual(keys('2027-01-28'), ['money_late']);
    assert.deepEqual(keys('2027-02-19'), ['money_late', 'usta_limit', 'tax_clearance']);
  });
});
