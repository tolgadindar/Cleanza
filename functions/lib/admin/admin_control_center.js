"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.executeAdminControlAction = exports.getAdminControlCenterSnapshot = void 0;
exports.sanitizeAdminProjection = sanitizeAdminProjection;
exports.assertEnvironmentIsolation = assertEnvironmentIsolation;
exports.assertTransition = assertTransition;
exports.executeControlAction = executeControlAction;
exports.getControlCenterSnapshot = getControlCenterSnapshot;
const crypto_1 = require("crypto");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const panel_admin_auth_1 = require("../test_accounts/panel_admin_auth");
const staff_permissions_1 = require("./staff_permissions");
const db = () => (0, admin_sdk_1.adminFirestore)();
const ADMIN_SAFE_KEYS = new Set([
    'id', 'providerId', 'customerId', 'jobId', 'paymentId', 'voucherId', 'status',
    'providerStatus', 'reviewStatus', 'paymentStatus', 'closureStatus', 'qualityStatus',
    'correctionStatus', 'otpStatus', 'isProviderApproved', 'paymentEligible',
    'invoiceCapable', 'expenseVoucherEligible', 'isTestData', 'testRunId', 'environment',
    'isProduction', 'legalStatus', 'subMerchantType', 'providerTier', 'primaryCategory',
    'serviceCategories', 'serviceCity', 'serviceDistricts', 'riskTags', 'failureCode',
    'failureStage', 'createdAt', 'updatedAt', 'closedAt', 'issuedAt', 'deadlineAt',
    'signatureStatus', 'evidenceStatus', 'currency', 'amount', 'counts', 'providers',
    'payments', 'paidHeld', 'failures', 'approved', 'pending', 'suspended',
]);
function sanitizeAdminProjection(input) {
    const output = {};
    for (const [key, value] of Object.entries(input)) {
        if (!ADMIN_SAFE_KEYS.has(key))
            continue;
        if (Array.isArray(value)) {
            output[key] = value.map((item) => item && typeof item === 'object'
                ? sanitizeAdminProjection(item) : item);
        }
        else if (value && typeof value === 'object' && !(value instanceof firestore_1.Timestamp)) {
            output[key] = sanitizeAdminProjection(value);
        }
        else {
            output[key] = value;
        }
    }
    return output;
}
function assertEnvironmentIsolation(data, requested, testRunId) {
    const isTest = data.isTestData === true;
    const environment = String(data.environment ?? (isTest ? 'sandbox' : 'live'));
    if (environment !== requested)
        throw new https_1.HttpsError('failed-precondition', 'Ortam eşleşmiyor.');
    if (requested === 'sandbox') {
        const actualRun = String(data.testRunId ?? '');
        if (!isTest || !testRunId || actualRun !== testRunId || data.isProduction === true) {
            throw new https_1.HttpsError('failed-precondition', 'Test izolasyonu doğrulanamadı.');
        }
    }
    else if (isTest || data.isProduction === false) {
        throw new https_1.HttpsError('failed-precondition', 'Canlı kayıt doğrulanamadı.');
    }
}
const PROVIDER_TRANSITIONS = {
    pending: new Set(['approved', 'rejected']),
    approved: new Set(['suspended']),
    suspended: new Set(['approved', 'rejected']),
    rejected: new Set(['pending']),
};
const FINANCE_TRANSITIONS = {
    pending_accounting_review: new Set(['approved_for_invoice', 'approved_for_expense_voucher', 'tax_registration_required', 'rejected']),
    approved_for_invoice: new Set(['suspended']),
    approved_for_expense_voucher: new Set(['suspended']),
    tax_registration_required: new Set(['pending_accounting_review', 'rejected']),
    suspended: new Set(['pending_accounting_review']),
    rejected: new Set(['pending_accounting_review']),
};
const PAYMENT_TRANSITIONS = {
    payment_missing: new Set(['paid_held', 'failed', 'cancelled']),
    paid_held: new Set(['provider_release_approved', 'refund_pending', 'fraud_review']),
    refund_pending: new Set(['refunded', 'refund_failed']),
    fraud_review: new Set(['paid_held', 'cancelled']),
    provider_release_approved: new Set(['release_failed']),
    release_failed: new Set(['provider_release_approved']),
};
const VOUCHER_TRANSITIONS = {
    pending_accounting_review: new Set(['approved', 'rejected']),
    approved: new Set(['issued']),
    issued: new Set(['payment_authorized']),
    payment_authorized: new Set([]),
    rejected: new Set(['pending_accounting_review']),
};
function assertTransition(kind, before, after, target) {
    const graph = kind === 'provider' ? PROVIDER_TRANSITIONS
        : kind === 'finance' ? FINANCE_TRANSITIONS
            : kind === 'expense_voucher' ? VOUCHER_TRANSITIONS
                : PAYMENT_TRANSITIONS;
    if (!graph[before]?.has(after))
        throw new https_1.HttpsError('failed-precondition', 'Durum geçişine izin verilmiyor.');
    if (kind === 'payment' && after === 'provider_release_approved' && target.closureStatus !== 'closed') {
        throw new https_1.HttpsError('failed-precondition', 'İş kapanmadan hakediş onaylanamaz.');
    }
}
function collectionFor(kind) {
    if (kind === 'provider')
        return 'users';
    if (kind === 'finance')
        return 'providerFinancePrivate';
    if (kind === 'expense_voucher')
        return 'expenseVouchersPrivate';
    if (kind === 'payment')
        return 'payments';
    throw new https_1.HttpsError('invalid-argument', 'İşlem türü geçersiz.');
}
function permissionForControlAction(kind, nextStatus) {
    if (kind === 'provider') {
        if (nextStatus === 'suspended')
            return 'providers.suspend';
        if (nextStatus === 'approved')
            return 'providers.reactivate';
        return 'providers.approve';
    }
    if (kind === 'finance')
        return 'accounting.review';
    if (kind === 'payment')
        return 'accounting.review';
    if (kind === 'expense_voucher')
        return 'vouchers.manage';
    throw new https_1.HttpsError('invalid-argument', 'İşlem türü geçersiz.');
}
async function assertAdminPermission(request, permission) {
    try {
        const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
        (0, staff_permissions_1.assertStaffPermission)(ctx, permission);
        return;
    }
    catch (error) {
        if (error instanceof https_1.HttpsError && error.code !== 'permission-denied')
            throw error;
    }
    await (0, panel_admin_auth_1.assertPanelAdmin)(request);
}
async function executeControlAction(request) {
    const body = (request.data ?? {});
    const kind = String(body.kind ?? '');
    const nextStatus = String(body.nextStatus ?? '').trim();
    await assertAdminPermission(request, permissionForControlAction(kind, nextStatus));
    const environment = String(body.environment ?? '');
    const testRunId = String(body.testRunId ?? '').trim() || undefined;
    const reason = String(body.reason ?? '').trim();
    const targetId = String(body.targetId ?? '').trim();
    if (!targetId || !nextStatus || !reason || !['sandbox', 'live'].includes(environment)) {
        throw new https_1.HttpsError('invalid-argument', 'Zorunlu işlem bilgileri eksik.');
    }
    const targetRef = db().collection(collectionFor(kind)).doc(targetId);
    const correlationId = (0, crypto_1.randomUUID)();
    const auditRef = db().collection('adminAuditEvents').doc();
    let sanitizedBefore = {};
    let sanitizedAfter = {};
    await db().runTransaction(async (tx) => {
        const snap = await tx.get(targetRef);
        if (!snap.exists)
            throw new https_1.HttpsError('not-found', 'Kayıt bulunamadı.');
        const before = snap.data();
        assertEnvironmentIsolation(before, environment, testRunId);
        const current = String(before.status ?? before.providerStatus ?? before.reviewStatus ?? '');
        assertTransition(kind, current, nextStatus, before);
        if (kind === 'expense_voucher' && before.issuedAt && nextStatus === 'issued') {
            throw new https_1.HttpsError('already-exists', 'Mükerrer gider pusulası işlemi engellendi.');
        }
        const statusField = kind === 'provider' ? 'providerStatus' : kind === 'finance' ? 'reviewStatus' : 'status';
        const patch = { [statusField]: nextStatus, updatedAt: firestore_1.FieldValue.serverTimestamp() };
        if (kind === 'finance') {
            patch.paymentEligible = nextStatus === 'approved_for_invoice' || nextStatus === 'approved_for_expense_voucher';
            patch.invoiceCapable = nextStatus === 'approved_for_invoice';
            patch.expenseVoucherEligible = nextStatus === 'approved_for_expense_voucher';
        }
        if (kind === 'provider')
            patch.isProviderApproved = nextStatus === 'approved';
        sanitizedBefore = sanitizeAdminProjection(before);
        sanitizedAfter = sanitizeAdminProjection({ ...before, ...patch });
        tx.update(targetRef, patch);
        tx.create(auditRef, {
            actorUid: request.auth.uid, action: `${kind}_status_change`, targetType: kind,
            targetId, before: sanitizedBefore, after: sanitizedAfter, reason, correlationId,
            testRunId: testRunId ?? null, environment, serverTimestamp: firestore_1.FieldValue.serverTimestamp(),
        });
    });
    return { ok: true, correlationId, target: sanitizedAfter };
}
async function count(query) {
    return (await query.count().get()).data().count;
}
async function getControlCenterSnapshot(request) {
    await assertAdminPermission(request, 'dashboard.read');
    const body = (request.data ?? {});
    const environment = String(body.environment ?? 'sandbox');
    if (!['sandbox', 'live'].includes(environment))
        throw new https_1.HttpsError('invalid-argument', 'Ortam geçersiz.');
    const isTest = environment === 'sandbox';
    const users = db().collection('users').where('isTestData', '==', isTest);
    const jobs = db().collection('jobs').where('isTestData', '==', isTest);
    const payments = db().collection('payments').where('isTestData', '==', isTest);
    const finance = db().collection('providerFinancePrivate').where('isTestData', '==', isTest);
    const vouchers = db().collection('expenseVouchersPrivate').where('isTestData', '==', isTest);
    const disputes = db().collection('legalDisputeCases').where('isTestData', '==', isTest);
    const alerts = db().collection('securityAlerts').where('isTestData', '==', isTest);
    const [customers, approved, pending, suspended, activeJobs, corrections, held, paymentFailures, accountingQueue, voucherQueue, disputeCount, securityAlertCount] = await Promise.all([
        count(users.where('userType', '==', 'customer')),
        count(users.where('providerStatus', '==', 'approved')),
        count(users.where('providerStatus', '==', 'pending')),
        count(users.where('providerStatus', '==', 'suspended')),
        count(jobs.where('status', 'in', ['accepted', 'in_progress', 'waiting_customer_confirmation'])),
        count(jobs.where('correctionStatus', '==', 'requested')),
        count(payments.where('status', '==', 'paid_held')),
        count(payments.where('status', 'in', ['failed', 'release_failed', 'refund_failed'])),
        count(finance.where('reviewStatus', '==', 'pending_accounting_review')),
        count(vouchers.where('reviewStatus', '==', 'pending_accounting_review')),
        count(disputes.where('status', 'in', ['open', 'under_review'])),
        count(alerts.where('status', '==', 'open')),
    ]);
    return { environment, generatedAt: new Date().toISOString(), counts: { customers, providers: { approved, pending, suspended }, activeJobs, corrections, payments: { paidHeld: held, failures: paymentFailures }, accountingQueue, expenseVoucherQueue: voucherQueue, disputes: disputeCount, securityAlerts: securityAlertCount } };
}
exports.getAdminControlCenterSnapshot = (0, https_1.onCall)({ enforceAppCheck: true }, getControlCenterSnapshot);
exports.executeAdminControlAction = (0, https_1.onCall)({ enforceAppCheck: true }, async (request) => {
    try {
        return await executeControlAction(request);
    }
    catch (error) {
        if (request.auth?.uid) {
            const body = (request.data ?? {});
            await db().collection('adminAuditEvents').add({
                actorUid: request.auth.uid,
                action: 'denied_admin_action',
                targetType: String(body.kind ?? 'unknown').slice(0, 64),
                targetId: String(body.targetId ?? 'unknown').slice(0, 128),
                correlationId: (0, crypto_1.randomUUID)(),
                environment: String(body.environment ?? 'unknown').slice(0, 16),
                testRunId: String(body.testRunId ?? '').slice(0, 128) || null,
                serverTimestamp: firestore_1.FieldValue.serverTimestamp(),
            });
        }
        throw error;
    }
});
