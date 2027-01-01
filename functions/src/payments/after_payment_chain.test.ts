import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

/**
 * What happens after the customer pays, on the real function code: payment
 * callback, the usta's steps, photos, the customer's approval, the SMS code and
 * the payout. Only Firestore, SMS, notices, legal records and iyzico are stand-ins.
 *
 * Each function sees only the secrets it declares, as in the cloud. The payout
 * used to fail because of that and the test for the release core never noticed.
 */
type Doc = Record<string, any>;
const store = new Map<string, Doc>();
let autoId = 0;

/* eslint-disable @typescript-eslint/no-var-requires */
const { FieldValue } = require('firebase-admin/firestore');
const isDelete = (v: any) => v instanceof FieldValue && v.isEqual(FieldValue.delete());
const isPlain = (v: any) => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
function merged(base: any, patch: Doc, deep: boolean): Doc {
  const out: Doc = { ...(base ?? {}) };
  for (const [key, value] of Object.entries(patch)) {
    if (isDelete(value)) delete out[key];
    else if (value instanceof FieldValue) out[key] = { toMillis: () => Date.now() };
    else if (isPlain(value)) out[key] = merged(deep ? out[key] : {}, value as Doc, deep);
    else out[key] = value;
  }
  return out;
}
function ref(path: string): any {
  const self: any = {
    path,
    id: path.split('/').pop(),
    get: async () => ({ id: self.id, ref: self, exists: store.has(path), data: () => store.get(path) }),
    set: async (d: Doc, o?: { merge?: boolean }) =>
      void store.set(path, o?.merge ? merged(store.get(path), d, true) : merged({}, d, false)),
    update: async (d: Doc) => {
      if (!store.has(path)) throw new Error(`not-found ${path}`);
      store.set(path, merged(store.get(path), d, false));
    },
    collection: (name: string) => collection(`${path}/${name}`),
    firestore: null,
  };
  Object.defineProperty(self, 'firestore', { get: () => db });
  return self;
}
function query(col: string, filters: [string, string, any][]): any {
  return {
    where: (f: string, op: string, v: unknown) => query(col, [...filters, [f, op, v]]),
    limit: () => query(col, filters),
    get: async () => {
      const docs = [...store]
        .filter(([p]) => p.startsWith(`${col}/`) && !p.slice(col.length + 1).includes('/'))
        .filter(([, d]) => filters.every(([f, op, v]) => (op === 'in' ? v.includes(d[f]) : d[f] === v)))
        .map(([p, d]) => ({ id: p.split('/').pop(), ref: ref(p), data: () => d }));
      return { docs, empty: docs.length === 0, size: docs.length };
    },
  };
}
const collection = (col: string): any => ({
  ...query(col, []),
  doc: (id?: string) => ref(`${col}/${id ?? `auto${++autoId}`}`),
  add: async (d: Doc) => ref(`${col}/auto${++autoId}`).set(d),
});
const writer = () => {
  const ops: (() => Promise<void>)[] = [];
  return {
    set: (r: any, d: Doc, o: any) => void ops.push(() => r.set(d, o)),
    update: (r: any, d: Doc) => void ops.push(() => r.update(d)),
    commit: async () => {
      for (const op of ops) await op();
    },
  };
};
const db: any = {
  collection,
  batch: writer,
  runTransaction: async (run: (tx: any) => unknown) => {
    const tx: any = { ...writer(), get: (r: any) => r.get() };
    const result = await run(tx);
    await tx.commit();
    return result;
  },
};

const admin = require('firebase-admin');
Object.defineProperty(admin, 'firestore', { value: Object.assign(() => db, { FieldValue }), configurable: true });
require('../test_accounts/admin_sdk').adminFirestore = () => db;
const sms: { toPhone: string; message: string }[] = [];
require('../notifications/sms_provider').sendSmsNotification = async (m: { toPhone: string; message: string }) => {
  sms.push(m);
  return { status: 'sent' };
};
const notices: [string, string][] = [];
require('../notifications/notification_engine').createNotificationForUser = async (uid: string, _t: string, n: Doc) =>
  void notices.push([uid, n.title]);
require('../notifications/notification_triggers_helpers').notifyPaymentReceived = async (p: Doc) =>
  void notices.push([p.providerId, 'Ödeme alındı']);
const reminders = require('../notifications/reminder_scheduler');
reminders.scheduleWorkStartedReminder = async () => undefined;
reminders.scheduleJobCompletedReminders = async () => undefined;
// No screen of a service job collects this record: closing must not ask for it.
require('../legal/legal_acceptance_assert').assertLegalRequirements = async () => {
  throw new Error('written acceptance asked for');
};

const lateRefunds: boolean[] = [];
require('../notifications/notification_triggers_helpers').notifyLatePaymentRefund = async (p: Doc) =>
  void lateRefunds.push(p.refunded);

const released: string[] = [];
const iyzicoCalls: string[] = [];
require('./iyzico_client').createIyzicoClient = () => ({
  checkoutForm: {
    retrieve: (_: Doc, done: (e: unknown, r: Doc) => void) => {
      iyzicoCalls.push('retrieve');
      done(null, {
        status: 'success', paymentStatus: 'SUCCESS', fraudStatus: 1, conversationId: 'conv', basketId: 'basket',
        currency: 'TRY', price: '1180.00', paidPrice: '1180.00', paymentId: 'iyz1',
        itemTransactions: [{ itemId: 'pay1', subMerchantPrice: '1000.00', paymentTransactionId: 'tx1' }],
      });
    },
  },
  // iyzico reverses a payment once and refuses the second time.
  cancel: {
    create: (_: Doc, done: (e: unknown, r: Doc) => void) => {
      const again = iyzicoCalls.includes('cancel');
      iyzicoCalls.push('cancel');
      done(null, { status: again ? 'failure' : 'success' });
    },
  },
  refund: {
    create: (_: Doc, done: (e: unknown, r: Doc) => void) => {
      iyzicoCalls.push('refund');
      done(null, { status: 'failure' });
    },
  },
  approval: {
    create: (r: Doc, done: (e: unknown, r: Doc) => void) => {
      released.push(r.paymentTransactionId);
      done(null, { status: 'success' });
    },
  },
});

process.env.IYZICO_ENVIRONMENT = 'live';
process.env.IYZICO_BASE_URL = 'https://api.iyzipay.com';
process.env.IYZICO_CALLBACK_URL = 'https://example.com/callback';
const SECRETS = ['IYZICO_API_KEY', 'IYZICO_SECRET_KEY'];
const { settleIyzicoCheckoutByToken, iyzicoPaymentCallback } = require('./iyzico_callback');
const { advanceProviderWorkflow } = require('../marketplace/advance_provider_workflow');
const closure = require('../marketplace/phase10_closure');
const { confirmJobOtp } = require('./confirm_job_otp');

const { adminRefundJobPayment } = require('./iyzico_reversal');

const declaredSecrets = (fn: any): string[] =>
  (fn.__endpoint.secretEnvironmentVariables ?? []).map((s: { key: string }) => s.key);
function giveSecretsOf(fn: any) {
  for (const key of SECRETS) {
    if (declaredSecrets(fn).includes(key)) process.env[key] = 'test-value';
    else delete process.env[key];
  }
}
async function call(fn: any, uid: string, data: Doc) {
  giveSecretsOf(fn);
  return fn.run({ auth: { uid, token: {} }, data: { jobId: 'job1', ...data } });
}
const job = () => store.get('jobs/job1')!;

async function payAndFinishWork() {
  giveSecretsOf(iyzicoPaymentCallback);
  const paid = await settleIyzicoCheckoutByToken('token');
  assert.equal(paid.ok, true);
  assert.equal(job().status, 'payment_received');
  await call(advanceProviderWorkflow, 'usta', { step: 'on_the_way' });
  await call(advanceProviderWorkflow, 'usta', { step: 'arrived' });
  await call(closure.recordJobEvidenceStage, 'usta', { evidenceStage: 'before', mediaUrl: 'https://x/before.jpg' });
  await call(advanceProviderWorkflow, 'usta', { step: 'started' });
}

describe('from the payment to the payout of a Halletsin job', () => {
  beforeEach(() => {
    store.clear();
    sms.length = notices.length = released.length = lateRefunds.length = iyzicoCalls.length = 0;
    store.set('users/musteri', { phoneNumberE164: '+905550000000' });
    store.set('users/usta', { activeJobId: 'job1', isLockedByActiveJob: true });
    store.set('providers/usta', { activeJobId: 'job1', isLockedByActiveJob: true });
    store.set('jobs/job1', {
      customerId: 'musteri', providerId: 'usta', acceptedProviderId: 'usta', acceptedOfferId: 'teklif',
      status: 'payment_pending', paymentStatus: 'pending', agreedPrice: 1000, fullAddressHidden: true,
      phase10ReviewRequired: true,
    });
    store.set('offers/teklif', { jobId: 'job1', providerId: 'usta', status: 'accepted', providerAmount: 1000 });
    store.set('payments/pay1', {
      paymentIntentId: 'pay1', jobId: 'job1', offerId: 'teklif', customerId: 'musteri', providerId: 'usta',
      provider: 'iyzico', grossMinor: 118000, providerAmountMinor: 100000, state: 'checkout_ready', environment: 'live',
    });
    store.set('paymentPrivate/pay1', {
      paymentIntentId: 'pay1', iyzicoToken: 'token', conversationId: 'conv', basketId: 'basket',
    });
    store.set('providerFinancePrivate/usta', {
      providerId: 'usta', environment: 'live', legalStatus: 'PRIVATE_COMPANY', reviewStatus: 'approved_for_invoice',
      registeredTitle: 'Deneme', taxOffice: 'Konak', taxNumber: '1', iban: 'TR1', verifiedAddress: 'a', email: 'e', phoneNumber: 'p',
    });
  });

  it('opens the address, asks for photos and approval, then pays the usta 1000 of the 1180', async () => {
    assert.equal(job().fullAddressHidden, true);
    await payAndFinishWork();
    assert.equal(job().fullAddressHidden, false);
    assert.equal(store.get('payments/pay1')!.state, 'paid_held');

    // No finishing without the second photo.
    await assert.rejects(call(advanceProviderWorkflow, 'usta', { step: 'completed' }), /kanıtı zorunludur/);
    await call(closure.recordJobEvidenceStage, 'usta', { evidenceStage: 'after', mediaUrl: 'https://x/after.jpg' });
    await call(advanceProviderWorkflow, 'usta', { step: 'completed' });
    assert.equal(job().status, 'work_completed');
    assert.equal(sms.length, 0);

    await call(closure.approveJobQualityReview, 'musteri', {});
    assert.equal(job().status, 'otp_pending');
    const code = /(\d{6})/.exec(sms[0].message)![1];
    assert.equal(sms[0].toPhone, '+905550000000');

    await assert.rejects(call(confirmJobOtp, 'usta', { otp: code === '111111' ? '222222' : '111111' }), /hatalı/);
    assert.deepEqual(released, []);
    await call(confirmJobOtp, 'usta', { otp: code });

    assert.equal(job().status, 'completed');
    assert.equal(job().fullAddressHidden, true);
    assert.equal(store.get('users/usta')!.isLockedByActiveJob, false);
    assert.deepEqual(released, ['tx1']);
    assert.equal(store.get('payments/pay1')!.state, 'provider_release_approved');
    assert.equal(job().paymentStage, 'released');
    assert.deepEqual(notices, [
      ['usta', 'Ödeme alındı'],
      ['musteri', 'Son işinizi değerlendirmek ister misiniz?'],
      ['usta', 'İş tamamlandı. Yeni işler için müsaitsiniz.'],
    ]);
  });

  it('a payout problem never blocks the closing of the job', async () => {
    store.set('providerFinancePrivate/usta', { ...store.get('providerFinancePrivate/usta'), reviewStatus: 'pending' });
    await payAndFinishWork();
    await call(closure.recordJobEvidenceStage, 'usta', { evidenceStage: 'after', mediaUrl: 'https://x/after.jpg' });
    await call(advanceProviderWorkflow, 'usta', { step: 'completed' });
    await call(closure.approveJobQualityReview, 'musteri', {});
    await call(confirmJobOtp, 'usta', { otp: /(\d{6})/.exec(sms[0].message)![1] });
    assert.equal(job().status, 'completed');
    assert.deepEqual(released, []);
    assert.equal(store.get('payments/pay1')!.state, 'paid_held');
  });

  it('a refunded late payment stays refunded when the result page is opened again', async () => {
    giveSecretsOf(iyzicoPaymentCallback);
    store.set('jobs/job1', { ...job(), status: 'cancelled' });
    const first = await settleIyzicoCheckoutByToken('token');
    assert.equal(first.reason, 'cancelled_job_refunded');
    assert.equal(store.get('payments/pay1')!.state, 'cancelled');

    const again = await settleIyzicoCheckoutByToken('token');
    assert.equal(again.ok, false);
    assert.equal(again.reason, 'cancelled_job_refunded');
    assert.equal(store.get('payments/pay1')!.state, 'cancelled');
    assert.deepEqual(iyzicoCalls, ['retrieve', 'cancel']);
    assert.deepEqual(lateRefunds, [true]);
    assert.equal(job().status, 'cancelled');
  });

  it('two calls at the same moment never bring a refunded payment back', async () => {
    giveSecretsOf(iyzicoPaymentCallback);
    store.set('jobs/job1', { ...job(), status: 'cancelled' });
    await Promise.all([settleIyzicoCheckoutByToken('token'), settleIyzicoCheckoutByToken('token')]);
    assert.equal(store.get('payments/pay1')!.state, 'cancelled');
    assert.ok(!lateRefunds.includes(false));
  });

  it('a replay never writes over a refund or a payout', async () => {
    giveSecretsOf(iyzicoPaymentCallback);
    for (const [state, ok] of [
      ['refunded', false], ['refund_pending', false],
      ['release_pending', true], ['release_failed', true], ['provider_release_approved', true],
    ] as [string, boolean][]) {
      store.set('payments/pay1', { ...store.get('payments/pay1'), state });
      const result = await settleIyzicoCheckoutByToken('token');
      assert.equal(result.ok, ok, state);
      assert.equal(result.state, state);
      assert.equal(store.get('payments/pay1')!.state, state);
    }
    assert.deepEqual(iyzicoCalls, []);
    assert.deepEqual(notices, []);
    assert.equal(job().status, 'payment_pending');
  });

  it('staff cancel a paid job and the customer gets everything back, once', async () => {
    store.set('staff/ekip', { employmentStatus: 'active', isProtectedSuperAdmin: true });
    store.set('staff/destek', { employmentStatus: 'active', roleTemplate: 'customer_support_agent' });
    await assert.rejects(call(adminRefundJobPayment, 'ekip', { reason: 'deneme' }), /iade edilecek ödeme yok/);
    await payAndFinishWork();
    for (const uid of ['musteri', 'usta', 'destek']) {
      await assert.rejects(call(adminRefundJobPayment, uid, { reason: 'deneme' }), { code: 'permission-denied' });
    }
    await assert.rejects(call(adminRefundJobPayment, 'ekip', {}), /nedenini/);
    notices.length = 0;
    await call(adminRefundJobPayment, 'ekip', { reason: 'deneme' });
    assert.equal(job().status, 'cancelled');
    assert.equal(job().paymentStage, 'refunded');
    assert.equal(store.get('payments/pay1')!.state, 'cancelled');
    assert.deepEqual(notices, [['musteri', 'Ödemeniz iade edildi']]);
    await assert.rejects(call(adminRefundJobPayment, 'ekip', { reason: 'tekrar' }), /iade edilecek ödeme yok/);
    assert.deepEqual(iyzicoCalls, ['retrieve', 'cancel']);
    assert.deepEqual(released, []);
  });

  it('a refund that iyzico refused can be tried again, and money sent to the usta is never touched', async () => {
    store.set('staff/ekip', { employmentStatus: 'active', isProtectedSuperAdmin: true });
    await payAndFinishWork();
    iyzicoCalls.push('cancel'); // the stand-in refuses from now on
    await assert.rejects(call(adminRefundJobPayment, 'ekip', { reason: 'deneme' }), /tamamlanamadı/);
    assert.equal(job().status, 'cancelled');
    assert.equal(job().paymentStage === 'refunded', false);
    assert.equal(store.get('payments/pay1')!.state, 'paid_held');
    iyzicoCalls.length = 0;
    await call(adminRefundJobPayment, 'ekip', { reason: 'deneme' });
    assert.equal(job().paymentStage, 'refunded');

    store.set('payments/pay1', { ...store.get('payments/pay1'), state: 'provider_release_approved' });
    await assert.rejects(call(adminRefundJobPayment, 'ekip', { reason: 'deneme' }), /ustaya gönderilmiş/);
  });

  it('every function that closes a job can reach iyzico for the payout', () => {
    for (const fn of [confirmJobOtp, closure.adminForceCompleteJob]) {
      for (const key of SECRETS) assert.ok(declaredSecrets(fn).includes(key), key);
    }
  });
});
