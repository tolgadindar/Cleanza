"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCorporateJobInvoiceData = void 0;
exports.getCorporateJobInvoiceDataHandler = getCorporateJobInvoiceDataHandler;
/**
 * Corporate invoice/receipt data — an INTERNAL Cleanza record for a paid
 * corporate job, not an official GİB e-Fatura. Real e-Fatura (via a
 * licensed entegratör, e.g. TÜRMOB-LUCA) is not yet wired up; this exists
 * so corporate finance users have something to download for their own
 * bookkeeping in the meantime. All amounts are computed server-side from
 * the authoritative payment record — the client never supplies or derives
 * pricing (CLEANZA_PRICING_ARCHITECTURE §16).
 */
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const job_invoice_1 = require("./job_invoice");
const organization_membership_1 = require("./organization_membership");
const db = () => (0, admin_sdk_1.adminFirestore)();
const CAPTURED_PAYMENT_STATES = new Set([
    'paid_held',
    'provider_release_approved',
    'release_pending',
    'release_failed',
]);
function text(value) {
    return typeof value === 'string' ? value.trim() : '';
}
function roundMoney(value) {
    return Math.round(value * 100) / 100;
}
async function assertAuthed(request) {
    const uid = text(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    return uid;
}
async function getCorporateJobInvoiceDataHandler(request) {
    const uid = await assertAuthed(request);
    const jobId = text(request.data?.jobId);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli.');
    const jobSnap = await db().collection('jobs').doc(jobId).get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    const job = jobSnap.data();
    const organizationId = text(job.organizationId);
    if (!organizationId) {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş kurumsal bir işe ait değil.');
    }
    const membership = await (0, organization_membership_1.resolveOrgMembership)(uid, organizationId, {
        actorKey: text(request.data?.actorKey) || undefined,
        actingRole: text(request.data?.actingRole) || undefined,
    });
    if (!(0, organization_membership_1.membershipCanFinance)(membership)) {
        throw new https_1.HttpsError('permission-denied', 'Fatura kayıtlarını görüntülemek için finans yetkisi gerekir.');
    }
    const paymentQuery = await db()
        .collection('payments')
        .where('jobId', '==', jobId)
        .where('organizationId', '==', organizationId)
        .get();
    if (paymentQuery.empty) {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş için ödeme kaydı bulunamadı.');
    }
    const payment = (0, job_invoice_1.newestPayment)(paymentQuery.docs).data();
    const state = text(payment.state);
    if (!CAPTURED_PAYMENT_STATES.has(state)) {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş için henüz tahsil edilmiş bir ödeme yok.');
    }
    const orgSnap = await db().collection('organizations').doc(organizationId).get();
    const org = (orgSnap.data() || {});
    const grossMinor = Number(payment.grossMinor ?? 0);
    const providerAmountMinor = Number(payment.providerAmountMinor ?? 0);
    const platformCommissionMinor = Number(payment.platformCommissionMinor ?? grossMinor - providerAmountMinor);
    const vatRate = cleanza_pricing_1.DEFAULT_FINANCE_CONFIG.vatRate;
    const platformFeeGross = platformCommissionMinor / 100;
    const platformFeeNet = roundMoney(platformFeeGross / (1 + vatRate));
    const platformFeeVat = roundMoney(platformFeeGross - platformFeeNet);
    return {
        invoiceNumber: `INV-${jobId}`,
        isOfficialEInvoice: false,
        issuedAt: new Date().toISOString(),
        currency: 'TRY',
        organization: {
            legalName: text(org.legalName) || text(org.displayName) || null,
            taxNumber: text(org.taxNumber) || null,
            invoiceAddress: text(org.invoiceAddress) || null,
            invoiceEmail: text(org.invoiceEmail) || null,
        },
        job: {
            id: jobId,
            title: text(job.title) || null,
            category: text(job.category) || text(job.serviceId) || null,
        },
        amounts: {
            providerAmount: roundMoney(providerAmountMinor / 100),
            platformFeeNet,
            platformFeeVat,
            vatRate,
            customerTotal: roundMoney(grossMinor / 100),
        },
    };
}
exports.getCorporateJobInvoiceData = (0, https_1.onCall)(getCorporateJobInvoiceDataHandler);
