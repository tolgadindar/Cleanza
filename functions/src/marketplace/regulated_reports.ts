/**
 * Phase 09 — immutable pest application + periodic maintenance visit reports.
 */
import { createHash } from 'crypto';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import {
  assertLegalRequirements,
  LegalProtectedAction,
} from '../legal/legal_acceptance_assert';
import {
  assertPestProviderEligible,
  assertPeriodicSpecialistEligible,
  isAuthorizedInspection,
  isPeriodicJob,
  isPestJob,
} from './regulated_credentials';
import {
  membershipCanApprove,
  ORG_ROLES,
  resolveOrgMembership,
} from './organization_membership';

const db = () => adminFirestore();

const PEST_REPORTS = 'pestApplicationReports';
const MAINT_REPORTS = 'maintenanceVisitReports';
const CORRECTIONS = 'reportCorrections';

function assertAuth(uid: string | undefined): string {
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli');
  return uid;
}

function contentHash(payload: Record<string, unknown>): string {
  const stable = JSON.stringify(payload, Object.keys(payload).sort());
  return createHash('sha256').update(stable).digest('hex');
}

function requireNonEmpty(value: unknown, label: string): string {
  const s = String(value ?? '').trim();
  if (!s) {
    throw new HttpsError(
      'invalid-argument',
      `${label} zorunludur. Rapor gönderilmeden ziyaret tamamlanamaz.`,
    );
  }
  return s;
}

/** Pest-control application report — one immutable doc per job visit. */
export const submitPestApplicationReport = onCall(
  { region: 'us-central1', invoker: 'public' },
  async (request) => {
  const uid = assertAuth(request.auth?.uid);
  const jobId = String(request.data?.jobId ?? '').trim();
  const visitId = String(request.data?.visitId ?? jobId).trim();
  if (!jobId) throw new HttpsError('invalid-argument', 'jobId gerekli');

  const jobSnap = await db().collection('jobs').doc(jobId).get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı');
  const job = (jobSnap.data() || {}) as Record<string, unknown>;

  if (!isPestJob(job)) {
    throw new HttpsError(
      'failed-precondition',
      'Bu iş ilaçlama hizmeti değildir.',
    );
  }

  const assigned = String(
    job.acceptedProviderId ?? job.providerId ?? '',
  ).trim();
  if (assigned !== uid) {
    throw new HttpsError(
      'permission-denied',
      'Bu işlem için yetkiniz bulunmuyor.',
    );
  }

  await assertPestProviderEligible({ providerId: uid, job });

  const isTestData = job.isTestData === true;
  const testRunId = String(job.testRunId ?? '').trim();

  await assertLegalRequirements({
    uid,
    actionKey: LegalProtectedAction.pestApplicationReport,
    isTestData,
    testRunId,
    scope: { jobId, visitId },
  });

  const targetPest = requireNonEmpty(
    request.data?.targetPest,
    'Hedef zararlı',
  );
  const applicationArea = requireNonEmpty(
    request.data?.applicationArea,
    'Uygulama alanı',
  );
  const productDetails = requireNonEmpty(
    request.data?.productDetails,
    'Ürün / madde bilgisi',
  );
  const applicationMethod = requireNonEmpty(
    request.data?.applicationMethod,
    'Uygulama yöntemi',
  );
  const reentryInstructions = requireNonEmpty(
    request.data?.reentryInstructions,
    'Yeniden giriş talimatı',
  );
  const safetyPrecautions = requireNonEmpty(
    request.data?.safetyPrecautions,
    'Güvenlik önlemleri',
  );

  const beforeEvidence = Array.isArray(request.data?.beforeEvidence)
    ? request.data.beforeEvidence
    : [];
  const afterEvidence = Array.isArray(request.data?.afterEvidence)
    ? request.data.afterEvidence
    : [];
  if (beforeEvidence.length === 0 || afterEvidence.length === 0) {
    throw new HttpsError(
      'failed-precondition',
      'Başlangıç ve bitiş kanıtları zorunludur. Rapor gönderilmeden ziyaret tamamlanamaz.',
    );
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
    occupantsPetsPlantsWarnings: String(
      request.data?.occupantsPetsPlantsWarnings ?? '',
    ).trim(),
    ventilationInstructions: String(
      request.data?.ventilationInstructions ?? '',
    ).trim(),
    reentryInstructions,
    reentryTime: request.data?.reentryTime
      ? String(request.data.reentryTime)
      : null,
    beforeEvidence,
    afterEvidence,
    followUpRecommendation: String(
      request.data?.followUpRecommendation ?? '',
    ).trim(),
    nextVisitDate: request.data?.nextVisitDate
      ? String(request.data.nextVisitDate)
      : null,
    credentialRef: `pestControlVerifications/${uid}`,
    maintenanceDomain: 'pest_control',
    isTestData,
    testRunId: testRunId || null,
  };

  const hash = contentHash(body as Record<string, unknown>);
  await reportRef.set({
    ...body,
    contentHash: hash,
    immutable: true,
    status: 'submitted',
    createdAt: adminFieldValue().serverTimestamp(),
    completedAt: adminFieldValue().serverTimestamp(),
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
      updatedAt: adminFieldValue().serverTimestamp(),
    });

  return { ok: true, reportId, contentHash: hash, duplicate: false };
});

/** Periodic maintenance visit report — immutable per occurrence. */
export const submitMaintenanceVisitReport = onCall(
  { region: 'us-central1', invoker: 'public' },
  async (request) => {
  const uid = assertAuth(request.auth?.uid);
  const jobId = String(request.data?.jobId ?? '').trim();
  const occurrenceId = String(request.data?.occurrenceId ?? '').trim();
  const planId = String(request.data?.planId ?? '').trim();
  const visitId = String(
    request.data?.visitId ?? (occurrenceId || jobId),
  ).trim();

  if (!jobId) throw new HttpsError('invalid-argument', 'jobId gerekli');

  const jobSnap = await db().collection('jobs').doc(jobId).get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı');
  const job = (jobSnap.data() || {}) as Record<string, unknown>;

  if (!isPeriodicJob(job) && String(job.category ?? '') !== 'periodic_maintenance') {
    // Allow pest recurring under periodic reports only when occurrence linked.
    if (!occurrenceId) {
      throw new HttpsError(
        'failed-precondition',
        'Bu iş periyodik bakım ziyareti değildir.',
      );
    }
  }

  const assigned = String(
    job.acceptedProviderId ?? job.providerId ?? '',
  ).trim();
  if (assigned !== uid) {
    throw new HttpsError(
      'permission-denied',
      'Bu işlem için yetkiniz bulunmuyor.',
    );
  }

  if (isAuthorizedInspection(job)) {
    await assertPeriodicSpecialistEligible({ providerId: uid, job });
  }

  const isTestData = job.isTestData === true;
  const testRunId = String(job.testRunId ?? '').trim();
  const resolvedPlanId = planId || String(job.maintenancePlanId ?? '');
  const resolvedOccurrenceId =
    occurrenceId || String(job.maintenanceOccurrenceId ?? '');

  await assertLegalRequirements({
    uid,
    actionKey: LegalProtectedAction.periodicVisitReport,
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
  const workPerformed = requireNonEmpty(
    request.data?.workPerformed,
    'Yapılan iş',
  );
  const findings = requireNonEmpty(request.data?.findings, 'Bulgular');
  const beforeEvidence = Array.isArray(request.data?.beforeEvidence)
    ? request.data.beforeEvidence
    : [];
  const afterEvidence = Array.isArray(request.data?.afterEvidence)
    ? request.data.afterEvidence
    : [];
  if (beforeEvidence.length === 0 || afterEvidence.length === 0) {
    throw new HttpsError(
      'failed-precondition',
      'Başlangıç ve bitiş kanıtları zorunludur. Rapor gönderilmeden ziyaret tamamlanamaz.',
    );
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
    maintenanceDomain:
      kind === 'authorized_periodic_inspection'
        ? 'authorized_official_control'
        : 'preventive_periodic_maintenance',
    checklist,
    measurements: request.data?.measurements ?? null,
    findings,
    workPerformed,
    replacedParts: request.data?.replacedParts ?? null,
    recommendations: String(request.data?.recommendations ?? '').trim(),
    detectedRisks: String(request.data?.detectedRisks ?? '').trim(),
    followUpRequirements: String(
      request.data?.followUpRequirements ?? '',
    ).trim(),
    beforeEvidence,
    afterEvidence,
    scheduledUtc: job.scheduledUtc ?? null,
    actualVisitUtc: request.data?.actualVisitUtc
      ? String(request.data.actualVisitUtc)
      : new Date().toISOString(),
    credentialRef: isAuthorizedInspection(job)
      ? `providerCapabilities/${uid}_authorized_periodic_control_specialist`
      : null,
    isTestData,
    testRunId: testRunId || null,
  };

  const hash = contentHash(body as Record<string, unknown>);
  await reportRef.set({
    ...body,
    contentHash: hash,
    immutable: true,
    status: 'submitted',
    createdAt: adminFieldValue().serverTimestamp(),
    completedAt: adminFieldValue().serverTimestamp(),
  });

  const batch = db().batch();
  batch.update(db().collection('jobs').doc(jobId), {
    maintenanceVisitReportId: reportId,
    maintenanceVisitReportHash: hash,
    status: 'customer_review',
    workflowStatus: 'report_submitted',
    updatedAt: adminFieldValue().serverTimestamp(),
  });
  if (resolvedOccurrenceId) {
    batch.update(
      db().collection('maintenanceOccurrences').doc(resolvedOccurrenceId),
      {
        reportId,
        status: 'report_submitted',
        updatedAt: adminFieldValue().serverTimestamp(),
      },
    );
  }
  await batch.commit();

  return { ok: true, reportId, contentHash: hash, duplicate: false };
});

/** Correction creates a new record; never mutates the original report. */
export const submitReportCorrection = onCall(
  { region: 'us-central1', invoker: 'public' },
  async (request) => {
  const uid = assertAuth(request.auth?.uid);
  const reportId = String(request.data?.reportId ?? '').trim();
  const reportKind = String(request.data?.reportKind ?? '').trim();
  const reason = requireNonEmpty(request.data?.reason, 'Düzeltme gerekçesi');
  if (!reportId || !['pest', 'maintenance'].includes(reportKind)) {
    throw new HttpsError(
      'invalid-argument',
      'reportId ve reportKind (pest|maintenance) gerekli',
    );
  }

  const collection = reportKind === 'pest' ? PEST_REPORTS : MAINT_REPORTS;
  const reportSnap = await db().collection(collection).doc(reportId).get();
  if (!reportSnap.exists) throw new HttpsError('not-found', 'Rapor bulunamadı');
  const report = (reportSnap.data() || {}) as Record<string, unknown>;

  const organizationId = String(report.organizationId ?? '').trim();
  if (organizationId) {
    const membership = await resolveOrgMembership(uid, organizationId, {
      preferredRoles: [
        ORG_ROLES.approver,
        ORG_ROLES.admin,
        ORG_ROLES.owner,
        ORG_ROLES.requester,
      ],
    });
    if (
      !membershipCanApprove(membership) &&
      String(report.providerId ?? '') !== uid
    ) {
      throw new HttpsError(
        'permission-denied',
        'Bu işlem için yetkiniz bulunmuyor.',
      );
    }
  } else if (
    String(report.providerId ?? '') !== uid &&
    String(request.data?.customerUid ?? '') !== uid
  ) {
    // Customer may request correction on own job.
    const jobId = String(report.jobId ?? '');
    const jobSnap = jobId
      ? await db().collection('jobs').doc(jobId).get()
      : null;
    const customerId = String(
      jobSnap?.data()?.customerId ?? jobSnap?.data()?.userId ?? '',
    );
    if (customerId !== uid) {
      throw new HttpsError(
        'permission-denied',
        'Bu işlem için yetkiniz bulunmuyor.',
      );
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
    createdAt: adminFieldValue().serverTimestamp(),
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
        updatedAt: adminFieldValue().serverTimestamp(),
      });
  }

  return { ok: true, correctionId: correctionRef.id };
});

/** Customer / corporate acknowledgement of a submitted report. */
export const acknowledgeRegulatedReport = onCall(
  { region: 'us-central1', invoker: 'public' },
  async (request) => {
  const uid = assertAuth(request.auth?.uid);
  const reportId = String(request.data?.reportId ?? '').trim();
  const reportKind = String(request.data?.reportKind ?? '').trim();
  if (!reportId || !['pest', 'maintenance'].includes(reportKind)) {
    throw new HttpsError('invalid-argument', 'reportId ve reportKind gerekli');
  }

  const collection = reportKind === 'pest' ? PEST_REPORTS : MAINT_REPORTS;
  const reportRef = db().collection(collection).doc(reportId);
  const reportSnap = await reportRef.get();
  if (!reportSnap.exists) throw new HttpsError('not-found', 'Rapor bulunamadı');
  const report = (reportSnap.data() || {}) as Record<string, unknown>;

  if (report.acknowledgedAt) {
    return { ok: true, duplicate: true, reportId };
  }

  const organizationId = String(report.organizationId ?? '').trim();
  const jobId = String(report.jobId ?? '').trim();
  if (organizationId) {
    await resolveOrgMembership(uid, organizationId, {
      preferredRoles: [
        ORG_ROLES.approver,
        ORG_ROLES.admin,
        ORG_ROLES.owner,
        ORG_ROLES.requester,
      ],
    });
  } else if (jobId) {
    const jobSnap = await db().collection('jobs').doc(jobId).get();
    const customerId = String(
      jobSnap.data()?.customerId ?? jobSnap.data()?.userId ?? '',
    );
    if (customerId !== uid) {
      throw new HttpsError(
        'permission-denied',
        'Bu işlem için yetkiniz bulunmuyor.',
      );
    }
  }

  // Acknowledgement metadata only — never rewrite report body fields.
  await reportRef.set(
    {
      acknowledgedBy: uid,
      acknowledgedAt: adminFieldValue().serverTimestamp(),
      status: 'acknowledged',
    },
    { merge: true },
  );

  if (jobId) {
    const updates: Record<string, unknown> = {
      reportAcknowledgedBy: uid,
      reportAcknowledgedAt: adminFieldValue().serverTimestamp(),
      status: 'completed',
      workflowStatus: 'closed',
      updatedAt: adminFieldValue().serverTimestamp(),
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
        closedAt: adminFieldValue().serverTimestamp(),
        updatedAt: adminFieldValue().serverTimestamp(),
      });
  }

  return { ok: true, reportId, duplicate: false };
});
