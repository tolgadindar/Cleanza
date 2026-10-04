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
exports.listStaffPayments = exports.reconcileIyzicoPayment = void 0;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const staff_permissions_1 = require("../admin/staff_permissions");
const notification_secrets_1 = require("../notifications/notification_secrets");
const iyzico_callback_1 = require("./iyzico_callback");
const iyzico_config_1 = require("./iyzico_config");
/**
 * Staff action: re-ask iyzico about a checkout and settle it. For a customer who
 * paid at iyzico while our callback never arrived or failed half-way (the
 * payment then sits in awaiting_customer_payment / the job never turns paid).
 * Idempotent - an already settled payment only repairs the job and re-sends the
 * (deduplicated) notifications.
 */
exports.reconcileIyzicoPayment = (0, https_1.onCall)({ enforceAppCheck: true, secrets: [iyzico_config_1.IYZICO_API_KEY, iyzico_config_1.IYZICO_SECRET_KEY, ...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'payments.read_masked');
    const paymentId = String(request.data?.paymentId ?? '').trim();
    if (!paymentId)
        throw new https_1.HttpsError('invalid-argument', 'paymentId gerekli.');
    const secret = await admin.firestore().collection('paymentPrivate').doc(paymentId).get();
    const token = String(secret.data()?.iyzicoToken ?? '').trim();
    if (!token)
        throw new https_1.HttpsError('failed-precondition', 'Bu ödeme için iyzico oturumu bulunamadı.');
    const outcome = await (0, iyzico_callback_1.settleIyzicoCheckoutByToken)(token);
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'payment_reconciled',
        actorUid: ctx.uid,
        paymentId,
        ok: outcome.ok,
        reason: outcome.reason,
    });
    return { ok: outcome.ok, reason: outcome.reason, state: outcome.state ?? null };
});
const millis = (value) => {
    const ts = value;
    return ts && typeof ts.toMillis === 'function' ? ts.toMillis() : null;
};
/**
 * Staff view of customer payments. `payments/{id}` is deliberately unreadable
 * from the client (admins collection only, and it holds the marketplace split),
 * so the CRM reads this sanitized projection through the Admin SDK instead of
 * the rules being loosened. No iyzico token, card or buyer data is returned.
 */
exports.listStaffPayments = (0, https_1.onCall)({ enforceAppCheck: true }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'payments.read_masked');
    const wantTest = request.data?.testData === true;
    const db = admin.firestore();
    const snap = await db.collection('payments').orderBy('updatedAt', 'desc').limit(150).get();
    const docs = snap.docs.filter((d) => (d.data().isTestData === true) === wantTest).slice(0, 100);
    const jobRefs = [...new Set(docs.map((d) => String(d.data().jobId ?? '')).filter(Boolean))].map((id) => db.collection('jobs').doc(id));
    const jobSnaps = jobRefs.length ? await db.getAll(...jobRefs) : [];
    const jobs = new Map(jobSnaps.map((j) => [j.id, j.data() ?? {}]));
    return {
        payments: docs.map((d) => {
            const p = d.data();
            const job = jobs.get(String(p.jobId ?? '')) ?? {};
            return {
                paymentId: d.id,
                jobId: String(p.jobId ?? ''),
                jobTitle: String(job.title ?? ''),
                jobStatus: String(job.status ?? ''),
                state: String(p.state ?? ''),
                grossMinor: Number(p.grossMinor ?? 0),
                providerAmountMinor: Number(p.providerAmountMinor ?? 0),
                platformCommissionMinor: Number(p.platformCommissionMinor ?? 0),
                isTestData: p.isTestData === true,
                createdAtMs: millis(p.createdAt),
                updatedAtMs: millis(p.updatedAt),
                verifiedAtMs: millis(p.verifiedAt),
            };
        }),
    };
});
