"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const job_status_notice_1 = require("../notifications/job_status_notice");
const iyzico_callback_1 = require("../payments/iyzico_callback");
const iyzico_checkout_1 = require("../payments/iyzico_checkout");
const allFunctions = __importStar(require("../index"));
const job_cancelled_statuses_1 = require("./job_cancelled_statuses");
const job_invoice_1 = require("./job_invoice");
const job_otp_delivery_1 = require("./job_otp_delivery");
const product_order_core_1 = require("./product_order_core");
const read = (path) => (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', path), 'utf8');
/** Secrets a deployed function can actually read at run time. */
function boundSecrets(name) {
    const fn = allFunctions[name];
    strict_1.default.ok(fn, `${name} is not exported`);
    return (fn.__endpoint?.secretEnvironmentVariables ?? []).map((s) => s.key);
}
(0, node_test_1.describe)('functions that move money or send SMS can read their keys', () => {
    for (const name of ['confirmJobOtp', 'adminForceCompleteJob', 'createIyzicoCheckoutSession']) {
        (0, node_test_1.it)(`${name}: iyzico and SMS`, () => {
            const keys = boundSecrets(name);
            for (const key of ['IYZICO_API_KEY', 'IYZICO_SECRET_KEY', 'SMS_API_KEY', 'SMTP_PASS']) {
                strict_1.default.ok(keys.includes(key), `${name} misses ${key}`);
            }
        });
    }
    for (const name of ['acceptOfferForJob', 'submitCustomerSupportCase', 'onJobStatusUpdated']) {
        (0, node_test_1.it)(`${name}: SMS and e-mail`, () => {
            const keys = boundSecrets(name);
            for (const key of ['SMS_API_KEY', 'SMTP_PASS'])
                strict_1.default.ok(keys.includes(key), `${name} misses ${key}`);
        });
    }
    (0, node_test_1.it)('the payout is awaited, not left running after the response', () => {
        for (const path of ['payments/confirm_job_otp.ts', 'marketplace/phase10_closure.ts']) {
            strict_1.default.match(read(path), /await autoReleaseIyzicoPaymentForJob\(jobId\)/);
            strict_1.default.doesNotMatch(read(path), /void autoReleaseIyzicoPaymentForJob/);
        }
    });
});
(0, node_test_1.describe)('a service job can be closed with the code the usta types', () => {
    const usta = { isProductOrder: false, actorIsProvider: true, actorIsCustomer: false, matchedSmsCode: true };
    (0, node_test_1.it)('counts as acceptance once the customer approved the work in the app', () => {
        strict_1.default.equal((0, product_order_core_1.smsCodeIsDeliveryAcceptance)({ ...usta, customerApprovedWork: true }), true);
    });
    (0, node_test_1.it)('never without the approval, with a wrong or test code, or for the customer alone', () => {
        strict_1.default.equal((0, product_order_core_1.smsCodeIsDeliveryAcceptance)(usta), false);
        strict_1.default.equal((0, product_order_core_1.smsCodeIsDeliveryAcceptance)({ ...usta, customerApprovedWork: true, matchedSmsCode: false }), false);
        strict_1.default.equal((0, product_order_core_1.smsCodeIsDeliveryAcceptance)({ ...usta, customerApprovedWork: true, actorIsCustomer: true }), false);
        strict_1.default.equal((0, product_order_core_1.smsCodeIsDeliveryAcceptance)({ ...usta, customerApprovedWork: true, actorIsProvider: false }), false);
    });
    (0, node_test_1.it)('the approval is read from the server-only review record, not from the job', () => {
        strict_1.default.match(read('marketplace/phase10_closure.ts'), /customerReviewRecorded: !reviewsSnap\.empty/);
        strict_1.default.match(read('payments/confirm_job_otp.ts'), /customerApprovedWork: gateCtx\.customerReviewRecorded/);
    });
    (0, node_test_1.it)('the SMS tells the customer to give the code to the usta and fits one message', () => {
        const sms = (0, job_otp_delivery_1.jobOtpSms)('123456');
        strict_1.default.match(sms, /123456/);
        strict_1.default.match(sms, /ustaniza soyleyin/);
        strict_1.default.ok(sms.length <= 160);
    });
    (0, node_test_1.it)('arming the code never touches a job that is already closed', () => {
        const src = read('index.ts');
        strict_1.default.match(src, /if \(current\.status !== 'otp_pending'\) return;/);
    });
});
(0, node_test_1.describe)('a cancelled job stays cancelled and frees its usta', () => {
    (0, node_test_1.it)('a payment that arrives after the cancellation is a late one, a replay is not', () => {
        strict_1.default.equal((0, job_cancelled_statuses_1.isLatePaymentForCancelledJob)({ status: 'cancelled' }), true);
        strict_1.default.equal((0, job_cancelled_statuses_1.isLatePaymentForCancelledJob)({ status: 'cancelled', isPaid: true }), false);
        strict_1.default.equal((0, job_cancelled_statuses_1.isLatePaymentForCancelledJob)({ status: 'payment_pending' }), false);
        strict_1.default.equal((0, job_cancelled_statuses_1.isLatePaymentForCancelledJob)({ status: 'completed' }), false);
        strict_1.default.equal((0, job_cancelled_statuses_1.isLatePaymentForCancelledJob)(undefined), false);
        strict_1.default.equal((0, job_cancelled_statuses_1.isCancelledJobStatus)('Expired'), true);
    });
    (0, node_test_1.it)('the refund check comes before the job is marked paid, on both paths', () => {
        const src = read('payments/iyzico_callback.ts');
        const calls = src.match(/const late = await refundIfJobCancelled\(\);\s*if \(late\) return late;\s*if \(!\(await applyJobSideEffects\(\)\)\)/g);
        strict_1.default.equal(calls?.length, 2);
    });
    (0, node_test_1.it)('the page after a late payment never says the money is held', () => {
        strict_1.default.match((0, iyzico_callback_1.paymentReturnPage)(false, 'cancelled_job_refunded'), /ödemeniz iade edildi/);
        strict_1.default.match((0, iyzico_callback_1.paymentReturnPage)(false, 'cancelled_job_refund_failed'), /yeniden ödeme yapmayın/);
        strict_1.default.doesNotMatch((0, iyzico_callback_1.paymentReturnPage)(false, 'cancelled_job_refunded'), /havuza alındı/);
        strict_1.default.match((0, iyzico_callback_1.paymentReturnPage)(true, 'settled'), /havuza alındı/);
    });
    (0, node_test_1.it)('cancelling releases the usta and closes the accepted offer', () => {
        const src = read('marketplace/customer_job_cancellation.ts');
        strict_1.default.match(src, /releaseProviderFromJob\(providerId, jobId\)/);
        strict_1.default.match(src, /'in', \['pending', 'accepted'\]/);
        strict_1.default.match(read('marketplace/provider_job_lock.ts'), /activeJobId \?\? ''\) !== jobId\) continue;/);
    });
    (0, node_test_1.it)('nobody pays twice, and a customer cannot pull the money back while the work goes on', () => {
        strict_1.default.ok(iyzico_checkout_1.SETTLED_PAYMENT_STATES.has('paid_held'));
        strict_1.default.ok(!iyzico_checkout_1.SETTLED_PAYMENT_STATES.has('failed'));
        strict_1.default.match(read('payments/iyzico_reversal.ts'), /if \(!isCancelledJobStatus\(job\.status\)\) \{\s*throw/);
    });
});
(0, node_test_1.describe)('each step of a job is told to the other side', () => {
    const step = (from, to, extra = {}) => (0, job_status_notice_1.jobStepNotices)({ status: from }, { status: to, ...extra });
    (0, node_test_1.it)('customer: on the way, arrived, started, finished', () => {
        strict_1.default.equal(step('payment_received', 'provider_on_the_way')[0].to, 'customer');
        strict_1.default.equal(step('provider_on_the_way', 'provider_arrived')[0].to, 'customer');
        strict_1.default.equal(step('provider_arrived', 'work_started')[0].to, 'customer');
        const done = step('work_started', 'work_completed')[0];
        strict_1.default.equal(done.to, 'customer');
        strict_1.default.equal(done.inApp, true);
        strict_1.default.match(done.body, /onaylayın/);
    });
    (0, node_test_1.it)('usta: accepted, given by staff, paid, correction wanted, approved, cancelled', () => {
        strict_1.default.match(step('offer_received', 'payment_pending', { offerStatus: 'accepted' })[0].title, /Kabul/);
        const given = step('waiting_offers', 'payment_pending', { offerStatus: 'accepted', dispatchedToInternalTeam: true });
        strict_1.default.match(given[0].title, /Cleanza size bir iş verdi/);
        strict_1.default.equal(step('payment_pending', 'payment_received')[0].to, 'provider');
        strict_1.default.equal(step('work_completed', 'correction_required')[0].to, 'provider');
        strict_1.default.match(step('work_completed', 'otp_pending')[0].body, /6 haneli kodu/);
        strict_1.default.equal(step('payment_pending', 'cancelled')[0].to, 'provider');
    });
    (0, node_test_1.it)('says nothing twice, and product orders keep their own messages', () => {
        strict_1.default.deepEqual(step('work_started', 'work_started'), []);
        strict_1.default.deepEqual(step('customer_cancelled', 'cancelled'), []);
        strict_1.default.deepEqual(step('waiting_offers', 'payment_pending', { jobKind: 'product_install', offerStatus: 'accepted' }), []);
        strict_1.default.ok(!step('payment_pending', 'cancelled', { jobKind: 'product_install' })[0].inApp);
    });
});
(0, node_test_1.it)('the invoice uses the newest payment record of the job', () => {
    const doc = (id, ms) => ({
        id,
        data: () => (ms === undefined ? {} : { updatedAt: { toMillis: () => ms } }),
    });
    strict_1.default.equal((0, job_invoice_1.newestPayment)([doc('old', 1), doc('new', 5), doc('none')]).id, 'new');
    strict_1.default.equal((0, job_invoice_1.newestPayment)([doc('only')]).id, 'only');
});
