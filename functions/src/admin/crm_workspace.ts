import { createHash, randomUUID } from 'crypto';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { assertEnvironmentIsolation } from './admin_control_center';
import { createNotificationForUser } from '../notifications/notification_engine';
import {
  customerIdentityProjection,
  isAnyProviderUser,
  isCustomerUser,
  matchesEnvironmentScope,
  providerMapProjection,
} from './admin_operations';
import {
  assertStaffPermission,
  loadStaffContext,
  PermissionScope,
  staffHasPermission,
  StaffContext,
  writeStaffAudit,
} from './staff_permissions';

type Json = Record<string, unknown>;
type Environment = 'sandbox' | 'live';

const db = () => adminFirestore();
const MAX_PAGE = 50;

export const CRM_CASE_TYPES = [
  'customer_request', 'provider_request', 'job_problem', 'payment_question',
  'cancellation', 'refund_request', 'correction_required', 'quality_problem',
  'dispute', 'emergency', 'accounting_review', 'technical_problem', 'complaint',
  'corporate_onboarding', 'customer_satisfaction_call',
] as const;

export const CRM_CASE_STATUSES = [
  'new', 'assigned', 'in_progress', 'waiting_for_customer', 'waiting_for_provider',
  'waiting_for_internal_team', 'escalated', 'resolved', 'closed', 'reopened',
] as const;

export const CRM_CASE_PRIORITIES = ['low', 'normal', 'high', 'urgent', 'critical'] as const;

export const CRM_QUEUES = [
  'customer_support', 'provider_onboarding', 'provider_operations', 'emergency_dispatch',
  'quality_control', 'disputes', 'accounting', 'payment_support', 'technical_support',
  'corporate_onboarding',
] as const;

export const CRM_ACTIVITY_TYPES = [
  'case_created', 'agent_assigned', 'status_changed', 'priority_changed',
  'customer_contacted', 'provider_contacted', 'note_added', 'task_created',
  'task_completed', 'escalated', 'supervisor_intervention', 'job_action',
  'dispute_action', 'resolution', 'reopened',
] as const;

const PRIVATE_DENY = new Set([
  'iban', 'taxNumber', 'identityNumber', 'homeAddress', 'subMerchantKey',
  'subMerchantExternalId', 'refreshToken', 'apiKey', 'secretKey',
]);

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function boundedLimit(value: unknown): number {
  const n = Number(value ?? 25);
  if (!Number.isFinite(n) || n < 1) return 25;
  return Math.min(MAX_PAGE, Math.floor(n));
}

function correlationId(): string {
  return `crm_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

// Sandbox testRunId isolates concurrent test runs and is always non-empty
// by construction. For live, different writers have stored this field
// inconsistently (null vs '' vs missing, depending on which handler wrote
// the doc) — an exact-match `.where('testRunId', '==', '')` filter excludes
// every doc that doesn't happen to hold that exact representation, which
// silently hid every live crm_cases/crm_tasks document from every live
// dashboard, queue, and supervisor screen. Scope by environment alone for
// live; only filter by testRunId in sandbox, where isolation actually
// matters and the value is guaranteed.
export function shouldFilterByTestRun(environment: Environment, testRunId: string): boolean {
  return environment === 'sandbox' && Boolean(testRunId);
}

function scopeByTestRun<T>(
  query: FirebaseFirestore.Query<T>,
  environment: Environment,
  testRunId: string,
): FirebaseFirestore.Query<T> {
  return shouldFilterByTestRun(environment, testRunId)
    ? query.where('testRunId', '==', testRunId)
    : query;
}

function requestEnvironment(request: CallableRequest, ctx: StaffContext): Environment {
  const fromRequest = text(request.data?.environment);
  if (fromRequest === 'live' || fromRequest === 'sandbox') return fromRequest;
  const testRunId = text(request.data?.testRunId);
  if (testRunId) return 'sandbox';
  return ctx.environment === 'live' ? 'live' : 'sandbox';
}

function assertSandboxCtx(
  ctx: StaffContext,
  data: Json,
  testRunId?: string,
  requestedEnvironment?: Environment,
): void {
  const environment = requestedEnvironment ?? ctx.environment;
  assertEnvironmentIsolation(
    { ...data, environment: data.environment ?? (data.isTestData ? 'sandbox' : 'live') },
    environment,
    testRunId ?? ctx.testRunId,
  );
}

export function routeCaseQueue(caseType: string, priority: string): string {
  const type = text(caseType);
  const prio = text(priority);
  if (type === 'emergency') return 'emergency_dispatch';
  if (type === 'payment_question' || type === 'refund_request') return 'payment_support';
  if (type === 'accounting_review') return 'accounting';
  if (type === 'dispute' || type === 'complaint') return 'disputes';
  if (type === 'quality_problem' || type === 'correction_required') return 'quality_control';
  if (type === 'technical_problem') return 'technical_support';
  if (type === 'provider_request') return 'provider_onboarding';
  if (type === 'corporate_onboarding') return 'corporate_onboarding';
  if (type.startsWith('provider')) return 'provider_operations';
  if (prio === 'critical' || prio === 'urgent') return 'customer_support';
  return 'customer_support';
}

export function deterministicAgentPick(
  queue: string,
  agents: Array<{ id: string; workload: number }>,
  seed: string,
): string | null {
  if (!agents.length) return null;
  const sorted = [...agents].sort((a, b) => a.workload - b.workload || a.id.localeCompare(b.id));
  const hash = createHash('sha256').update(`${queue}:${seed}`).digest('hex');
  const idx = parseInt(hash.slice(0, 8), 16) % sorted.length;
  const bucket = sorted.filter((a) => a.workload === sorted[0].workload);
  const pick = bucket[parseInt(hash.slice(8, 16), 16) % bucket.length] ?? sorted[idx];
  return pick?.id ?? null;
}

export function sanitizeCrmProjection(input: Json): Json {
  const out: Json = {};
  for (const [key, value] of Object.entries(input)) {
    if (PRIVATE_DENY.has(key)) continue;
    if (Array.isArray(value)) {
      out[key] = value.map((item) => (item && typeof item === 'object' ? sanitizeCrmProjection(item as Json) : item));
    } else if (value && typeof value === 'object') {
      out[key] = sanitizeCrmProjection(value as Json);
    } else {
      out[key] = value;
    }
  }
  return out;
}

export async function appendCaseActivity(params: {
  caseId: string;
  action: string;
  actorStaffId: string;
  actorRole: string;
  targetType: string;
  targetId: string;
  metadata?: Json;
  environment: Environment;
  testRunId: string;
  correlation: string;
}): Promise<string> {
  const ref = db().collection('crm_case_activities').doc();
  await ref.set({
    activityId: ref.id,
    caseId: params.caseId,
    action: params.action,
    actorStaffId: params.actorStaffId,
    actorRole: params.actorRole,
    targetType: params.targetType,
    targetId: params.targetId,
    metadata: sanitizeCrmProjection(params.metadata ?? {}),
    correlationId: params.correlation,
    environment: params.environment,
    testRunId: params.testRunId || null,
    createdAt: FieldValue.serverTimestamp(),
    immutable: true,
  });
  return ref.id;
}

export async function nextCaseNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const counterRef = db().collection('crm_counters').doc(`cases_${year}`);
  const next = await db().runTransaction(async (tx) => {
    const snap = await tx.get(counterRef);
    const seq = Number(snap.data()?.seq ?? 0) + 1;
    tx.set(counterRef, { seq, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return seq;
  });
  return `CS-${year}-${String(next).padStart(6, '0')}`;
}

function caseProjection(id: string, data: Json): Json {
  return sanitizeCrmProjection({
    caseId: id,
    caseNumber: data.caseNumber,
    caseType: data.caseType,
    priority: data.priority,
    status: data.status,
    customerId: data.customerId,
    providerId: data.providerId,
    jobId: data.jobId,
    assignedAgentId: data.assignedAgentId,
    assignedTeam: data.assignedTeam,
    queue: data.queue,
    subject: data.subject,
    description: data.description,
    tags: data.tags,
    slaDeadlineAt: data.slaDeadlineAt,
    nextActionAt: data.nextActionAt,
    resolutionCode: data.resolutionCode,
    environment: data.environment,
    testRunId: data.testRunId,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    resolvedAt: data.resolvedAt,
    isLocked: data.isLocked === true,
  });
}

export async function loadAgentsForQueue(queue: string, testRunId: string): Promise<Array<{ id: string; workload: number }>> {
  const snap = await db().collection('staff').where('employmentStatus', '==', 'active').limit(100).get();
  return snap.docs
    .map((doc) => ({ id: doc.id, data: doc.data() as Json }))
    .filter((row) => {
      if (testRunId && text(row.data.testRunId) !== testRunId) return false;
      const perms = row.data.permissions as Json | undefined;
      if (queue === 'accounting') return perms?.['accounting.review'] === true;
      if (queue === 'payment_support') return perms?.['payments.read_masked'] === true;
      if (queue === 'disputes') return perms?.['disputes.manage'] === true;
      if (queue === 'quality_control') return perms?.['quality.manage'] === true;
      if (queue === 'emergency_dispatch') return perms?.['emergency.read'] === true;
      return perms?.['cases.read'] === true || perms?.['crm.access'] === true;
    })
    .map((row) => ({
      id: row.id,
      workload: Number(row.data.assignedOpenCases ?? row.data.assignedOpenTasks ?? 0),
    }));
}

export function shouldNotifyProviderApplicationStaff(
  staffId: string,
  staff: Json,
  assignedAgentId: string | null,
  testRunId: string,
): boolean {
  if (text(staff.employmentStatus) !== 'active') return false;
  if (testRunId && text(staff.testRunId) !== testRunId) return false;
  if (!testRunId && text(staff.testRunId)) return false;
  if (staffId === assignedAgentId) return true;
  const permissions = staff.permissions as Json | undefined;
  const role = text(staff.roleTemplate ?? staff.role);
  return role === 'super_admin'
    || role === 'admin'
    || permissions?.['providers.approve'] === true;
}

export async function getAgentCrmDashboardHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'dashboard.read');
  const environment = text(request.data?.environment) === 'live' ? 'live' : 'sandbox';
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const agentId = ctx.staffId;
  const cases = await scopeByTestRun(
    db().collection('crm_cases').where('environment', '==', environment),
    environment,
    testRunId,
  ).limit(MAX_PAGE).get();
  const tasks = await scopeByTestRun(
    db().collection('crm_tasks').where('environment', '==', environment),
    environment,
    testRunId,
  ).limit(MAX_PAGE).get();
  const now = Date.now();
  const mine = cases.docs.filter((d) => text(d.data().assignedAgentId) === agentId);
  const countBy = (pred: (d: Json) => boolean) => cases.docs.filter((d) => pred(d.data() as Json)).length;
  const taskCount = (pred: (d: Json) => boolean) => tasks.docs.filter((d) => pred(d.data() as Json)).length;
  const isOpen = (s: string) => !['resolved', 'closed'].includes(s);

  // "Bugün kaç müşteri / kaç usta kayıt oldu" — daily signup counters.
  // isTestData is scoped in-memory (matchesEnvironmentScope), not via a
  // Firestore `==` filter, for the same reason as listAdminCustomers /
  // listAdminApprovedProviders: real accounts that never wrote isTestData
  // would otherwise be silently excluded from the live count.
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todaySignupsSnap = await db().collection('users')
    .where('createdAt', '>=', Timestamp.fromDate(todayStart))
    .limit(500)
    .get();
  const isTest = environment === 'sandbox';
  const todaySignups = todaySignupsSnap.docs
    .map((d) => d.data() as Json)
    .filter((data) => matchesEnvironmentScope(data, isTest));

  return {
    assignedCases: mine.filter((d) => isOpen(text(d.data().status))).length,
    urgentCases: countBy((d) => isOpen(text(d.status)) && ['urgent', 'critical'].includes(text(d.priority))),
    overdueTasks: taskCount((d) => {
      const due = (d.dueAt as { toDate?: () => Date } | undefined)?.toDate?.();
      return Boolean(due && due.getTime() < now && text(d.status) !== 'completed');
    }),
    // Menu badge for "Destek Kayıtları": every case that is not resolved/closed.
    openCases: countBy((d) => isOpen(text(d.status))),
    waitingForCustomer: countBy((d) => text(d.status) === 'waiting_for_customer'),
    waitingForProvider: countBy((d) => text(d.status) === 'waiting_for_provider'),
    waitingForInternalTeam: countBy((d) => text(d.status) === 'waiting_for_internal_team'),
    unresolvedComplaints: countBy((d) => text(d.caseType) === 'complaint' && isOpen(text(d.status))),
    emergencyCases: countBy((d) => text(d.caseType) === 'emergency' && isOpen(text(d.status))),
    resolvedToday: countBy((d) => {
      const resolvedAt = (d.resolvedAt as { toDate?: () => Date } | undefined)?.toDate?.();
      if (!resolvedAt) return false;
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      return resolvedAt >= start;
    }),
    myQueueCount: mine.length,
    newCustomersToday: todaySignups.filter((d) => isCustomerUser(d)).length,
    newProvidersToday: todaySignups.filter((d) => isAnyProviderUser(d)).length,
    environment,
    testRunId,
  };
}

export async function getAdminCustomer360Handler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'customers.read');
  const customerId = text(request.data?.customerId);
  if (!customerId) throw new HttpsError('invalid-argument', 'Müşteri kimliği gerekli.');
  const userSnap = await db().collection('users').doc(customerId).get();
  if (!userSnap.exists) throw new HttpsError('not-found', 'Müşteri bulunamadı.');
  const user = userSnap.data() as Json;
  assertSandboxCtx(ctx, user, text(request.data?.testRunId) || ctx.testRunId, requestEnvironment(request, ctx));
  const identity = customerIdentityProjection(customerId, user);
  const jobsSnap = await db().collection('jobs').where('customerId', '==', customerId).limit(25).get();
  const jobs = jobsSnap.docs.map((d) => sanitizeCrmProjection({
    id: d.id,
    status: d.data().status,
    paymentState: d.data().paymentState,
    title: d.data().title,
    createdAt: d.data().createdAt,
  }));
  const casesSnap = await db().collection('crm_cases').where('customerId', '==', customerId).limit(25).get();
  const cases = casesSnap.docs.map((d) => caseProjection(d.id, d.data() as Json));
  const notesSnap = await db().collection('crm_case_activities')
    .where('targetType', '==', 'customer')
    .where('targetId', '==', customerId)
    .orderBy('createdAt', 'desc')
    .limit(25)
    .get().catch(async () => ({ docs: [] as FirebaseFirestore.QueryDocumentSnapshot[] }));
  return {
    identity,
    accountStatus: identity.accountStatus,
    identityWarnings: identity.warnings,
    activeJobs: jobs.filter((j) => !['completed', 'cancelled', 'closed'].includes(text(j.status))),
    historicalJobs: jobs,
    cancellations: jobs.filter((j) => text(j.status).includes('cancel')),
    paymentSummary: {
      paidHeld: jobs.filter((j) => text(j.paymentState) === 'paid_held').length,
      released: jobs.filter((j) => text(j.paymentState) === 'provider_release_approved').length,
    },
    supportCases: cases,
    disputes: cases.filter((c) => text(c.caseType) === 'dispute'),
    contactHistory: notesSnap.docs.map((d) => sanitizeCrmProjection(d.data() as Json)),
    communicationPreferences: {
      email: Boolean(user.emailNotificationsEnabled ?? true),
      sms: Boolean(user.smsNotificationsEnabled ?? true),
      inApp: Boolean(user.inAppNotificationsEnabled ?? true),
    },
  };
}

export async function getAdminProvider360Handler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'providers.read');
  const providerId = text(request.data?.providerId);
  if (!providerId) throw new HttpsError('invalid-argument', 'Usta kimliği gerekli.');
  const userSnap = await db().collection('users').doc(providerId).get();
  if (!userSnap.exists) throw new HttpsError('not-found', 'Usta bulunamadı.');
  const user = userSnap.data() as Json;
  assertSandboxCtx(ctx, user, text(request.data?.testRunId) || ctx.testRunId, requestEnvironment(request, ctx));
  const operational = providerMapProjection(providerId, user);
  const financeSnap = await db().collection('providerFinancePrivate').doc(providerId).get();
  const finance = financeSnap.exists ? financeSnap.data() as Json : {};
  const trustSnap = await db().collection('provider_trust_profiles').doc(providerId).get();
  const trust = trustSnap.exists ? trustSnap.data() as Json : {};
  return sanitizeCrmProjection({
    ...operational,
    // providerMapProjection masks contact info by default (it's shared with
    // the provider map, a lower-trust surface). This handler is already
    // gated on providers.read above, so agents calling/emailing an
    // applicant need the real values — override the masked fields here
    // rather than loosening the shared map projection.
    maskedEmail: text(user.email),
    maskedPhone: text(user.phoneNumber),
    approvalStatus: user.providerStatus ?? user.reviewStatus,
    suspensionStatus: user.providerStatus === 'suspended' ? 'suspended' : 'active',
    documentReviewStatus: user.documentsApproved === true ? 'approved' : 'pending',
    financeEligibilityStatus: finance.status ?? user.paymentEligible ?? false,
    invoiceCapability: user.invoiceCapable === true,
    expenseVoucherEligible: user.expenseVoucherEligible === true,
    qualityHistoryCount: Number(user.qualityReviewCount ?? 0),
    supportHistoryCount: Number(user.supportCaseCount ?? 0),
    // Call-center agents (provider_operations_agent) read this while
    // interviewing a new applicant, to know at a glance what's still
    // missing — a brand-new applicant has no trust profile yet at all,
    // which is itself the "zayıf profil" signal.
    hasTrustProfile: trustSnap.exists,
    academyStatus: text(trust.mandatoryTrainingStatus) || 'not_started',
    trustScore: trust.trustScore ?? null,
    trustLevel: trust.trustLevel ?? 'yeni',
    acceptsDiscoveryJobs: user.acceptsDiscoveryJobs === true,
    mapCoverage: {
      city: operational.serviceCity,
      districts: operational.serviceDistricts,
      neighborhoods: operational.serviceNeighborhoods,
    },
  });
}

export async function createCrmCaseHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'cases.create');
  const environment: Environment = text(request.data?.environment) === 'live' ? 'live' : 'sandbox';
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const caseType = text(request.data?.caseType);
  const priority = text(request.data?.priority) || 'normal';
  if (!CRM_CASE_TYPES.includes(caseType as typeof CRM_CASE_TYPES[number])) {
    throw new HttpsError('invalid-argument', 'Geçersiz kayıt türü.');
  }
  if (!CRM_CASE_PRIORITIES.includes(priority as typeof CRM_CASE_PRIORITIES[number])) {
    throw new HttpsError('invalid-argument', 'Geçersiz öncelik.');
  }
  const queue = routeCaseQueue(caseType, priority);
  const corr = correlationId();
  const caseNumber = await nextCaseNumber();
  const ref = db().collection('crm_cases').doc();
  const agents = await loadAgentsForQueue(queue, testRunId);
  const assignedAgentId = deterministicAgentPick(queue, agents, `${caseNumber}:${caseType}`);
  const payload: Json = {
    caseId: ref.id,
    caseNumber,
    caseType,
    priority,
    status: assignedAgentId ? 'assigned' : 'new',
    customerId: text(request.data?.customerId) || null,
    providerId: text(request.data?.providerId) || null,
    jobId: text(request.data?.jobId) || null,
    assignedAgentId,
    assignedTeam: text(request.data?.assignedTeam) || queue,
    queue,
    subject: text(request.data?.subject),
    description: text(request.data?.description),
    tags: Array.isArray(request.data?.tags) ? (request.data?.tags as unknown[]).map(String) : [],
    slaDeadlineAt: null,
    nextActionAt: null,
    environment,
    isTestData: environment === 'sandbox',
    testRunId,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    resolvedAt: null,
    resolutionCode: null,
    isLocked: false,
  };
  if (!payload.subject) throw new HttpsError('invalid-argument', 'Konu gerekli.');
  await ref.set(payload);
  await appendCaseActivity({
    caseId: ref.id,
    action: 'case_created',
    actorStaffId: ctx.staffId,
    actorRole: ctx.roleTemplate,
    targetType: 'case',
    targetId: ref.id,
    metadata: { queue, caseType, priority },
    environment,
    testRunId,
    correlation: corr,
  });
  if (assignedAgentId) {
    await appendCaseActivity({
      caseId: ref.id,
      action: 'agent_assigned',
      actorStaffId: ctx.staffId,
      actorRole: ctx.roleTemplate,
      targetType: 'staff',
      targetId: assignedAgentId,
      metadata: { queue },
      environment,
      testRunId,
      correlation: corr,
    });
  }
  await writeStaffAudit({
    action: 'crm_case_created',
    actorStaffId: ctx.staffId,
    targetType: 'crm_case',
    targetId: ref.id,
    correlationId: corr,
    environment,
    testRunId,
  });
  return { ok: true, case: caseProjection(ref.id, payload) };
}

/**
 * Shared by every system-triggered (non-staff-initiated) case auto-creation
 * path below — same crm_cases/crm_case_activities shape createCrmCaseHandler
 * writes for a staff-created case, just with actorStaffId/actorRole:'system'
 * instead of a human ctx, and no writeStaffAudit (there is no staff actor).
 */
async function createSystemCase(params: {
  caseType: (typeof CRM_CASE_TYPES)[number];
  environment: Environment;
  testRunId: string;
  customerId?: string | null;
  providerId?: string | null;
  jobId?: string | null;
  subject: string;
  description: string;
  tags: string[];
  source: string;
}): Promise<void> {
  const {
    caseType, environment, testRunId, subject, description, tags, source,
  } = params;
  const queue = routeCaseQueue(caseType, 'normal');
  const corr = correlationId();
  const deterministicProviderCaseId = caseType === 'provider_request'
    ? `provider_application_${createHash('sha256').update(source).digest('hex').slice(0, 32)}`
    : '';
  const ref = deterministicProviderCaseId
    ? db().collection('crm_cases').doc(deterministicProviderCaseId)
    : db().collection('crm_cases').doc();
  const existing = await ref.get();
  if (existing.exists) return;
  const caseNumber = await nextCaseNumber();
  const agents = await loadAgentsForQueue(queue, testRunId);
  const assignedAgentId = deterministicAgentPick(queue, agents, `${caseNumber}:${source}`);

  const payload: Json = {
    caseId: ref.id,
    caseNumber,
    caseType,
    priority: 'normal',
    status: assignedAgentId ? 'assigned' : 'new',
    customerId: params.customerId ?? null,
    providerId: params.providerId ?? null,
    jobId: params.jobId ?? null,
    assignedAgentId,
    assignedTeam: queue,
    queue,
    subject,
    description,
    tags,
    slaDeadlineAt: null,
    nextActionAt: null,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: testRunId || null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    resolvedAt: null,
    resolutionCode: null,
    isLocked: false,
  };
  await ref.set(payload);

  await appendCaseActivity({
    caseId: ref.id,
    action: 'case_created',
    actorStaffId: 'system',
    actorRole: 'system',
    targetType: 'case',
    targetId: ref.id,
    metadata: { queue, caseType, source },
    environment,
    testRunId,
    correlation: corr,
  });
  if (assignedAgentId) {
    await appendCaseActivity({
      caseId: ref.id,
      action: 'agent_assigned',
      actorStaffId: 'system',
      actorRole: 'system',
      targetType: 'staff',
      targetId: assignedAgentId,
      metadata: { queue },
      environment,
      testRunId,
      correlation: corr,
    });
  }

  if (caseType === 'provider_request') {
    const staffSnap = await db().collection('staff')
      .where('employmentStatus', '==', 'active')
      .limit(100)
      .get();
    const recipients = new Set<string>();
    if (assignedAgentId) recipients.add(assignedAgentId);
    for (const staffDoc of staffSnap.docs) {
      const staff = staffDoc.data() as Json;
      if (shouldNotifyProviderApplicationStaff(
        staffDoc.id,
        staff,
        assignedAgentId,
        testRunId,
      )) recipients.add(staffDoc.id);
    }
    await Promise.all([...recipients].map(async (recipientId) => {
      const isAssignedAgent = recipientId === assignedAgentId;
      await createNotificationForUser(
        recipientId,
        'providerApplicationReceived',
        {
          title: isAssignedAgent ? 'Yeni usta başvurusu size atandı' : 'Yeni usta başvurusu geldi',
          body: isAssignedAgent
            ? 'Başvuru CRM Usta Kazanımı kuyruğunuzda mülakat ve belge kontrolü bekliyor.'
            : 'Yeni başvuru CRM Usta Kazanımı kuyruğuna alındı.',
          actionRoute: '/crm/dashboard',
        },
        {
          notificationId: `provider_application_received_${ref.id}_${recipientId}`,
          channelAllowlist: ['inApp'],
        },
      );
    }));
  }
}

/**
 * Auto-creates a provider_onboarding case the moment a usta/keşif operatörü
 * application reaches pending_review, so it lands in a call-center agent's
 * "Kayıtlarım" queue for outbound interview — previously nothing routed a
 * new application anywhere; it only sat on the applicant's own user doc
 * until a staff member happened to open Usta Belge Onayı and notice it.
 * Called from onUserProviderStatusUpdated (index.ts) on the pending_review
 * transition; never called directly by a client.
 */
export async function createProviderApplicationCase(
  providerId: string,
  user: Json,
): Promise<void> {
  const environment: Environment = user.isTestData === true ? 'sandbox' : 'live';
  const testRunId = text(user.testRunId ?? user.activeSuperTestRunId);
  const fullName = text(user.fullName) || 'İsimsiz başvuru';
  const category = text(user.primaryCategory) || text(user.profession) || 'Kategori belirtilmedi';
  const city = text(user.serviceCity);
  const isDiscovery = user.acceptsDiscoveryJobs === true;
  const isEmergency = user.acceptsEmergencyJobs === true;
  const roleLabel = isDiscovery ? 'Keşif Operatörü' : 'Usta';
  const phone = text(user.phoneNumber);

  await createSystemCase({
    caseType: 'provider_request',
    environment,
    testRunId,
    providerId,
    subject: `Yeni ${roleLabel.toLowerCase()} başvurusu: ${fullName} — ${category}`,
    description: [
      `Rol: ${roleLabel}`,
      `Kategori: ${category}`,
      city ? `Şehir: ${city}` : null,
      phone ? `Telefon: ${phone}` : null,
      isDiscovery ? 'Keşif işlerini kabul ediyor.' : null,
      isEmergency ? 'Acil işleri kabul ediyor.' : null,
      'Mülakat için arayın ve belge/onay sürecini yürütün.',
    ]
      .filter(Boolean)
      .join('\n'),
    tags: ['provider_onboarding', ...(isDiscovery ? ['discovery_operator'] : [])],
    source: `provider_application_auto:${providerId}`,
  });
}

/**
 * Auto-creates a corporate_onboarding case the moment a new organization is
 * created (createOrganization, organization_system.ts), so a call-center
 * agent follows up with a welcome/onboarding call — previously a corporate
 * signup produced no outbound action for staff at all.
 * Called from onOrganizationCreated (index.ts); never called by a client.
 */
export async function createCorporateOnboardingCase(
  organizationId: string,
  org: Json,
): Promise<void> {
  const environment: Environment = org.isTestData === true ? 'sandbox' : 'live';
  const testRunId = text(org.testRunId);
  const name = text(org.displayName) || 'İsimsiz kurum';
  const city = text(org.branchCity ?? org.serviceCity);
  const invoiceEmail = text(org.invoiceEmail);

  await createSystemCase({
    caseType: 'corporate_onboarding',
    environment,
    testRunId,
    customerId: text(org.ownerUserId) || null,
    subject: `Yeni kurumsal kayıt: ${name}`,
    description: [
      `Kurum: ${name}`,
      city ? `Şehir: ${city}` : null,
      invoiceEmail ? `Fatura e-postası: ${invoiceEmail}` : null,
      'Kurumu arayıp sisteme tam entegrasyon için karşılama görüşmesi yapın.',
    ]
      .filter(Boolean)
      .join('\n'),
    tags: ['corporate_onboarding'],
    source: `corporate_onboarding_auto:${organizationId}`,
  });
}

/**
 * Auto-creates a customer satisfaction-call case the moment a job reaches
 * 'completed', so a call-center agent follows up — previously a completed
 * job produced no outbound customer-satisfaction action for staff.
 * Called from onJobStatusUpdated (index.ts) on the completed transition;
 * never called directly by a client.
 */
export async function createCustomerSatisfactionCase(
  jobId: string,
  job: Json,
): Promise<void> {
  const environment: Environment = job.isTestData === true ? 'sandbox' : 'live';
  const testRunId = text(job.testRunId);
  const customerId = text(job.customerId ?? job.userId);
  if (!customerId) return;
  const title = text(job.title) || text(job.category) || 'İş';
  const city = text(job.city);

  await createSystemCase({
    caseType: 'customer_satisfaction_call',
    environment,
    testRunId,
    customerId,
    jobId,
    subject: `Memnuniyet araması: ${title}`,
    description: [
      `İş: ${title}`,
      city ? `Şehir: ${city}` : null,
      'İş tamamlandı. Müşteriyi arayıp memnuniyetini teyit edin.',
    ]
      .filter(Boolean)
      .join('\n'),
    tags: ['customer_satisfaction'],
    source: `job_completed_auto:${jobId}`,
  });
}

export async function updateCrmCaseHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'cases.update');
  const caseId = text(request.data?.caseId);
  if (!caseId) throw new HttpsError('invalid-argument', 'Kayıt kimliği gerekli.');
  const ref = db().collection('crm_cases').doc(caseId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Kayıt bulunamadı.');
  const current = snap.data() as Json;
  assertSandboxCtx(ctx, current, text(request.data?.testRunId) || ctx.testRunId, requestEnvironment(request, ctx));
  if (current.isLocked === true && !staffHasPermission(ctx, 'supervisor.manage')) {
    throw new HttpsError('permission-denied', 'Kritik kayıt kilitli.');
  }
  const corr = correlationId();
  const updates: Json = { updatedAt: FieldValue.serverTimestamp() };
  const status = text(request.data?.status);
  const priority = text(request.data?.priority);
  if (status) {
    if (!CRM_CASE_STATUSES.includes(status as typeof CRM_CASE_STATUSES[number])) {
      throw new HttpsError('invalid-argument', 'Geçersiz durum.');
    }
    updates.status = status;
    await appendCaseActivity({
      caseId,
      action: 'status_changed',
      actorStaffId: ctx.staffId,
      actorRole: ctx.roleTemplate,
      targetType: 'case',
      targetId: caseId,
      metadata: { from: current.status, to: status },
      environment: ctx.environment,
      testRunId: text(current.testRunId),
      correlation: corr,
    });
  }
  if (priority) {
    if (!CRM_CASE_PRIORITIES.includes(priority as typeof CRM_CASE_PRIORITIES[number])) {
      throw new HttpsError('invalid-argument', 'Geçersiz öncelik.');
    }
    updates.priority = priority;
    await appendCaseActivity({
      caseId,
      action: 'priority_changed',
      actorStaffId: ctx.staffId,
      actorRole: ctx.roleTemplate,
      targetType: 'case',
      targetId: caseId,
      metadata: { from: current.priority, to: priority },
      environment: ctx.environment,
      testRunId: text(current.testRunId),
      correlation: corr,
    });
  }
  await ref.update(updates);
  return { ok: true, caseId };
}

export async function assignCrmCaseHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'cases.assign');
  const caseId = text(request.data?.caseId);
  const assignedAgentId = text(request.data?.assignedAgentId);
  if (!caseId || !assignedAgentId) throw new HttpsError('invalid-argument', 'Kayıt ve temsilci gerekli.');
  const ref = db().collection('crm_cases').doc(caseId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Kayıt bulunamadı.');
  const current = snap.data() as Json;
  assertSandboxCtx(ctx, current, text(request.data?.testRunId) || ctx.testRunId, requestEnvironment(request, ctx));
  const corr = correlationId();
  await ref.update({
    assignedAgentId,
    status: 'assigned',
    updatedAt: FieldValue.serverTimestamp(),
  });
  await appendCaseActivity({
    caseId,
    action: 'agent_assigned',
    actorStaffId: ctx.staffId,
    actorRole: ctx.roleTemplate,
    targetType: 'staff',
    targetId: assignedAgentId,
    metadata: { from: current.assignedAgentId },
    environment: ctx.environment,
    testRunId: text(current.testRunId),
    correlation: corr,
  });
  await writeStaffAudit({
    action: 'crm_case_assigned',
    actorStaffId: ctx.staffId,
    targetType: 'crm_case',
    targetId: caseId,
    correlationId: corr,
    metadata: { assignedAgentId },
  });
  return { ok: true, caseId, assignedAgentId };
}

export async function addCrmCaseNoteHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'cases.update');
  const caseId = text(request.data?.caseId);
  const note = text(request.data?.note);
  if (!caseId || !note) throw new HttpsError('invalid-argument', 'Kayıt ve not gerekli.');
  const snap = await db().collection('crm_cases').doc(caseId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Kayıt bulunamadı.');
  const current = snap.data() as Json;
  assertSandboxCtx(ctx, current, text(request.data?.testRunId) || ctx.testRunId, requestEnvironment(request, ctx));
  const corr = correlationId();
  await appendCaseActivity({
    caseId,
    action: 'note_added',
    actorStaffId: ctx.staffId,
    actorRole: ctx.roleTemplate,
    targetType: 'case',
    targetId: caseId,
    metadata: { notePreview: note.slice(0, 120) },
    environment: ctx.environment,
    testRunId: text(current.testRunId),
    correlation: corr,
  });
  return { ok: true, caseId };
}

export async function resolveCrmCaseHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'cases.close');
  const caseId = text(request.data?.caseId);
  const resolutionCode = text(request.data?.resolutionCode) || 'resolved';
  if (!caseId) throw new HttpsError('invalid-argument', 'Kayıt kimliği gerekli.');
  const ref = db().collection('crm_cases').doc(caseId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Kayıt bulunamadı.');
  const current = snap.data() as Json;
  assertSandboxCtx(ctx, current, text(request.data?.testRunId) || ctx.testRunId, requestEnvironment(request, ctx));
  if (['resolved', 'closed'].includes(text(current.status))) {
    return { ok: true, caseId, idempotent: true, status: current.status };
  }
  const corr = correlationId();
  await ref.update({
    status: 'resolved',
    resolutionCode,
    resolvedAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  await appendCaseActivity({
    caseId,
    action: 'resolution',
    actorStaffId: ctx.staffId,
    actorRole: ctx.roleTemplate,
    targetType: 'case',
    targetId: caseId,
    metadata: { resolutionCode },
    environment: ctx.environment,
    testRunId: text(current.testRunId),
    correlation: corr,
  });
  return { ok: true, caseId, status: 'resolved' };
}

export async function reopenCrmCaseHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'cases.reopen');
  const caseId = text(request.data?.caseId);
  if (!caseId) throw new HttpsError('invalid-argument', 'Kayıt kimliği gerekli.');
  const ref = db().collection('crm_cases').doc(caseId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Kayıt bulunamadı.');
  const current = snap.data() as Json;
  assertSandboxCtx(ctx, current, text(request.data?.testRunId) || ctx.testRunId, requestEnvironment(request, ctx));
  const corr = correlationId();
  await ref.update({
    status: 'reopened',
    resolvedAt: null,
    updatedAt: FieldValue.serverTimestamp(),
  });
  await appendCaseActivity({
    caseId,
    action: 'reopened',
    actorStaffId: ctx.staffId,
    actorRole: ctx.roleTemplate,
    targetType: 'case',
    targetId: caseId,
    metadata: {},
    environment: ctx.environment,
    testRunId: text(current.testRunId),
    correlation: corr,
  });
  return { ok: true, caseId, status: 'reopened' };
}

export async function getCrmCaseDetailHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'cases.read');
  const caseId = text(request.data?.caseId);
  if (!caseId) throw new HttpsError('invalid-argument', 'Kayıt kimliği gerekli.');
  const snap = await db().collection('crm_cases').doc(caseId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Kayıt bulunamadı.');
  const data = snap.data() as Json;
  assertSandboxCtx(ctx, data, text(request.data?.testRunId) || ctx.testRunId, requestEnvironment(request, ctx));
  const timeline = await db().collection('crm_case_activities')
    .where('caseId', '==', caseId)
    .orderBy('createdAt', 'asc')
    .limit(100)
    .get();
  return {
    case: caseProjection(snap.id, data),
    timeline: timeline.docs.map((d) => sanitizeCrmProjection(d.data() as Json)),
  };
}

export async function listCrmCasesHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'cases.read');
  const environment: Environment = text(request.data?.environment) === 'live' ? 'live' : 'sandbox';
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const limit = boundedLimit(request.data?.limit);
  const queue = text(request.data?.queue);
  const assignedToMe = request.data?.assignedToMe === true;
  let query = scopeByTestRun(
    db().collection('crm_cases').where('environment', '==', environment),
    environment,
    testRunId,
  );
  if (queue) query = query.where('queue', '==', queue);
  if (assignedToMe) query = query.where('assignedAgentId', '==', ctx.staffId);
  const snap = await query.limit(limit).get();
  return {
    cases: snap.docs.map((d) => caseProjection(d.id, d.data() as Json)),
    count: snap.size,
  };
}

export async function createCrmTaskHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'tasks.create');
  const environment: Environment = text(request.data?.environment) === 'live' ? 'live' : 'sandbox';
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const title = text(request.data?.title);
  if (!title) throw new HttpsError('invalid-argument', 'Görev başlığı gerekli.');
  const ref = db().collection('crm_tasks').doc();
  const assignedAgentId = text(request.data?.assignedAgentId) || ctx.staffId;
  const payload: Json = {
    taskId: ref.id,
    title,
    description: text(request.data?.description),
    priority: text(request.data?.priority) || 'normal',
    status: 'open',
    assignedAgentId,
    assignedTeam: text(request.data?.assignedTeam) || null,
    customerId: text(request.data?.customerId) || null,
    providerId: text(request.data?.providerId) || null,
    jobId: text(request.data?.jobId) || null,
    caseId: text(request.data?.caseId) || null,
    dueAt: request.data?.dueAt ?? null,
    reminderAt: request.data?.reminderAt ?? null,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: environment === 'sandbox' ? testRunId : null,
    createdByStaffId: ctx.staffId,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    completedAt: null,
    completionNote: null,
  };
  await ref.set(payload);
  if (payload.caseId) {
    await appendCaseActivity({
      caseId: text(payload.caseId),
      action: 'task_created',
      actorStaffId: ctx.staffId,
      actorRole: ctx.roleTemplate,
      targetType: 'task',
      targetId: ref.id,
      metadata: { title },
      environment,
      testRunId,
      correlation: correlationId(),
    });
  }
  return { ok: true, task: sanitizeCrmProjection(payload) };
}

export async function completeCrmTaskHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'tasks.complete');
  const taskId = text(request.data?.taskId);
  if (!taskId) throw new HttpsError('invalid-argument', 'Görev kimliği gerekli.');
  const ref = db().collection('crm_tasks').doc(taskId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Görev bulunamadı.');
  const current = snap.data() as Json;
  assertSandboxCtx(ctx, current, text(request.data?.testRunId) || ctx.testRunId, requestEnvironment(request, ctx));
  if (text(current.status) === 'completed') return { ok: true, idempotent: true };
  const completionNote = text(request.data?.completionNote);
  await ref.update({
    status: 'completed',
    completionNote: completionNote || null,
    completedAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  if (current.caseId) {
    await appendCaseActivity({
      caseId: text(current.caseId),
      action: 'task_completed',
      actorStaffId: ctx.staffId,
      actorRole: ctx.roleTemplate,
      targetType: 'task',
      targetId: taskId,
      metadata: { completionNote: completionNote.slice(0, 120) },
      environment: ctx.environment,
      testRunId: text(current.testRunId),
      correlation: correlationId(),
    });
  }
  return { ok: true, taskId };
}

export async function listCrmTasksHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'tasks.read');
  const environment: Environment = text(request.data?.environment) === 'live' ? 'live' : 'sandbox';
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const view = text(request.data?.view) || 'mine';
  const limit = boundedLimit(request.data?.limit);
  let query = scopeByTestRun(
    db().collection('crm_tasks').where('environment', '==', environment),
    environment,
    testRunId,
  );
  if (view === 'mine') query = query.where('assignedAgentId', '==', ctx.staffId);
  if (view === 'unassigned') query = query.where('assignedAgentId', '==', '');
  const snap = await query.limit(limit).get();
  const now = Date.now();
  const tasks = snap.docs.map((d) => sanitizeCrmProjection(d.data() as Json));
  if (view === 'overdue') {
    return {
      tasks: tasks.filter((t) => {
        const due = (t.dueAt as { toDate?: () => Date } | undefined)?.toDate?.();
        return due && due.getTime() < now && text(t.status) !== 'completed';
      }),
    };
  }
  if (view === 'completed') {
    return { tasks: tasks.filter((t) => text(t.status) === 'completed') };
  }
  if (view === 'today') {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return {
      tasks: tasks.filter((t) => {
        const due = (t.dueAt as { toDate?: () => Date } | undefined)?.toDate?.();
        return due && due >= start && due < end;
      }),
    };
  }
  return { tasks, count: tasks.length };
}

export async function reassignSuspendedAgentWorkHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'supervisor.manage');
  const suspendedAgentId = text(request.data?.suspendedAgentId);
  const targetAgentId = text(request.data?.targetAgentId);
  const environment = requestEnvironment(request, ctx);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  if (!suspendedAgentId || !targetAgentId) {
    throw new HttpsError('invalid-argument', 'Kaynak ve hedef temsilci gerekli.');
  }
  const cases = await scopeByTestRun(
    db().collection('crm_cases').where('assignedAgentId', '==', suspendedAgentId),
    environment,
    testRunId,
  ).limit(MAX_PAGE).get();
  const tasks = await scopeByTestRun(
    db().collection('crm_tasks').where('assignedAgentId', '==', suspendedAgentId),
    environment,
    testRunId,
  ).limit(MAX_PAGE).get();
  const batch = db().batch();
  for (const doc of cases.docs) {
    batch.update(doc.ref, { assignedAgentId: targetAgentId, updatedAt: FieldValue.serverTimestamp() });
  }
  for (const doc of tasks.docs) {
    batch.update(doc.ref, { assignedAgentId: targetAgentId, updatedAt: FieldValue.serverTimestamp() });
  }
  await batch.commit();
  await writeStaffAudit({
    action: 'crm_work_reassigned_from_suspended_agent',
    actorStaffId: ctx.staffId,
    targetType: 'staff',
    targetId: suspendedAgentId,
    metadata: { targetAgentId, cases: cases.size, tasks: tasks.size },
    testRunId,
  });
  return { ok: true, casesMoved: cases.size, tasksMoved: tasks.size };
}

export async function getSupervisorCrmSnapshotHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'supervisor.read');
  const environment: Environment = text(request.data?.environment) === 'live' ? 'live' : 'sandbox';
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const staffSnap = await db().collection('staff').where('employmentStatus', '==', 'active').limit(100).get();
  const casesSnap = await scopeByTestRun(
    db().collection('crm_cases').where('environment', '==', environment),
    environment,
    testRunId,
  ).limit(MAX_PAGE).get();
  const now = Date.now();
  const openCases = casesSnap.docs.filter((d) => !['resolved', 'closed'].includes(text(d.data().status)));
  const overdue = openCases.filter((d) => {
    const sla = d.data().slaDeadlineAt?.toDate?.() as Date | undefined;
    return sla && sla.getTime() < now;
  });
  const escalated = openCases.filter((d) => text(d.data().status) === 'escalated');
  const critical = openCases.filter((d) => ['critical', 'urgent'].includes(text(d.data().priority)));
  const workload = staffSnap.docs.map((d) => ({
    staffId: d.id,
    name: `${text(d.data().firstName)} ${text(d.data().lastName)}`.trim(),
    openCases: casesSnap.docs.filter((c) => text(c.data().assignedAgentId) === d.id && !['resolved', 'closed'].includes(text(c.data().status))).length,
    availability: text(d.data().workStatus) || 'available',
  }));
  return {
    teamWorkload: workload,
    queueBacklog: CRM_QUEUES.map((queue) => ({
      queue,
      count: openCases.filter((d) => text(d.data().queue) === queue).length,
    })),
    assignedCaseCount: openCases.length,
    overdueCaseCount: overdue.length,
    escalatedCases: escalated.length,
    criticalCases: critical.length,
    slaViolations: overdue.length,
    reopenedCases: casesSnap.docs.filter((d) => text(d.data().status) === 'reopened').length,
    environment,
    testRunId,
  };
}

export const getAgentCrmDashboard = onCall(getAgentCrmDashboardHandler);
export const getAdminCustomer360 = onCall(getAdminCustomer360Handler);
export const getAdminProvider360 = onCall(getAdminProvider360Handler);
export const createCrmCase = onCall(createCrmCaseHandler);
export const updateCrmCase = onCall(updateCrmCaseHandler);
export const assignCrmCase = onCall(assignCrmCaseHandler);
export const addCrmCaseNote = onCall(addCrmCaseNoteHandler);
export const resolveCrmCase = onCall(resolveCrmCaseHandler);
export const reopenCrmCase = onCall(reopenCrmCaseHandler);
export const getCrmCaseDetail = onCall(getCrmCaseDetailHandler);
export const listCrmCases = onCall(listCrmCasesHandler);
export const createCrmTask = onCall(createCrmTaskHandler);
export const completeCrmTask = onCall(completeCrmTaskHandler);
export const listCrmTasks = onCall(listCrmTasksHandler);
export const reassignSuspendedAgentWork = onCall(reassignSuspendedAgentWorkHandler);
export const getSupervisorCrmSnapshot = onCall(getSupervisorCrmSnapshotHandler);
