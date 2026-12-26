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
exports.markCustomerInvoiceHandled = exports.listCustomerInvoiceHelperItems = void 0;
exports.listCustomerInvoiceHelperItemsHandler = listCustomerInvoiceHelperItemsHandler;
exports.markCustomerInvoiceHandledHandler = markCustomerInvoiceHandledHandler;
/**
 * Customer e-Arşiv invoice preparation helper — NOT a GİB submission. Cleanza
 * does not have a programmatic entegratör connection yet (2026-10-11); staff
 * manually create the real e-Arşiv Fatura in the external portal (TÜRMOB
 * Luca). This callable computes the net/KDV split from the canonical payment
 * record so staff copy correct numbers instead of recalculating by hand —
 * the exact mistake that caused a wrong first submission on 2026-10-11.
 * See job_invoice.ts for the parallel customer-facing receipt record.
 *
 * TCKN exposure: FEATURE_OWNERSHIP.md forbids projecting the customer's T.C.
 * kimlik number onto any client-readable surface. This tool is the one
 * explicit, narrow exception — the external portal requires it — so the
 * number is included only when the caller is super_admin, and every such
 * read is logged to adminAuditEvents.
 */
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const staff_permissions_1 = require("../admin/staff_permissions");
const customer_identity_private_1 = require("../payments/customer_identity_private");
const customer_request_link_core_1 = require("./customer_request_link_core");
const db = () => (0, admin_sdk_1.adminFirestore)();
const CAPTURED_PAYMENT_STATES = ['paid_held', 'provider_release_approved', 'release_pending', 'release_failed'];
function text(value) {
    return typeof value === 'string' ? value.trim() : '';
}
function roundMoney(value) {
    return Math.round(value * 100) / 100;
}
function splitPlatformFee(payment) {
    const netMinor = Number(payment.platformFeeNetMinor ?? NaN);
    const vatMinor = Number(payment.platformFeeVatMinor ?? NaN);
    if (Number.isFinite(netMinor) && Number.isFinite(vatMinor)) {
        return { net: roundMoney(netMinor / 100), vat: roundMoney(vatMinor / 100) };
    }
    // Payments created before this field existed — reverse-engineer from the
    // aggregated commission, same approach job_invoice.ts already used.
    const grossMinor = Number(payment.grossMinor ?? 0);
    const providerAmountMinor = Number(payment.providerAmountMinor ?? 0);
    const commissionMinor = Number(payment.platformCommissionMinor ?? grossMinor - providerAmountMinor);
    const vatRate = cleanza_pricing_1.DEFAULT_FINANCE_CONFIG.vatRate;
    const commissionGross = commissionMinor / 100;
    const net = roundMoney(commissionGross / (1 + vatRate));
    return { net, vat: roundMoney(commissionGross - net) };
}
async function listCustomerInvoiceHelperItemsHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'accounting.review');
    const includeTckn = ctx.roleTemplate === 'super_admin';
    const snap = await db()
        .collection('payments')
        .where('state', 'in', CAPTURED_PAYMENT_STATES)
        .limit(150)
        .get();
    const paymentDocs = snap.docs
        .filter((d) => d.data().isTestData !== true && !d.data().customerInvoiceMarkedAt)
        .sort((a, b) => {
        const am = (a.data().releasedAt ?? a.data().updatedAt)?.toMillis?.() ?? 0;
        const bm = (b.data().releasedAt ?? b.data().updatedAt)?.toMillis?.() ?? 0;
        return bm - am;
    });
    const jobIds = [...new Set(paymentDocs.map((d) => text(d.data().jobId)).filter(Boolean))];
    const jobSnaps = jobIds.length
        ? await db().getAll(...jobIds.map((id) => db().collection('jobs').doc(id)))
        : [];
    const jobsById = new Map(jobSnaps.map((s) => [s.id, s.data() ?? {}]));
    // Firm details the customer typed on the request page (customer_request_link.ts).
    const firmSnaps = jobIds.length
        ? await db().getAll(...jobIds.map((id) => db().collection(customer_request_link_core_1.FIRM_INVOICES_COLLECTION).doc(id)))
        : [];
    const firmsByJob = new Map(firmSnaps.filter((s) => s.exists).map((s) => [s.id, s.data() ?? {}]));
    let auditLogged = false;
    const rawItems = await Promise.all(paymentDocs.map(async (d) => {
        const payment = d.data();
        const jobId = text(payment.jobId);
        const job = jobsById.get(jobId) ?? {};
        // Product sales: the usta invoices the buyer; Cleanza bills its commission to
        // the usta monthly (payments/commission_invoices.ts).
        if (text(job.jobKind) === 'product_install')
            return null;
        // Corporate jobs invoice through the organization, not an individual customer.
        if (text(job.organizationId))
            return null;
        const { net: platformFeeNet, vat: platformFeeVat } = splitPlatformFee(payment);
        const providerAmount = roundMoney(Number(payment.providerAmountMinor ?? 0) / 100);
        const customerTotal = roundMoney(Number(payment.grossMinor ?? 0) / 100);
        let customerTckn = null;
        if (includeTckn) {
            const customerId = text(payment.customerId) || text(job.customerId) || text(job.userId);
            if (customerId) {
                customerTckn = (await (0, customer_identity_private_1.readCustomerIdentityNumber)(customerId, {})) || null;
                auditLogged = true;
            }
        }
        const firm = firmsByJob.get(jobId);
        return {
            paymentId: d.id,
            firm: firm
                ? { title: text(firm.title), taxOffice: text(firm.taxOffice), taxNumber: text(firm.taxNumber) }
                : null,
            jobId,
            jobTitle: text(job.title) || text(job.serviceName) || text(job.categoryLabel) || null,
            customerName: text(job.customerName) || text(job.customerPublicName) || null,
            customerEmail: text(job.customerEmail) || null,
            customerAddress: text(job.fullAddress) || text(job.publicLocationText) || null,
            customerTckn,
            amounts: {
                providerAmount,
                platformFeeNet,
                platformFeeVat,
                vatRate: cleanza_pricing_1.DEFAULT_FINANCE_CONFIG.vatRate,
                customerTotal,
            },
            releasedAtMs: (payment.releasedAt ?? payment.updatedAt)?.toMillis?.() ?? null,
        };
    }));
    const items = rawItems.filter((item) => item !== null);
    if (auditLogged) {
        const uid = text(request.auth?.uid);
        await db().collection('adminAuditEvents').add({
            actorUid: uid,
            action: 'customer_invoice_helper_tckn_view',
            targetType: 'customer_invoice_helper',
            targetId: 'list',
            reason: 'super_admin, müşteri e-Arşiv fatura yardımcı ekranında TCKN görüntüledi.',
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
        }).catch((error) => {
            console.error('CUSTOMER_INVOICE_HELPER_TCKN_AUDIT_FAILED', { uid, error });
        });
    }
    return { ok: true, items };
}
async function markCustomerInvoiceHandledHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'accounting.review');
    const paymentId = text(request.data?.paymentId);
    if (!paymentId)
        throw new https_1.HttpsError('invalid-argument', 'paymentId gerekli.');
    const note = text(request.data?.note).slice(0, 500);
    const uid = text(request.auth?.uid);
    await db().collection('payments').doc(paymentId).set({
        customerInvoiceMarkedAt: admin.firestore.FieldValue.serverTimestamp(),
        customerInvoiceMarkedByUid: uid,
        customerInvoiceNote: note || null,
    }, { merge: true });
    await db().collection('adminAuditEvents').add({
        actorUid: uid,
        action: 'customer_invoice_marked_handled',
        targetType: 'payment',
        targetId: paymentId,
        reason: note || 'Müşteri e-Arşiv faturası elle TÜRMOB’a girildi olarak işaretlendi.',
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
    }).catch((error) => {
        console.error('CUSTOMER_INVOICE_MARKED_AUDIT_FAILED', { uid, error });
    });
    return { ok: true };
}
exports.listCustomerInvoiceHelperItems = (0, https_1.onCall)({ enforceAppCheck: true }, listCustomerInvoiceHelperItemsHandler);
exports.markCustomerInvoiceHandled = (0, https_1.onCall)({ enforceAppCheck: true }, markCustomerInvoiceHandledHandler);
