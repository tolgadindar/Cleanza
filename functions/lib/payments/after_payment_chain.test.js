"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const store = new Map();
let autoId = 0;
/* eslint-disable @typescript-eslint/no-var-requires */
const { FieldValue } = require('firebase-admin/firestore');
const isDelete = (v) => v instanceof FieldValue && v.isEqual(FieldValue.delete());
const isPlain = (v) => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
function merged(base, patch, deep) {
    const out = { ...(base ?? {}) };
    for (const [key, value] of Object.entries(patch)) {
        if (isDelete(value))
            delete out[key];
        else if (value instanceof FieldValue)
            out[key] = { toMillis: () => Date.now() };
        else if (isPlain(value))
            out[key] = merged(deep ? out[key] : {}, value, deep);
        else
            out[key] = value;
    }
    return out;
}
function ref(path) {
    const self = {
        path,
        id: path.split('/').pop(),
        get: async () => ({ id: self.id, ref: self, exists: store.has(path), data: () => store.get(path) }),
        set: async (d, o) => void store.set(path, o?.merge ? merged(store.get(path), d, true) : merged({}, d, false)),
        update: async (d) => {
            if (!store.has(path))
                throw new Error(`not-found ${path}`);
            store.set(path, merged(store.get(path), d, false));
        },
        collection: (name) => collection(`${path}/${name}`),
        firestore: null,
    };
    Object.defineProperty(self, 'firestore', { get: () => db });
    return self;
}
function query(col, filters) {
    return {
        where: (f, op, v) => query(col, [...filters, [f, op, v]]),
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
const collection = (col) => ({
    ...query(col, []),
    doc: (id) => ref(`${col}/${id ?? `auto${++autoId}`}`),
    add: async (d) => ref(`${col}/auto${++autoId}`).set(d),
});
const writer = () => {
    const ops = [];
    return {
        set: (r, d, o) => void ops.push(() => r.set(d, o)),
        update: (r, d) => void ops.push(() => r.update(d)),
        commit: async () => {
            for (const op of ops)
                await op();
        },
    };
};
const db = {
    collection,
    batch: writer,
    runTransaction: async (run) => {
        const tx = { ...writer(), get: (r) => r.get() };
        const result = await run(tx);
        await tx.commit();
        return result;
    },
};
const admin = require('firebase-admin');
Object.defineProperty(admin, 'firestore', { value: Object.assign(() => db, { FieldValue }), configurable: true });
require('../test_accounts/admin_sdk').adminFirestore = () => db;
const sms = [];
require('../notifications/sms_provider').sendSmsNotification = async (m) => {
    sms.push(m);
    return { status: 'sent' };
};
const notices = [];
require('../notifications/notification_engine').createNotificationForUser = async (uid, _t, n) => void notices.push([uid, n.title]);
require('../notifications/notification_triggers_helpers').notifyPaymentReceived = async (p) => void notices.push([p.providerId, 'Ödeme alındı']);
const reminders = require('../notifications/reminder_scheduler');
reminders.scheduleWorkStartedReminder = async () => undefined;
reminders.scheduleJobCompletedReminders = async () => undefined;
// No screen of a service job collects this record: closing must not ask for it.
require('../legal/legal_acceptance_assert').assertLegalRequirements = async () => {
    throw new Error('written acceptance asked for');
};
const lateRefunds = [];
require('../notifications/notification_triggers_helpers').notifyLatePaymentRefund = async (p) => void lateRefunds.push(p.refunded);
const released = [];
const iyzicoCalls = [];
require('./iyzico_client').createIyzicoClient = () => ({
    checkoutForm: {
        retrieve: (_, done) => {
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
        create: (_, done) => {
            const again = iyzicoCalls.includes('cancel');
            iyzicoCalls.push('cancel');
            done(null, { status: again ? 'failure' : 'success' });
        },
    },
    refund: {
        create: (_, done) => {
            iyzicoCalls.push('refund');
            done(null, { status: 'failure' });
        },
    },
    approval: {
        create: (r, done) => {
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
const declaredSecrets = (fn) => (fn.__endpoint.secretEnvironmentVariables ?? []).map((s) => s.key);
function giveSecretsOf(fn) {
    for (const key of SECRETS) {
        if (declaredSecrets(fn).includes(key))
            process.env[key] = 'test-value';
        else
            delete process.env[key];
    }
}
async function call(fn, uid, data) {
    giveSecretsOf(fn);
    return fn.run({ auth: { uid, token: {} }, data: { jobId: 'job1', ...data } });
}
const job = () => store.get('jobs/job1');
async function payAndFinishWork() {
    giveSecretsOf(iyzicoPaymentCallback);
    const paid = await settleIyzicoCheckoutByToken('token');
    strict_1.default.equal(paid.ok, true);
    strict_1.default.equal(job().status, 'payment_received');
    await call(advanceProviderWorkflow, 'usta', { step: 'on_the_way' });
    await call(advanceProviderWorkflow, 'usta', { step: 'arrived' });
    await call(closure.recordJobEvidenceStage, 'usta', { evidenceStage: 'before', mediaUrl: 'https://x/before.jpg' });
    await call(advanceProviderWorkflow, 'usta', { step: 'started' });
}
(0, node_test_1.describe)('from the payment to the payout of a Halletsin job', () => {
    (0, node_test_1.beforeEach)(() => {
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
    (0, node_test_1.it)('opens the address, asks for photos and approval, then pays the usta 1000 of the 1180', async () => {
        strict_1.default.equal(job().fullAddressHidden, true);
        await payAndFinishWork();
        strict_1.default.equal(job().fullAddressHidden, false);
        strict_1.default.equal(store.get('payments/pay1').state, 'paid_held');
        // No finishing without the second photo.
        await strict_1.default.rejects(call(advanceProviderWorkflow, 'usta', { step: 'completed' }), /kanıtı zorunludur/);
        await call(closure.recordJobEvidenceStage, 'usta', { evidenceStage: 'after', mediaUrl: 'https://x/after.jpg' });
        await call(advanceProviderWorkflow, 'usta', { step: 'completed' });
        strict_1.default.equal(job().status, 'work_completed');
        strict_1.default.equal(sms.length, 0);
        await call(closure.approveJobQualityReview, 'musteri', {});
        strict_1.default.equal(job().status, 'otp_pending');
        const code = /(\d{6})/.exec(sms[0].message)[1];
        strict_1.default.equal(sms[0].toPhone, '+905550000000');
        await strict_1.default.rejects(call(confirmJobOtp, 'usta', { otp: code === '111111' ? '222222' : '111111' }), /hatalı/);
        strict_1.default.deepEqual(released, []);
        await call(confirmJobOtp, 'usta', { otp: code });
        strict_1.default.equal(job().status, 'completed');
        strict_1.default.equal(job().fullAddressHidden, true);
        strict_1.default.equal(store.get('users/usta').isLockedByActiveJob, false);
        strict_1.default.deepEqual(released, ['tx1']);
        strict_1.default.equal(store.get('payments/pay1').state, 'provider_release_approved');
        strict_1.default.equal(job().paymentStage, 'released');
        strict_1.default.deepEqual(notices, [
            ['usta', 'Ödeme alındı'],
            ['musteri', 'Son işinizi değerlendirmek ister misiniz?'],
            ['usta', 'İş tamamlandı. Yeni işler için müsaitsiniz.'],
        ]);
    });
    (0, node_test_1.it)('a payout problem never blocks the closing of the job', async () => {
        store.set('providerFinancePrivate/usta', { ...store.get('providerFinancePrivate/usta'), reviewStatus: 'pending' });
        await payAndFinishWork();
        await call(closure.recordJobEvidenceStage, 'usta', { evidenceStage: 'after', mediaUrl: 'https://x/after.jpg' });
        await call(advanceProviderWorkflow, 'usta', { step: 'completed' });
        await call(closure.approveJobQualityReview, 'musteri', {});
        await call(confirmJobOtp, 'usta', { otp: /(\d{6})/.exec(sms[0].message)[1] });
        strict_1.default.equal(job().status, 'completed');
        strict_1.default.deepEqual(released, []);
        strict_1.default.equal(store.get('payments/pay1').state, 'paid_held');
    });
    (0, node_test_1.it)('a refunded late payment stays refunded when the result page is opened again', async () => {
        giveSecretsOf(iyzicoPaymentCallback);
        store.set('jobs/job1', { ...job(), status: 'cancelled' });
        const first = await settleIyzicoCheckoutByToken('token');
        strict_1.default.equal(first.reason, 'cancelled_job_refunded');
        strict_1.default.equal(store.get('payments/pay1').state, 'cancelled');
        const again = await settleIyzicoCheckoutByToken('token');
        strict_1.default.equal(again.ok, false);
        strict_1.default.equal(again.reason, 'cancelled_job_refunded');
        strict_1.default.equal(store.get('payments/pay1').state, 'cancelled');
        strict_1.default.deepEqual(iyzicoCalls, ['retrieve', 'cancel']);
        strict_1.default.deepEqual(lateRefunds, [true]);
        strict_1.default.equal(job().status, 'cancelled');
    });
    (0, node_test_1.it)('two calls at the same moment never bring a refunded payment back', async () => {
        giveSecretsOf(iyzicoPaymentCallback);
        store.set('jobs/job1', { ...job(), status: 'cancelled' });
        await Promise.all([settleIyzicoCheckoutByToken('token'), settleIyzicoCheckoutByToken('token')]);
        strict_1.default.equal(store.get('payments/pay1').state, 'cancelled');
        strict_1.default.ok(!lateRefunds.includes(false));
    });
    (0, node_test_1.it)('a replay never writes over a refund or a payout', async () => {
        giveSecretsOf(iyzicoPaymentCallback);
        for (const [state, ok] of [
            ['refunded', false], ['refund_pending', false],
            ['release_pending', true], ['release_failed', true], ['provider_release_approved', true],
        ]) {
            store.set('payments/pay1', { ...store.get('payments/pay1'), state });
            const result = await settleIyzicoCheckoutByToken('token');
            strict_1.default.equal(result.ok, ok, state);
            strict_1.default.equal(result.state, state);
            strict_1.default.equal(store.get('payments/pay1').state, state);
        }
        strict_1.default.deepEqual(iyzicoCalls, []);
        strict_1.default.deepEqual(notices, []);
        strict_1.default.equal(job().status, 'payment_pending');
    });
    (0, node_test_1.it)('staff cancel a paid job and the customer gets everything back, once', async () => {
        store.set('staff/ekip', { employmentStatus: 'active', isProtectedSuperAdmin: true });
        store.set('staff/destek', { employmentStatus: 'active', roleTemplate: 'customer_support_agent' });
        await strict_1.default.rejects(call(adminRefundJobPayment, 'ekip', { reason: 'deneme' }), /iade edilecek ödeme yok/);
        await payAndFinishWork();
        for (const uid of ['musteri', 'usta', 'destek']) {
            await strict_1.default.rejects(call(adminRefundJobPayment, uid, { reason: 'deneme' }), { code: 'permission-denied' });
        }
        await strict_1.default.rejects(call(adminRefundJobPayment, 'ekip', {}), /nedenini/);
        notices.length = 0;
        await call(adminRefundJobPayment, 'ekip', { reason: 'deneme' });
        strict_1.default.equal(job().status, 'cancelled');
        strict_1.default.equal(job().paymentStage, 'refunded');
        strict_1.default.equal(store.get('payments/pay1').state, 'cancelled');
        strict_1.default.deepEqual(notices, [['musteri', 'Ödemeniz iade edildi']]);
        await strict_1.default.rejects(call(adminRefundJobPayment, 'ekip', { reason: 'tekrar' }), /iade edilecek ödeme yok/);
        strict_1.default.deepEqual(iyzicoCalls, ['retrieve', 'cancel']);
        strict_1.default.deepEqual(released, []);
    });
    (0, node_test_1.it)('a refund that iyzico refused can be tried again, and money sent to the usta is never touched', async () => {
        store.set('staff/ekip', { employmentStatus: 'active', isProtectedSuperAdmin: true });
        await payAndFinishWork();
        iyzicoCalls.push('cancel'); // the stand-in refuses from now on
        await strict_1.default.rejects(call(adminRefundJobPayment, 'ekip', { reason: 'deneme' }), /tamamlanamadı/);
        strict_1.default.equal(job().status, 'cancelled');
        strict_1.default.equal(job().paymentStage === 'refunded', false);
        strict_1.default.equal(store.get('payments/pay1').state, 'paid_held');
        iyzicoCalls.length = 0;
        await call(adminRefundJobPayment, 'ekip', { reason: 'deneme' });
        strict_1.default.equal(job().paymentStage, 'refunded');
        store.set('payments/pay1', { ...store.get('payments/pay1'), state: 'provider_release_approved' });
        await strict_1.default.rejects(call(adminRefundJobPayment, 'ekip', { reason: 'deneme' }), /ustaya gönderilmiş/);
    });
    (0, node_test_1.it)('every function that closes a job can reach iyzico for the payout', () => {
        for (const fn of [confirmJobOtp, closure.adminForceCompleteJob]) {
            for (const key of SECRETS)
                strict_1.default.ok(declaredSecrets(fn).includes(key), key);
        }
    });
});
