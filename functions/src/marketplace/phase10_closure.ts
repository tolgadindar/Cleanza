/**
 * Phase 10 — Evidence, quality, correction, Change Order, incident, OTP gates,
 * final delivery and address revocation. Server is the authority.
 */
import { randomBytes } from 'crypto';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { FieldValue } from 'firebase-admin/firestore';

const db = () => adminFirestore();

const MAX_OTP_ATTEMPTS = 5;
const FINAL_DELIVERIES = 'finalDeliveries';
const JOB_CORRECTIONS = 'jobCorrections';
const JOB_INCIDENTS = 'jobIncidents';
const JOB_EVIDENCE = 'jobEvidence';
const JOB_REVIEWS = 'jobQualityReviews';

export type OtpGateFailureCode =
  | 'WRONG_STATUS'
  | 'EVIDENCE_INCOMPLETE'
  | 'OPEN_CORRECTION'
  | 'REVIEW_NOT_APPROVED'
  | 'BLOCKING_INCIDENT'
  | 'PAYMENT_BLOCKED'
  | 'TEST_RUN_MISMATCH'
  | 'OTP_ATTEMPTS_EXCEEDED'
  | 'OTP_ALREADY_USED'
  | 'ALREADY_CLOSED'
  | 'UNAUTHORIZED'
  | 'DUPLICATE_FINAL_DELIVERY';

export interface OtpEligibility {
  ok: boolean;
  code?: OtpGateFailureCode;
  message?: string;
  reasons: string[];
}

function trMessage(code: OtpGateFailureCode): string {
  switch (code) {
    case 'WRONG_STATUS':
      return 'OTP onayı bu aşamada yapılamaz.';
    case 'EVIDENCE_INCOMPLETE':
      return 'Gerekli kanıtlar tamamlanmadan OTP kullanılamaz.';
    case 'OPEN_CORRECTION':
      return 'Açık düzeltme talebi varken OTP kullanılamaz.';
    case 'REVIEW_NOT_APPROVED':
      return 'Kalite onayı tamamlanmadan OTP kullanılamaz.';
    case 'BLOCKING_INCIDENT':
      return 'Açık engelleyici olay varken iş kapatılamaz.';
    case 'PAYMENT_BLOCKED':
      return 'Ödeme durumu kapanışa uygun değil.';
    case 'TEST_RUN_MISMATCH':
      return 'Bu test kaydı aktif test çalıştırmasına ait değil.';
    case 'OTP_ATTEMPTS_EXCEEDED':
      return 'Onay kodu deneme limiti aşıldı. Destek ile iletişime geçin.';
    case 'OTP_ALREADY_USED':
      return 'Bu onay kodu daha önce kullanıldı.';
    case 'ALREADY_CLOSED':
      return 'Bu iş zaten tamamlandı.';
    case 'UNAUTHORIZED':
      return 'Bu işlem için yetkiniz yok.';
    case 'DUPLICATE_FINAL_DELIVERY':
      return 'Bu iş için teslim kaydı zaten oluşturuldu.';
    default:
      return 'İşlem şu anda tamamlanamıyor.';
  }
}

export function isMockPaymentJob(job: Record<string, unknown>): boolean {
  return (
    job.isMockPayment === true ||
    String(job.paymentStatus ?? '') === 'mock_paid' ||
    String(job.paymentProvider ?? '') === 'mock'
  );
}

function workflowOf(job: Record<string, unknown>): Record<string, unknown> {
  return (job.workflow as Record<string, unknown> | undefined) ?? {};
}

/** Pure evidence completeness from job + optional evidence docs. */
export function evaluateEvidenceComplete(
  job: Record<string, unknown>,
  evidenceDocs: Array<Record<string, unknown>> = [],
): { beforeOk: boolean; afterOk: boolean; ok: boolean } {
  const workflow = workflowOf(job);
  const beforeList = Array.isArray(workflow.beforeMedia)
    ? (workflow.beforeMedia as unknown[])
    : [];
  const afterList = Array.isArray(workflow.afterMedia)
    ? (workflow.afterMedia as unknown[])
    : [];
  const stages = new Set(
    evidenceDocs.map((d) => String(d.evidenceStage ?? '').trim()),
  );
  const beforeOk =
    workflow.beforeMediaCompleted === true ||
    job.beforeMediaComplete === true ||
    job.hasBeforeEvidence === true ||
    beforeList.length > 0 ||
    stages.has('before');
  const afterOk =
    workflow.afterMediaCompleted === true ||
    job.afterMediaComplete === true ||
    job.hasAfterEvidence === true ||
    afterList.length > 0 ||
    stages.has('after');
  return { beforeOk, afterOk, ok: beforeOk && afterOk };
}

/** Pure OTP eligibility (no I/O). */
export function evaluateOtpEligibilityPure(params: {
  job: Record<string, unknown>;
  evidenceDocs?: Array<Record<string, unknown>>;
  openCorrectionCount: number;
  reviewApproved: boolean;
  blockingIncidentOpen: number;
  actorUid: string;
  actorIsCustomer: boolean;
  actorIsProvider: boolean;
  activeSuperTestRunId?: string;
  otpAttempts?: number;
}): OtpEligibility {
  const { job } = params;
  const reasons: string[] = [];
  const status = String(job.status ?? '').trim();
  const workflow = workflowOf(job);

  if (status === 'completed' || job.completedAt != null) {
    return {
      ok: false,
      code: 'ALREADY_CLOSED',
      message: trMessage('ALREADY_CLOSED'),
      reasons: ['already_closed'],
    };
  }

  if (!params.actorIsCustomer && !params.actorIsProvider) {
    return {
      ok: false,
      code: 'UNAUTHORIZED',
      message: trMessage('UNAUTHORIZED'),
      reasons: ['unauthorized'],
    };
  }

  if (status !== 'otp_pending' && status !== 'work_completed_waiting_otp') {
    return {
      ok: false,
      code: 'WRONG_STATUS',
      message: trMessage('WRONG_STATUS'),
      reasons: ['wrong_status', status],
    };
  }

  if (workflow.otpConfirmed === true || workflow.otpUsedAt != null) {
    return {
      ok: false,
      code: 'OTP_ALREADY_USED',
      message: trMessage('OTP_ALREADY_USED'),
      reasons: ['otp_already_used'],
    };
  }

  const attempts = Number(params.otpAttempts ?? workflow.otpAttemptCount ?? 0);
  if (attempts >= MAX_OTP_ATTEMPTS) {
    return {
      ok: false,
      code: 'OTP_ATTEMPTS_EXCEEDED',
      message: trMessage('OTP_ATTEMPTS_EXCEEDED'),
      reasons: ['otp_attempts_exceeded'],
    };
  }

  const evidence = evaluateEvidenceComplete(job, params.evidenceDocs ?? []);
  if (!evidence.ok) {
    reasons.push('evidence_incomplete');
    if (!evidence.beforeOk) reasons.push('before_evidence_missing');
    if (!evidence.afterOk) reasons.push('after_evidence_missing');
    return {
      ok: false,
      code: 'EVIDENCE_INCOMPLETE',
      message: trMessage('EVIDENCE_INCOMPLETE'),
      reasons,
    };
  }

  if (params.openCorrectionCount > 0) {
    return {
      ok: false,
      code: 'OPEN_CORRECTION',
      message: trMessage('OPEN_CORRECTION'),
      reasons: ['open_correction'],
    };
  }

  if (!params.reviewApproved && job.phase10ReviewRequired !== false) {
    // Review required unless explicitly waived (legacy Super Test fixtures).
    const approved =
      workflow.qualityApproved === true ||
      job.qualityApproved === true ||
      job.customerQualityApproved === true;
    if (!approved && !params.reviewApproved) {
      return {
        ok: false,
        code: 'REVIEW_NOT_APPROVED',
        message: trMessage('REVIEW_NOT_APPROVED'),
        reasons: ['review_not_approved'],
      };
    }
  }

  if (params.blockingIncidentOpen > 0) {
    return {
      ok: false,
      code: 'BLOCKING_INCIDENT',
      message: trMessage('BLOCKING_INCIDENT'),
      reasons: ['blocking_incident'],
    };
  }

  const paymentOk =
    isMockPaymentJob(job) ||
    String(job.paymentStatus ?? '') === 'odemeAlindi' ||
    String(job.paymentStatus ?? '') === 'odeme_alindi' ||
    String(job.paymentStatus ?? '') === 'mock_paid' ||
    String(job.paymentStage ?? '') === 'paid' ||
    String(job.paymentStage ?? '') === 'captured' ||
    String(job.paymentState ?? '') === 'paid_held' ||
    job.isPaid === true;
  if (!paymentOk) {
    return {
      ok: false,
      code: 'PAYMENT_BLOCKED',
      message: trMessage('PAYMENT_BLOCKED'),
      reasons: ['payment_blocked'],
    };
  }

  if (job.isTestData === true) {
    const jobRun = String(job.testRunId ?? '').trim();
    const active = String(params.activeSuperTestRunId ?? '').trim();
    if (jobRun && active && jobRun !== active) {
      return {
        ok: false,
        code: 'TEST_RUN_MISMATCH',
        message: trMessage('TEST_RUN_MISMATCH'),
        reasons: ['test_run_mismatch'],
      };
    }
  }

  return { ok: true, reasons: [] };
}

export async function loadOtpGateContext(jobId: string, job: Record<string, unknown>) {
  const [evidenceSnap, correctionsSnap, incidentsSnap, reviewsSnap, deliverySnap] =
    await Promise.all([
      db().collection(JOB_EVIDENCE).where('jobId', '==', jobId).limit(40).get(),
      db()
        .collection(JOB_CORRECTIONS)
        .where('jobId', '==', jobId)
        .where('status', 'in', ['open', 'resubmitted', 'in_progress'])
        .limit(10)
        .get(),
      db()
        .collection(JOB_INCIDENTS)
        .where('jobId', '==', jobId)
        .where('blocking', '==', true)
        .where('status', 'in', ['open', 'investigating'])
        .limit(10)
        .get(),
      db()
        .collection(JOB_REVIEWS)
        .where('jobId', '==', jobId)
        .where('decision', '==', 'approved')
        .limit(5)
        .get(),
      db()
        .collection(FINAL_DELIVERIES)
        .where('jobId', '==', jobId)
        .limit(1)
        .get(),
    ]);

  const workflow = workflowOf(job);
  const reviewApproved =
    !reviewsSnap.empty ||
    workflow.qualityApproved === true ||
    job.qualityApproved === true ||
    job.customerQualityApproved === true ||
    job.phase10ReviewRequired === false;

  return {
    evidenceDocs: evidenceSnap.docs.map((d) => d.data() as Record<string, unknown>),
    openCorrectionCount: correctionsSnap.size,
    blockingIncidentOpen: incidentsSnap.size,
    reviewApproved,
    hasFinalDelivery: !deliverySnap.empty,
    existingFinalDeliveryId: deliverySnap.empty ? null : deliverySnap.docs[0].id,
  };
}

export async function createFinalDeliveryRecord(params: {
  jobId: string;
  job: Record<string, unknown>;
  actorUid: string;
  otpConfirmedBy: string;
}): Promise<{ finalDeliveryId: string; created: boolean }> {
  const existing = await db()
    .collection(FINAL_DELIVERIES)
    .where('jobId', '==', params.jobId)
    .limit(1)
    .get();
  if (!existing.empty) {
    return { finalDeliveryId: existing.docs[0].id, created: false };
  }

  const finalDeliveryId = `fd_${params.jobId}`;
  const ref = db().collection(FINAL_DELIVERIES).doc(finalDeliveryId);
  const snap = await ref.get();
  if (snap.exists) {
    return { finalDeliveryId, created: false };
  }

  const ts = adminFieldValue().serverTimestamp();
  await ref.set({
    finalDeliveryId,
    jobId: params.jobId,
    customerId: String(params.job.customerId ?? params.job.userId ?? ''),
    providerId: String(
      params.job.acceptedProviderId ?? params.job.providerId ?? '',
    ),
    progressPercent: 100,
    completedAt: ts,
    createdAt: ts,
    otpConfirmedBy: params.otpConfirmedBy,
    actorUid: params.actorUid,
    isTestData: params.job.isTestData === true,
    testRunId: params.job.testRunId ?? null,
    immutable: true,
  });
  return { finalDeliveryId, created: true };
}

export async function revokeOperationalAddressAccess(
  jobId: string,
  job: Record<string, unknown>,
): Promise<string[]> {
  const revoked: string[] = [];
  const providerId = String(
    job.acceptedProviderId ?? job.providerId ?? '',
  ).trim();
  const viewers = Array.isArray(job.addressViewerUids)
    ? (job.addressViewerUids as unknown[]).map((v) => String(v).trim())
    : [];
  const discoveryOp = String(job.assignedDiscoveryOperatorId ?? '').trim();
  const toRevoke = new Set<string>([
    ...viewers.filter(Boolean),
    ...(providerId ? [providerId] : []),
    ...(discoveryOp ? [discoveryOp] : []),
  ]);

  const ts = adminFieldValue().serverTimestamp();
  const patch: Record<string, unknown> = {
    addressLocked: true,
    fullAddressHidden: true,
    addressHiddenUntilPayment: true,
    operationalAddressRevokedAt: ts,
    operationalAddressRevoked: true,
    updatedAt: ts,
  };
  if (toRevoke.size > 0) {
    patch.addressViewerUids = FieldValue.delete();
  }
  await db().collection('jobs').doc(jobId).set(patch, { merge: true });

  for (const uid of toRevoke) {
    revoked.push(uid);
  }
  return revoked;
}

async function assertSuperTestBoundary(
  uid: string,
  job: Record<string, unknown>,
): Promise<string> {
  if (job.isTestData !== true) return '';
  const userSnap = await db().collection('users').doc(uid).get();
  const user = (userSnap.data() ?? {}) as Record<string, unknown>;
  const active = String(
    user.activeSuperTestRunId ?? user.activeTestRunId ?? '',
  ).trim();
  const jobRun = String(job.testRunId ?? '').trim();
  if (
    jobRun &&
    active &&
    jobRun !== active &&
    user.isSuperTestAccount === true
  ) {
    throw new HttpsError(
      'failed-precondition',
      trMessage('TEST_RUN_MISMATCH'),
      { code: 'TEST_RUN_MISMATCH' },
    );
  }
  return active;
}

function requireAuth(request: { auth?: { uid?: string } | null }): string {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli');
  return uid;
}

/** Record before/after evidence (server authority). Idempotent per stage. */
export const recordJobEvidenceStage = onCall(async (request) => {
  const uid = requireAuth(request);
  const jobId = String(request.data?.jobId ?? '').trim();
  const stage = String(request.data?.evidenceStage ?? '').trim();
  const mediaUrl = String(request.data?.mediaUrl ?? '').trim();
  if (!jobId || (stage !== 'before' && stage !== 'after' && stage !== 'correction')) {
    throw new HttpsError(
      'invalid-argument',
      'jobId ve evidenceStage (before|after|correction) gerekli.',
    );
  }

  const jobRef = db().collection('jobs').doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı');
  const job = jobSnap.data() as Record<string, unknown>;
  await assertSuperTestBoundary(uid, job);

  const providerId = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
  if (providerId !== uid) {
    throw new HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
  }

  const status = String(job.status ?? '');
  if (stage === 'before') {
    if (!['provider_arrived', 'work_started', 'correction_required'].includes(status)) {
      throw new HttpsError(
        'failed-precondition',
        'Başlangıç kanıtı bu aşamada yüklenemez.',
      );
    }
  }
  if (stage === 'after') {
    if (!['work_started', 'correction_required'].includes(status)) {
      throw new HttpsError(
        'failed-precondition',
        'Bitiş kanıtı iş başlamadan yüklenemez.',
      );
    }
  }

  const idempotencyKey = String(
    request.data?.idempotencyKey ?? `${jobId}_${stage}_${uid}`,
  ).trim();
  const existing = await db()
    .collection(JOB_EVIDENCE)
    .where('jobId', '==', jobId)
    .where('evidenceStage', '==', stage)
    .where('uploadedBy', '==', uid)
    .limit(1)
    .get();
  if (!existing.empty && stage !== 'correction') {
    return { ok: true, evidenceId: existing.docs[0].id, idempotent: true };
  }

  // Prevent reuse across unrelated jobs: mediaUrl already bound to another job.
  if (mediaUrl && !mediaUrl.startsWith('supertest://')) {
    const reuse = await db()
      .collection(JOB_EVIDENCE)
      .where('mediaUrl', '==', mediaUrl)
      .limit(1)
      .get();
    if (!reuse.empty && String(reuse.docs[0].data().jobId) !== jobId) {
      throw new HttpsError(
        'failed-precondition',
        'Bu kanıt başka bir işe ait; yeniden kullanılamaz.',
        { code: 'EVIDENCE_REUSE_DENIED' },
      );
    }
  }

  const evidenceId = `ev_${randomBytes(8).toString('hex')}`;
  const ts = adminFieldValue().serverTimestamp();
  const url =
    mediaUrl ||
    (job.isTestData === true
      ? `supertest://evidence/${jobId}/${stage}`
      : '');
  if (!url) {
    throw new HttpsError('invalid-argument', 'Kanıt medya adresi gerekli.');
  }

  await db().collection(JOB_EVIDENCE).doc(evidenceId).set({
    evidenceId,
    jobId,
    evidenceStage: stage,
    mediaUrl: url,
    uploadedBy: uid,
    correctionId: request.data?.correctionId
      ? String(request.data.correctionId)
      : null,
    idempotencyKey,
    createdAt: ts,
    serverTimestamp: ts,
    isTestData: job.isTestData === true,
    testRunId: job.testRunId ?? null,
    immutable: true,
  });

  const workflow = workflowOf(job);
  const mediaPatch: Record<string, unknown> = { ...workflow };
  if (stage === 'before') {
    mediaPatch.beforeMediaCompleted = true;
    mediaPatch.beforeMedia = Array.isArray(workflow.beforeMedia)
      ? [...(workflow.beforeMedia as unknown[]), url]
      : [url];
  }
  if (stage === 'after') {
    mediaPatch.afterMediaCompleted = true;
    mediaPatch.afterMedia = Array.isArray(workflow.afterMedia)
      ? [...(workflow.afterMedia as unknown[]), url]
      : [url];
  }
  await jobRef.set(
    {
      workflow: mediaPatch,
      ...(stage === 'before' ? { hasBeforeEvidence: true, beforeMediaComplete: true } : {}),
      ...(stage === 'after' ? { hasAfterEvidence: true, afterMediaComplete: true } : {}),
      updatedAt: ts,
    },
    { merge: true },
  );

  return { ok: true, evidenceId, idempotent: false };
});

/** Customer (or authorized reviewer) approves quality → otp_pending. */
export const approveJobQualityReview = onCall(async (request) => {
  const uid = requireAuth(request);
  const jobId = String(request.data?.jobId ?? '').trim();
  if (!jobId) throw new HttpsError('invalid-argument', 'jobId gerekli');

  const jobRef = db().collection('jobs').doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı');
  const job = jobSnap.data() as Record<string, unknown>;
  await assertSuperTestBoundary(uid, job);

  const customerId = String(job.customerId ?? job.userId ?? '').trim();
  if (customerId !== uid) {
    throw new HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
  }

  const status = String(job.status ?? '');
  if (status === 'otp_pending' || status === 'work_completed_waiting_otp') {
    return { ok: true, jobId, status, idempotent: true };
  }
  if (status !== 'work_completed' && status !== 'correction_resubmitted' && status !== 'customer_review') {
    throw new HttpsError(
      'failed-precondition',
      'Kalite onayı bu aşamada yapılamaz.',
    );
  }

  const openCorrections = await db()
    .collection(JOB_CORRECTIONS)
    .where('jobId', '==', jobId)
    .where('status', 'in', ['open', 'resubmitted', 'in_progress'])
    .limit(5)
    .get();

  // Open (not yet resubmitted) corrections block approval.
  const blockingOpen = openCorrections.docs.filter(
    (d) => String(d.data().status) === 'open' || String(d.data().status) === 'in_progress',
  );
  if (blockingOpen.length > 0) {
    throw new HttpsError(
      'failed-precondition',
      trMessage('OPEN_CORRECTION'),
      { code: 'OPEN_CORRECTION' },
    );
  }

  // Resubmitted corrections are closed by this approval decision.
  const ts = adminFieldValue().serverTimestamp();
  for (const d of openCorrections.docs) {
    if (String(d.data().status) === 'resubmitted') {
      await d.ref.set(
        {
          status: 'closed',
          closedAt: ts,
          closedBy: uid,
          closedReason: 'quality_approved',
        },
        { merge: true },
      );
    }
  }
  const evidenceCtx = await loadOtpGateContext(jobId, job);
  const evidence = evaluateEvidenceComplete(job, evidenceCtx.evidenceDocs);
  if (!evidence.ok) {
    throw new HttpsError(
      'failed-precondition',
      trMessage('EVIDENCE_INCOMPLETE'),
      { code: 'EVIDENCE_INCOMPLETE' },
    );
  }

  const reviewId = `jqr_${randomBytes(8).toString('hex')}`;
  await db().collection(JOB_REVIEWS).doc(reviewId).set({
    reviewId,
    jobId,
    decision: 'approved',
    reviewerUid: uid,
    createdAt: ts,
    immutable: true,
    isTestData: job.isTestData === true,
    testRunId: job.testRunId ?? null,
  });

  const workflow = workflowOf(job);
  await jobRef.set(
    {
      status: 'otp_pending',
      qualityApproved: true,
      customerQualityApproved: true,
      qualityApprovedAt: ts,
      qualityApprovedBy: uid,
      workflow: {
        ...workflow,
        qualityApproved: true,
        qualityApprovedAt: ts,
        otpRequired: true,
        ...(job.isTestData === true && !workflow.testOtp
          ? { testOtp: '123456' }
          : {}),
      },
      updatedAt: ts,
      lastStatusAt: ts,
    },
    { merge: true },
  );

  return { ok: true, jobId, status: 'otp_pending', reviewId, idempotent: false };
});

/** Request correction — returns job to correction_required. */
export const requestJobCorrection = onCall(async (request) => {
  const uid = requireAuth(request);
  const jobId = String(request.data?.jobId ?? '').trim();
  const reason = String(request.data?.reason ?? '').trim();
  const items = Array.isArray(request.data?.requiredItems)
    ? (request.data.requiredItems as unknown[]).map((x) => String(x))
    : [];
  if (!jobId || !reason) {
    throw new HttpsError('invalid-argument', 'jobId ve reason gerekli.');
  }

  const jobRef = db().collection('jobs').doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı');
  const job = jobSnap.data() as Record<string, unknown>;
  await assertSuperTestBoundary(uid, job);

  const customerId = String(job.customerId ?? job.userId ?? '').trim();
  if (customerId !== uid) {
    throw new HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
  }

  const status = String(job.status ?? '');
  const activeExisting = String(job.activeCorrectionId ?? '').trim();
  if (
    (status === 'correction_required' || status === 'correction_resubmitted') &&
    activeExisting
  ) {
    return {
      ok: true,
      correctionId: activeExisting,
      idempotent: true,
      status,
    };
  }
  if (
    status !== 'work_completed' &&
    status !== 'correction_resubmitted' &&
    status !== 'otp_pending'
  ) {
    throw new HttpsError(
      'failed-precondition',
      'Düzeltme talebi yalnızca inceleme aşamasında oluşturulabilir.',
    );
  }

  const open = await db()
    .collection(JOB_CORRECTIONS)
    .where('jobId', '==', jobId)
    .where('status', 'in', ['open', 'resubmitted', 'in_progress'])
    .limit(1)
    .get();
  if (!open.empty) {
    return {
      ok: true,
      correctionId: open.docs[0].id,
      idempotent: true,
      status: 'correction_required',
    };
  }

  const correctionId = `jcorr_${randomBytes(8).toString('hex')}`;
  const ts = adminFieldValue().serverTimestamp();
  await db().collection(JOB_CORRECTIONS).doc(correctionId).set({
    correctionId,
    jobId,
    reason,
    requiredItems: items,
    status: 'open',
    requestedBy: uid,
    createdAt: ts,
    isTestData: job.isTestData === true,
    testRunId: job.testRunId ?? null,
    immutableHistory: true,
  });

  const workflow = workflowOf(job);
  await jobRef.set(
    {
      status: 'correction_required',
      activeCorrectionId: correctionId,
      workflow: {
        ...workflow,
        correctionRequired: true,
        activeCorrectionId: correctionId,
        qualityApproved: false,
      },
      qualityApproved: false,
      customerQualityApproved: false,
      updatedAt: ts,
      lastStatusAt: ts,
    },
    { merge: true },
  );

  await db().collection(JOB_REVIEWS).doc(`jqr_${randomBytes(8).toString('hex')}`).set({
    reviewId: `corr_${correctionId}`,
    jobId,
    decision: 'correction_requested',
    reason,
    reviewerUid: uid,
    correctionId,
    createdAt: ts,
    immutable: true,
    isTestData: job.isTestData === true,
    testRunId: job.testRunId ?? null,
  });

  return { ok: true, correctionId, status: 'correction_required', idempotent: false };
});

/** Provider resubmits correction evidence → correction_resubmitted / awaiting review. */
export const submitJobCorrection = onCall(async (request) => {
  const uid = requireAuth(request);
  const jobId = String(request.data?.jobId ?? '').trim();
  const correctionId = String(request.data?.correctionId ?? '').trim();
  if (!jobId) throw new HttpsError('invalid-argument', 'jobId gerekli');

  const jobRef = db().collection('jobs').doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı');
  const job = jobSnap.data() as Record<string, unknown>;
  await assertSuperTestBoundary(uid, job);

  const providerId = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
  if (providerId !== uid) {
    throw new HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
  }
  if (String(job.status ?? '') !== 'correction_required') {
    if (String(job.status ?? '') === 'correction_resubmitted') {
      return { ok: true, jobId, status: 'correction_resubmitted', idempotent: true };
    }
    throw new HttpsError(
      'failed-precondition',
      'Düzeltme gönderimi bu aşamada yapılamaz.',
    );
  }

  const activeId = correctionId || String(job.activeCorrectionId ?? '');
  if (!activeId) {
    throw new HttpsError('failed-precondition', 'Aktif düzeltme talebi yok.');
  }
  const corrRef = db().collection(JOB_CORRECTIONS).doc(activeId);
  const corrSnap = await corrRef.get();
  if (!corrSnap.exists) throw new HttpsError('not-found', 'Düzeltme bulunamadı');
  const corr = corrSnap.data() as Record<string, unknown>;
  if (String(corr.jobId) !== jobId) {
    throw new HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
  }
  if (corr.status === 'resubmitted') {
    return { ok: true, correctionId: activeId, idempotent: true };
  }

  const ts = adminFieldValue().serverTimestamp();
  const notes = String(request.data?.notes ?? '').trim();
  await corrRef.set(
    {
      status: 'resubmitted',
      resubmittedAt: ts,
      resubmittedBy: uid,
      resubmissionNotes: notes,
      updatedAt: ts,
    },
    { merge: true },
  );

  const workflow = workflowOf(job);
  await jobRef.set(
    {
      status: 'correction_resubmitted',
      workflow: {
        ...workflow,
        correctionResubmittedAt: ts,
      },
      updatedAt: ts,
      lastStatusAt: ts,
    },
    { merge: true },
  );

  return { ok: true, correctionId: activeId, status: 'correction_resubmitted' };
});

/** Blocking / non-blocking incident hooks for closure. */
export const createJobIncident = onCall(async (request) => {
  const uid = requireAuth(request);
  const jobId = String(request.data?.jobId ?? '').trim();
  const severity = String(request.data?.severity ?? 'medium').trim();
  const blocking = request.data?.blocking === true || severity === 'blocking';
  const summary = String(request.data?.summary ?? '').trim();
  const idempotencyKey = String(request.data?.idempotencyKey ?? '').trim();
  if (!jobId || !summary) {
    throw new HttpsError('invalid-argument', 'jobId ve summary gerekli.');
  }

  const jobSnap = await db().collection('jobs').doc(jobId).get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı');
  const job = jobSnap.data() as Record<string, unknown>;
  await assertSuperTestBoundary(uid, job);

  const customerId = String(job.customerId ?? job.userId ?? '').trim();
  const providerId = String(job.acceptedProviderId ?? job.providerId ?? '').trim();
  if (uid !== customerId && uid !== providerId) {
    throw new HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
  }

  if (idempotencyKey) {
    const existing = await db()
      .collection(JOB_INCIDENTS)
      .where('jobId', '==', jobId)
      .where('idempotencyKey', '==', idempotencyKey)
      .limit(1)
      .get();
    if (!existing.empty) {
      return {
        ok: true,
        incidentId: existing.docs[0].id,
        idempotent: true,
        blocking: existing.docs[0].data().blocking === true,
      };
    }
  }

  const incidentId = `inc_${randomBytes(8).toString('hex')}`;
  const ts = adminFieldValue().serverTimestamp();
  const revokeAddress = request.data?.revokeAddress === true || blocking;

  await db().collection(JOB_INCIDENTS).doc(incidentId).set({
    incidentId,
    jobId,
    summary,
    severity: blocking ? 'blocking' : severity,
    blocking,
    status: 'open',
    createdBy: uid,
    createdAt: ts,
    idempotencyKey: idempotencyKey || null,
    isTestData: job.isTestData === true,
    testRunId: job.testRunId ?? null,
    immutable: true,
  });

  await db()
    .collection('jobs')
    .doc(jobId)
    .set(
      {
        hasOpenBlockingIncident: blocking,
        activeIncidentId: incidentId,
        updatedAt: ts,
      },
      { merge: true },
    );

  let revoked: string[] = [];
  if (revokeAddress) {
    revoked = await revokeOperationalAddressAccess(jobId, job);
  }

  return { ok: true, incidentId, blocking, addressRevoked: revoked, idempotent: false };
});

export const resolveJobIncident = onCall(async (request) => {
  const uid = requireAuth(request);
  const incidentId = String(request.data?.incidentId ?? '').trim();
  if (!incidentId) throw new HttpsError('invalid-argument', 'incidentId gerekli');

  const ref = db().collection(JOB_INCIDENTS).doc(incidentId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Olay bulunamadı');
  const incident = snap.data() as Record<string, unknown>;
  if (String(incident.status) === 'resolved') {
    return { ok: true, incidentId, idempotent: true };
  }

  const jobId = String(incident.jobId ?? '');
  const jobSnap = await db().collection('jobs').doc(jobId).get();
  const job = (jobSnap.data() ?? {}) as Record<string, unknown>;
  await assertSuperTestBoundary(uid, job);
  const customerId = String(job.customerId ?? job.userId ?? '').trim();
  if (uid !== customerId && uid !== String(incident.createdBy ?? '')) {
    throw new HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
  }

  const ts = adminFieldValue().serverTimestamp();
  await ref.set(
    {
      status: 'resolved',
      resolvedAt: ts,
      resolvedBy: uid,
      resolutionNotes: String(request.data?.notes ?? '').trim(),
    },
    { merge: true },
  );

  const stillBlocking = await db()
    .collection(JOB_INCIDENTS)
    .where('jobId', '==', jobId)
    .where('blocking', '==', true)
    .where('status', 'in', ['open', 'investigating'])
    .limit(1)
    .get();

  await db()
    .collection('jobs')
    .doc(jobId)
    .set(
      {
        hasOpenBlockingIncident: !stillBlocking.empty,
        activeIncidentId: stillBlocking.empty ? null : stillBlocking.docs[0].id,
        updatedAt: ts,
      },
      { merge: true },
    );

  return {
    ok: true,
    incidentId,
    hasOpenBlockingIncident: !stillBlocking.empty,
  };
});

/** Accept Change Order (customer) — awaiting_payment or activate if zero delta. */
export const acceptContractChangeOrder = onCall(async (request) => {
  const uid = requireAuth(request);
  const changeOrderId = String(request.data?.changeOrderId ?? '').trim();
  if (!changeOrderId) {
    throw new HttpsError('invalid-argument', 'changeOrderId gerekli');
  }

  const ref = db().collection('contractChangeOrders').doc(changeOrderId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Ek iş kaydı bulunamadı');
  const co = snap.data() as Record<string, unknown>;

  if (String(co.status) === 'accepted' || String(co.status) === 'activated') {
    return { ok: true, changeOrderId, status: co.status, idempotent: true };
  }
  if (String(co.status) === 'rejected' || String(co.status) === 'cancelled') {
    throw new HttpsError(
      'failed-precondition',
      'İptal/reddedilmiş ek iş kabul edilemez.',
    );
  }

  const parties = Array.isArray(co.requiredPartyUserIds)
    ? (co.requiredPartyUserIds as unknown[]).map((x) => String(x))
    : [];
  if (parties.length > 0 && !parties.includes(uid)) {
    throw new HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
  }

  const oldPrice = Number(
    (co.oldPriceSnapshot as Record<string, unknown> | null)?.amount ??
      co.oldPriceSnapshot ??
      0,
  );
  const newPrice = Number(
    (co.newPriceSnapshot as Record<string, unknown> | null)?.amount ??
      co.newPriceSnapshot ??
      0,
  );
  const delta = Number.isFinite(newPrice - oldPrice) ? newPrice - oldPrice : 0;
  const needsPayment = delta > 0 && co.isTestData === true;

  const ts = adminFieldValue().serverTimestamp();
  const nextStatus = needsPayment ? 'awaiting_mock_payment' : 'accepted';
  await ref.set(
    {
      status: nextStatus,
      acceptedBy: uid,
      acceptedAt: ts,
      priceDelta: delta,
      updatedAt: ts,
    },
    { merge: true },
  );

  return {
    ok: true,
    changeOrderId,
    status: nextStatus,
    priceDelta: delta,
    needsMockPayment: needsPayment,
  };
});

/** Strict Super Test mock payment + activate Change Order once. */
export const activateContractChangeOrderMockPayment = onCall(async (request) => {
  const uid = requireAuth(request);
  const changeOrderId = String(request.data?.changeOrderId ?? '').trim();
  if (!changeOrderId) {
    throw new HttpsError('invalid-argument', 'changeOrderId gerekli');
  }

  const ref = db().collection('contractChangeOrders').doc(changeOrderId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Ek iş kaydı bulunamadı');
  const co = snap.data() as Record<string, unknown>;

  if (String(co.status) === 'activated') {
    return { ok: true, changeOrderId, status: 'activated', idempotent: true };
  }

  if (
    String(co.status) !== 'awaiting_mock_payment' &&
    String(co.status) !== 'accepted'
  ) {
    throw new HttpsError(
      'failed-precondition',
      'Ek iş ödemesi bu durumda yapılamaz.',
    );
  }

  if (co.isTestData !== true) {
    throw new HttpsError(
      'failed-precondition',
      'Gerçek ödeme bu aşamada kullanılamaz.',
    );
  }

  const parties = Array.isArray(co.requiredPartyUserIds)
    ? (co.requiredPartyUserIds as unknown[]).map((x) => String(x))
    : [];
  if (parties.length > 0 && !parties.includes(uid)) {
    throw new HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
  }

  if (co.mockPaymentCompleted === true) {
    await ref.set({ status: 'activated', updatedAt: adminFieldValue().serverTimestamp() }, { merge: true });
    return { ok: true, changeOrderId, status: 'activated', idempotent: true };
  }

  const ts = adminFieldValue().serverTimestamp();
  await ref.set(
    {
      status: 'activated',
      mockPaymentCompleted: true,
      mockPaymentCompletedAt: ts,
      mockPaymentCompletedBy: uid,
      activatedAt: ts,
      activatedBy: uid,
      updatedAt: ts,
    },
    { merge: true },
  );

  // Resume original job context once — never invent a second project.
  const jobId = String(co.jobId ?? co.parentJobId ?? '').trim();
  if (jobId) {
    await db()
      .collection('jobs')
      .doc(jobId)
      .set(
        {
          activeChangeOrderId: changeOrderId,
          changeOrderActivatedAt: ts,
          updatedAt: ts,
        },
        { merge: true },
      );
  }

  return { ok: true, changeOrderId, status: 'activated', idempotent: false };
});

export const rejectContractChangeOrder = onCall(async (request) => {
  const uid = requireAuth(request);
  const changeOrderId = String(request.data?.changeOrderId ?? '').trim();
  if (!changeOrderId) {
    throw new HttpsError('invalid-argument', 'changeOrderId gerekli');
  }
  const ref = db().collection('contractChangeOrders').doc(changeOrderId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Ek iş kaydı bulunamadı');
  const co = snap.data() as Record<string, unknown>;
  if (String(co.status) === 'rejected' || String(co.status) === 'cancelled') {
    return { ok: true, changeOrderId, status: co.status, idempotent: true };
  }
  if (String(co.status) === 'activated') {
    throw new HttpsError(
      'failed-precondition',
      'Aktifleştirilmiş ek iş reddedilemez.',
    );
  }
  const ts = adminFieldValue().serverTimestamp();
  await ref.set(
    {
      status: 'rejected',
      rejectedBy: uid,
      rejectedAt: ts,
      updatedAt: ts,
    },
    { merge: true },
  );
  return { ok: true, changeOrderId, status: 'rejected' };
});

/** Mock cancellation/refund state only — never invent production refund success. */
export const markJobCancellationMockState = onCall(async (request) => {
  const uid = requireAuth(request);
  const jobId = String(request.data?.jobId ?? '').trim();
  const refundMockStatus = String(
    request.data?.refundMockStatus ?? 'mock_pending_review',
  ).trim();
  if (!jobId) throw new HttpsError('invalid-argument', 'jobId gerekli');

  const jobRef = db().collection('jobs').doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı');
  const job = jobSnap.data() as Record<string, unknown>;
  await assertSuperTestBoundary(uid, job);

  if (job.isTestData !== true) {
    throw new HttpsError(
      'failed-precondition',
      'Üretim iptal/iade akışı bu aşamada kullanılamaz.',
    );
  }

  const customerId = String(job.customerId ?? job.userId ?? '').trim();
  if (customerId !== uid) {
    throw new HttpsError('permission-denied', trMessage('UNAUTHORIZED'));
  }

  if (String(job.status) === 'cancelled' && job.cancellationMockRecorded === true) {
    return { ok: true, jobId, idempotent: true, refundMockStatus: job.refundMockStatus };
  }

  const allowedStatuses = new Set([
    'waiting_offers',
    'offer_received',
    'payment_pending',
    'offer_accepted',
    'payment_received',
  ]);
  if (!allowedStatuses.has(String(job.status ?? ''))) {
    throw new HttpsError(
      'failed-precondition',
      'Bu aşamada iptal işlemi yapılamaz veya iş kapanışı sahte tamamlanamaz.',
    );
  }

  const ts = adminFieldValue().serverTimestamp();
  await jobRef.set(
    {
      status: 'cancelled',
      cancelledAt: ts,
      cancelledBy: uid,
      cancelReason: String(request.data?.reason ?? 'mock_cancel'),
      cancellationMockRecorded: true,
      refundMockStatus,
      // Never claim production refund success.
      refundProductionStatus: 'not_applicable_phase10_mock',
      updatedAt: ts,
      lastStatusAt: ts,
    },
    { merge: true },
  );

  await revokeOperationalAddressAccess(jobId, job);
  return { ok: true, jobId, refundMockStatus, status: 'cancelled' };
});

export const __phase10TestHooks = {
  evaluateOtpEligibilityPure,
  evaluateEvidenceComplete,
  trMessage,
  MAX_OTP_ATTEMPTS,
  FINAL_DELIVERIES,
  JOB_CORRECTIONS,
  JOB_INCIDENTS,
  JOB_EVIDENCE,
};
