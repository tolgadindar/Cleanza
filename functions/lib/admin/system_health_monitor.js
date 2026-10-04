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
Object.defineProperty(exports, "__esModule", { value: true });
exports.systemHealthMonitor = exports.STUCK_PAYMENT_MINUTES = void 0;
exports.evaluateSystemHealth = evaluateSystemHealth;
exports.emailReasonText = emailReasonText;
exports.runSystemHealthCheck = runSystemHealthCheck;
/**
 * Silent-failure watchdog (2026-10-04). Two things went wrong without anybody
 * noticing: the e-mail channel was dead in production for weeks, and a paid
 * order was invisible to staff. This scheduled check looks for the symptoms
 * every 30 minutes and tells staff (in-app + push) once per day per problem.
 *
 * It only reads and alerts - it never changes payments or jobs. Fixing a stuck
 * payment is the staff "iyzico'dan yeniden doğrula" action (reconcileIyzicoPayment).
 */
const admin = __importStar(require("firebase-admin"));
const scheduler_1 = require("firebase-functions/v2/scheduler");
const email_provider_1 = require("../notifications/email_provider");
const notification_secrets_1 = require("../notifications/notification_secrets");
const notification_triggers_helpers_1 = require("../notifications/notification_triggers_helpers");
const sms_provider_1 = require("../notifications/sms_provider");
const db = () => admin.firestore();
/** A payment that has been waiting on the customer/iyzico this long needs a human look. */
exports.STUCK_PAYMENT_MINUTES = 45;
const PENDING_STATES = new Set(['awaiting_customer_payment', 'verification_pending', 'initialization_pending']);
const PAID_STATES = new Set(['paid_held', 'provider_release_approved']);
/** Pure: turns a snapshot of the system into the list of problems worth alerting on. */
function evaluateSystemHealth(input) {
    const problems = [];
    const real = input.payments.filter((p) => !p.isTestData);
    const stuck = real.filter((p) => PENDING_STATES.has(p.state) &&
        p.updatedAtMs !== null &&
        input.nowMs - p.updatedAtMs > exports.STUCK_PAYMENT_MINUTES * 60 * 1000);
    if (stuck.length > 0) {
        problems.push({
            key: 'payments_stuck',
            title: 'Bekleyen ödeme var',
            body: `${stuck.length} ödeme ${exports.STUCK_PAYMENT_MINUTES} dakikadan uzun süredir tamamlanmadı. ` +
                "Müşteri ödeme yaptıysa CRM > Ödemeler'de \"iyzico'dan yeniden doğrula\" ile kontrol edin.",
        });
    }
    const unlinked = real.filter((p) => PAID_STATES.has(p.state) && p.jobIsPaid === false);
    if (unlinked.length > 0) {
        problems.push({
            key: 'paid_job_not_marked',
            title: 'Ödenmiş ama iş güncellenmemiş',
            body: `${unlinked.length} ödeme alınmış görünüyor ama işi "ödendi" değil. ` +
                "CRM > Ödemeler'den yeniden doğrulayın, iş otomatik düzelir.",
        });
    }
    if (!input.emailConfigured) {
        problems.push({
            key: 'email_channel_down',
            title: 'E-posta kanalı kapalı',
            body: 'E-posta gönderimi yapılandırılmamış, hiçbir e-posta gitmiyor. ' +
                (input.emailMissingReason ? `Neden: ${emailReasonText(input.emailMissingReason)} ` : '') +
                'Firebase gizli anahtarlarını (SMTP ayarları) kontrol edin.',
        });
    }
    if (!input.smsConfigured) {
        problems.push({
            key: 'sms_channel_down',
            title: 'SMS kanalı kapalı',
            body: 'SMS gönderimi yapılandırılmamış. Giriş doğrulama kodları ve SMS bildirimleri gitmeyebilir.',
        });
    }
    return problems;
}
/** Plain-language cause for the codes checkEmailConfigPresence() returns. */
function emailReasonText(reason) {
    switch (reason) {
        case 'EMAIL_PROVIDER_missing':
            return 'EMAIL_PROVIDER tanımlı değil (değeri "smtp" olmalı).';
        case 'EMAIL_PROVIDER_not_smtp':
            return 'EMAIL_PROVIDER değeri "smtp" değil (olması gereken: smtp).';
        case 'SMTP_HOST_missing':
            return 'SMTP_HOST eksik.';
        case 'SMTP_USER_missing':
            return 'SMTP_USER eksik.';
        case 'SMTP_PASS_missing':
            return 'SMTP_PASS eksik.';
        case 'EMAIL_FROM_missing':
            return 'EMAIL_FROM eksik.';
        default:
            return `${reason}.`;
    }
}
const millis = (value) => {
    const ts = value;
    return ts && typeof ts.toMillis === 'function' ? ts.toMillis() : null;
};
async function loadRecentPayments() {
    const since = admin.firestore.Timestamp.fromMillis(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const snap = await db().collection('payments').where('updatedAt', '>=', since).limit(300).get();
    const jobIds = [...new Set(snap.docs.map((d) => String(d.data().jobId ?? '')).filter(Boolean))];
    const jobSnaps = jobIds.length ? await db().getAll(...jobIds.map((id) => db().collection('jobs').doc(id))) : [];
    const jobPaid = new Map(jobSnaps.map((j) => [j.id, j.exists ? j.data()?.isPaid === true : null]));
    return snap.docs.map((d) => {
        const p = d.data();
        return {
            id: d.id,
            state: String(p.state ?? ''),
            updatedAtMs: millis(p.updatedAt),
            isTestData: p.isTestData === true,
            jobIsPaid: jobPaid.get(String(p.jobId ?? '')) ?? null,
        };
    });
}
async function runSystemHealthCheck(nowMs = Date.now()) {
    const email = (0, email_provider_1.checkEmailConfigPresence)();
    const problems = evaluateSystemHealth({
        nowMs,
        payments: await loadRecentPayments(),
        emailConfigured: email.configured,
        emailMissingReason: email.missingReason,
        smsConfigured: (0, sms_provider_1.isSmsConfigured)(),
    });
    const day = new Date(nowMs).toISOString().slice(0, 10);
    for (const problem of problems) {
        // One alert per problem per day: the id is deterministic, notifyStaffAlert dedups on it.
        await (0, notification_triggers_helpers_1.notifyStaffAlert)({
            dedupeKey: `health_${problem.key}_${day}`,
            title: problem.title,
            body: problem.body,
        }).catch((error) => console.error('SYSTEM_HEALTH_ALERT_FAILED', {
            key: problem.key,
            message: error instanceof Error ? error.message : String(error),
        }));
    }
    console.log('SYSTEM_HEALTH_CHECKED', { problems: problems.map((p) => p.key) });
    return problems;
}
exports.systemHealthMonitor = (0, scheduler_1.onSchedule)({
    schedule: 'every 30 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS],
}, async () => {
    await runSystemHealthCheck();
});
