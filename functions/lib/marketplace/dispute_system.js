"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAdminDisputeOverview = exports.getProviderDisputeProjection = exports.getCustomerDisputeProjection = exports.appealDisputeDecision = exports.approveCompensation = exports.createCompensationRecord = exports.approveDisputeRefund = exports.requestDisputeRefund = exports.removeProviderReleaseHold = exports.applyProviderReleaseHold = exports.completeCorrectionJob = exports.scheduleCorrectionJob = exports.createCorrectionJob = exports.makeDisputeDecision = exports.updateDisputeStatus = exports.submitDisputeStatement = exports.addDisputeEvidence = exports.listDisputeCases = exports.getDisputeCase = exports.submitDamageReport = exports.submitWarrantyClaim = exports.getJobWarrantyStatus = void 0;
exports.getJobWarrantyStatusHandler = getJobWarrantyStatusHandler;
exports.submitWarrantyClaimHandler = submitWarrantyClaimHandler;
exports.submitDamageReportHandler = submitDamageReportHandler;
exports.getDisputeCaseHandler = getDisputeCaseHandler;
exports.listDisputeCasesHandler = listDisputeCasesHandler;
exports.addDisputeEvidenceHandler = addDisputeEvidenceHandler;
exports.submitDisputeStatementHandler = submitDisputeStatementHandler;
exports.updateDisputeStatusHandler = updateDisputeStatusHandler;
exports.makeDisputeDecisionHandler = makeDisputeDecisionHandler;
exports.applyProviderReleaseHoldInternal = applyProviderReleaseHoldInternal;
exports.applyProviderReleaseHoldHandler = applyProviderReleaseHoldHandler;
exports.removeProviderReleaseHoldHandler = removeProviderReleaseHoldHandler;
exports.createCorrectionJobHandler = createCorrectionJobHandler;
exports.scheduleCorrectionJobHandler = scheduleCorrectionJobHandler;
exports.completeCorrectionJobHandler = completeCorrectionJobHandler;
exports.requestDisputeRefundHandler = requestDisputeRefundHandler;
exports.approveDisputeRefundHandler = approveDisputeRefundHandler;
exports.createCompensationRecordHandler = createCompensationRecordHandler;
exports.approveCompensationHandler = approveCompensationHandler;
exports.appealDisputeDecisionHandler = appealDisputeDecisionHandler;
exports.getCustomerDisputeProjectionHandler = getCustomerDisputeProjectionHandler;
exports.getProviderDisputeProjectionHandler = getProviderDisputeProjectionHandler;
exports.getAdminDisputeOverviewHandler = getAdminDisputeOverviewHandler;
/**
 * Phase 16 — warranty, damage, dispute authoritative callables.
 */
const crypto_1 = require("crypto");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const admin_control_center_1 = require("../admin/admin_control_center");
const staff_permissions_1 = require("../admin/staff_permissions");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const provider_trust_system_1 = require("./provider_trust_system");
const usta_tier_1 = require("./usta_tier");
const provider_eligibility_1 = require("./provider_eligibility");
const dispute_release_holds_1 = require("./dispute_release_holds");
const dispute_core_1 = require("./dispute_core");
const db = () => (0, admin_sdk_1.adminFirestore)();
const MAX_QUERY = 50;
function correlationId(prefix = 'ds') {
    return `${prefix}_${(0, crypto_1.randomUUID)().replace(/-/g, '').slice(0, 16)}`;
}
function requestEnvironment(request, ctxEnvironment) {
    const fromRequest = (0, dispute_core_1.text)(request.data?.environment);
    if (fromRequest === 'live' || fromRequest === 'sandbox')
        return fromRequest;
    if ((0, dispute_core_1.text)(request.data?.testRunId))
        return 'sandbox';
    return ctxEnvironment === 'live' ? 'live' : 'sandbox';
}
function boundedLimit(value) {
    const n = Number(value ?? 25);
    if (!Number.isFinite(n) || n < 1)
        return 25;
    return Math.min(MAX_QUERY, Math.floor(n));
}
function toDate(value) {
    if (!value)
        return null;
    if (value instanceof Date)
        return value;
    if (value instanceof firestore_1.Timestamp)
        return value.toDate();
    const parsed = new Date(String(value));
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}
async function loadJob(jobId) {
    const snap = await db().collection('jobs').doc(jobId).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    return { id: jobId, ...snap.data() };
}
async function loadPaymentForJob(job) {
    const paymentId = (0, dispute_core_1.text)(job.paymentIntentId);
    if (!paymentId)
        return null;
    const snap = await db().collection('payments').doc(paymentId).get();
    if (!snap.exists)
        return null;
    return { paymentId, payment: { id: paymentId, ...snap.data() } };
}
async function writeIncidentAudit(entry) {
    const ref = db().collection('incident_audit_events').doc();
    await ref.set({
        ...entry,
        eventId: ref.id,
        serverTimestamp: firestore_1.FieldValue.serverTimestamp(),
    });
    return ref.id;
}
async function appendDisputeActivity(disputeId, action, actorId, actorRole, metadata, environment, testRunId, corr) {
    await db().collection('dispute_cases').doc(disputeId).collection('activity').doc().set({
        action,
        actorId,
        actorRole,
        metadata,
        correlationId: corr ?? correlationId(),
        environment,
        isTestData: environment === 'sandbox',
        testRunId: (0, dispute_core_1.text)(testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
}
async function createCrmCaseLinked(params) {
    const ref = db().collection('crm_cases').doc();
    const caseNumber = `C${Date.now().toString().slice(-8)}`;
    await ref.set({
        caseId: ref.id,
        caseNumber,
        caseType: params.caseType,
        priority: params.priority,
        status: 'new',
        customerId: params.customerId ?? null,
        providerId: params.providerId ?? null,
        jobId: params.jobId ?? null,
        assignedAgentId: null,
        assignedTeam: params.caseType === 'dispute' ? 'disputes' : 'support',
        queue: params.caseType === 'dispute' ? 'disputes' : 'support',
        subject: params.subject,
        description: params.description,
        tags: params.tags ?? [],
        environment: params.environment,
        isTestData: params.environment === 'sandbox',
        testRunId: (0, dispute_core_1.text)(params.testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        resolvedAt: null,
        resolutionCode: null,
        isLocked: false,
    });
    await db().collection('crm_case_activities').doc().set({
        caseId: ref.id,
        action: 'case_created',
        actorStaffId: params.actorStaffId ?? 'system',
        actorRole: params.actorRole ?? 'system',
        metadata: { source: 'dispute_system' },
        environment: params.environment,
        isTestData: params.environment === 'sandbox',
        testRunId: (0, dispute_core_1.text)(params.testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return ref.id;
}
async function ensureJobWarranty(job, environment, testRunId, policy = dispute_core_1.DEFAULT_WARRANTY_POLICY) {
    const jobId = (0, dispute_core_1.text)(job.id);
    const ref = db().collection('job_warranties').doc(jobId);
    const snap = await ref.get();
    if (snap.exists)
        return { jobId, ...snap.data() };
    const calc = (0, dispute_core_1.computeWarrantyState)({ job, policy });
    const payload = {
        jobId,
        customerId: (0, dispute_core_1.text)(job.customerId),
        providerId: (0, dispute_core_1.text)(job.providerId) || (0, dispute_core_1.text)(job.assignedProviderId),
        paymentId: (0, dispute_core_1.text)(job.paymentIntentId) || null,
        warrantyState: calc.state,
        warrantyDays: policy.warrantyDays,
        maxClaimWindowDays: policy.maxClaimWindowDays,
        warrantyStartAt: computeWarrantyStartAt(job),
        warrantyExpiresAt: calc.expiresAt,
        policy,
        environment,
        isTestData: environment === 'sandbox',
        testRunId: (0, dispute_core_1.text)(testRunId) || (0, dispute_core_1.text)(job.testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    };
    await ref.set(payload);
    return payload;
}
function computeWarrantyStartAt(job) {
    const raw = job.completedAt ?? job.closedAt ?? job.otpConfirmedAt;
    const d = toDate(raw);
    return d ? firestore_1.Timestamp.fromDate(d) : null;
}
async function syncWarrantyState(jobId, patch) {
    await db().collection('job_warranties').doc(jobId).set({
        ...patch,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
}
// --- Callables ---
async function getJobWarrantyStatusHandler(request) {
    const uid = (0, dispute_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const jobId = (0, dispute_core_1.text)(request.data?.jobId);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'İş kimliği gerekli.');
    const job = await loadJob(jobId);
    const environment = requestEnvironment(request);
    const testRunId = (0, dispute_core_1.text)(request.data?.testRunId);
    (0, admin_control_center_1.assertEnvironmentIsolation)(job, environment, testRunId);
    if (uid !== (0, dispute_core_1.text)(job.customerId) && uid !== (0, dispute_core_1.text)(job.providerId) && uid !== (0, dispute_core_1.text)(job.assignedProviderId)) {
        const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
        (0, staff_permissions_1.assertStaffPermission)(ctx, 'disputes.read');
    }
    const warranty = await ensureJobWarranty(job, environment, testRunId);
    const calc = (0, dispute_core_1.computeWarrantyState)({
        job,
        hasOpenClaim: (0, dispute_core_1.text)(warranty.warrantyState) === 'claim_open',
        underReview: ['under_review', 'claim_open'].includes((0, dispute_core_1.text)(warranty.warrantyState)),
        resolved: (0, dispute_core_1.text)(warranty.warrantyState) === 'resolved',
    });
    return (0, dispute_core_1.sanitizeDisputeProjection)({
        jobId,
        warrantyState: calc.state,
        warrantyExpiresAt: calc.expiresAt?.toISOString() ?? null,
        withinClaimWindow: calc.withinClaimWindow,
        policy: dispute_core_1.DEFAULT_WARRANTY_POLICY,
    });
}
async function submitWarrantyClaimHandler(request) {
    const uid = (0, dispute_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const jobId = (0, dispute_core_1.text)(request.data?.jobId);
    const issueType = (0, dispute_core_1.text)(request.data?.issueType);
    const description = (0, dispute_core_1.text)(request.data?.description);
    const requestedResolution = (0, dispute_core_1.text)(request.data?.requestedResolution);
    if (!jobId || !issueType || !description || !requestedResolution) {
        throw new https_1.HttpsError('invalid-argument', 'İş, sorun türü, açıklama ve beklenti gerekli.');
    }
    const job = await loadJob(jobId);
    const environment = requestEnvironment(request);
    const testRunId = (0, dispute_core_1.text)(request.data?.testRunId) || (0, dispute_core_1.text)(job.testRunId);
    (0, admin_control_center_1.assertEnvironmentIsolation)(job, environment, testRunId);
    if (uid !== (0, dispute_core_1.text)(job.customerId)) {
        throw new https_1.HttpsError('permission-denied', 'Bu iş için talep açamazsınız.');
    }
    if (!(0, dispute_core_1.isJobValidlyClosed)(job)) {
        throw new https_1.HttpsError('failed-precondition', 'Garanti talebi yalnızca kapanmış işler için açılabilir.');
    }
    const warranty = await ensureJobWarranty(job, environment, testRunId);
    const calc = (0, dispute_core_1.computeWarrantyState)({ job, hasOpenClaim: false });
    const outsideWarranty = calc.state === 'expired' || !calc.withinClaimWindow;
    const dupKey = (0, dispute_core_1.duplicateClaimKey)(jobId, uid, issueType);
    const dupSnap = await db().collection('warranty_claims')
        .where('dedupeKey', '==', dupKey)
        .where('status', 'in', ['open', 'under_review', 'active'])
        .limit(1)
        .get();
    if (!dupSnap.empty)
        throw new https_1.HttpsError('already-exists', 'Bu iş için benzer açık talep zaten var.');
    const corr = correlationId();
    const claimRef = db().collection('warranty_claims').doc();
    const disputeRef = db().collection('dispute_cases').doc();
    const crmCaseId = await createCrmCaseLinked({
        caseType: 'dispute',
        priority: outsideWarranty ? 'normal' : 'high',
        subject: `Garanti talebi: ${issueType}`,
        description,
        customerId: uid,
        providerId: (0, dispute_core_1.text)(job.providerId) || (0, dispute_core_1.text)(job.assignedProviderId),
        jobId,
        environment,
        testRunId,
        tags: outsideWarranty ? ['outside_standard_warranty'] : [],
    });
    const priority = request.data?.safetyConcern === true ? 'urgent' : 'normal';
    await disputeRef.set({
        disputeId: disputeRef.id,
        jobId,
        paymentId: (0, dispute_core_1.text)(job.paymentIntentId) || null,
        customerId: uid,
        providerId: (0, dispute_core_1.text)(job.providerId) || (0, dispute_core_1.text)(job.assignedProviderId),
        crmCaseId,
        claimId: claimRef.id,
        status: 'opened',
        priority,
        issueType,
        requestedResolution,
        description,
        safetyConcern: request.data?.safetyConcern === true,
        preventsNormalUse: request.data?.preventsNormalUse === true,
        discoveredDate: request.data?.discoveredDate ?? null,
        affectedArea: (0, dispute_core_1.text)(request.data?.affectedArea) || null,
        outsideStandardWarranty: outsideWarranty,
        environment,
        isTestData: environment === 'sandbox',
        testRunId: (0, dispute_core_1.text)(testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    await claimRef.set({
        claimId: claimRef.id,
        disputeId: disputeRef.id,
        jobId,
        customerId: uid,
        providerId: (0, dispute_core_1.text)(job.providerId) || (0, dispute_core_1.text)(job.assignedProviderId),
        issueType,
        description,
        requestedResolution,
        status: outsideWarranty ? 'pending_exception_review' : 'open',
        dedupeKey: dupKey,
        outsideStandardWarranty: outsideWarranty,
        environment,
        isTestData: environment === 'sandbox',
        testRunId: (0, dispute_core_1.text)(testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    await syncWarrantyState(jobId, { warrantyState: 'claim_open' });
    await writeIncidentAudit({
        action: 'warranty_claim_submitted',
        jobId,
        disputeId: disputeRef.id,
        claimId: claimRef.id,
        actorId: uid,
        correlationId: corr,
        environment,
        testRunId: (0, dispute_core_1.text)(testRunId) || null,
    });
    return { ok: true, claimId: claimRef.id, disputeId: disputeRef.id, crmCaseId, correlationId: corr };
}
async function submitDamageReportHandler(request) {
    const uid = (0, dispute_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const jobId = (0, dispute_core_1.text)(request.data?.jobId);
    const damageType = (0, dispute_core_1.text)(request.data?.damageType);
    const severity = (0, dispute_core_1.text)(request.data?.severity);
    const description = (0, dispute_core_1.text)(request.data?.description);
    if (!jobId || !damageType || !severity || !description) {
        throw new https_1.HttpsError('invalid-argument', 'Hasar bilgileri eksik.');
    }
    const job = await loadJob(jobId);
    const environment = requestEnvironment(request);
    const testRunId = (0, dispute_core_1.text)(request.data?.testRunId) || (0, dispute_core_1.text)(job.testRunId);
    (0, admin_control_center_1.assertEnvironmentIsolation)(job, environment, testRunId);
    let reporterRole = 'customer';
    if (uid === (0, dispute_core_1.text)(job.providerId) || uid === (0, dispute_core_1.text)(job.assignedProviderId)) {
        reporterRole = 'provider';
    }
    else if (uid !== (0, dispute_core_1.text)(job.customerId)) {
        const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
        (0, staff_permissions_1.assertStaffPermission)(ctx, 'damage.review');
        reporterRole = (0, dispute_core_1.text)(ctx.roleTemplate);
    }
    const corr = correlationId();
    const reportRef = db().collection('damage_reports').doc();
    const disputeRef = db().collection('dispute_cases').doc();
    const priority = severity === 'critical' ? 'critical' : severity === 'major' ? 'urgent' : 'high';
    let crmCaseId = null;
    if (severity === 'critical' || severity === 'major') {
        crmCaseId = await createCrmCaseLinked({
            caseType: 'dispute',
            priority,
            subject: `Hasar bildirimi: ${damageType}`,
            description,
            customerId: (0, dispute_core_1.text)(job.customerId),
            providerId: (0, dispute_core_1.text)(job.providerId) || (0, dispute_core_1.text)(job.assignedProviderId),
            jobId,
            environment,
            testRunId,
            tags: ['damage_report'],
        });
    }
    await reportRef.set({
        reportId: reportRef.id,
        jobId,
        paymentId: (0, dispute_core_1.text)(job.paymentIntentId) || null,
        customerId: (0, dispute_core_1.text)(job.customerId),
        providerId: (0, dispute_core_1.text)(job.providerId) || (0, dispute_core_1.text)(job.assignedProviderId),
        reporterId: uid,
        reporterRole,
        damageType,
        severity,
        description,
        discoveryTime: request.data?.discoveryTime ?? firestore_1.FieldValue.serverTimestamp(),
        locationWithinServiceArea: (0, dispute_core_1.text)(request.data?.locationWithinServiceArea) || null,
        immediateSafetyRisk: request.data?.immediateSafetyRisk === true,
        emergencyMitigationTaken: (0, dispute_core_1.text)(request.data?.emergencyMitigationTaken) || null,
        estimatedImpact: (0, dispute_core_1.text)(request.data?.estimatedImpact) || null,
        relatedJobStage: (0, dispute_core_1.text)(request.data?.relatedJobStage) || null,
        autoFaultAssigned: false,
        disputeId: disputeRef.id,
        crmCaseId,
        environment,
        isTestData: environment === 'sandbox',
        testRunId: (0, dispute_core_1.text)(testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    await disputeRef.set({
        disputeId: disputeRef.id,
        jobId,
        paymentId: (0, dispute_core_1.text)(job.paymentIntentId) || null,
        customerId: (0, dispute_core_1.text)(job.customerId),
        providerId: (0, dispute_core_1.text)(job.providerId) || (0, dispute_core_1.text)(job.assignedProviderId),
        crmCaseId,
        damageReportId: reportRef.id,
        status: severity === 'critical' ? 'triage' : 'opened',
        priority,
        issueType: 'property_damage',
        description,
        reporterRole,
        environment,
        isTestData: environment === 'sandbox',
        testRunId: (0, dispute_core_1.text)(testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    if (severity === 'critical') {
        await applyProviderReleaseHoldInternal({
            jobId,
            paymentId: (0, dispute_core_1.text)(job.paymentIntentId) || undefined,
            providerId: (0, dispute_core_1.text)(job.providerId) || (0, dispute_core_1.text)(job.assignedProviderId),
            reason: 'critical_safety_incident',
            environment,
            testRunId,
            actorId: uid,
            correlationId: corr,
        });
        await (0, provider_trust_system_1.recordProviderTrustEventInternal)({
            providerId: (0, dispute_core_1.text)(job.providerId) || (0, dispute_core_1.text)(job.assignedProviderId),
            eventType: 'safety_incident',
            eventKey: `safety:${reportRef.id}`,
            sourceId: reportRef.id,
            environment,
            testRunId,
            actorId: uid,
            riskOverride: 'critical',
        });
    }
    await writeIncidentAudit({
        action: 'damage_report_submitted',
        jobId,
        reportId: reportRef.id,
        disputeId: disputeRef.id,
        actorId: uid,
        reporterRole,
        severity,
        correlationId: corr,
        environment,
        testRunId: (0, dispute_core_1.text)(testRunId) || null,
    });
    return {
        ok: true,
        reportId: reportRef.id,
        disputeId: disputeRef.id,
        crmCaseId,
        autoFaultAssigned: false,
        correlationId: corr,
    };
}
async function getDisputeCaseHandler(request) {
    const uid = (0, dispute_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const disputeId = (0, dispute_core_1.text)(request.data?.disputeId);
    if (!disputeId)
        throw new https_1.HttpsError('invalid-argument', 'Uyuşmazlık kimliği gerekli.');
    const snap = await db().collection('dispute_cases').doc(disputeId).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Uyuşmazlık bulunamadı.');
    const raw = snap.data();
    const data = { disputeId, ...raw };
    const environment = requestEnvironment(request);
    const testRunId = (0, dispute_core_1.text)(request.data?.testRunId);
    const job = await loadJob((0, dispute_core_1.text)(data.jobId));
    (0, admin_control_center_1.assertEnvironmentIsolation)(job, environment, testRunId);
    const isParty = [(0, dispute_core_1.text)(data.customerId), (0, dispute_core_1.text)(data.providerId)].includes(uid);
    if (!isParty) {
        const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
        (0, staff_permissions_1.assertStaffPermission)(ctx, 'disputes.read');
    }
    const evidenceSnap = await db().collection('dispute_evidence')
        .where('disputeId', '==', disputeId)
        .limit(30)
        .get();
    const decisionsSnap = await db().collection('dispute_decisions')
        .where('disputeId', '==', disputeId)
        .limit(20)
        .get();
    const holds = await (0, dispute_release_holds_1.getActiveReleaseHolds)((0, dispute_core_1.text)(data.jobId), (0, dispute_core_1.text)(data.paymentId));
    const warrantySnap = await db().collection('job_warranties').doc((0, dispute_core_1.text)(data.jobId)).get();
    const compensationSnap = await db().collection('compensation_records')
        .where('disputeId', '==', disputeId)
        .limit(20)
        .get();
    const correctionSnap = await db().collection('correction_jobs')
        .where('disputeId', '==', disputeId)
        .limit(10)
        .get();
    return {
        dispute: (0, dispute_core_1.sanitizeDisputeProjection)(isParty ? data : data),
        evidence: evidenceSnap.docs.map((d) => (0, dispute_core_1.sanitizeDisputeProjection)({ id: d.id, ...d.data() })),
        decisions: decisionsSnap.docs.map((d) => (0, dispute_core_1.sanitizeDisputeProjection)({ id: d.id, ...d.data() })),
        releaseHolds: holds.map((h) => (0, dispute_core_1.sanitizeDisputeProjection)(h)),
        warranty: warrantySnap.exists ? (0, dispute_core_1.sanitizeDisputeProjection)(warrantySnap.data()) : null,
        compensationRecords: compensationSnap.docs.map((d) => (0, dispute_core_1.sanitizeDisputeProjection)({ id: d.id, ...d.data() })),
        correctionJobs: correctionSnap.docs.map((d) => (0, dispute_core_1.sanitizeDisputeProjection)({ id: d.id, ...d.data() })),
    };
}
async function listDisputeCasesHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'disputes.read');
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = (0, dispute_core_1.text)(request.data?.testRunId) || ctx.testRunId;
    const queue = (0, dispute_core_1.text)(request.data?.queue) || 'new_claims';
    const limit = boundedLimit(request.data?.limit);
    let query = db().collection('dispute_cases').limit(limit);
    if (environment === 'sandbox' && testRunId) {
        query = query.where('testRunId', '==', testRunId);
    }
    const snap = await query.get();
    const queueFilter = DISPUTE_QUEUE_FILTERS[queue] ?? (() => true);
    const items = snap.docs
        .map((d) => (0, dispute_core_1.sanitizeDisputeProjection)({ disputeId: d.id, ...d.data() }))
        .filter(queueFilter)
        .slice(0, limit);
    return { queue, items, bounded: true, environment, testRunId: testRunId || null };
}
const DISPUTE_QUEUE_FILTERS = {
    new_claims: (r) => (0, dispute_core_1.text)(r.status) === 'opened',
    damage_triage: (r) => Boolean(r.damageReportId) && ['opened', 'triage'].includes((0, dispute_core_1.text)(r.status)),
    waiting_customer_evidence: (r) => (0, dispute_core_1.text)(r.status) === 'waiting_for_customer',
    waiting_provider_evidence: (r) => (0, dispute_core_1.text)(r.status) === 'waiting_for_provider',
    quality_review: (r) => ['evidence_review', 'expert_review'].includes((0, dispute_core_1.text)(r.status)),
    correction_queue: (r) => ['correction_offered', 'correction_scheduled', 'correction_in_progress'].includes((0, dispute_core_1.text)(r.status)),
    refund_review: (r) => (0, dispute_core_1.text)(r.status) === 'decision_pending' && (0, dispute_core_1.text)(r.requestedResolution).includes('refund'),
    compensation_review: (r) => (0, dispute_core_1.text)(r.requestedResolution) === 'damage_compensation',
    appeal_review: (r) => (0, dispute_core_1.text)(r.status) === 'reopened',
    critical_incidents: (r) => (0, dispute_core_1.text)(r.priority) === 'critical',
};
async function addDisputeEvidenceHandler(request) {
    const uid = (0, dispute_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const disputeId = (0, dispute_core_1.text)(request.data?.disputeId);
    const evidenceType = (0, dispute_core_1.text)(request.data?.evidenceType);
    if (!disputeId || !evidenceType)
        throw new https_1.HttpsError('invalid-argument', 'Kanıt bilgisi eksik.');
    const disputeSnap = await db().collection('dispute_cases').doc(disputeId).get();
    if (!disputeSnap.exists)
        throw new https_1.HttpsError('not-found', 'Uyuşmazlık bulunamadı.');
    const dispute = disputeSnap.data();
    const environment = requestEnvironment(request);
    const testRunId = (0, dispute_core_1.text)(request.data?.testRunId) || (0, dispute_core_1.text)(dispute.testRunId);
    const job = await loadJob((0, dispute_core_1.text)(dispute.jobId));
    (0, admin_control_center_1.assertEnvironmentIsolation)(job, environment, testRunId);
    let uploaderRole = 'customer';
    if (uid === (0, dispute_core_1.text)(dispute.providerId))
        uploaderRole = 'provider';
    else if (uid !== (0, dispute_core_1.text)(dispute.customerId)) {
        const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
        (0, staff_permissions_1.assertStaffPermission)(ctx, 'disputes.evidence.review');
        uploaderRole = (0, dispute_core_1.text)(ctx.roleTemplate);
    }
    const lockedStatuses = ['decision_pending', 'resolved', 'closed'];
    if (lockedStatuses.includes((0, dispute_core_1.text)(dispute.status)) && uploaderRole !== 'provider' && uploaderRole !== 'customer') {
        throw new https_1.HttpsError('failed-precondition', 'Karar sonrası kanıt eklenemez.');
    }
    const evidenceRef = db().collection('dispute_evidence').doc();
    const contentHash = (0, crypto_1.createHash)('sha256')
        .update(`${disputeId}:${evidenceType}:${JSON.stringify(request.data?.sourceRef ?? '')}:${Date.now()}`)
        .digest('hex')
        .slice(0, 40);
    await evidenceRef.set({
        evidenceId: evidenceRef.id,
        disputeId,
        jobId: (0, dispute_core_1.text)(dispute.jobId),
        evidenceType,
        uploaderId: uid,
        uploaderRole,
        sourceRef: (0, dispute_core_1.text)(request.data?.sourceRef) || null,
        description: (0, dispute_core_1.text)(request.data?.description) || null,
        contentHash,
        visibilityScope: (0, dispute_core_1.text)(request.data?.visibilityScope) || 'parties_and_staff',
        immutable: lockedStatuses.includes((0, dispute_core_1.text)(dispute.status)),
        environment,
        isTestData: environment === 'sandbox',
        testRunId: (0, dispute_core_1.text)(testRunId) || null,
        uploadedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return { ok: true, evidenceId: evidenceRef.id };
}
async function submitDisputeStatementHandler(request) {
    const uid = (0, dispute_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const disputeId = (0, dispute_core_1.text)(request.data?.disputeId);
    const statement = (0, dispute_core_1.text)(request.data?.statement);
    if (!disputeId || !statement)
        throw new https_1.HttpsError('invalid-argument', 'Beyan gerekli.');
    const disputeSnap = await db().collection('dispute_cases').doc(disputeId).get();
    if (!disputeSnap.exists)
        throw new https_1.HttpsError('not-found', 'Uyuşmazlık bulunamadı.');
    const dispute = disputeSnap.data();
    const environment = requestEnvironment(request);
    const testRunId = (0, dispute_core_1.text)(request.data?.testRunId) || (0, dispute_core_1.text)(dispute.testRunId);
    let role = '';
    if (uid === (0, dispute_core_1.text)(dispute.customerId))
        role = 'customer';
    else if (uid === (0, dispute_core_1.text)(dispute.providerId))
        role = 'provider';
    else {
        const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
        (0, staff_permissions_1.assertStaffPermission)(ctx, 'disputes.triage');
        role = 'agent';
    }
    const evidenceType = role === 'customer' ? 'customer_statement' : role === 'provider' ? 'provider_statement' : 'Agent_note';
    await addDisputeEvidenceHandler({
        ...request,
        data: {
            ...request.data,
            disputeId,
            evidenceType,
            description: statement,
            environment,
            testRunId,
        },
    });
    return { ok: true };
}
async function updateDisputeStatusHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'disputes.triage');
    const disputeId = (0, dispute_core_1.text)(request.data?.disputeId);
    const nextStatus = (0, dispute_core_1.text)(request.data?.status);
    const reason = (0, dispute_core_1.text)(request.data?.reason);
    if (!disputeId || !nextStatus || !reason) {
        throw new https_1.HttpsError('invalid-argument', 'Durum, neden ve uyuşmazlık gerekli.');
    }
    const ref = db().collection('dispute_cases').doc(disputeId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Uyuşmazlık bulunamadı.');
    const before = snap.data();
    const current = (0, dispute_core_1.text)(before.status);
    if (!(0, dispute_core_1.canTransitionDisputeStatus)(current, nextStatus)) {
        throw new https_1.HttpsError('failed-precondition', 'Geçersiz durum geçişi.');
    }
    const corr = correlationId();
    await ref.set({
        status: nextStatus,
        statusReason: reason,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        lastActorStaffId: ctx.staffId,
    }, { merge: true });
    if (nextStatus === 'evidence_review') {
        const evSnap = await db().collection('dispute_evidence').where('disputeId', '==', disputeId).get();
        const batch = db().batch();
        for (const doc of evSnap.docs) {
            batch.set(doc.ref, { immutable: true }, { merge: true });
        }
        await batch.commit();
    }
    await appendDisputeActivity(disputeId, 'status_updated', ctx.staffId, ctx.roleTemplate, {
        from: current,
        to: nextStatus,
        reason,
    }, requestEnvironment(request, ctx.environment), ctx.testRunId, corr);
    await writeIncidentAudit({
        action: 'dispute_status_updated',
        disputeId,
        beforeStatus: current,
        afterStatus: nextStatus,
        actorId: ctx.staffId,
        reason,
        correlationId: corr,
        environment: requestEnvironment(request, ctx.environment),
        testRunId: ctx.testRunId || null,
    });
    return { ok: true, correlationId: corr };
}
async function makeDisputeDecisionHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'disputes.decide');
    const disputeId = (0, dispute_core_1.text)(request.data?.disputeId);
    const outcome = (0, dispute_core_1.text)(request.data?.outcome);
    const resolutionCode = (0, dispute_core_1.text)(request.data?.resolutionCode);
    const reason = (0, dispute_core_1.text)(request.data?.reason);
    const evidenceSummary = (0, dispute_core_1.text)(request.data?.evidenceSummary);
    if (!disputeId || !outcome || !resolutionCode || !reason) {
        throw new https_1.HttpsError('invalid-argument', 'Karar bilgileri eksik.');
    }
    const disputeSnap = await db().collection('dispute_cases').doc(disputeId).get();
    if (!disputeSnap.exists)
        throw new https_1.HttpsError('not-found', 'Uyuşmazlık bulunamadı.');
    const dispute = disputeSnap.data();
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = (0, dispute_core_1.text)(request.data?.testRunId) || ctx.testRunId || (0, dispute_core_1.text)(dispute.testRunId);
    if ((0, dispute_core_1.text)(dispute.damageReportId)) {
        const damageSnap = await db().collection('damage_reports').doc((0, dispute_core_1.text)(dispute.damageReportId)).get();
        const severity = (0, dispute_core_1.text)(damageSnap.data()?.severity);
        if ((0, dispute_core_1.requiresManualDecisionForSeverity)(severity) && !(0, staff_permissions_1.staffHasPermission)(ctx, 'critical_incidents.manage')) {
            throw new https_1.HttpsError('permission-denied', 'Kritik hasar kararı için yetki gerekli.');
        }
    }
    const corr = correlationId();
    const decisionRef = db().collection('dispute_decisions').doc();
    await decisionRef.set({
        decisionId: decisionRef.id,
        disputeId,
        jobId: (0, dispute_core_1.text)(dispute.jobId),
        outcome,
        resolutionCode,
        reason,
        evidenceSummary,
        beforeState: { status: dispute.status, resolutionCode: dispute.resolutionCode ?? null },
        afterState: { status: 'resolved', resolutionCode },
        actorStaffId: ctx.staffId,
        actorRole: ctx.roleTemplate,
        correlationId: corr,
        environment,
        isTestData: environment === 'sandbox',
        testRunId: (0, dispute_core_1.text)(testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        immutable: true,
    });
    await db().collection('dispute_cases').doc(disputeId).set({
        status: 'resolved',
        resolutionCode,
        faultOutcome: outcome,
        resolvedAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    await db().collection('resolution_actions').doc().set({
        actionId: decisionRef.id,
        disputeId,
        jobId: (0, dispute_core_1.text)(dispute.jobId),
        actionType: 'decision_recorded',
        resolutionCode,
        outcome,
        actorStaffId: ctx.staffId,
        correlationId: corr,
        environment,
        isTestData: environment === 'sandbox',
        testRunId: (0, dispute_core_1.text)(testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    const trustEvent = (0, dispute_core_1.trustEventForDecision)(outcome, resolutionCode);
    if (trustEvent) {
        await (0, provider_trust_system_1.recordProviderTrustEventInternal)({
            providerId: (0, dispute_core_1.text)(dispute.providerId),
            eventType: trustEvent,
            eventKey: `dispute_decision:${decisionRef.id}`,
            sourceId: decisionRef.id,
            environment,
            testRunId,
            actorId: ctx.staffId,
        });
    }
    await (0, usta_tier_1.refreshUstaTierQuietly)((0, dispute_core_1.text)(dispute.providerId));
    await (0, staff_permissions_1.writeStaffAudit)({
        action: 'dispute_decision',
        actorId: ctx.staffId,
        actorRole: ctx.roleTemplate,
        targetType: 'dispute',
        targetId: disputeId,
        reason,
        correlationId: corr,
        metadata: { outcome, resolutionCode },
    });
    return { ok: true, decisionId: decisionRef.id, correlationId: corr };
}
async function applyProviderReleaseHoldInternal(params) {
    const holdKey = `${params.jobId}:${params.reason}:${params.paymentId ?? 'none'}`;
    const existing = await db().collection('provider_release_holds')
        .where('holdKey', '==', holdKey)
        .where('active', '==', true)
        .limit(1)
        .get();
    if (!existing.empty)
        return { holdId: existing.docs[0].id, recorded: false };
    const ref = db().collection('provider_release_holds').doc();
    await ref.set({
        holdId: ref.id,
        holdKey,
        jobId: params.jobId,
        paymentId: params.paymentId ?? null,
        providerId: params.providerId,
        reason: params.reason,
        reasonText: (0, dispute_core_1.text)(params.reasonText) || null,
        active: true,
        actorId: params.actorId,
        correlationId: params.correlationId,
        environment: params.environment,
        isTestData: params.environment === 'sandbox',
        testRunId: (0, dispute_core_1.text)(params.testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    if (params.paymentId) {
        await db().collection('jobs').doc(params.jobId).set({ paymentStage: 'dispute' }, { merge: true });
    }
    return { holdId: ref.id, recorded: true };
}
async function applyProviderReleaseHoldHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'release_hold.manage');
    const jobId = (0, dispute_core_1.text)(request.data?.jobId);
    const reason = (0, dispute_core_1.text)(request.data?.reason);
    const reasonText = (0, dispute_core_1.text)(request.data?.reason);
    if (!jobId || !reason)
        throw new https_1.HttpsError('invalid-argument', 'İş ve tutma nedeni gerekli.');
    const job = await loadJob(jobId);
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = (0, dispute_core_1.text)(request.data?.testRunId) || ctx.testRunId;
    const corr = correlationId();
    const result = await applyProviderReleaseHoldInternal({
        jobId,
        paymentId: (0, dispute_core_1.text)(job.paymentIntentId) || undefined,
        providerId: (0, dispute_core_1.text)(job.providerId) || (0, dispute_core_1.text)(job.assignedProviderId),
        reason,
        environment,
        testRunId,
        actorId: ctx.staffId,
        correlationId: corr,
        reasonText,
    });
    return { ok: true, ...result, correlationId: corr };
}
async function removeProviderReleaseHoldHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'release_hold.manage');
    const holdId = (0, dispute_core_1.text)(request.data?.holdId);
    const reason = (0, dispute_core_1.text)(request.data?.reason);
    if (!holdId || !reason)
        throw new https_1.HttpsError('invalid-argument', 'Tutma ve neden gerekli.');
    const ref = db().collection('provider_release_holds').doc(holdId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Tutma kaydı bulunamadı.');
    const before = snap.data();
    const corr = correlationId();
    await ref.set({
        active: false,
        removedAt: firestore_1.FieldValue.serverTimestamp(),
        removedBy: ctx.staffId,
        removeReason: reason,
        correlationId: corr,
    }, { merge: true });
    await writeIncidentAudit({
        action: 'release_hold_removed',
        holdId,
        jobId: before.jobId,
        actorId: ctx.staffId,
        reason,
        correlationId: corr,
        environment: (0, dispute_core_1.text)(before.environment) === 'live' ? 'live' : 'sandbox',
        testRunId: (0, dispute_core_1.text)(before.testRunId) || null,
    });
    return { ok: true, correlationId: corr };
}
async function createCorrectionJobHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'correction.manage');
    const disputeId = (0, dispute_core_1.text)(request.data?.disputeId);
    const providerId = (0, dispute_core_1.text)(request.data?.providerId);
    if (!disputeId)
        throw new https_1.HttpsError('invalid-argument', 'Uyuşmazlık gerekli.');
    const disputeSnap = await db().collection('dispute_cases').doc(disputeId).get();
    if (!disputeSnap.exists)
        throw new https_1.HttpsError('not-found', 'Uyuşmazlık bulunamadı.');
    const dispute = disputeSnap.data();
    const job = await loadJob((0, dispute_core_1.text)(dispute.jobId));
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = (0, dispute_core_1.text)(request.data?.testRunId) || ctx.testRunId;
    const targetProvider = providerId || (0, dispute_core_1.text)(dispute.providerId);
    const providerSnap = await db().collection('users').doc(targetProvider).get();
    if (!providerSnap.exists)
        throw new https_1.HttpsError('not-found', 'Usta bulunamadı.');
    const provider = { id: targetProvider, ...providerSnap.data() };
    const eligibility = await (0, provider_eligibility_1.validateProviderOperationalEligibility)(provider, {
        providerId: targetProvider,
        category: (0, dispute_core_1.text)(job.category) || 'Genel',
        environment,
        testRunId,
    });
    if (!eligibility.ok)
        throw new https_1.HttpsError('failed-precondition', eligibility.reason);
    const corr = correlationId();
    const correctionRef = db().collection('correction_jobs').doc();
    await correctionRef.set({
        correctionJobId: correctionRef.id,
        disputeId,
        originalJobId: (0, dispute_core_1.text)(dispute.jobId),
        providerId: targetProvider,
        customerId: (0, dispute_core_1.text)(dispute.customerId),
        status: 'proposed',
        chargeCustomer: false,
        requiresEvidence: true,
        requiresOtpConfirmation: true,
        environment,
        isTestData: environment === 'sandbox',
        testRunId: (0, dispute_core_1.text)(testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        createdBy: ctx.staffId,
        correlationId: corr,
    });
    await db().collection('dispute_cases').doc(disputeId).set({
        status: 'correction_offered',
        correctionJobId: correctionRef.id,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    return { ok: true, correctionJobId: correctionRef.id, correlationId: corr };
}
async function scheduleCorrectionJobHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'correction.manage');
    const correctionJobId = (0, dispute_core_1.text)(request.data?.correctionJobId);
    const scheduledStartAt = (0, dispute_core_1.text)(request.data?.scheduledStartAt);
    if (!correctionJobId || !scheduledStartAt) {
        throw new https_1.HttpsError('invalid-argument', 'Düzeltme işi ve randevu gerekli.');
    }
    const ref = db().collection('correction_jobs').doc(correctionJobId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Düzeltme işi bulunamadı.');
    const data = snap.data();
    const job = await loadJob((0, dispute_core_1.text)(data.originalJobId));
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = (0, dispute_core_1.text)(request.data?.testRunId) || ctx.testRunId;
    const providerSnap = await db().collection('users').doc((0, dispute_core_1.text)(data.providerId)).get();
    const provider = { id: (0, dispute_core_1.text)(data.providerId), ...providerSnap.data() };
    const eligibility = await (0, provider_eligibility_1.validateProviderOperationalEligibility)(provider, {
        providerId: (0, dispute_core_1.text)(data.providerId),
        category: (0, dispute_core_1.text)(job.category) || 'Genel',
        environment,
        testRunId,
    });
    if (!eligibility.ok)
        throw new https_1.HttpsError('failed-precondition', eligibility.reason);
    await ref.set({
        status: 'scheduled',
        scheduledStartAt,
        scheduledBy: ctx.staffId,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    if ((0, dispute_core_1.text)(data.disputeId)) {
        await db().collection('dispute_cases').doc((0, dispute_core_1.text)(data.disputeId)).set({
            status: 'correction_scheduled',
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        }, { merge: true });
    }
    return { ok: true };
}
async function completeCorrectionJobHandler(request) {
    const uid = (0, dispute_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const correctionJobId = (0, dispute_core_1.text)(request.data?.correctionJobId);
    if (!correctionJobId)
        throw new https_1.HttpsError('invalid-argument', 'Düzeltme işi gerekli.');
    const ref = db().collection('correction_jobs').doc(correctionJobId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Düzeltme işi bulunamadı.');
    const data = snap.data();
    if (uid !== (0, dispute_core_1.text)(data.providerId) && uid !== (0, dispute_core_1.text)(data.customerId)) {
        const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
        (0, staff_permissions_1.assertStaffPermission)(ctx, 'correction.manage');
    }
    const success = request.data?.success !== false;
    await ref.set({
        status: success ? 'completed' : 'failed',
        completedAt: firestore_1.FieldValue.serverTimestamp(),
        customerConfirmed: request.data?.customerConfirmed === true,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    if ((0, dispute_core_1.text)(data.disputeId)) {
        await db().collection('dispute_cases').doc((0, dispute_core_1.text)(data.disputeId)).set({
            status: success ? 'awaiting_confirmation' : 'decision_pending',
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        }, { merge: true });
    }
    return { ok: true, status: success ? 'completed' : 'failed' };
}
async function requestDisputeRefundHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'refunds.review');
    const disputeId = (0, dispute_core_1.text)(request.data?.disputeId);
    const amountMinor = Number(request.data?.amountMinor ?? 0);
    const refundType = (0, dispute_core_1.text)(request.data?.refundType) || 'partial';
    if (!disputeId || amountMinor <= 0)
        throw new https_1.HttpsError('invalid-argument', 'İade bilgisi eksik.');
    const disputeSnap = await db().collection('dispute_cases').doc(disputeId).get();
    if (!disputeSnap.exists)
        throw new https_1.HttpsError('not-found', 'Uyuşmazlık bulunamadı.');
    const dispute = disputeSnap.data();
    const paymentCtx = await loadPaymentForJob({ paymentIntentId: dispute.paymentId });
    if (!paymentCtx)
        throw new https_1.HttpsError('failed-precondition', 'Ödeme kaydı bulunamadı.');
    const corr = correlationId();
    const ref = db().collection('compensation_records').doc();
    await ref.set({
        recordId: ref.id,
        disputeId,
        jobId: (0, dispute_core_1.text)(dispute.jobId),
        paymentId: paymentCtx.paymentId,
        recordType: refundType === 'full' ? 'full_refund' : 'partial_refund',
        amountMinor,
        status: 'pending_approval',
        requestedBy: ctx.staffId,
        correlationId: corr,
        environment: requestEnvironment(request, ctx.environment),
        isTestData: requestEnvironment(request, ctx.environment) === 'sandbox',
        testRunId: ctx.testRunId || (0, dispute_core_1.text)(dispute.testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return { ok: true, recordId: ref.id, correlationId: corr };
}
async function approveDisputeRefundHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'refunds.approve');
    const recordId = (0, dispute_core_1.text)(request.data?.recordId);
    const reason = (0, dispute_core_1.text)(request.data?.reason);
    if (!recordId || !reason)
        throw new https_1.HttpsError('invalid-argument', 'Kayıt ve neden gerekli.');
    const recordRef = db().collection('compensation_records').doc(recordId);
    const recordSnap = await recordRef.get();
    if (!recordSnap.exists)
        throw new https_1.HttpsError('not-found', 'Kayıt bulunamadı.');
    const record = recordSnap.data();
    const amountMinor = Number(record.amountMinor ?? 0);
    if ((0, dispute_core_1.requiresSupervisorForRefund)(amountMinor, dispute_core_1.DEFAULT_WARRANTY_POLICY.highValueReviewThresholdMinor)) {
        if (!(0, staff_permissions_1.staffHasPermission)(ctx, 'compensation.approve') && !ctx.isProtectedSuperAdmin) {
            throw new https_1.HttpsError('permission-denied', 'Yüksek tutarlı iade için süpervizör onayı gerekli.');
        }
        if (!request.data?.supervisorApproved) {
            throw new https_1.HttpsError('failed-precondition', 'Çift onay gerekli.');
        }
    }
    const paymentId = (0, dispute_core_1.text)(record.paymentId);
    const paymentSnap = await db().collection('payments').doc(paymentId).get();
    if (!paymentSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ödeme bulunamadı.');
    const payment = paymentSnap.data();
    const environment = (0, dispute_core_1.text)(record.environment) === 'live' ? 'live' : 'sandbox';
    if (environment !== 'sandbox' || payment.isTestData !== true) {
        throw new https_1.HttpsError('failed-precondition', 'Canlı iade bu kanaldan işlenemez.');
    }
    const corr = correlationId();
    const refundState = (0, dispute_core_1.text)(record.recordType) === 'full_refund' ? 'refunded' : 'partially_refunded';
    await db().collection('payments').doc(paymentId).set({
        state: refundState,
        disputeRefundApprovedAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    await recordRef.set({
        status: 'approved',
        approvedBy: ctx.staffId,
        approvedAt: firestore_1.FieldValue.serverTimestamp(),
        approvalReason: reason,
        correlationId: corr,
    }, { merge: true });
    await db().collection('paymentAuditEvents').add({
        paymentIntentId: paymentId,
        eventType: 'dispute_refund_approved',
        actorId: ctx.staffId,
        correlationId: corr,
        environment: 'sandbox',
        isTestData: true,
        testRunId: (0, dispute_core_1.text)(record.testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return { ok: true, paymentState: refundState, correlationId: corr, iyzicoCalled: false };
}
async function createCompensationRecordHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'compensation.review');
    const disputeId = (0, dispute_core_1.text)(request.data?.disputeId);
    const amountMinor = Number(request.data?.amountMinor ?? 0);
    if (!disputeId || amountMinor <= 0)
        throw new https_1.HttpsError('invalid-argument', 'Tazminat bilgisi eksik.');
    const ref = db().collection('compensation_records').doc();
    await ref.set({
        recordId: ref.id,
        disputeId,
        recordType: 'compensation',
        amountMinor,
        status: 'pending_approval',
        requestedBy: ctx.staffId,
        environment: requestEnvironment(request, ctx.environment),
        isTestData: requestEnvironment(request, ctx.environment) === 'sandbox',
        testRunId: ctx.testRunId || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return { ok: true, recordId: ref.id };
}
async function approveCompensationHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'compensation.approve');
    const recordId = (0, dispute_core_1.text)(request.data?.recordId);
    const reason = (0, dispute_core_1.text)(request.data?.reason);
    if (!recordId || !reason)
        throw new https_1.HttpsError('invalid-argument', 'Kayıt ve neden gerekli.');
    const ref = db().collection('compensation_records').doc(recordId);
    await ref.set({
        status: 'approved',
        approvedBy: ctx.staffId,
        approvedAt: firestore_1.FieldValue.serverTimestamp(),
        approvalReason: reason,
    }, { merge: true });
    return { ok: true };
}
async function appealDisputeDecisionHandler(request) {
    const uid = (0, dispute_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const disputeId = (0, dispute_core_1.text)(request.data?.disputeId);
    const reason = (0, dispute_core_1.text)(request.data?.reason);
    if (!disputeId || !reason)
        throw new https_1.HttpsError('invalid-argument', 'İtiraz nedeni gerekli.');
    const disputeSnap = await db().collection('dispute_cases').doc(disputeId).get();
    if (!disputeSnap.exists)
        throw new https_1.HttpsError('not-found', 'Uyuşmazlık bulunamadı.');
    const dispute = disputeSnap.data();
    if (uid !== (0, dispute_core_1.text)(dispute.customerId) && uid !== (0, dispute_core_1.text)(dispute.providerId)) {
        throw new https_1.HttpsError('permission-denied', 'Bu uyuşmazlığa itiraz edemezsiniz.');
    }
    const corr = correlationId();
    const reviewRef = db().collection('dispute_decisions').doc();
    await reviewRef.set({
        decisionId: reviewRef.id,
        disputeId,
        decisionType: 'appeal',
        reason,
        appellantId: uid,
        originalDecisionId: (0, dispute_core_1.text)(request.data?.originalDecisionId) || null,
        status: 'appeal_opened',
        correlationId: corr,
        environment: (0, dispute_core_1.text)(dispute.environment) === 'live' ? 'live' : 'sandbox',
        isTestData: dispute.isTestData === true,
        testRunId: (0, dispute_core_1.text)(dispute.testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        immutable: true,
    });
    await db().collection('dispute_cases').doc(disputeId).set({
        status: 'reopened',
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    return { ok: true, appealId: reviewRef.id, correlationId: corr };
}
async function getCustomerDisputeProjectionHandler(request) {
    const uid = (0, dispute_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const disputeId = (0, dispute_core_1.text)(request.data?.disputeId);
    if (!disputeId)
        throw new https_1.HttpsError('invalid-argument', 'Uyuşmazlık gerekli.');
    const detail = await getDisputeCaseHandler({
        ...request,
        data: { ...request.data, disputeId },
    });
    const dispute = detail.dispute;
    if (uid !== (0, dispute_core_1.text)(dispute.customerId))
        throw new https_1.HttpsError('permission-denied', 'Erişim yok.');
    return {
        disputeId,
        status: dispute.status,
        issueType: dispute.issueType,
        requestedResolution: dispute.requestedResolution,
        badges: (0, dispute_core_1.customerDisputeBadges)((0, dispute_core_1.text)(dispute.status)),
        canAddEvidence: !['closed'].includes((0, dispute_core_1.text)(dispute.status)),
        canAppeal: ['resolved', 'closed'].includes((0, dispute_core_1.text)(dispute.status)),
    };
}
async function getProviderDisputeProjectionHandler(request) {
    const uid = (0, dispute_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const disputeId = (0, dispute_core_1.text)(request.data?.disputeId);
    if (!disputeId)
        throw new https_1.HttpsError('invalid-argument', 'Uyuşmazlık gerekli.');
    const detail = await getDisputeCaseHandler({
        ...request,
        data: { ...request.data, disputeId },
    });
    const dispute = detail.dispute;
    if (uid !== (0, dispute_core_1.text)(dispute.providerId))
        throw new https_1.HttpsError('permission-denied', 'Erişim yok.');
    return {
        disputeId,
        status: dispute.status,
        message: (0, dispute_core_1.providerSafeMessage)((0, dispute_core_1.text)(dispute.status)),
        canRespond: ['waiting_for_provider', 'evidence_review'].includes((0, dispute_core_1.text)(dispute.status)),
        canAddEvidence: !['closed'].includes((0, dispute_core_1.text)(dispute.status)),
    };
}
async function getAdminDisputeOverviewHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'disputes.read');
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = (0, dispute_core_1.text)(request.data?.testRunId) || ctx.testRunId;
    let query = db().collection('dispute_cases').limit(100);
    if (environment === 'sandbox' && testRunId)
        query = query.where('testRunId', '==', testRunId);
    const snap = await query.get();
    const rows = snap.docs.map((d) => d.data());
    return {
        summary: {
            total: rows.length,
            open: rows.filter((r) => !['resolved', 'closed'].includes((0, dispute_core_1.text)(r.status))).length,
            critical: rows.filter((r) => (0, dispute_core_1.text)(r.priority) === 'critical').length,
            correction: rows.filter((r) => (0, dispute_core_1.text)(r.status).includes('correction')).length,
        },
        environment,
        testRunId: testRunId || null,
    };
}
exports.getJobWarrantyStatus = (0, https_1.onCall)(getJobWarrantyStatusHandler);
exports.submitWarrantyClaim = (0, https_1.onCall)(submitWarrantyClaimHandler);
exports.submitDamageReport = (0, https_1.onCall)(submitDamageReportHandler);
exports.getDisputeCase = (0, https_1.onCall)(getDisputeCaseHandler);
exports.listDisputeCases = (0, https_1.onCall)(listDisputeCasesHandler);
exports.addDisputeEvidence = (0, https_1.onCall)(addDisputeEvidenceHandler);
exports.submitDisputeStatement = (0, https_1.onCall)(submitDisputeStatementHandler);
exports.updateDisputeStatus = (0, https_1.onCall)(updateDisputeStatusHandler);
exports.makeDisputeDecision = (0, https_1.onCall)(makeDisputeDecisionHandler);
exports.createCorrectionJob = (0, https_1.onCall)(createCorrectionJobHandler);
exports.scheduleCorrectionJob = (0, https_1.onCall)(scheduleCorrectionJobHandler);
exports.completeCorrectionJob = (0, https_1.onCall)(completeCorrectionJobHandler);
exports.applyProviderReleaseHold = (0, https_1.onCall)(applyProviderReleaseHoldHandler);
exports.removeProviderReleaseHold = (0, https_1.onCall)(removeProviderReleaseHoldHandler);
exports.requestDisputeRefund = (0, https_1.onCall)(requestDisputeRefundHandler);
exports.approveDisputeRefund = (0, https_1.onCall)(approveDisputeRefundHandler);
exports.createCompensationRecord = (0, https_1.onCall)(createCompensationRecordHandler);
exports.approveCompensation = (0, https_1.onCall)(approveCompensationHandler);
exports.appealDisputeDecision = (0, https_1.onCall)(appealDisputeDecisionHandler);
exports.getCustomerDisputeProjection = (0, https_1.onCall)(getCustomerDisputeProjectionHandler);
exports.getProviderDisputeProjection = (0, https_1.onCall)(getProviderDisputeProjectionHandler);
exports.getAdminDisputeOverview = (0, https_1.onCall)(getAdminDisputeOverviewHandler);
