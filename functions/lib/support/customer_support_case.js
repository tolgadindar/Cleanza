"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listCustomerSupportCases = exports.submitCustomerSupportCase = void 0;
exports.submitCustomerSupportCaseHandler = submitCustomerSupportCaseHandler;
exports.listCustomerSupportCasesHandler = listCustomerSupportCasesHandler;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const crm_workspace_1 = require("../admin/crm_workspace");
const email_provider_1 = require("../notifications/email_provider");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const SUPPORT_INBOX = 'info@cleanza.com.tr';
const SUPPORT_CATEGORY_MAP = {
    job_request: { caseType: 'customer_request', labelTr: 'İş talebi' },
    provider: { caseType: 'provider_request', labelTr: 'Usta' },
    payment: { caseType: 'payment_question', labelTr: 'Ödeme' },
    cancellation: { caseType: 'cancellation', labelTr: 'İptal' },
    technical: { caseType: 'technical_problem', labelTr: 'Teknik sorun' },
    complaint: { caseType: 'complaint', labelTr: 'Şikâyet' },
    other: { caseType: 'customer_request', labelTr: 'Diğer' },
};
const CUSTOMER_STATUS_LABELS = {
    new: 'Alındı',
    assigned: 'İnceleniyor',
    in_progress: 'İnceleniyor',
    waiting_for_customer: 'Müşteri bekleniyor',
    waiting_for_provider: 'İnceleniyor',
    waiting_for_internal_team: 'İnceleniyor',
    escalated: 'İnceleniyor',
    resolved: 'Çözüldü',
    closed: 'Kapatıldı',
    reopened: 'İnceleniyor',
};
function text(value) {
    return String(value ?? '').trim();
}
function db() {
    return (0, admin_sdk_1.adminFirestore)();
}
function maskEmail(email) {
    const at = email.indexOf('@');
    if (at <= 1)
        return '***';
    return `${email.slice(0, 2)}***${email.slice(at)}`;
}
function requestEnvironment(request, testRunId) {
    const env = text(request.data?.environment);
    if (env === 'live' || env === 'sandbox')
        return env;
    if (testRunId)
        return 'sandbox';
    return 'live';
}
async function createCrmCaseForSupport(params) {
    const ref = db().collection('crm_cases').doc();
    const caseNumber = `C${Date.now().toString().slice(-8)}`;
    const queue = (0, crm_workspace_1.routeCaseQueue)(params.caseType, params.priority);
    await ref.set({
        caseId: ref.id,
        caseNumber,
        caseType: params.caseType,
        priority: params.priority,
        status: 'new',
        customerId: params.customerId,
        providerId: null,
        jobId: params.jobId ?? null,
        assignedAgentId: null,
        assignedTeam: queue,
        queue,
        subject: params.subject,
        description: params.description,
        tags: params.tags ?? ['customer_support'],
        environment: params.environment,
        isTestData: params.environment === 'sandbox',
        testRunId: text(params.testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        resolvedAt: null,
        resolutionCode: null,
        isLocked: false,
    });
    await db().collection('crm_case_activities').doc().set({
        caseId: ref.id,
        action: 'case_created',
        actorStaffId: 'system',
        actorRole: 'system',
        metadata: { source: 'customer_support_case' },
        environment: params.environment,
        isTestData: params.environment === 'sandbox',
        testRunId: text(params.testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return { caseId: ref.id, caseNumber };
}
async function recordSandboxEmailOutbox(payload) {
    await db().collection('customer_support_email_outbox').add({
        ...payload,
        recordedAt: firestore_1.FieldValue.serverTimestamp(),
    });
}
async function submitCustomerSupportCaseHandler(request) {
    const uid = text(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const subject = text(request.data?.subject);
    const description = text(request.data?.description);
    const categoryKey = text(request.data?.category) || 'other';
    const relatedJobId = text(request.data?.relatedJobId) || undefined;
    const preferredCallback = request.data?.preferredCallback === true;
    const testRunId = text(request.data?.testRunId) || undefined;
    const environment = requestEnvironment(request, testRunId);
    if (subject.length < 3) {
        throw new https_1.HttpsError('invalid-argument', 'Konu en az 3 karakter olmalıdır.');
    }
    if (description.length < 10) {
        throw new https_1.HttpsError('invalid-argument', 'Açıklama en az 10 karakter olmalıdır.');
    }
    const mapped = SUPPORT_CATEGORY_MAP[categoryKey] ?? SUPPORT_CATEGORY_MAP.other;
    const userSnap = await db().collection('users').doc(uid).get();
    const user = (userSnap.data() ?? {});
    const displayName = text(user.publicDisplayName) || text(user.displayName) || 'Cleanza Müşteri';
    const email = text(user.email);
    const phone = text(user.phoneNumber);
    if (preferredCallback && phone.length < 10) {
        throw new https_1.HttpsError('failed-precondition', 'Geri arama için doğrulanmış telefon gerekli.');
    }
    if (!user.phoneVerified && preferredCallback) {
        throw new https_1.HttpsError('failed-precondition', 'Telefon doğrulaması gerekli.');
    }
    const crm = await createCrmCaseForSupport({
        caseType: mapped.caseType,
        priority: categoryKey === 'complaint' ? 'high' : 'normal',
        subject,
        description,
        customerId: uid,
        jobId: relatedJobId,
        environment,
        testRunId,
        tags: ['customer_support', `support_category:${categoryKey}`],
    });
    const supportRef = db().collection('customer_support_cases').doc();
    const customerStatus = CUSTOMER_STATUS_LABELS.new;
    await supportRef.set({
        supportCaseId: supportRef.id,
        caseId: crm.caseId,
        caseNumber: crm.caseNumber,
        customerId: uid,
        subject,
        description,
        category: categoryKey,
        categoryLabelTr: mapped.labelTr,
        relatedJobId: relatedJobId ?? null,
        preferredCallback,
        callbackPhone: preferredCallback ? phone : null,
        customerStatus,
        crmStatus: 'new',
        environment,
        isTestData: environment === 'sandbox',
        testRunId: testRunId ?? null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    const crmDeepLink = `https://cleanza.com.tr/crm/cases/${crm.caseId}`;
    const emailBody = [
        `Destek talebi: ${crm.caseNumber}`,
        `Müşteri: ${displayName}`,
        `E-posta: ${maskEmail(email)}`,
        preferredCallback ? `Geri arama: ${phone}` : 'Geri arama: Hayır',
        `Kategori: ${mapped.labelTr}`,
        `Konu: ${subject}`,
        `Açıklama: ${description}`,
        relatedJobId ? `İlgili iş: ${relatedJobId}` : 'İlgili iş: —',
        `CRM: ${crmDeepLink}`,
    ].join('\n');
    let emailStatus;
    if (environment === 'sandbox' || testRunId) {
        await recordSandboxEmailOutbox({
            toEmail: SUPPORT_INBOX,
            subject: `[SANDBOX] Cleanza destek ${crm.caseNumber}`,
            body: emailBody,
            caseId: crm.caseId,
            supportCaseId: supportRef.id,
            testRunId: testRunId ?? null,
        });
        emailStatus = 'sandbox_recorded';
    }
    else {
        const sent = await (0, email_provider_1.sendEmailNotification)({
            toEmail: SUPPORT_INBOX,
            subject: `Cleanza destek talebi ${crm.caseNumber}`,
            body: emailBody,
        });
        emailStatus = sent.status;
    }
    return {
        ok: true,
        supportCaseId: supportRef.id,
        caseId: crm.caseId,
        caseNumber: crm.caseNumber,
        customerStatus,
        emailStatus,
    };
}
async function listCustomerSupportCasesHandler(request) {
    const uid = text(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const snap = await db()
        .collection('customer_support_cases')
        .where('customerId', '==', uid)
        .orderBy('createdAt', 'desc')
        .limit(25)
        .get();
    const cases = snap.docs.map((doc) => {
        const data = doc.data();
        const crmStatus = text(data.crmStatus) || 'new';
        return {
            supportCaseId: doc.id,
            caseNumber: text(data.caseNumber),
            subject: text(data.subject),
            categoryLabelTr: text(data.categoryLabelTr),
            customerStatus: CUSTOMER_STATUS_LABELS[crmStatus] ?? text(data.customerStatus),
            createdAt: data.createdAt ?? null,
        };
    });
    return { ok: true, cases };
}
exports.submitCustomerSupportCase = (0, https_1.onCall)({ region: 'us-central1' }, submitCustomerSupportCaseHandler);
exports.listCustomerSupportCases = (0, https_1.onCall)({ region: 'us-central1' }, listCustomerSupportCasesHandler);
