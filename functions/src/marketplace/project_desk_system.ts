/**
 * Cleanza Project Desk — CRM workspace, advisor workflow, final decisions.
 */
import { FieldValue, type DocumentReference } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';
import {
  assertStaffPermission,
  loadStaffContext,
  PermissionScope,
  StaffContext,
  writeStaffAudit,
} from '../admin/staff_permissions';
import {
  CUSTOMER_PROJECT_DESK_MESSAGE,
  PROJECT_DECISION_TYPES,
  PROJECT_DESK_QUEUES,
  PROJECT_DESK_STATUS,
  ProjectDecisionType,
  ProjectDeskQueue,
  STAGED_PAYMENT_STAGE_KEYS,
  buildProjectDeskJobPatch,
  classifyProjectRisk,
  isProjectDeskMarketplaceBlocked,
} from './project_desk_core';

type Json = Record<string, unknown>;

const db = () => adminFirestore();
const MAX_PAGE = 50;

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function boundedLimit(value: unknown): number {
  const n = Number(value ?? 25);
  if (!Number.isFinite(n) || n < 1) return 25;
  return Math.min(MAX_PAGE, Math.floor(n));
}

function correlationId(): string {
  return `pd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function writeProjectDeskAudit(entry: Json): Promise<string> {
  const ref = db().collection('project_desk_audit_events').doc();
  await ref.set({
    ...entry,
    immutable: true,
    createdAt: FieldValue.serverTimestamp(),
  });
  return ref.id;
}

function assertQueue(value: unknown): ProjectDeskQueue {
  const q = text(value) as ProjectDeskQueue;
  if (!(PROJECT_DESK_QUEUES as readonly string[]).includes(q)) {
    throw new HttpsError('invalid-argument', 'Geçersiz proje masası kuyruğu.');
  }
  return q;
}

function assertDecision(value: unknown): ProjectDecisionType {
  const d = text(value) as ProjectDecisionType;
  if (!(PROJECT_DECISION_TYPES as readonly string[]).includes(d)) {
    throw new HttpsError('invalid-argument', 'Geçersiz proje kararı.');
  }
  return d;
}

function currentProjectDesk(job: Json): Json {
  const desk = job.projectDesk;
  return desk && typeof desk === 'object' && !Array.isArray(desk)
    ? { ...(desk as Json) }
    : {};
}

function withProjectDesk(job: Json, deskUpdates: Json, rootPatch: Json = {}): Json {
  return {
    ...rootPatch,
    projectDesk: {
      ...currentProjectDesk(job),
      ...deskUpdates,
    },
    updatedAt: FieldValue.serverTimestamp(),
  };
}

async function saveProjectDesk(
  ref: DocumentReference,
  job: Json,
  deskUpdates: Json,
  rootPatch: Json = {},
): Promise<void> {
  await ref.set(withProjectDesk(job, deskUpdates, rootPatch), { merge: true });
}

function sanitizeJobForAdvisor(job: Json): Json {
  const desk = job.projectDesk && typeof job.projectDesk === 'object'
    ? { ...(job.projectDesk as Json) }
  : {};
  delete desk.internalRiskScore;
  delete desk.backupTeamId;
  delete desk.advisorPrivateNotes;

  return {
    id: job.id,
    title: job.title,
    description: job.description,
    categoryName: job.categoryName,
    categoryId: job.categoryId,
    serviceName: job.serviceName,
    city: job.city,
    district: job.district,
    neighborhood: job.neighborhood,
    publicLocationText: job.publicLocationText,
    media: job.media,
    scheduledDate: job.scheduledDate,
    budgetMin: job.budgetMin,
    budgetMax: job.budgetMax,
    projectClassification: job.projectClassification,
    projectDesk: desk,
    status: job.status,
    assignedAdvisorId: job.assignedAdvisorId ?? null,
  };
}

function sanitizeJobForCustomer(job: Json): Json {
  const desk = job.projectDesk && typeof job.projectDesk === 'object'
    ? { ...(job.projectDesk as Json) }
  : {};
  return {
    status: job.status,
    customerVisibleStatus: desk.customerVisibleStatus ?? CUSTOMER_PROJECT_DESK_MESSAGE,
    queueLabel: desk.queueLabel ?? null,
    requiredInformationChecklist: desk.requiredInformationChecklist ?? [],
    inspectionAppointment: desk.inspectionAppointment ?? null,
    approvedScope: desk.approvedScope ?? null,
    stagedQuotationStatus: desk.stagedQuotationStatus ?? null,
    projectTimeline: desk.projectTimeline ?? null,
    coordinatorName: desk.coordinatorName ?? null,
    milestoneProgress: desk.milestoneProgress ?? [],
    evidence: desk.customerEvidence ?? [],
    approvals: desk.customerApprovals ?? [],
  };
}

async function loadJob(jobId: string): Promise<{ ref: DocumentReference; data: Json }> {
  const ref = db().collection('jobs').doc(jobId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Proje bulunamadı.');
  return { ref, data: { id: snap.id, ...(snap.data() as Json) } };
}

function assertProjectDeskJob(job: Json): void {
  if (!isProjectDeskMarketplaceBlocked(job) && text(job.status) !== PROJECT_DESK_STATUS) {
    throw new HttpsError('failed-precondition', 'Bu iş proje masası kapsamında değil.');
  }
}

function isStrategicFieldAdvisor(ctx: StaffContext): boolean {
  return ctx.roleTemplate === 'strategic_field_advisor';
}

async function assertAdvisorAssigned(ctx: StaffContext, job: Json): Promise<void> {
  if (!isStrategicFieldAdvisor(ctx)) return;
  const assigned = text(job.assignedAdvisorId);
  if (!assigned || assigned !== ctx.uid) {
    throw new HttpsError('permission-denied', 'Bu proje size atanmamış.');
  }
}

export async function listProjectDeskQueueHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  if (isStrategicFieldAdvisor(ctx)) {
    assertStaffPermission(ctx, 'project.advisor.view_assigned');
  } else {
    assertStaffPermission(ctx, 'project.read');
  }

  const queue = assertQueue(request.data?.queue ?? 'yeni_inceleme');
  const limit = boundedLimit(request.data?.limit);
  const testRunId = text(request.data?.testRunId);
  const environment = String(request.data?.environment ?? 'live').trim() === 'sandbox'
    ? 'sandbox'
    : 'live';
  const isTest = environment === 'sandbox';

  let query = db().collection('jobs')
    .where('isTestData', '==', isTest)
    .where('projectDesk.queue', '==', queue)
    .orderBy('updatedAt', 'desc')
    .limit(limit);

  if (testRunId) {
    query = query.where('testRunId', '==', testRunId);
  }

  const snap = await query.get();
  let items = snap.docs.map((doc) => {
    const data = { id: doc.id, ...doc.data() } as Json;
    if (isStrategicFieldAdvisor(ctx)) {
      return sanitizeJobForAdvisor(data);
    }
    return {
      id: data.id,
      title: data.title,
      status: data.status,
      projectClassification: data.projectClassification,
      projectDesk: data.projectDesk,
      city: data.city,
      district: data.district,
      updatedAt: data.updatedAt,
      assignedAdvisorId: data.assignedAdvisorId ?? null,
    };
  });

  if (isStrategicFieldAdvisor(ctx)) {
    items = items.filter((item) => text(item.assignedAdvisorId) === ctx.uid);
  }

  return { success: true, queue, items, count: items.length };
}

export async function getProjectDeskCardHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  const jobId = text(request.data?.jobId);
  if (!jobId) throw new HttpsError('invalid-argument', 'İş kimliği gerekli.');

  const { data: job } = await loadJob(jobId);
  assertProjectDeskJob(job);

  if (isStrategicFieldAdvisor(ctx)) {
    assertStaffPermission(ctx, 'project.advisor.view_assigned');
    await assertAdvisorAssigned(ctx, job);
    return { success: true, card: sanitizeJobForAdvisor(job) };
  }

  assertStaffPermission(ctx, 'project.read');
  return {
    success: true,
    card: {
      ...job,
      customerPhone: undefined,
      customerEmail: undefined,
      fullAddress: undefined,
      privateLocation: undefined,
    },
  };
}

export async function assignStrategicFieldAdvisorHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'project.assign_advisor');

  const jobId = text(request.data?.jobId);
  const advisorId = text(request.data?.advisorId);
  if (!jobId || !advisorId) {
    throw new HttpsError('invalid-argument', 'İş ve danışman kimliği gerekli.');
  }

  const advisorSnap = await db().collection('project_desk_advisors').doc(advisorId).get();
  if (!advisorSnap.exists) throw new HttpsError('not-found', 'Danışman profili bulunamadı.');
  const advisor = advisorSnap.data() as Json;
  if (text(advisor.status) !== 'active') {
    throw new HttpsError('failed-precondition', 'Danışman aktif değil.');
  }

  const { ref, data: job } = await loadJob(jobId);
  assertProjectDeskJob(job);

  const queue: ProjectDeskQueue = 'danismana_gonderildi';
  await saveProjectDesk(ref, job, {
    queue,
    assignedAdvisorId: advisorId,
    assignedAdvisorAt: FieldValue.serverTimestamp(),
  }, {
    assignedAdvisorId: advisorId,
  });

  const auditId = await writeProjectDeskAudit({
    eventType: 'advisor_assigned',
    jobId,
    advisorId,
    actorId: ctx.uid,
    correlationId: correlationId(),
  });
  await writeStaffAudit({
    actorId: ctx.uid,
    action: 'project.assign_advisor',
    targetType: 'job',
    targetId: jobId,
    details: { advisorId, auditId },
  });

  return { success: true, jobId, advisorId, queue, auditId };
}

export async function submitAdvisorRecommendationHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'project.advisor.recommend');
  if (!isStrategicFieldAdvisor(ctx)) {
    throw new HttpsError('permission-denied', 'Yalnızca saha danışmanları öneri gönderebilir.');
  }

  const jobId = text(request.data?.jobId);
  if (!jobId) throw new HttpsError('invalid-argument', 'İş kimliği gerekli.');

  const { ref, data: job } = await loadJob(jobId);
  await assertAdvisorAssigned(ctx, job);

  const recommendation = {
    estimatedCostMin: Number(request.data?.estimatedCostMin ?? 0) || null,
    estimatedCostMax: Number(request.data?.estimatedCostMax ?? 0) || null,
    estimatedDurationDays: Number(request.data?.estimatedDurationDays ?? 0) || null,
    requiredTeamSize: Number(request.data?.requiredTeamSize ?? 0) || null,
    requiredTrades: Array.isArray(request.data?.requiredTrades)
      ? (request.data.requiredTrades as unknown[]).map((v) => text(v)).filter(Boolean)
      : [],
    siteInspectionRequired: request.data?.siteInspectionRequired === true,
    materialRiskNotes: text(request.data?.materialRiskNotes) || null,
    workmanshipNotes: text(request.data?.workmanshipNotes) || null,
    siteRiskNotes: text(request.data?.siteRiskNotes) || null,
    proposal: text(request.data?.proposal) === 'accept' ? 'accept' : 'reject',
    stagedPaymentProposal: request.data?.stagedPaymentProposal ?? null,
    evidenceRefs: Array.isArray(request.data?.evidenceRefs)
      ? request.data.evidenceRefs
      : [],
    submittedAt: FieldValue.serverTimestamp(),
    advisorId: ctx.uid,
    status: 'pending_cleanza_review',
  };

  const recRef = ref.collection('project_desk_recommendations').doc();
  await recRef.set(recommendation);

  await saveProjectDesk(ref, job, {
    latestRecommendationId: recRef.id,
    queue: 'teklif_hazirlaniyor',
  });

  const auditId = await writeProjectDeskAudit({
    eventType: 'advisor_recommendation_submitted',
    jobId,
    recommendationId: recRef.id,
    advisorId: ctx.uid,
    proposal: recommendation.proposal,
    correlationId: correlationId(),
  });

  return { success: true, jobId, recommendationId: recRef.id, auditId };
}

export async function decideProjectDeskCaseHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'project.final_decide');

  const jobId = text(request.data?.jobId);
  const decision = assertDecision(request.data?.decision);
  const notes = text(request.data?.notes) || null;
  if (!jobId) throw new HttpsError('invalid-argument', 'İş kimliği gerekli.');

  const { ref, data: job } = await loadJob(jobId);
  assertProjectDeskJob(job);

  const deskUpdates: Json = {
    lastDecision: decision,
    lastDecisionAt: FieldValue.serverTimestamp(),
    lastDecisionBy: ctx.uid,
  };

  let queue: ProjectDeskQueue = text(currentProjectDesk(job).queue) as ProjectDeskQueue
    || 'yeni_inceleme';
  const rootPatch: Json = {};

  switch (decision) {
    case 'request_more_information':
      queue = 'bilgi_bekleniyor';
      break;
    case 'assign_strategic_field_advisor':
      queue = 'danismana_gonderildi';
      break;
    case 'require_site_inspection':
      queue = 'kesif_bekleniyor';
      deskUpdates.siteInspectionRequired = true;
      break;
    case 'return_to_standard_flow':
      rootPatch.status = 'open';
      rootPatch.offerStatus = 'waiting_offers';
      rootPatch.visibleToNormalProviders = true;
      rootPatch.visibleToDiscoveryProviders = false;
      deskUpdates.marketplaceBlocked = false;
      deskUpdates.customerVisibleStatus = null;
      queue = 'reddedilen';
      break;
    case 'keep_managed_project':
      queue = 'uygulama_planlaniyor';
      break;
    case 'approve_staged_quotation':
      queue = 'musteri_onayi';
      deskUpdates.stagedQuotationStatus = 'pending_customer_acceptance';
      break;
    case 'reject_unsupported':
      queue = 'reddedilen';
      rootPatch.status = 'cancelled';
      rootPatch.offerStatus = 'closed';
      break;
    case 'assign_primary_team':
    case 'assign_backup_team':
      queue = 'devam_eden_projeler';
      if (decision === 'assign_primary_team') {
        rootPatch.primaryTeamId = text(request.data?.teamId) || null;
      } else {
        rootPatch.backupTeamId = text(request.data?.teamId) || null;
      }
      break;
    default:
      break;
  }

  deskUpdates.queue = queue;
  await saveProjectDesk(ref, job, deskUpdates, rootPatch);

  const auditId = await writeProjectDeskAudit({
    eventType: 'project_final_decision',
    jobId,
    decision,
    notes,
    actorId: ctx.uid,
    immutable: true,
    correlationId: correlationId(),
  });

  await writeStaffAudit({
    actorId: ctx.uid,
    action: 'project.final_decide',
    targetType: 'job',
    targetId: jobId,
    details: { decision, notes, auditId },
  });

  return { success: true, jobId, decision, queue, auditId };
}

export async function proposeProjectStagedPaymentPlanHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  const stages = request.data?.stages;
  if (!Array.isArray(stages) || stages.length === 0) {
    throw new HttpsError('invalid-argument', 'Aşamalı ödeme planı gerekli.');
  }

  const jobId = text(request.data?.jobId);
  if (!jobId) throw new HttpsError('invalid-argument', 'İş kimliği gerekli.');

  if (isStrategicFieldAdvisor(ctx)) {
    assertStaffPermission(ctx, 'project.advisor.recommend');
    const { data: job } = await loadJob(jobId);
    await assertAdvisorAssigned(ctx, job);
  } else {
    assertStaffPermission(ctx, 'project.approve_payment_plan');
  }

  const normalizedStages = stages.map((raw: unknown, index: number) => {
    const stage = (raw ?? {}) as Json;
    const key = text(stage.key) || STAGED_PAYMENT_STAGE_KEYS[index] || `stage_${index + 1}`;
    return {
      key,
      name: text(stage.name) || key,
      description: text(stage.description) || null,
      amount: Number(stage.amount ?? 0) || null,
      percentage: Number(stage.percentage ?? 0) || null,
      dueCondition: text(stage.dueCondition) || null,
      targetDate: text(stage.targetDate) || null,
      requiredEvidence: Array.isArray(stage.requiredEvidence) ? stage.requiredEvidence : [],
      customerApproval: 'pending',
      cleanzaApproval: 'pending',
      paymentState: 'not_initiated',
      payoutAllocation: stage.payoutAllocation ?? null,
      holdState: 'none',
      disputeState: 'none',
    };
  });

  const { ref, data: job } = await loadJob(jobId);
  const planRef = ref.collection('project_desk_staged_payments').doc();
  await planRef.set({
    stages: normalizedStages,
    status: 'proposed',
    proposedBy: ctx.uid,
    proposedAt: FieldValue.serverTimestamp(),
    customerAcceptedAt: null,
    cleanzaApprovedAt: null,
  });

  await saveProjectDesk(ref, job, {
    activeStagedPaymentPlanId: planRef.id,
    stagedQuotationStatus: 'proposed',
  });

  const auditId = await writeProjectDeskAudit({
    eventType: 'staged_payment_plan_proposed',
    jobId,
    planId: planRef.id,
    actorId: ctx.uid,
    correlationId: correlationId(),
  });

  return { success: true, jobId, planId: planRef.id, auditId, stages: normalizedStages };
}

export async function publishProjectDeskJobHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'project.publish');

  const jobId = text(request.data?.jobId);
  if (!jobId) throw new HttpsError('invalid-argument', 'İş kimliği gerekli.');

  const { ref, data: job } = await loadJob(jobId);
  if (!text((job.projectDesk as Json)?.lastDecision)) {
    throw new HttpsError('failed-precondition', 'Yayınlamadan önce proje kararı gerekli.');
  }

  await saveProjectDesk(ref, job, {
    marketplaceBlocked: false,
    publishedAt: FieldValue.serverTimestamp(),
    publishedBy: ctx.uid,
  }, {
    status: 'open',
    offerStatus: 'waiting_offers',
    visibleToNormalProviders: true,
  });

  const auditId = await writeProjectDeskAudit({
    eventType: 'project_published_to_marketplace',
    jobId,
    actorId: ctx.uid,
    correlationId: correlationId(),
  });

  await writeStaffAudit({
    actorId: ctx.uid,
    action: 'project.publish',
    targetType: 'job',
    targetId: jobId,
    details: { auditId },
  });

  return { success: true, jobId, auditId };
}

export async function getCustomerProjectDeskStatusHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');

  const jobId = text(request.data?.jobId);
  if (!jobId) throw new HttpsError('invalid-argument', 'İş kimliği gerekli.');

  const { data: job } = await loadJob(jobId);
  const customerId = text(job.customerId ?? job.userId);
  if (customerId !== uid) {
    throw new HttpsError('permission-denied', 'Bu işe erişim yetkiniz yok.');
  }

  if (!isProjectDeskMarketplaceBlocked(job) && text(job.status) !== PROJECT_DESK_STATUS) {
    return { success: true, managed: false };
  }

  return { success: true, managed: true, status: sanitizeJobForCustomer(job) };
}

export { classifyProjectRisk, buildProjectDeskJobPatch };

export const listProjectDeskQueue = onCall({ region: 'us-central1' }, listProjectDeskQueueHandler);
export const getProjectDeskCard = onCall({ region: 'us-central1' }, getProjectDeskCardHandler);
export const assignStrategicFieldAdvisor = onCall({ region: 'us-central1' }, assignStrategicFieldAdvisorHandler);
export const submitAdvisorRecommendation = onCall({ region: 'us-central1' }, submitAdvisorRecommendationHandler);
export const decideProjectDeskCase = onCall({ region: 'us-central1' }, decideProjectDeskCaseHandler);
export const proposeProjectStagedPaymentPlan = onCall(
  { region: 'us-central1' },
  proposeProjectStagedPaymentPlanHandler,
);
export const publishProjectDeskJob = onCall({ region: 'us-central1' }, publishProjectDeskJobHandler);
export const getCustomerProjectDeskStatus = onCall(
  { region: 'us-central1' },
  getCustomerProjectDeskStatusHandler,
);
