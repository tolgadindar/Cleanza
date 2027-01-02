/**
 * Phase 16 — warranty, damage, dispute authoritative callables.
 */
import { createHash, randomUUID } from 'crypto';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { assertEnvironmentIsolation } from '../admin/admin_control_center';
import {
  assertStaffPermission,
  loadStaffContext,
  staffHasPermission,
  writeStaffAudit,
} from '../admin/staff_permissions';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { recordProviderTrustEventInternal } from './provider_trust_system';
import { refreshUstaTierQuietly } from './usta_tier';
import { validateProviderOperationalEligibility } from './provider_eligibility';
import { getActiveReleaseHolds } from './dispute_release_holds';
import {
  canTransitionDisputeStatus,
  computeWarrantyState,
  DEFAULT_WARRANTY_POLICY,
  duplicateClaimKey,
  isIssueCovered,
  isJobValidlyClosed,
  requiresManualDecisionForSeverity,
  requiresSupervisorForRefund,
  sanitizeDisputeProjection,
  text,
  customerDisputeBadges,
  providerSafeMessage,
  trustEventForDecision,
  type DamageSeverity,
  type DisputePriority,
  type DisputeStatus,
  type Environment,
  type FaultOutcome,
  type IssueType,
  type ReleaseHoldReason,
  type RequestedResolution,
  type ResolutionCode,
  type WarrantyPolicy,
} from './dispute_core';

type Json = Record<string, unknown>;

const db = () => adminFirestore();
const MAX_QUERY = 50;

function correlationId(prefix = 'ds'): string {
  return `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function requestEnvironment(request: CallableRequest, ctxEnvironment?: Environment): Environment {
  const fromRequest = text(request.data?.environment);
  if (fromRequest === 'live' || fromRequest === 'sandbox') return fromRequest;
  if (text(request.data?.testRunId)) return 'sandbox';
  return ctxEnvironment === 'live' ? 'live' : 'sandbox';
}

function boundedLimit(value: unknown): number {
  const n = Number(value ?? 25);
  if (!Number.isFinite(n) || n < 1) return 25;
  return Math.min(MAX_QUERY, Math.floor(n));
}

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (value instanceof Timestamp) return value.toDate();
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

async function loadJob(jobId: string): Promise<Json> {
  const snap = await db().collection('jobs').doc(jobId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
  return { id: jobId, ...(snap.data() as Json) };
}

async function loadPaymentForJob(job: Json): Promise<{ paymentId: string; payment: Json } | null> {
  const paymentId = text(job.paymentIntentId);
  if (!paymentId) return null;
  const snap = await db().collection('payments').doc(paymentId).get();
  if (!snap.exists) return null;
  return { paymentId, payment: { id: paymentId, ...(snap.data() as Json) } };
}

async function writeIncidentAudit(entry: Json): Promise<string> {
  const ref = db().collection('incident_audit_events').doc();
  await ref.set({
    ...entry,
    eventId: ref.id,
    serverTimestamp: FieldValue.serverTimestamp(),
  });
  return ref.id;
}

async function appendDisputeActivity(
  disputeId: string,
  action: string,
  actorId: string,
  actorRole: string,
  metadata: Json,
  environment: Environment,
  testRunId?: string,
  corr?: string,
): Promise<void> {
  await db().collection('dispute_cases').doc(disputeId).collection('activity').doc().set({
    action,
    actorId,
    actorRole,
    metadata,
    correlationId: corr ?? correlationId(),
    environment,
    isTestData: environment === 'sandbox',
    testRunId: text(testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
  });
}

async function createCrmCaseLinked(params: {
  caseType: string;
  priority: string;
  subject: string;
  description: string;
  customerId?: string;
  providerId?: string;
  jobId?: string;
  environment: Environment;
  testRunId?: string;
  actorStaffId?: string;
  actorRole?: string;
  tags?: string[];
}): Promise<string> {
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
    testRunId: text(params.testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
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
    testRunId: text(params.testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
  });
  return ref.id;
}

async function ensureJobWarranty(
  job: Json,
  environment: Environment,
  testRunId?: string,
  policy: WarrantyPolicy = DEFAULT_WARRANTY_POLICY,
): Promise<Json> {
  const jobId = text(job.id);
  const ref = db().collection('job_warranties').doc(jobId);
  const snap = await ref.get();
  if (snap.exists) return { jobId, ...(snap.data() as Json) };
  const calc = computeWarrantyState({ job, policy });
  const payload: Json = {
    jobId,
    customerId: text(job.customerId),
    providerId: text(job.providerId) || text(job.assignedProviderId),
    paymentId: text(job.paymentIntentId) || null,
    warrantyState: calc.state,
    warrantyDays: policy.warrantyDays,
    maxClaimWindowDays: policy.maxClaimWindowDays,
    warrantyStartAt: computeWarrantyStartAt(job),
    warrantyExpiresAt: calc.expiresAt,
    policy,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: text(testRunId) || text(job.testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
  await ref.set(payload);
  return payload;
}

function computeWarrantyStartAt(job: Json): Timestamp | null {
  const raw = job.completedAt ?? job.closedAt ?? job.otpConfirmedAt;
  const d = toDate(raw);
  return d ? Timestamp.fromDate(d) : null;
}

async function syncWarrantyState(jobId: string, patch: Json): Promise<void> {
  await db().collection('job_warranties').doc(jobId).set({
    ...patch,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
}

// --- Callables ---

export async function getJobWarrantyStatusHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const jobId = text(request.data?.jobId);
  if (!jobId) throw new HttpsError('invalid-argument', 'İş kimliği gerekli.');
  const job = await loadJob(jobId);
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId);
  assertEnvironmentIsolation(job, environment, testRunId);
  if (uid !== text(job.customerId) && uid !== text(job.providerId) && uid !== text(job.assignedProviderId)) {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'disputes.read');
  }
  const warranty = await ensureJobWarranty(job, environment, testRunId);
  const calc = computeWarrantyState({
    job,
    hasOpenClaim: text(warranty.warrantyState) === 'claim_open',
    underReview: ['under_review', 'claim_open'].includes(text(warranty.warrantyState)),
    resolved: text(warranty.warrantyState) === 'resolved',
  });
  return sanitizeDisputeProjection({
    jobId,
    warrantyState: calc.state,
    warrantyExpiresAt: calc.expiresAt?.toISOString() ?? null,
    withinClaimWindow: calc.withinClaimWindow,
    policy: DEFAULT_WARRANTY_POLICY,
  });
}

export async function submitWarrantyClaimHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const jobId = text(request.data?.jobId);
  const issueType = text(request.data?.issueType) as IssueType;
  const description = text(request.data?.description);
  const requestedResolution = text(request.data?.requestedResolution) as RequestedResolution;
  if (!jobId || !issueType || !description || !requestedResolution) {
    throw new HttpsError('invalid-argument', 'İş, sorun türü, açıklama ve beklenti gerekli.');
  }
  const job = await loadJob(jobId);
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId) || text(job.testRunId);
  assertEnvironmentIsolation(job, environment, testRunId);
  if (uid !== text(job.customerId)) {
    throw new HttpsError('permission-denied', 'Bu iş için talep açamazsınız.');
  }
  if (!isJobValidlyClosed(job)) {
    throw new HttpsError('failed-precondition', 'Garanti talebi yalnızca kapanmış işler için açılabilir.');
  }
  const warranty = await ensureJobWarranty(job, environment, testRunId);
  const calc = computeWarrantyState({ job, hasOpenClaim: false });
  const outsideWarranty = calc.state === 'expired' || !calc.withinClaimWindow;
  const dupKey = duplicateClaimKey(jobId, uid, issueType);
  const dupSnap = await db().collection('warranty_claims')
    .where('dedupeKey', '==', dupKey)
    .where('status', 'in', ['open', 'under_review', 'active'])
    .limit(1)
    .get();
  if (!dupSnap.empty) throw new HttpsError('already-exists', 'Bu iş için benzer açık talep zaten var.');

  const corr = correlationId();
  const claimRef = db().collection('warranty_claims').doc();
  const disputeRef = db().collection('dispute_cases').doc();
  const crmCaseId = await createCrmCaseLinked({
    caseType: 'dispute',
    priority: outsideWarranty ? 'normal' : 'high',
    subject: `Garanti talebi: ${issueType}`,
    description,
    customerId: uid,
    providerId: text(job.providerId) || text(job.assignedProviderId),
    jobId,
    environment,
    testRunId,
    tags: outsideWarranty ? ['outside_standard_warranty'] : [],
  });

  const priority: DisputePriority = request.data?.safetyConcern === true ? 'urgent' : 'normal';
  await disputeRef.set({
    disputeId: disputeRef.id,
    jobId,
    paymentId: text(job.paymentIntentId) || null,
    customerId: uid,
    providerId: text(job.providerId) || text(job.assignedProviderId),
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
    affectedArea: text(request.data?.affectedArea) || null,
    outsideStandardWarranty: outsideWarranty,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: text(testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  await claimRef.set({
    claimId: claimRef.id,
    disputeId: disputeRef.id,
    jobId,
    customerId: uid,
    providerId: text(job.providerId) || text(job.assignedProviderId),
    issueType,
    description,
    requestedResolution,
    status: outsideWarranty ? 'pending_exception_review' : 'open',
    dedupeKey: dupKey,
    outsideStandardWarranty: outsideWarranty,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: text(testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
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
    testRunId: text(testRunId) || null,
  });

  return { ok: true, claimId: claimRef.id, disputeId: disputeRef.id, crmCaseId, correlationId: corr };
}

export async function submitDamageReportHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const jobId = text(request.data?.jobId);
  const damageType = text(request.data?.damageType);
  const severity = text(request.data?.severity) as DamageSeverity;
  const description = text(request.data?.description);
  if (!jobId || !damageType || !severity || !description) {
    throw new HttpsError('invalid-argument', 'Hasar bilgileri eksik.');
  }
  const job = await loadJob(jobId);
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId) || text(job.testRunId);
  assertEnvironmentIsolation(job, environment, testRunId);

  let reporterRole = 'customer';
  if (uid === text(job.providerId) || uid === text(job.assignedProviderId)) {
    reporterRole = 'provider';
  } else if (uid !== text(job.customerId)) {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'damage.review');
    reporterRole = text(ctx.roleTemplate);
  }

  const corr = correlationId();
  const reportRef = db().collection('damage_reports').doc();
  const disputeRef = db().collection('dispute_cases').doc();
  const priority: DisputePriority = severity === 'critical' ? 'critical' : severity === 'major' ? 'urgent' : 'high';

  let crmCaseId: string | null = null;
  if (severity === 'critical' || severity === 'major') {
    crmCaseId = await createCrmCaseLinked({
      caseType: 'dispute',
      priority,
      subject: `Hasar bildirimi: ${damageType}`,
      description,
      customerId: text(job.customerId),
      providerId: text(job.providerId) || text(job.assignedProviderId),
      jobId,
      environment,
      testRunId,
      tags: ['damage_report'],
    });
  }

  await reportRef.set({
    reportId: reportRef.id,
    jobId,
    paymentId: text(job.paymentIntentId) || null,
    customerId: text(job.customerId),
    providerId: text(job.providerId) || text(job.assignedProviderId),
    reporterId: uid,
    reporterRole,
    damageType,
    severity,
    description,
    discoveryTime: request.data?.discoveryTime ?? FieldValue.serverTimestamp(),
    locationWithinServiceArea: text(request.data?.locationWithinServiceArea) || null,
    immediateSafetyRisk: request.data?.immediateSafetyRisk === true,
    emergencyMitigationTaken: text(request.data?.emergencyMitigationTaken) || null,
    estimatedImpact: text(request.data?.estimatedImpact) || null,
    relatedJobStage: text(request.data?.relatedJobStage) || null,
    autoFaultAssigned: false,
    disputeId: disputeRef.id,
    crmCaseId,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: text(testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
  });

  await disputeRef.set({
    disputeId: disputeRef.id,
    jobId,
    paymentId: text(job.paymentIntentId) || null,
    customerId: text(job.customerId),
    providerId: text(job.providerId) || text(job.assignedProviderId),
    crmCaseId,
    damageReportId: reportRef.id,
    status: severity === 'critical' ? 'triage' : 'opened',
    priority,
    issueType: 'property_damage',
    description,
    reporterRole,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: text(testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  if (severity === 'critical') {
    await applyProviderReleaseHoldInternal({
      jobId,
      paymentId: text(job.paymentIntentId) || undefined,
      providerId: text(job.providerId) || text(job.assignedProviderId),
      reason: 'critical_safety_incident',
      environment,
      testRunId,
      actorId: uid,
      correlationId: corr,
    });
    await recordProviderTrustEventInternal({
      providerId: text(job.providerId) || text(job.assignedProviderId),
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
    testRunId: text(testRunId) || null,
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

export async function getDisputeCaseHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const disputeId = text(request.data?.disputeId);
  if (!disputeId) throw new HttpsError('invalid-argument', 'Uyuşmazlık kimliği gerekli.');
  const snap = await db().collection('dispute_cases').doc(disputeId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Uyuşmazlık bulunamadı.');
  const raw = snap.data() as Json;
  const data: Json = { disputeId, ...raw };
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId);
  const job = await loadJob(text(data.jobId));
  assertEnvironmentIsolation(job, environment, testRunId);
  const isParty = [text(data.customerId), text(data.providerId)].includes(uid);
  if (!isParty) {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'disputes.read');
  }
  const evidenceSnap = await db().collection('dispute_evidence')
    .where('disputeId', '==', disputeId)
    .limit(30)
    .get();
  const decisionsSnap = await db().collection('dispute_decisions')
    .where('disputeId', '==', disputeId)
    .limit(20)
    .get();
  const holds = await getActiveReleaseHolds(text(data.jobId), text(data.paymentId));
  const warrantySnap = await db().collection('job_warranties').doc(text(data.jobId)).get();
  const compensationSnap = await db().collection('compensation_records')
    .where('disputeId', '==', disputeId)
    .limit(20)
    .get();
  const correctionSnap = await db().collection('correction_jobs')
    .where('disputeId', '==', disputeId)
    .limit(10)
    .get();
  return {
    dispute: sanitizeDisputeProjection(isParty ? data : data),
    evidence: evidenceSnap.docs.map((d) => sanitizeDisputeProjection({ id: d.id, ...(d.data() as Json) })),
    decisions: decisionsSnap.docs.map((d) => sanitizeDisputeProjection({ id: d.id, ...(d.data() as Json) })),
    releaseHolds: holds.map((h) => sanitizeDisputeProjection(h)),
    warranty: warrantySnap.exists ? sanitizeDisputeProjection(warrantySnap.data() as Json) : null,
    compensationRecords: compensationSnap.docs.map((d) => sanitizeDisputeProjection({ id: d.id, ...(d.data() as Json) })),
    correctionJobs: correctionSnap.docs.map((d) => sanitizeDisputeProjection({ id: d.id, ...(d.data() as Json) })),
  };
}

export async function listDisputeCasesHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'disputes.read');
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const queue = text(request.data?.queue) || 'new_claims';
  const limit = boundedLimit(request.data?.limit);

  let query = db().collection('dispute_cases').limit(limit);
  if (environment === 'sandbox' && testRunId) {
    query = query.where('testRunId', '==', testRunId);
  }
  const snap = await query.get();
  const queueFilter = DISPUTE_QUEUE_FILTERS[queue] ?? (() => true);
  const items = snap.docs
    .map((d) => sanitizeDisputeProjection({ disputeId: d.id, ...(d.data() as Json) }))
    .filter(queueFilter)
    .slice(0, limit);
  return { queue, items, bounded: true, environment, testRunId: testRunId || null };
}

const DISPUTE_QUEUE_FILTERS: Record<string, (row: Json) => boolean> = {
  new_claims: (r) => text(r.status) === 'opened',
  damage_triage: (r) => Boolean(r.damageReportId) && ['opened', 'triage'].includes(text(r.status)),
  waiting_customer_evidence: (r) => text(r.status) === 'waiting_for_customer',
  waiting_provider_evidence: (r) => text(r.status) === 'waiting_for_provider',
  quality_review: (r) => ['evidence_review', 'expert_review'].includes(text(r.status)),
  correction_queue: (r) => ['correction_offered', 'correction_scheduled', 'correction_in_progress'].includes(text(r.status)),
  refund_review: (r) => text(r.status) === 'decision_pending' && text(r.requestedResolution).includes('refund'),
  compensation_review: (r) => text(r.requestedResolution) === 'damage_compensation',
  appeal_review: (r) => text(r.status) === 'reopened',
  critical_incidents: (r) => text(r.priority) === 'critical',
};

export async function addDisputeEvidenceHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const disputeId = text(request.data?.disputeId);
  const evidenceType = text(request.data?.evidenceType);
  if (!disputeId || !evidenceType) throw new HttpsError('invalid-argument', 'Kanıt bilgisi eksik.');
  const disputeSnap = await db().collection('dispute_cases').doc(disputeId).get();
  if (!disputeSnap.exists) throw new HttpsError('not-found', 'Uyuşmazlık bulunamadı.');
  const dispute = disputeSnap.data() as Json;
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId) || text(dispute.testRunId);
  const job = await loadJob(text(dispute.jobId));
  assertEnvironmentIsolation(job, environment, testRunId);

  let uploaderRole = 'customer';
  if (uid === text(dispute.providerId)) uploaderRole = 'provider';
  else if (uid !== text(dispute.customerId)) {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'disputes.evidence.review');
    uploaderRole = text(ctx.roleTemplate);
  }

  const lockedStatuses = ['decision_pending', 'resolved', 'closed'];
  if (lockedStatuses.includes(text(dispute.status)) && uploaderRole !== 'provider' && uploaderRole !== 'customer') {
    throw new HttpsError('failed-precondition', 'Karar sonrası kanıt eklenemez.');
  }

  const evidenceRef = db().collection('dispute_evidence').doc();
  const contentHash = createHash('sha256')
    .update(`${disputeId}:${evidenceType}:${JSON.stringify(request.data?.sourceRef ?? '')}:${Date.now()}`)
    .digest('hex')
    .slice(0, 40);

  await evidenceRef.set({
    evidenceId: evidenceRef.id,
    disputeId,
    jobId: text(dispute.jobId),
    evidenceType,
    uploaderId: uid,
    uploaderRole,
    sourceRef: text(request.data?.sourceRef) || null,
    description: text(request.data?.description) || null,
    contentHash,
    visibilityScope: text(request.data?.visibilityScope) || 'parties_and_staff',
    immutable: lockedStatuses.includes(text(dispute.status)),
    environment,
    isTestData: environment === 'sandbox',
    testRunId: text(testRunId) || null,
    uploadedAt: FieldValue.serverTimestamp(),
  });

  return { ok: true, evidenceId: evidenceRef.id };
}

export async function submitDisputeStatementHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const disputeId = text(request.data?.disputeId);
  const statement = text(request.data?.statement);
  if (!disputeId || !statement) throw new HttpsError('invalid-argument', 'Beyan gerekli.');
  const disputeSnap = await db().collection('dispute_cases').doc(disputeId).get();
  if (!disputeSnap.exists) throw new HttpsError('not-found', 'Uyuşmazlık bulunamadı.');
  const dispute = disputeSnap.data() as Json;
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId) || text(dispute.testRunId);

  let role = '';
  if (uid === text(dispute.customerId)) role = 'customer';
  else if (uid === text(dispute.providerId)) role = 'provider';
  else {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'disputes.triage');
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
  } as CallableRequest);
  return { ok: true };
}

export async function updateDisputeStatusHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'disputes.triage');
  const disputeId = text(request.data?.disputeId);
  const nextStatus = text(request.data?.status) as DisputeStatus;
  const reason = text(request.data?.reason);
  if (!disputeId || !nextStatus || !reason) {
    throw new HttpsError('invalid-argument', 'Durum, neden ve uyuşmazlık gerekli.');
  }
  const ref = db().collection('dispute_cases').doc(disputeId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Uyuşmazlık bulunamadı.');
  const before = snap.data() as Json;
  const current = text(before.status) as DisputeStatus;
  if (!canTransitionDisputeStatus(current, nextStatus)) {
    throw new HttpsError('failed-precondition', 'Geçersiz durum geçişi.');
  }
  const corr = correlationId();
  await ref.set({
    status: nextStatus,
    statusReason: reason,
    updatedAt: FieldValue.serverTimestamp(),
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

export async function makeDisputeDecisionHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'disputes.decide');
  const disputeId = text(request.data?.disputeId);
  const outcome = text(request.data?.outcome) as FaultOutcome;
  const resolutionCode = text(request.data?.resolutionCode) as ResolutionCode;
  const reason = text(request.data?.reason);
  const evidenceSummary = text(request.data?.evidenceSummary);
  if (!disputeId || !outcome || !resolutionCode || !reason) {
    throw new HttpsError('invalid-argument', 'Karar bilgileri eksik.');
  }
  const disputeSnap = await db().collection('dispute_cases').doc(disputeId).get();
  if (!disputeSnap.exists) throw new HttpsError('not-found', 'Uyuşmazlık bulunamadı.');
  const dispute = disputeSnap.data() as Json;
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId || text(dispute.testRunId);

  if (text(dispute.damageReportId)) {
    const damageSnap = await db().collection('damage_reports').doc(text(dispute.damageReportId)).get();
    const severity = text((damageSnap.data() as Json)?.severity) as DamageSeverity;
    if (requiresManualDecisionForSeverity(severity) && !staffHasPermission(ctx, 'critical_incidents.manage')) {
      throw new HttpsError('permission-denied', 'Kritik hasar kararı için yetki gerekli.');
    }
  }

  const corr = correlationId();
  const decisionRef = db().collection('dispute_decisions').doc();
  await decisionRef.set({
    decisionId: decisionRef.id,
    disputeId,
    jobId: text(dispute.jobId),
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
    testRunId: text(testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
    immutable: true,
  });

  await db().collection('dispute_cases').doc(disputeId).set({
    status: 'resolved',
    resolutionCode,
    faultOutcome: outcome,
    resolvedAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  await db().collection('resolution_actions').doc().set({
    actionId: decisionRef.id,
    disputeId,
    jobId: text(dispute.jobId),
    actionType: 'decision_recorded',
    resolutionCode,
    outcome,
    actorStaffId: ctx.staffId,
    correlationId: corr,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: text(testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
  });

  const trustEvent = trustEventForDecision(outcome, resolutionCode);
  if (trustEvent) {
    await recordProviderTrustEventInternal({
      providerId: text(dispute.providerId),
      eventType: trustEvent as never,
      eventKey: `dispute_decision:${decisionRef.id}`,
      sourceId: decisionRef.id,
      environment,
      testRunId,
      actorId: ctx.staffId,
    });
  }

  await refreshUstaTierQuietly(text(dispute.providerId));

  await writeStaffAudit({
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

export async function applyProviderReleaseHoldInternal(params: {
  jobId: string;
  paymentId?: string;
  providerId: string;
  reason: ReleaseHoldReason;
  environment: Environment;
  testRunId?: string;
  actorId: string;
  correlationId: string;
  reasonText?: string;
}): Promise<{ holdId: string; recorded: boolean }> {
  const holdKey = `${params.jobId}:${params.reason}:${params.paymentId ?? 'none'}`;
  const existing = await db().collection('provider_release_holds')
    .where('holdKey', '==', holdKey)
    .where('active', '==', true)
    .limit(1)
    .get();
  if (!existing.empty) return { holdId: existing.docs[0].id, recorded: false };

  const ref = db().collection('provider_release_holds').doc();
  await ref.set({
    holdId: ref.id,
    holdKey,
    jobId: params.jobId,
    paymentId: params.paymentId ?? null,
    providerId: params.providerId,
    reason: params.reason,
    reasonText: text(params.reasonText) || null,
    active: true,
    actorId: params.actorId,
    correlationId: params.correlationId,
    environment: params.environment,
    isTestData: params.environment === 'sandbox',
    testRunId: text(params.testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
  });
  if (params.paymentId) {
    await db().collection('jobs').doc(params.jobId).set({ paymentStage: 'dispute' }, { merge: true });
  }
  return { holdId: ref.id, recorded: true };
}

export async function applyProviderReleaseHoldHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'release_hold.manage');
  const jobId = text(request.data?.jobId);
  const reason = text(request.data?.reason) as ReleaseHoldReason;
  const reasonText = text(request.data?.reason);
  if (!jobId || !reason) throw new HttpsError('invalid-argument', 'İş ve tutma nedeni gerekli.');
  const job = await loadJob(jobId);
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const corr = correlationId();
  const result = await applyProviderReleaseHoldInternal({
    jobId,
    paymentId: text(job.paymentIntentId) || undefined,
    providerId: text(job.providerId) || text(job.assignedProviderId),
    reason,
    environment,
    testRunId,
    actorId: ctx.staffId,
    correlationId: corr,
    reasonText,
  });
  return { ok: true, ...result, correlationId: corr };
}

export async function removeProviderReleaseHoldHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'release_hold.manage');
  const holdId = text(request.data?.holdId);
  const reason = text(request.data?.reason);
  if (!holdId || !reason) throw new HttpsError('invalid-argument', 'Tutma ve neden gerekli.');
  const ref = db().collection('provider_release_holds').doc(holdId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Tutma kaydı bulunamadı.');
  const before = snap.data() as Json;
  const corr = correlationId();
  await ref.set({
    active: false,
    removedAt: FieldValue.serverTimestamp(),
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
    environment: text(before.environment) === 'live' ? 'live' : 'sandbox',
    testRunId: text(before.testRunId) || null,
  });
  return { ok: true, correlationId: corr };
}

export async function createCorrectionJobHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'correction.manage');
  const disputeId = text(request.data?.disputeId);
  const providerId = text(request.data?.providerId);
  if (!disputeId) throw new HttpsError('invalid-argument', 'Uyuşmazlık gerekli.');
  const disputeSnap = await db().collection('dispute_cases').doc(disputeId).get();
  if (!disputeSnap.exists) throw new HttpsError('not-found', 'Uyuşmazlık bulunamadı.');
  const dispute = disputeSnap.data() as Json;
  const job = await loadJob(text(dispute.jobId));
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const targetProvider = providerId || text(dispute.providerId);
  const providerSnap = await db().collection('users').doc(targetProvider).get();
  if (!providerSnap.exists) throw new HttpsError('not-found', 'Usta bulunamadı.');
  const provider = { id: targetProvider, ...(providerSnap.data() as Json) };
  const eligibility = await validateProviderOperationalEligibility(provider, {
    providerId: targetProvider,
    category: text(job.category) || 'Genel',
    environment,
    testRunId,
  });
  if (!eligibility.ok) throw new HttpsError('failed-precondition', eligibility.reason);

  const corr = correlationId();
  const correctionRef = db().collection('correction_jobs').doc();
  await correctionRef.set({
    correctionJobId: correctionRef.id,
    disputeId,
    originalJobId: text(dispute.jobId),
    providerId: targetProvider,
    customerId: text(dispute.customerId),
    status: 'proposed',
    chargeCustomer: false,
    requiresEvidence: true,
    requiresOtpConfirmation: true,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: text(testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
    createdBy: ctx.staffId,
    correlationId: corr,
  });
  await db().collection('dispute_cases').doc(disputeId).set({
    status: 'correction_offered',
    correctionJobId: correctionRef.id,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  return { ok: true, correctionJobId: correctionRef.id, correlationId: corr };
}

export async function scheduleCorrectionJobHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'correction.manage');
  const correctionJobId = text(request.data?.correctionJobId);
  const scheduledStartAt = text(request.data?.scheduledStartAt);
  if (!correctionJobId || !scheduledStartAt) {
    throw new HttpsError('invalid-argument', 'Düzeltme işi ve randevu gerekli.');
  }
  const ref = db().collection('correction_jobs').doc(correctionJobId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Düzeltme işi bulunamadı.');
  const data = snap.data() as Json;
  const job = await loadJob(text(data.originalJobId));
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const providerSnap = await db().collection('users').doc(text(data.providerId)).get();
  const provider = { id: text(data.providerId), ...(providerSnap.data() as Json) };
  const eligibility = await validateProviderOperationalEligibility(provider, {
    providerId: text(data.providerId),
    category: text(job.category) || 'Genel',
    environment,
    testRunId,
  });
  if (!eligibility.ok) throw new HttpsError('failed-precondition', eligibility.reason);

  await ref.set({
    status: 'scheduled',
    scheduledStartAt,
    scheduledBy: ctx.staffId,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  if (text(data.disputeId)) {
    await db().collection('dispute_cases').doc(text(data.disputeId)).set({
      status: 'correction_scheduled',
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  }
  return { ok: true };
}

export async function completeCorrectionJobHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const correctionJobId = text(request.data?.correctionJobId);
  if (!correctionJobId) throw new HttpsError('invalid-argument', 'Düzeltme işi gerekli.');
  const ref = db().collection('correction_jobs').doc(correctionJobId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Düzeltme işi bulunamadı.');
  const data = snap.data() as Json;
  if (uid !== text(data.providerId) && uid !== text(data.customerId)) {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'correction.manage');
  }
  const success = request.data?.success !== false;
  await ref.set({
    status: success ? 'completed' : 'failed',
    completedAt: FieldValue.serverTimestamp(),
    customerConfirmed: request.data?.customerConfirmed === true,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  if (text(data.disputeId)) {
    await db().collection('dispute_cases').doc(text(data.disputeId)).set({
      status: success ? 'awaiting_confirmation' : 'decision_pending',
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  }
  return { ok: true, status: success ? 'completed' : 'failed' };
}

export async function requestDisputeRefundHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'refunds.review');
  const disputeId = text(request.data?.disputeId);
  const amountMinor = Number(request.data?.amountMinor ?? 0);
  const refundType = text(request.data?.refundType) || 'partial';
  if (!disputeId || amountMinor <= 0) throw new HttpsError('invalid-argument', 'İade bilgisi eksik.');
  const disputeSnap = await db().collection('dispute_cases').doc(disputeId).get();
  if (!disputeSnap.exists) throw new HttpsError('not-found', 'Uyuşmazlık bulunamadı.');
  const dispute = disputeSnap.data() as Json;
  const paymentCtx = await loadPaymentForJob({ paymentIntentId: dispute.paymentId });
  if (!paymentCtx) throw new HttpsError('failed-precondition', 'Ödeme kaydı bulunamadı.');
  const corr = correlationId();
  const ref = db().collection('compensation_records').doc();
  await ref.set({
    recordId: ref.id,
    disputeId,
    jobId: text(dispute.jobId),
    paymentId: paymentCtx.paymentId,
    recordType: refundType === 'full' ? 'full_refund' : 'partial_refund',
    amountMinor,
    status: 'pending_approval',
    requestedBy: ctx.staffId,
    correlationId: corr,
    environment: requestEnvironment(request, ctx.environment),
    isTestData: requestEnvironment(request, ctx.environment) === 'sandbox',
    testRunId: ctx.testRunId || text(dispute.testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
  });
  return { ok: true, recordId: ref.id, correlationId: corr };
}

export async function approveDisputeRefundHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'refunds.approve');
  const recordId = text(request.data?.recordId);
  const reason = text(request.data?.reason);
  if (!recordId || !reason) throw new HttpsError('invalid-argument', 'Kayıt ve neden gerekli.');
  const recordRef = db().collection('compensation_records').doc(recordId);
  const recordSnap = await recordRef.get();
  if (!recordSnap.exists) throw new HttpsError('not-found', 'Kayıt bulunamadı.');
  const record = recordSnap.data() as Json;
  const amountMinor = Number(record.amountMinor ?? 0);
  if (requiresSupervisorForRefund(amountMinor, DEFAULT_WARRANTY_POLICY.highValueReviewThresholdMinor)) {
    if (!staffHasPermission(ctx, 'compensation.approve') && !ctx.isProtectedSuperAdmin) {
      throw new HttpsError('permission-denied', 'Yüksek tutarlı iade için süpervizör onayı gerekli.');
    }
    if (!request.data?.supervisorApproved) {
      throw new HttpsError('failed-precondition', 'Çift onay gerekli.');
    }
  }
  const paymentId = text(record.paymentId);
  const paymentSnap = await db().collection('payments').doc(paymentId).get();
  if (!paymentSnap.exists) throw new HttpsError('not-found', 'Ödeme bulunamadı.');
  const payment = paymentSnap.data() as Json;
  const environment = text(record.environment) === 'live' ? 'live' : 'sandbox';
  if (environment !== 'sandbox' || payment.isTestData !== true) {
    throw new HttpsError('failed-precondition', 'Canlı iade bu kanaldan işlenemez.');
  }
  const corr = correlationId();
  const refundState = text(record.recordType) === 'full_refund' ? 'refunded' : 'partially_refunded';
  await db().collection('payments').doc(paymentId).set({
    state: refundState,
    disputeRefundApprovedAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  await recordRef.set({
    status: 'approved',
    approvedBy: ctx.staffId,
    approvedAt: FieldValue.serverTimestamp(),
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
    testRunId: text(record.testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
  });
  return { ok: true, paymentState: refundState, correlationId: corr, iyzicoCalled: false };
}

export async function createCompensationRecordHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'compensation.review');
  const disputeId = text(request.data?.disputeId);
  const amountMinor = Number(request.data?.amountMinor ?? 0);
  if (!disputeId || amountMinor <= 0) throw new HttpsError('invalid-argument', 'Tazminat bilgisi eksik.');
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
    createdAt: FieldValue.serverTimestamp(),
  });
  return { ok: true, recordId: ref.id };
}

export async function approveCompensationHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'compensation.approve');
  const recordId = text(request.data?.recordId);
  const reason = text(request.data?.reason);
  if (!recordId || !reason) throw new HttpsError('invalid-argument', 'Kayıt ve neden gerekli.');
  const ref = db().collection('compensation_records').doc(recordId);
  await ref.set({
    status: 'approved',
    approvedBy: ctx.staffId,
    approvedAt: FieldValue.serverTimestamp(),
    approvalReason: reason,
  }, { merge: true });
  return { ok: true };
}

export async function appealDisputeDecisionHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const disputeId = text(request.data?.disputeId);
  const reason = text(request.data?.reason);
  if (!disputeId || !reason) throw new HttpsError('invalid-argument', 'İtiraz nedeni gerekli.');
  const disputeSnap = await db().collection('dispute_cases').doc(disputeId).get();
  if (!disputeSnap.exists) throw new HttpsError('not-found', 'Uyuşmazlık bulunamadı.');
  const dispute = disputeSnap.data() as Json;
  if (uid !== text(dispute.customerId) && uid !== text(dispute.providerId)) {
    throw new HttpsError('permission-denied', 'Bu uyuşmazlığa itiraz edemezsiniz.');
  }
  const corr = correlationId();
  const reviewRef = db().collection('dispute_decisions').doc();
  await reviewRef.set({
    decisionId: reviewRef.id,
    disputeId,
    decisionType: 'appeal',
    reason,
    appellantId: uid,
    originalDecisionId: text(request.data?.originalDecisionId) || null,
    status: 'appeal_opened',
    correlationId: corr,
    environment: text(dispute.environment) === 'live' ? 'live' : 'sandbox',
    isTestData: dispute.isTestData === true,
    testRunId: text(dispute.testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
    immutable: true,
  });
  await db().collection('dispute_cases').doc(disputeId).set({
    status: 'reopened',
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  return { ok: true, appealId: reviewRef.id, correlationId: corr };
}

export async function getCustomerDisputeProjectionHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const disputeId = text(request.data?.disputeId);
  if (!disputeId) throw new HttpsError('invalid-argument', 'Uyuşmazlık gerekli.');
  const detail = await getDisputeCaseHandler({
    ...request,
    data: { ...request.data, disputeId },
  } as CallableRequest);
  const dispute = detail.dispute as Json;
  if (uid !== text(dispute.customerId)) throw new HttpsError('permission-denied', 'Erişim yok.');
  return {
    disputeId,
    status: dispute.status,
    issueType: dispute.issueType,
    requestedResolution: dispute.requestedResolution,
    badges: customerDisputeBadges(text(dispute.status) as DisputeStatus),
    canAddEvidence: !['closed'].includes(text(dispute.status)),
    canAppeal: ['resolved', 'closed'].includes(text(dispute.status)),
  };
}

export async function getProviderDisputeProjectionHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const disputeId = text(request.data?.disputeId);
  if (!disputeId) throw new HttpsError('invalid-argument', 'Uyuşmazlık gerekli.');
  const detail = await getDisputeCaseHandler({
    ...request,
    data: { ...request.data, disputeId },
  } as CallableRequest);
  const dispute = detail.dispute as Json;
  if (uid !== text(dispute.providerId)) throw new HttpsError('permission-denied', 'Erişim yok.');
  return {
    disputeId,
    status: dispute.status,
    message: providerSafeMessage(text(dispute.status) as DisputeStatus),
    canRespond: ['waiting_for_provider', 'evidence_review'].includes(text(dispute.status)),
    canAddEvidence: !['closed'].includes(text(dispute.status)),
  };
}

export async function getAdminDisputeOverviewHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'disputes.read');
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  let query = db().collection('dispute_cases').limit(100);
  if (environment === 'sandbox' && testRunId) query = query.where('testRunId', '==', testRunId);
  const snap = await query.get();
  const rows = snap.docs.map((d) => d.data() as Json);
  return {
    summary: {
      total: rows.length,
      open: rows.filter((r) => !['resolved', 'closed'].includes(text(r.status))).length,
      critical: rows.filter((r) => text(r.priority) === 'critical').length,
      correction: rows.filter((r) => text(r.status).includes('correction')).length,
    },
    environment,
    testRunId: testRunId || null,
  };
}

export const getJobWarrantyStatus = onCall(getJobWarrantyStatusHandler);
export const submitWarrantyClaim = onCall(submitWarrantyClaimHandler);
export const submitDamageReport = onCall(submitDamageReportHandler);
export const getDisputeCase = onCall(getDisputeCaseHandler);
export const listDisputeCases = onCall(listDisputeCasesHandler);
export const addDisputeEvidence = onCall(addDisputeEvidenceHandler);
export const submitDisputeStatement = onCall(submitDisputeStatementHandler);
export const updateDisputeStatus = onCall(updateDisputeStatusHandler);
export const makeDisputeDecision = onCall(makeDisputeDecisionHandler);
export const createCorrectionJob = onCall(createCorrectionJobHandler);
export const scheduleCorrectionJob = onCall(scheduleCorrectionJobHandler);
export const completeCorrectionJob = onCall(completeCorrectionJobHandler);
export const applyProviderReleaseHold = onCall(applyProviderReleaseHoldHandler);
export const removeProviderReleaseHold = onCall(removeProviderReleaseHoldHandler);
export const requestDisputeRefund = onCall(requestDisputeRefundHandler);
export const approveDisputeRefund = onCall(approveDisputeRefundHandler);
export const createCompensationRecord = onCall(createCompensationRecordHandler);
export const approveCompensation = onCall(approveCompensationHandler);
export const appealDisputeDecision = onCall(appealDisputeDecisionHandler);
export const getCustomerDisputeProjection = onCall(getCustomerDisputeProjectionHandler);
export const getProviderDisputeProjection = onCall(getProviderDisputeProjectionHandler);
export const getAdminDisputeOverview = onCall(getAdminDisputeOverviewHandler);
