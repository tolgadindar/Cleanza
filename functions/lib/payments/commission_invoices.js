"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.markCommissionInvoice = exports.listCommissionInvoices = exports.BILLABLE_PAYMENT_STATES = void 0;
exports.istanbulMonth = istanbulMonth;
exports.commissionOrder = commissionOrder;
exports.listCommissionInvoicesHandler = listCommissionInvoicesHandler;
exports.markCommissionInvoiceHandler = markCommissionInvoiceHandler;
/**
 * Cleanza's commission on product sales is billed to the usta once a month, in
 * one invoice. This lists what to bill and records that it was billed; the
 * invoice itself is issued outside Cleanza.
 *
 * Counted: completed product orders whose payment is still captured (a refunded
 * or cancelled payment drops out). Amounts come from the payment record
 * (`platformFeeNetMinor` / `platformFeeVatMinor`), never from the client.
 */
const https_1 = require("firebase-functions/v2/https");
const staff_permissions_1 = require("../admin/staff_permissions");
const product_order_core_1 = require("../marketplace/product_order_core");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const db = () => (0, admin_sdk_1.adminFirestore)();
const COLLECTION = 'commissionInvoices';
/** Money was taken and has not gone back to the buyer. */
exports.BILLABLE_PAYMENT_STATES = ['paid_held', 'provider_release_approved', 'release_pending', 'release_failed'];
const ORDER_LIMIT = 1000;
function text(value) {
    return String(value ?? '').trim();
}
/** "2026-12" for the Istanbul calendar month of an instant. */
function istanbulMonth(ms) {
    return new Date(ms + 3 * 60 * 60 * 1000).toISOString().slice(0, 7);
}
function commissionOrder(jobId, job, payment) {
    if (!exports.BILLABLE_PAYMENT_STATES.includes(text(payment.state)))
        return null;
    const netMinor = Number(payment.platformFeeNetMinor ?? NaN);
    const vatMinor = Number(payment.platformFeeVatMinor ?? NaN);
    if (!Number.isFinite(netMinor) || !Number.isFinite(vatMinor))
        return null;
    const order = (job.productOrder ?? {});
    const completedAtMs = order.completedAt?.toMillis?.() ?? 0;
    return {
        jobId,
        providerId: text(job.acceptedProviderId),
        title: text(job.title),
        completedAtMs,
        netMinor,
        vatMinor,
    };
}
async function loadMonth(month, includeTest) {
    const jobs = await db().collection('jobs').where('productOrder.stage', '==', 'completed').limit(ORDER_LIMIT).get();
    const inMonth = jobs.docs.filter((d) => {
        const job = d.data();
        const done = job.productOrder?.completedAt?.toMillis?.();
        return (0, product_order_core_1.isProductInstallJob)(job) && !!done && istanbulMonth(done) === month && (job.isTestData === true) === includeTest;
    });
    const orders = await Promise.all(inMonth.map(async (d) => {
        const payments = await db().collection('payments').where('jobId', '==', d.id).limit(10).get();
        for (const p of payments.docs) {
            const row = commissionOrder(d.id, d.data(), p.data());
            if (row)
                return row;
        }
        return null;
    }));
    return orders.filter((o) => o !== null && !!o.providerId);
}
function requireMonth(value) {
    const month = text(value);
    if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))
        throw new https_1.HttpsError('invalid-argument', 'Ay seçin.');
    return month;
}
const sum = (orders, key) => orders.reduce((total, o) => total + o[key], 0);
/** Sandbox marks never occupy the real month. */
const markId = (month, providerId, test) => `${month}_${providerId}${test ? '_test' : ''}`;
async function listCommissionInvoicesHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'accounting.review');
    const month = requireMonth(request.data?.month);
    const includeTest = request.data?.includeTest === true;
    const orders = await loadMonth(month, includeTest);
    const providerIds = [...new Set(orders.map((o) => o.providerId))];
    const rows = await Promise.all(providerIds.map(async (providerId) => {
        const [user, finance, mark] = await Promise.all([
            db().collection('users').doc(providerId).get(),
            db().collection('providerFinancePrivate').doc(providerId).get(),
            db().collection(COLLECTION).doc(markId(month, providerId, includeTest)).get(),
        ]);
        const f = (finance.data() ?? {});
        const mine = orders.filter((o) => o.providerId === providerId).sort((a, b) => a.completedAtMs - b.completedAtMs);
        const netMinor = sum(mine, 'netMinor');
        const vatMinor = sum(mine, 'vatMinor');
        const issued = mark.data();
        return {
            providerId,
            providerName: text(user.data()?.fullName) || 'Usta',
            title: text(f.registeredTitle) || text(f.legalCompanyTitle),
            taxOffice: text(f.taxOffice),
            taxNumber: text(f.taxNumber),
            net: netMinor / 100,
            vat: vatMinor / 100,
            total: (netMinor + vatMinor) / 100,
            orders: mine.map((o) => ({
                jobId: o.jobId,
                title: o.title,
                completedAtMs: o.completedAtMs,
                net: o.netMinor / 100,
                vat: o.vatMinor / 100,
            })),
            issued: issued
                ? {
                    invoiceNo: text(issued.invoiceNo),
                    invoiceDate: text(issued.invoiceDate),
                    total: (Number(issued.netMinor ?? 0) + Number(issued.vatMinor ?? 0)) / 100,
                }
                : null,
        };
    }));
    rows.sort((a, b) => a.providerName.localeCompare(b.providerName, 'tr'));
    return { ok: true, month, rows };
}
async function markCommissionInvoiceHandler(request, nowMs = Date.now()) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'accounting.review');
    const month = requireMonth(request.data?.month);
    const providerId = text(request.data?.providerId);
    const invoiceNo = text(request.data?.invoiceNo);
    const invoiceDate = text(request.data?.invoiceDate);
    const includeTest = request.data?.includeTest === true;
    if (!providerId || providerId.includes('/'))
        throw new https_1.HttpsError('invalid-argument', 'Usta seçin.');
    if (invoiceNo.length < 3 || invoiceNo.length > 40)
        throw new https_1.HttpsError('invalid-argument', 'Fatura numarasını yazın.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(invoiceDate))
        throw new https_1.HttpsError('invalid-argument', 'Fatura tarihini seçin.');
    // One invoice per month: marking early would leave later sales unbilled.
    if (month >= istanbulMonth(nowMs)) {
        throw new https_1.HttpsError('failed-precondition', 'Ay bitmeden o ayın faturası işaretlenemez.');
    }
    const orders = (await loadMonth(month, includeTest)).filter((o) => o.providerId === providerId);
    if (orders.length === 0)
        throw new https_1.HttpsError('failed-precondition', 'Bu ayda faturalanacak sipariş yok.');
    const ref = db().collection(COLLECTION).doc(markId(month, providerId, includeTest));
    const record = {
        month,
        providerId,
        invoiceNo,
        invoiceDate,
        netMinor: sum(orders, 'netMinor'),
        vatMinor: sum(orders, 'vatMinor'),
        jobIds: orders.map((o) => o.jobId),
        markedByUid: ctx.uid,
        isTestData: includeTest,
    };
    await db().runTransaction(async (tx) => {
        if ((await tx.get(ref)).exists) {
            throw new https_1.HttpsError('already-exists', 'Bu ustanın bu ayki faturası zaten kesildi olarak işaretli.');
        }
        const at = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
        tx.set(ref, { ...record, markedAt: at });
        tx.set(db().collection('adminAuditEvents').doc(), {
            actorUid: ctx.uid,
            action: 'commission_invoice_marked',
            targetType: 'commissionInvoice',
            targetId: ref.id,
            reason: `Komisyon faturası ${invoiceNo} (${invoiceDate}) kesildi olarak işaretlendi.`,
            createdAt: at,
        });
    });
    return { ok: true };
}
exports.listCommissionInvoices = (0, https_1.onCall)({ enforceAppCheck: true }, (request) => listCommissionInvoicesHandler(request));
exports.markCommissionInvoice = (0, https_1.onCall)({ enforceAppCheck: true }, (request) => markCommissionInvoiceHandler(request));
