"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.processPendingCustomerSupportCases = exports.listCustomerSupportCases = exports.submitCustomerSupportCase = void 0;
exports.submitCustomerSupportCaseHandler = submitCustomerSupportCaseHandler;
exports.listCustomerSupportCasesHandler = listCustomerSupportCasesHandler;
exports.processPendingCustomerSupportCasesHandler = processPendingCustomerSupportCasesHandler;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const crm_workspace_1 = require("../admin/crm_workspace");
const staff_permissions_1 = require("../admin/staff_permissions");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const email_provider_1 = require("../notifications/email_provider");
const notification_engine_1 = require("../notifications/notification_engine");
const notification_secrets_1 = require("../notifications/notification_secrets");
const voice_outbound_satisfaction_call_1 = require("./voice_outbound_satisfaction_call");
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
    // Owner decision 2026-10-13: close the loop the red-team audit flagged —
    // the AI voice/notification stack already exists for every other case
    // type, so a brand-new support request should never just sit unactioned
    // waiting for a staff member to notice it. Sandbox/test submissions are
    // excluded (no real call, no real SMS) — only real production requests.
    if (environment === 'live') {
        if (preferredCallback) {
            const toNumber = (0, phone_verification_core_1.normalizePhoneE164)(phone);
            if (toNumber) {
                await (0, voice_outbound_satisfaction_call_1.triggerCustomerSupportCallbackCall)({
                    caseId: crm.caseId,
                    customerId: uid,
                    customerName: displayName,
                    toNumber,
                    subject,
                    categoryLabel: mapped.labelTr,
                });
            }
        }
        else {
            await (0, notification_engine_1.createNotificationForUser)(uid, 'customerSupportCaseReceived', {
                title: 'Destek talebiniz alındı',
                body: `${mapped.labelTr} konulu talebiniz (${crm.caseNumber}) ekibimize ulaştı, en kısa sürede dönüş yapacağız.`,
                actionRoute: '/support_case_detail',
            }).catch((error) => console.error('CUSTOMER_SUPPORT_ACK_NOTIFICATION_FAILED', {
                caseId: crm.caseId,
                message: error instanceof Error ? error.message : String(error),
            }));
        }
    }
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
const OPEN_CASE_STATUSES = [
    'new',
    'assigned',
    'in_progress',
    'waiting_for_internal_team',
    'waiting_for_customer',
    'waiting_for_provider',
    'reopened',
];
function wasContacted(caseData) {
    return (caseData.outboundCallTriggered === true ||
        Boolean(caseData.lastManualContactKind) ||
        caseData.source === 'voice_ai');
}
/**
 * Owner request 2026-10-13: "6 adet destek kayıdı var, AI halletsin şunları
 * derhal" — a one-time, explicitly-triggered sweep of the EXISTING backlog of
 * un-actioned support cases, using the same per-case logic
 * submitCustomerSupportCaseHandler now runs automatically for brand-new ones
 * (call if callback requested, otherwise an acknowledgment notification).
 * Deliberately NOT a cron — unlike the provider-onboarding call tier, this
 * never runs unattended against an unknown-sized backlog; it only acts when
 * the owner calls it, and only on cases this exact check has not already
 * marked contacted (safe to press more than once).
 */
async function processPendingCustomerSupportCasesHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'cases.update');
    if (ctx.roleTemplate !== 'super_admin') {
        throw new https_1.HttpsError('permission-denied', 'Bu işlem yalnızca super_admin rolüne açık.');
    }
    const openSnap = await db()
        .collection('crm_cases')
        .where('status', 'in', OPEN_CASE_STATUSES)
        .limit(500)
        .get();
    const candidates = openSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((c) => c.isTestData !== true &&
        Array.isArray(c.tags) &&
        c.tags.includes('customer_support') &&
        !wasContacted(c));
    let calledCount = 0;
    let messagedCount = 0;
    let skippedNoPhoneCount = 0;
    const processedCaseNumbers = [];
    for (const crmCase of candidates) {
        const supportSnap = await db()
            .collection('customer_support_cases')
            .where('caseId', '==', crmCase.id)
            .limit(1)
            .get();
        if (supportSnap.empty)
            continue;
        const support = supportSnap.docs[0].data();
        const customerId = text(support.customerId);
        if (!customerId)
            continue;
        const preferredCallback = support.preferredCallback === true;
        const callbackPhone = text(support.callbackPhone);
        const toNumber = preferredCallback ? (0, phone_verification_core_1.normalizePhoneE164)(callbackPhone) : '';
        if (preferredCallback && toNumber) {
            const userSnap = await db().collection('users').doc(customerId).get();
            const user = (userSnap.data() ?? {});
            const displayName = text(user.publicDisplayName) || text(user.displayName) || 'Müşteri';
            void (0, voice_outbound_satisfaction_call_1.triggerCustomerSupportCallbackCall)({
                caseId: crmCase.id,
                customerId,
                customerName: displayName,
                toNumber,
                subject: text(support.subject),
                categoryLabel: text(support.categoryLabelTr),
            });
            calledCount += 1;
            processedCaseNumbers.push(text(crmCase.caseNumber) || crmCase.id);
        }
        else if (preferredCallback) {
            // Geri arama istendi ama kayıtlı telefon yok/doğrulanmamış — AI çağrı
            // atamaz, personel yoksa da kimse elle aramaz, bu yüzden en azından
            // bildirimle haber veriyoruz.
            skippedNoPhoneCount += 1;
            void (0, notification_engine_1.createNotificationForUser)(customerId, 'customerSupportCaseReceived', {
                title: 'Destek talebiniz alındı',
                body: `${text(support.categoryLabelTr)} konulu talebiniz (${text(support.caseNumber)}) ekibimize ulaştı, en kısa sürede dönüş yapacağız.`,
                actionRoute: '/support_case_detail',
            }).catch((error) => console.error('SUPPORT_BACKLOG_ACK_NOTIFICATION_FAILED', {
                caseId: crmCase.id,
                message: error instanceof Error ? error.message : String(error),
            }));
            processedCaseNumbers.push(text(crmCase.caseNumber) || crmCase.id);
        }
        else {
            void (0, notification_engine_1.createNotificationForUser)(customerId, 'customerSupportCaseReceived', {
                title: 'Destek talebiniz alındı',
                body: `${text(support.categoryLabelTr)} konulu talebiniz (${text(support.caseNumber)}) ekibimize ulaştı, en kısa sürede dönüş yapacağız.`,
                actionRoute: '/support_case_detail',
            }).catch((error) => console.error('SUPPORT_BACKLOG_ACK_NOTIFICATION_FAILED', {
                caseId: crmCase.id,
                message: error instanceof Error ? error.message : String(error),
            }));
            messagedCount += 1;
            processedCaseNumbers.push(text(crmCase.caseNumber) || crmCase.id);
        }
    }
    return {
        ok: true,
        scanned: candidates.length,
        calledCount,
        messagedCount,
        skippedNoPhoneCount,
        processedCaseNumbers,
    };
}
exports.submitCustomerSupportCase = (0, https_1.onCall)({ region: 'us-central1', secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, submitCustomerSupportCaseHandler);
exports.listCustomerSupportCases = (0, https_1.onCall)({ region: 'us-central1' }, listCustomerSupportCasesHandler);
exports.processPendingCustomerSupportCases = (0, https_1.onCall)({ region: 'us-central1' }, processPendingCustomerSupportCasesHandler);
