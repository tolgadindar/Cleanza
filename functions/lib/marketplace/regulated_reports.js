"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.acknowledgeRegulatedReport = exports.submitReportCorrection = exports.submitMaintenanceVisitReport = exports.submitPestApplicationReport = void 0;
/**
 * Phase 09 — immutable pest application + periodic maintenance visit reports.
 */
const crypto_1 = require("crypto");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const legal_acceptance_assert_1 = require("../legal/legal_acceptance_assert");
const regulated_credentials_1 = require("./regulated_credentials");
const organization_membership_1 = require("./organization_membership");
const db = () => (0, admin_sdk_1.adminFirestore)();
const PEST_REPORTS = 'pestApplicationReports';
const MAINT_REPORTS = 'maintenanceVisitReports';
const CORRECTIONS = 'reportCorrections';
function assertAuth(uid) {
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    return uid;
}
function contentHash(payload) {
    const stable = JSON.stringify(payload, Object.keys(payload).sort());
    return (0, crypto_1.createHash)('sha256').update(stable).digest('hex');
}
function requireNonEmpty(value, label) {
    const s = String(value ?? '').trim();
    if (!s) {
        throw new https_1.HttpsError('invalid-argument', `${label} zorunludur. Rapor gönderilmeden ziyaret tamamlanamaz.`);
    }
    return s;
}
/** Pest-control application report — one immutable doc per job visit. */
exports.submitPestApplicationReport = (0, https_1.onCall)({ region: 'us-central1', invoker: 'public' }, async (request) => {
    const uid = assertAuth(request.auth?.uid);
    const jobId = String(request.data?.jobId ?? '').trim();
    const visitId = String(request.data?.visitId ?? jobId).trim();
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli');
    const jobSnap = await db().collection('jobs').doc(jobId).get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = (jobSnap.data() || {});
    if (!(0, regulated_credentials_1.isPestJob)(job)) {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş ilaçlama hizmeti değildir.');
    }
    const assigned = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
    if (assigned !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu işlem için yetkiniz bulunmuyor.');
    }
    await (0, regulated_credentials_1.assertPestProviderEligible)({ providerId: uid, job });
    const isTestData = job.isTestData === true;
    const testRunId = String(job.testRunId ?? '').trim();
    await (0, legal_acceptance_assert_1.assertLegalRequirements)({
        uid,
        actionKey: legal_acceptance_assert_1.LegalProtectedAction.pestApplicationReport,
        isTestData,
        testRunId,
        scope: { jobId, visitId },
    });
    const targetPest = requireNonEmpty(request.data?.targetPest, 'Hedef zararlı');
    const applicationArea = requireNonEmpty(request.data?.applicationArea, 'Uygulama alanı');
    const productDetails = requireNonEmpty(request.data?.productDetails, 'Ürün / madde bilgisi');
    const applicationMethod = requireNonEmpty(request.data?.applicationMethod, 'Uygulama yöntemi');
    const reentryInstructions = requireNonEmpty(request.data?.reentryInstructions, 'Yeniden giriş talimatı');
    const safetyPrecautions = requireNonEmpty(request.data?.safetyPrecautions, 'Güvenlik önlemleri');
    const beforeEvidence = Array.isArray(request.data?.beforeEvidence)
        ? request.data.beforeEvidence
        : [];
    const afterEvidence = Array.isArray(request.data?.afterEvidence)
        ? request.data.afterEvidence
        : [];
    if (beforeEvidence.length === 0 || afterEvidence.length === 0) {
        throw new https_1.HttpsError('failed-precondition', 'Başlangıç ve bitiş kanıtları zorunludur. Rapor gönderilmeden ziyaret tamamlanamaz.');
    }
    const reportId = `pest_rpt_${jobId}_${visitId}`;
    const reportRef = db().collection(PEST_REPORTS).doc(reportId);
    const existing = await reportRef.get();
    if (existing.exists && existing.data()?.immutable === true) {
        return {
            ok: true,
            reportId,
            duplicate: true,
            messageTr: 'Bu bakım ziyareti tamamlandı.',
        };
    }
    const body = {
        reportId,
        jobId,
        visitId,
        providerId: uid,
        organizationId: job.organizationId ?? null,
        categoryId: String(job.category ?? job.serviceId ?? ''),
        targetPest,
        applicationArea,
        productDetails,
        applicationMethod,
        quantity: request.data?.quantity ?? null,
        concentration: request.data?.concentration ?? null,
        safetyPrecautions,
        occupantsPetsPlantsWarnings: String(request.data?.occupantsPetsPlantsWarnings ?? '').trim(),
        ventilationInstructions: String(request.data?.ventilationInstructions ?? '').trim(),
        reentryInstructions,
        reentryTime: request.data?.reentryTime
            ? String(request.data.reentryTime)
            : null,
        beforeEvidence,
        afterEvidence,
        followUpRecommendation: String(request.data?.followUpRecommendation ?? '').trim(),
        nextVisitDate: request.data?.nextVisitDate
            ? String(request.data.nextVisitDate)
            : null,
        credentialRef: `pestControlVerifications/${uid}`,
        maintenanceDomain: 'pest_control',
        isTestData,
        testRunId: testRunId || null,
    };
    const hash = contentHash(body);
    await reportRef.set({
        ...body,
        contentHash: hash,
        immutable: true,
        status: 'submitted',
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        completedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    await db()
        .collection('jobs')
        .doc(jobId)
        .update({
        pestApplicationReportId: reportId,
        pestApplicationReportHash: hash,
        status: 'work_completed',
        workflowStatus: 'report_submitted',
        qualityReviewPending: true,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    return { ok: true, reportId, contentHash: hash, duplicate: false };
});
/** Periodic maintenance visit report — immutable per occurrence. */
exports.submitMaintenanceVisitReport = (0, https_1.onCall)({ region: 'us-central1', invoker: 'public' }, async (request) => {
    const uid = assertAuth(request.auth?.uid);
    const jobId = String(request.data?.jobId ?? '').trim();
    const occurrenceId = String(request.data?.occurrenceId ?? '').trim();
    const planId = String(request.data?.planId ?? '').trim();
    const visitId = String(request.data?.visitId ?? (occurrenceId || jobId)).trim();
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli');
    const jobSnap = await db().collection('jobs').doc(jobId).get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = (jobSnap.data() || {});
    if (!(0, regulated_credentials_1.isPeriodicJob)(job) && String(job.category ?? '') !== 'periodic_maintenance') {
        // Allow pest recurring under periodic reports only when occurrence linked.
        if (!occurrenceId) {
            throw new https_1.HttpsError('failed-precondition', 'Bu iş periyodik bakım ziyareti değildir.');
        }
    }
    const assigned = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
    if (assigned !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu işlem için yetkiniz bulunmuyor.');
    }
    if ((0, regulated_credentials_1.isAuthorizedInspection)(job)) {
        await (0, regulated_credentials_1.assertPeriodicSpecialistEligible)({ providerId: uid, job });
    }
    const isTestData = job.isTestData === true;
    const testRunId = String(job.testRunId ?? '').trim();
    const resolvedPlanId = planId || String(job.maintenancePlanId ?? '');
    const resolvedOccurrenceId = occurrenceId || String(job.maintenanceOccurrenceId ?? '');
    await (0, legal_acceptance_assert_1.assertLegalRequirements)({
        uid,
        actionKey: legal_acceptance_assert_1.LegalProtectedAction.periodicVisitReport,
        isTestData,
        testRunId,
        scope: {
            planId: resolvedPlanId || null,
            visitId,
            jobId,
        },
    });
    const checklist = Array.isArray(request.data?.checklist)
        ? request.data.checklist
        : [];
    const workPerformed = requireNonEmpty(request.data?.workPerformed, 'Yapılan iş');
    const findings = requireNonEmpty(request.data?.findings, 'Bulgular');
    const beforeEvidence = Array.isArray(request.data?.beforeEvidence)
        ? request.data.beforeEvidence
        : [];
    const afterEvidence = Array.isArray(request.data?.afterEvidence)
        ? request.data.afterEvidence
        : [];
    if (beforeEvidence.length === 0 || afterEvidence.length === 0) {
        throw new https_1.HttpsError('failed-precondition', 'Başlangıç ve bitiş kanıtları zorunludur. Rapor gönderilmeden ziyaret tamamlanamaz.');
    }
    const reportId = `maint_rpt_${resolvedOccurrenceId || jobId}_${visitId}`;
    const reportRef = db().collection(MAINT_REPORTS).doc(reportId);
    const existing = await reportRef.get();
    if (existing.exists && existing.data()?.immutable === true) {
        return {
            ok: true,
            reportId,
            duplicate: true,
            messageTr: 'Bu bakım ziyareti tamamlandı.',
        };
    }
    const kind = String(job.kind ?? 'preventive_maintenance');
    const body = {
        reportId,
        jobId,
        planId: resolvedPlanId || null,
        occurrenceId: resolvedOccurrenceId || null,
        visitId,
        providerId: uid,
        organizationId: job.organizationId ?? null,
        serviceLocationId: job.serviceLocationId ?? null,
        categoryId: String(job.category ?? job.serviceId ?? ''),
        kind,
        maintenanceDomain: kind === 'authorized_periodic_inspection'
            ? 'authorized_official_control'
            : 'preventive_periodic_maintenance',
        checklist,
        measurements: request.data?.measurements ?? null,
        findings,
        workPerformed,
        replacedParts: request.data?.replacedParts ?? null,
        recommendations: String(request.data?.recommendations ?? '').trim(),
        detectedRisks: String(request.data?.detectedRisks ?? '').trim(),
        followUpRequirements: String(request.data?.followUpRequirements ?? '').trim(),
        beforeEvidence,
        afterEvidence,
        scheduledUtc: job.scheduledUtc ?? null,
        actualVisitUtc: request.data?.actualVisitUtc
            ? String(request.data.actualVisitUtc)
            : new Date().toISOString(),
        credentialRef: (0, regulated_credentials_1.isAuthorizedInspection)(job)
            ? `providerCapabilities/${uid}_authorized_periodic_control_specialist`
            : null,
        isTestData,
        testRunId: testRunId || null,
    };
    const hash = contentHash(body);
    await reportRef.set({
        ...body,
        contentHash: hash,
        immutable: true,
        status: 'submitted',
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        completedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    const batch = db().batch();
    batch.update(db().collection('jobs').doc(jobId), {
        maintenanceVisitReportId: reportId,
        maintenanceVisitReportHash: hash,
        status: 'customer_review',
        workflowStatus: 'report_submitted',
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    if (resolvedOccurrenceId) {
        batch.update(db().collection('maintenanceOccurrences').doc(resolvedOccurrenceId), {
            reportId,
            status: 'report_submitted',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
    }
    await batch.commit();
    return { ok: true, reportId, contentHash: hash, duplicate: false };
});
/** Correction creates a new record; never mutates the original report. */
exports.submitReportCorrection = (0, https_1.onCall)({ region: 'us-central1', invoker: 'public' }, async (request) => {
    const uid = assertAuth(request.auth?.uid);
    const reportId = String(request.data?.reportId ?? '').trim();
    const reportKind = String(request.data?.reportKind ?? '').trim();
    const reason = requireNonEmpty(request.data?.reason, 'Düzeltme gerekçesi');
    if (!reportId || !['pest', 'maintenance'].includes(reportKind)) {
        throw new https_1.HttpsError('invalid-argument', 'reportId ve reportKind (pest|maintenance) gerekli');
    }
    const collection = reportKind === 'pest' ? PEST_REPORTS : MAINT_REPORTS;
    const reportSnap = await db().collection(collection).doc(reportId).get();
    if (!reportSnap.exists)
        throw new https_1.HttpsError('not-found', 'Rapor bulunamadı');
    const report = (reportSnap.data() || {});
    const organizationId = String(report.organizationId ?? '').trim();
    if (organizationId) {
        const membership = await (0, organization_membership_1.resolveOrgMembership)(uid, organizationId, {
            preferredRoles: [
                organization_membership_1.ORG_ROLES.approver,
                organization_membership_1.ORG_ROLES.admin,
                organization_membership_1.ORG_ROLES.owner,
                organization_membership_1.ORG_ROLES.requester,
            ],
        });
        if (!(0, organization_membership_1.membershipCanApprove)(membership) &&
            String(report.providerId ?? '') !== uid) {
            throw new https_1.HttpsError('permission-denied', 'Bu işlem için yetkiniz bulunmuyor.');
        }
    }
    else if (String(report.providerId ?? '') !== uid &&
        String(request.data?.customerUid ?? '') !== uid) {
        // Customer may request correction on own job.
        const jobId = String(report.jobId ?? '');
        const jobSnap = jobId
            ? await db().collection('jobs').doc(jobId).get()
            : null;
        const customerId = String(jobSnap?.data()?.customerId ?? jobSnap?.data()?.userId ?? '');
        if (customerId !== uid) {
            throw new https_1.HttpsError('permission-denied', 'Bu işlem için yetkiniz bulunmuyor.');
        }
    }
    const correctionRef = db().collection(CORRECTIONS).doc();
    await correctionRef.set({
        correctionId: correctionRef.id,
        reportId,
        reportKind,
        reportCollection: collection,
        reason,
        notes: String(request.data?.notes ?? '').trim(),
        requestedBy: uid,
        originalContentHash: report.contentHash ?? null,
        immutable: true,
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        isTestData: report.isTestData === true,
        testRunId: report.testRunId ?? null,
    });
    // Point job to pending correction without mutating original report body.
    const jobId = String(report.jobId ?? '').trim();
    if (jobId) {
        await db()
            .collection('jobs')
            .doc(jobId)
            .update({
            reportCorrectionId: correctionRef.id,
            workflowStatus: 'correction_requested',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
    }
    return { ok: true, correctionId: correctionRef.id };
});
/** Customer / corporate acknowledgement of a submitted report. */
exports.acknowledgeRegulatedReport = (0, https_1.onCall)({ region: 'us-central1', invoker: 'public' }, async (request) => {
    const uid = assertAuth(request.auth?.uid);
    const reportId = String(request.data?.reportId ?? '').trim();
    const reportKind = String(request.data?.reportKind ?? '').trim();
    if (!reportId || !['pest', 'maintenance'].includes(reportKind)) {
        throw new https_1.HttpsError('invalid-argument', 'reportId ve reportKind gerekli');
    }
    const collection = reportKind === 'pest' ? PEST_REPORTS : MAINT_REPORTS;
    const reportRef = db().collection(collection).doc(reportId);
    const reportSnap = await reportRef.get();
    if (!reportSnap.exists)
        throw new https_1.HttpsError('not-found', 'Rapor bulunamadı');
    const report = (reportSnap.data() || {});
    if (report.acknowledgedAt) {
        return { ok: true, duplicate: true, reportId };
    }
    const organizationId = String(report.organizationId ?? '').trim();
    const jobId = String(report.jobId ?? '').trim();
    if (organizationId) {
        await (0, organization_membership_1.resolveOrgMembership)(uid, organizationId, {
            preferredRoles: [
                organization_membership_1.ORG_ROLES.approver,
                organization_membership_1.ORG_ROLES.admin,
                organization_membership_1.ORG_ROLES.owner,
                organization_membership_1.ORG_ROLES.requester,
            ],
        });
    }
    else if (jobId) {
        const jobSnap = await db().collection('jobs').doc(jobId).get();
        const customerId = String(jobSnap.data()?.customerId ?? jobSnap.data()?.userId ?? '');
        if (customerId !== uid) {
            throw new https_1.HttpsError('permission-denied', 'Bu işlem için yetkiniz bulunmuyor.');
        }
    }
    // Acknowledgement metadata only — never rewrite report body fields.
    await reportRef.set({
        acknowledgedBy: uid,
        acknowledgedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        status: 'acknowledged',
    }, { merge: true });
    if (jobId) {
        const updates = {
            reportAcknowledgedBy: uid,
            reportAcknowledgedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            status: 'completed',
            workflowStatus: 'closed',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        };
        await db().collection('jobs').doc(jobId).update(updates);
    }
    const occurrenceId = String(report.occurrenceId ?? '').trim();
    if (occurrenceId) {
        await db()
            .collection('maintenanceOccurrences')
            .doc(occurrenceId)
            .update({
            status: 'closed',
            closedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
    }
    return { ok: true, reportId, duplicate: false };
});
