"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.evaluateRegulatedProviderEligibility = exports.PEST_REQUIRED_DOCS = exports.PERIODIC_SPECIALIST_CAPABILITY = exports.PERIODIC_CATEGORY = exports.PEST_LEGACY = exports.PEST_CATEGORY = void 0;
exports.isPestJob = isPestJob;
exports.isPeriodicJob = isPeriodicJob;
exports.isAuthorizedInspection = isAuthorizedInspection;
exports.toDate = toDate;
exports.assertPestProviderEligible = assertPestProviderEligible;
exports.assertPeriodicSpecialistEligible = assertPeriodicSpecialistEligible;
/**
 * Phase 09 — server-side regulated credential eligibility.
 * Operational keys only (PestControlCatalog / periodic specialist).
 */
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.PEST_CATEGORY = 'pest_control';
exports.PEST_LEGACY = 'ilaclama';
exports.PERIODIC_CATEGORY = 'periodic_maintenance';
exports.PERIODIC_SPECIALIST_CAPABILITY = 'authorized_periodic_control_specialist';
exports.PEST_REQUIRED_DOCS = [
    'pest_application_permit',
    'ilaclama_yetki_belgesi',
    'biyosidal_uygulama_belgesi',
];
function isPestJob(job) {
    const categoryId = String(job.categoryId ?? job.serviceId ?? job.serviceCategoryId ?? '').trim();
    const category = String(job.category ?? job.categoryName ?? '').trim();
    const normalizedCategory = category.toLowerCase();
    return (categoryId === exports.PEST_CATEGORY ||
        categoryId === exports.PEST_LEGACY ||
        category === exports.PEST_CATEGORY ||
        category === exports.PEST_LEGACY ||
        normalizedCategory.includes('ilaclama') ||
        normalizedCategory.includes('ilaçlama') ||
        String(job.fulfillmentModel ?? '').includes('pest') ||
        String(job.requestType ?? '') === 'pest_control');
}
function isPeriodicJob(job) {
    const category = String(job.category ?? job.serviceId ?? '').trim();
    const kind = String(job.kind ?? job.maintenanceKind ?? '').trim();
    return (category === exports.PERIODIC_CATEGORY ||
        kind === 'authorized_periodic_inspection' ||
        kind === 'preventive_maintenance' ||
        String(job.maintenancePlanId ?? '').trim().length > 0 ||
        String(job.maintenanceOccurrenceId ?? '').trim().length > 0);
}
function isAuthorizedInspection(job) {
    return (String(job.kind ?? job.maintenanceKind ?? '') ===
        'authorized_periodic_inspection');
}
function parseTruthy(v) {
    return v === true || v === 'true' || v === 1 || v === '1';
}
function toDate(value) {
    if (!value)
        return null;
    if (value instanceof Date)
        return value;
    if (typeof value === 'string' || typeof value === 'number') {
        const d = new Date(value);
        return Number.isFinite(d.getTime()) ? d : null;
    }
    if (typeof value === 'object' && value !== null && 'toDate' in value) {
        try {
            return value.toDate();
        }
        catch {
            return null;
        }
    }
    return null;
}
/**
 * Assert pest-control provider eligibility for a job.
 * Throws HttpsError with Turkish message on denial.
 */
async function assertPestProviderEligible(input) {
    const providerId = input.providerId.trim();
    const job = input.job;
    if (!isPestJob(job)) {
        return {
            ok: true,
            domain: 'none',
            reasons: [],
            messageTr: '',
        };
    }
    const reasons = [];
    const now = input.nowMs ?? Date.now();
    const subserviceId = String(job.subserviceId ?? job.serviceId ?? job.category ?? '').trim();
    const userSnap = await db().collection('users').doc(providerId).get();
    const user = (userSnap.data() || {});
    const verifSnap = await db()
        .collection('pestControlVerifications')
        .doc(providerId)
        .get();
    const verif = (verifSnap.data() ||
        user.providerVerification ||
        {});
    // Production / test boundary
    const jobIsTest = job.isTestData === true;
    const credIsTest = verif.isTestData === true ||
        verif.testCredentialOnly === true ||
        verif.testOnly === true;
    if (!jobIsTest && credIsTest) {
        reasons.push('test_credential_in_production');
    }
    if (jobIsTest) {
        const jobRun = String(job.testRunId ?? '').trim();
        const credRun = String(verif.testRunId ?? '').trim();
        const activeRun = String(user.activeSuperTestRunId ?? user.activeTestRunId ?? '').trim();
        if (jobRun && activeRun && jobRun !== activeRun) {
            reasons.push('test_run_mismatch');
        }
        if (credRun && jobRun && credRun !== jobRun) {
            reasons.push('credential_test_run_mismatch');
        }
    }
    const hasPermit = parseTruthy(verif.hasApplicationPermit) ||
        parseTruthy(verif.applicationPermit);
    const expiry = toDate(verif.permitExpiryDate);
    if (!hasPermit || !expiry || expiry.getTime() <= now) {
        reasons.push('permit_missing_or_expired');
    }
    const manager = String(verif.responsibleManager ?? '').trim();
    const applicator = String(verif.applicatorIdentity ?? '').trim();
    if (!manager || !applicator) {
        reasons.push('responsible_parties_incomplete');
    }
    const products = Array.isArray(verif.productAuthorizationRecords)
        ? verif.productAuthorizationRecords
        : [];
    if (products.length === 0) {
        reasons.push('product_authorization_missing');
    }
    const approvedDocs = Array.isArray(verif.approvedDocumentIds)
        ? verif.approvedDocumentIds.map(String)
        : [];
    for (const doc of exports.PEST_REQUIRED_DOCS) {
        if (!approvedDocs.includes(doc)) {
            reasons.push('required_documents_missing');
            break;
        }
    }
    const scope = Array.isArray(verif.permittedServiceScope)
        ? verif.permittedServiceScope.map(String)
        : [];
    if (scope.length > 0 &&
        subserviceId &&
        !scope.includes(subserviceId) &&
        !scope.includes(exports.PEST_CATEGORY) &&
        !scope.includes(exports.PEST_LEGACY)) {
        reasons.push('service_scope_denied');
    }
    // Wrong owner: verification doc id must match provider
    if (verifSnap.exists) {
        const owner = String(verif.providerId ?? verifSnap.id).trim();
        if (owner && owner !== providerId) {
            reasons.push('credential_wrong_owner');
        }
    }
    if (reasons.length > 0) {
        const messageTr = messageForReasons(reasons);
        throw new https_1.HttpsError('failed-precondition', messageTr, {
            code: 'REGULATED_CREDENTIAL_DENIED',
            domain: 'pest_control',
            reasons,
        });
    }
    return {
        ok: true,
        domain: 'pest_control',
        reasons: [],
        messageTr: '',
    };
}
async function assertPeriodicSpecialistEligible(input) {
    const providerId = input.providerId.trim();
    const job = input.job;
    if (!isPeriodicJob(job) || !isAuthorizedInspection(job)) {
        return {
            ok: true,
            domain: 'none',
            reasons: [],
            messageTr: '',
        };
    }
    const reasons = [];
    const now = input.nowMs ?? Date.now();
    const capId = `${providerId}_${exports.PERIODIC_SPECIALIST_CAPABILITY}`;
    const capSnap = await db().collection('providerCapabilities').doc(capId).get();
    if (!capSnap.exists) {
        reasons.push('specialist_capability_missing');
    }
    else {
        const cap = (capSnap.data() || {});
        if (String(cap.status ?? '') === 'rejected') {
            reasons.push('specialist_capability_rejected');
        }
        const expiry = toDate(cap.expiryDate ?? cap.expiresAt);
        if (expiry && expiry.getTime() <= now) {
            reasons.push('specialist_capability_expired');
        }
        if (cap.isTestData === true && job.isTestData !== true) {
            reasons.push('test_credential_in_production');
        }
        const jobRun = String(job.testRunId ?? '').trim();
        const capRun = String(cap.testRunId ?? '').trim();
        if (job.isTestData === true && jobRun && capRun && jobRun !== capRun) {
            reasons.push('credential_test_run_mismatch');
        }
        const owner = String(cap.providerId ?? '').trim();
        if (owner && owner !== providerId) {
            reasons.push('credential_wrong_owner');
        }
    }
    if (reasons.length > 0) {
        const messageTr = messageForReasons(reasons);
        throw new https_1.HttpsError('failed-precondition', messageTr, {
            code: 'REGULATED_CREDENTIAL_DENIED',
            domain: 'periodic_maintenance',
            reasons,
        });
    }
    return {
        ok: true,
        domain: 'periodic_maintenance',
        reasons: [],
        messageTr: '',
    };
}
function messageForReasons(reasons) {
    if (reasons.includes('test_credential_in_production')) {
        return 'Test yetki belgesi üretim işlemlerinde kullanılamaz.';
    }
    if (reasons.includes('test_run_mismatch') ||
        reasons.includes('credential_test_run_mismatch')) {
        return 'Bu işlem için yetki belgesi aktif test çalıştırmasıyla eşleşmiyor.';
    }
    if (reasons.includes('permit_missing_or_expired')) {
        return 'Yetki belgesinin süresi dolmuş veya bulunamadı.';
    }
    if (reasons.includes('service_scope_denied')) {
        return 'Bu hizmet için gerekli yetki belgesi kapsamı doğrulanamadı.';
    }
    if (reasons.includes('credential_wrong_owner')) {
        return 'Bu işlem için yetkiniz bulunmuyor.';
    }
    if (reasons.includes('specialist_capability_missing')) {
        return 'Bu hizmet için gerekli yetki belgesi doğrulanamadı.';
    }
    return 'Bu hizmet için gerekli yetki belgesi doğrulanamadı.';
}
/** Callable: evaluate regulated eligibility without mutating. */
exports.evaluateRegulatedProviderEligibility = (0, https_1.onCall)({ region: 'us-central1', invoker: 'public' }, async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const providerId = String(request.data?.providerId ?? uid).trim();
    const jobId = String(request.data?.jobId ?? '').trim();
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli');
    const jobSnap = await db().collection('jobs').doc(jobId).get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    let job = (jobSnap.data() || {});
    // Strict Super Test probes only — never weaken production paths.
    const callerSnap = await db().collection('users').doc(uid).get();
    const caller = (callerSnap.data() || {});
    const isSuper = caller.isSuperTestAccount === true && caller.isTestAccount === true;
    const nowMs = isSuper && typeof request.data?.nowUtcMs === 'number'
        ? request.data.nowUtcMs
        : Date.now();
    if (isSuper && request.data?.forceProductionTarget === true) {
        job = { ...job, isTestData: false, testRunId: null };
    }
    try {
        if (isPestJob(job)) {
            await assertPestProviderEligible({ providerId, job, nowMs });
        }
        if (isPeriodicJob(job) && isAuthorizedInspection(job)) {
            await assertPeriodicSpecialistEligible({ providerId, job, nowMs });
        }
        return {
            ok: true,
            eligible: true,
            domain: isPestJob(job)
                ? 'pest_control'
                : isPeriodicJob(job)
                    ? 'periodic_maintenance'
                    : 'none',
        };
    }
    catch (e) {
        if (e instanceof https_1.HttpsError) {
            const details = (e.details || {});
            return {
                ok: true,
                eligible: false,
                domain: details.domain ?? 'none',
                reasons: details.reasons ?? [],
                messageTr: e.message,
            };
        }
        throw e;
    }
});
