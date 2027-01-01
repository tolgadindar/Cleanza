/**
 * Phase 18 — AI governance callables (customer, provider, agent, moderation, pilot).
 */
import { randomUUID } from 'crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import {
  buildIzmirPilotStatus,
  countEnabledIzmirConsumerDistricts,
} from '../admin/market_location_management';
import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';
import { handleCreateCustomerJobRequest } from '../marketplace/create_customer_job_request';
import { assertServiceRequestAllowed } from '../marketplace/usta_opening';
import { adminFirestore } from '../test_accounts/admin_sdk';
import {
  AI_MODEL_POLICY,
  AI_PROMPT_VERSION,
  buildAgentCopilotSummary,
  buildCustomerDraft,
  buildProviderBrief,
  circuitBreakerOpen,
  classifyCustomerIntent,
  CUSTOMER_AI_FALLBACK_TR,
  moderatePlatformText,
  sanitizeCustomerAiProjection,
  sanitizeForAi,
  sanitizeProviderAiProjection,
  text,
  validateRecommendationExecution,
  type ActorType,
  type Environment,
} from './ai_core';
import {
  buildPilotFunnelSummary,
  buildPilotOfferRiskQueue,
  canAutoActivatePilot,
  evaluatePilotReadinessChecks,
  scopePilotRowsToCity,
  type ReadinessStatus,
} from './pilot_core';
import { writeUrgentWorkflow } from '../messaging/platform_message_system';

type Json = Record<string, unknown>;
const db = () => adminFirestore();

let aiFailureCount = 0;

function correlationId(prefix = 'ai'): string {
  return `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function requestEnvironment(request: CallableRequest, ctxEnvironment?: Environment): Environment {
  const fromRequest = text(request.data?.environment);
  if (fromRequest === 'live' || fromRequest === 'sandbox') return fromRequest;
  if (text(request.data?.testRunId)) return 'sandbox';
  return ctxEnvironment === 'live' ? 'live' : 'sandbox';
}

function matchesEnvironment(row: Json, environment: Environment, testRunId?: string): boolean {
  if (environment === 'live') return row.isTestData !== true;
  if (row.isTestData !== true) return false;
  return !testRunId || text(row.testRunId ?? row.activeSuperTestRunId) === testRunId;
}

async function writeAiAudit(entry: Json): Promise<string> {
  const ref = db().collection('ai_audit_events').doc();
  await ref.set({
    ...entry,
    eventId: ref.id,
    serverTimestamp: FieldValue.serverTimestamp(),
  });
  return ref.id;
}

async function recordAiRun(params: {
  actorType: ActorType;
  actorId: string;
  purpose: string;
  sourceRefs?: Json;
  sanitizedSummary: string;
  outputType: string;
  confidence?: number;
  safetyResult: string;
  environment: Environment;
  testRunId?: string;
  correlationId: string;
}): Promise<string> {
  const ref = db().collection('ai_assistance_runs').doc();
  await ref.set({
    runId: ref.id,
    actorType: params.actorType,
    actorId: params.actorId,
    purpose: params.purpose,
    sourceRefs: params.sourceRefs ?? null,
    sanitizedInputSummary: params.sanitizedSummary,
    modelProvider: AI_MODEL_POLICY,
    promptVersion: AI_PROMPT_VERSION,
    outputType: params.outputType,
    confidence: params.confidence ?? null,
    safetyResult: params.safetyResult,
    environment: params.environment,
    isTestData: params.environment === 'sandbox',
    testRunId: params.testRunId ?? null,
    correlationId: params.correlationId,
    createdAt: FieldValue.serverTimestamp(),
  });
  return ref.id;
}

function assertAiAvailable(): void {
  if (circuitBreakerOpen(aiFailureCount)) {
    throw new HttpsError('unavailable', CUSTOMER_AI_FALLBACK_TR);
  }
}

async function loadDraft(conversationId: string, uid: string): Promise<Json> {
  const snap = await db().collection('ai_conversations').doc(conversationId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Taslak bulunamadı.');
  const row = snap.data() as Json;
  if (text(row.customerId) !== uid) throw new HttpsError('permission-denied', 'Erişim reddedildi.');
  return { id: conversationId, ...row };
}

export async function createCustomerAiDraftHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  assertAiAvailable();
  const description = text(request.data?.description);
  if (!description) throw new HttpsError('invalid-argument', 'Açıklama gerekli.');
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId) || undefined;
  const corr = correlationId();
  const { sanitized, removedFieldGroups } = sanitizeForAi(
    { description, city: request.data?.city, district: request.data?.district },
    'customer_assistant',
  );
  const built = buildCustomerDraft({
    description,
    city: text(request.data?.city) || 'İzmir',
    district: text(request.data?.district),
    priceRangeText: text(request.data?.priceRangeText) || null,
    largeUncertain: request.data?.isLargeUncertain === true,
  });
  const convRef = db().collection('ai_conversations').doc();
  await convRef.set({
    conversationId: convRef.id,
    customerId: uid,
    actorType: 'customer',
    purpose: 'customer_intake_draft',
    status: 'draft',
    draft: built.draft,
    removedFieldGroups,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: testRunId ?? null,
    correlationId: corr,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  const runId = await recordAiRun({
    actorType: 'customer',
    actorId: uid,
    purpose: 'customer_intake_draft',
    sanitizedSummary: JSON.stringify(sanitized).slice(0, 500),
    outputType: 'structured_draft',
    confidence: built.draft.confidence,
    safetyResult: 'clear',
    environment,
    testRunId,
    correlationId: corr,
  });
  return sanitizeCustomerAiProjection({
    conversationId: convRef.id,
    runId,
    assistantMessage: built.assistantMessage,
    clarifyingQuestion: built.clarifyingQuestion,
    draft: built.draft,
    isBindingPrice: false,
    correlationId: corr,
  });
}

export async function continueCustomerAiDraftHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  assertAiAvailable();
  const conversationId = text(request.data?.conversationId);
  const answer = text(request.data?.answer);
  if (!conversationId || !answer) throw new HttpsError('invalid-argument', 'Taslak ve yanıt gerekli.');
  const row = await loadDraft(conversationId, uid);
  const draft = { ...(row.draft as Json) } as Json;
  const missing = ((draft.missingFields as string[]) ?? []);
  if (!text(draft.serviceDistrict) && answer.length >= 2 && missing.includes('serviceDistrict')) {
    draft.serviceDistrict = answer;
    draft.missingFields = missing.filter((f) => f !== 'serviceDistrict');
  } else if (missing.includes('category') || !text(draft.category) || text(draft.category) === 'Belirsiz') {
    const classified = classifyCustomerIntent(answer);
    if (classified.category) {
      draft.category = classified.category;
      draft.subcategory = classified.subcategory;
      draft.confidence = classified.confidence;
      draft.missingFields = ((draft.missingFields as string[]) ?? []).filter((f) => f !== 'category');
    }
  }
  const corr = correlationId();
  await db().collection('ai_conversations').doc(conversationId).set({
    draft,
    updatedAt: FieldValue.serverTimestamp(),
    correlationId: corr,
  }, { merge: true });
  return sanitizeCustomerAiProjection({
    conversationId,
    draft,
    assistantMessage: 'Teşekkürler. Taslağı kontrol edip onaylayabilirsiniz.',
    clarifyingQuestion: null,
    isBindingPrice: false,
    correlationId: corr,
  });
}

export async function confirmCustomerAiDraftHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const conversationId = text(request.data?.conversationId);
  if (!conversationId) throw new HttpsError('invalid-argument', 'Taslak gerekli.');
  if (request.data?.confirmed !== true) {
    throw new HttpsError('failed-precondition', 'Taslak onayı gerekli.');
  }
  const row = await loadDraft(conversationId, uid);
  const draft = row.draft as Json;
  const city = text(draft.serviceCity);
  const district = text(draft.serviceDistrict);
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId) || text(row.testRunId);
  await assertServiceRequestAllowed({
    categoryId: text(draft.category),
    needsSiteVisit: draft.discoveryRequired === true,
    city,
    district,
    action: 'normal_job',
    environment,
    testRunId: testRunId || undefined,
  });
  const corr = correlationId();
  await db().collection('ai_conversations').doc(conversationId).set({
    status: 'confirmed',
    confirmedAt: FieldValue.serverTimestamp(),
    correlationId: corr,
  }, { merge: true });

  const jobRequest = {
    ...request,
    data: {
      ...request.data,
      category: text(draft.category),
      subCategory: text(draft.subcategory),
      description: text(draft.customerDescription),
      city,
      district,
      urgency: draft.urgency,
      environment,
      testRunId,
      aiConversationId: conversationId,
      isLargeUncertain: draft.discoveryRequired === true,
    },
  } as CallableRequest;
  const jobResult = await handleCreateCustomerJobRequest(jobRequest);
  await writeAiAudit({
    action: 'customer_ai_draft_confirmed',
    conversationId,
    jobId: (jobResult as Json)?.jobId ?? null,
    actorId: uid,
    correlationId: corr,
    environment,
    testRunId: testRunId ?? null,
  });
  return { ok: true, conversationId, jobResult, correlationId: corr, isBindingPrice: false };
}

export async function getProviderAiBriefHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  assertAiAvailable();
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId);
  let query = db().collection('jobs').where('assignedProviderId', '==', uid).limit(20);
  if (environment === 'sandbox' && testRunId) {
    query = query.where('testRunId', '==', testRunId);
  }
  const snap = await query.get();
  const jobs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Json) }));
  const brief = buildProviderBrief(jobs);
  const corr = correlationId();
  await recordAiRun({
    actorType: 'provider',
    actorId: uid,
    purpose: 'provider_daily_brief',
    sanitizedSummary: `job_count:${jobs.length}`,
    outputType: 'provider_brief',
    safetyResult: 'clear',
    environment,
    testRunId,
    correlationId: corr,
  });
  return sanitizeProviderAiProjection({ ...brief, correlationId: corr });
}

export async function createProviderMessageDraftHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const jobId = text(request.data?.jobId);
  const tone = text(request.data?.tone) || 'professional';
  if (!jobId) throw new HttpsError('invalid-argument', 'İş gerekli.');
  const job = await db().collection('jobs').doc(jobId).get();
  if (!job.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
  const data = job.data() as Json;
  if (text(data.assignedProviderId) !== uid) {
    throw new HttpsError('permission-denied', 'Bu işe erişiminiz yok.');
  }
  const corr = correlationId();
  const draftText = tone === 'update'
    ? 'Merhaba, işinizle ilgili kısa bir güncelleme paylaşmak istiyorum.'
    : 'Merhaba, randevu saatinde adresinizde olacağım.';
  const ref = db().collection('ai_recommendations').doc();
  await ref.set({
    recommendationId: ref.id,
    actorType: 'provider',
    actorId: uid,
    recommendationType: 'provider_message_draft',
    draftText,
    requiresConfirmation: true,
    jobId,
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    status: 'pending',
    correlationId: corr,
    createdAt: FieldValue.serverTimestamp(),
  });
  return sanitizeProviderAiProjection({
    recommendationId: ref.id,
    draftText,
    requiresConfirmation: true,
    correlationId: corr,
  });
}

export async function getAgentAiCaseSummaryHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'ai.copilot.use');
  const caseId = text(request.data?.caseId);
  const corr = correlationId();
  const summary = buildAgentCopilotSummary({
    caseType: caseId ? 'CRM vaka' : 'genel',
    missingEvidence: request.data?.missingEvidence as string[] | undefined,
    slaRisk: request.data?.slaRisk === true,
    suggestedPermission: 'cases.update',
  });
  await recordAiRun({
    actorType: 'agent',
    actorId: ctx.staffId,
    purpose: 'agent_case_summary',
    sourceRefs: { caseId: caseId || null },
    sanitizedSummary: 'case_summary',
    outputType: 'copilot_summary',
    safetyResult: 'clear',
    environment: requestEnvironment(request, ctx.environment),
    testRunId: ctx.testRunId,
    correlationId: corr,
  });
  return { ...summary, correlationId: corr };
}

export async function getAgentAiNextActionHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'ai.copilot.use');
  const recommendationType = text(request.data?.recommendationType) || 'suggest_case_update';
  const requiredPermission = text(request.data?.requiredPermission) || 'cases.update';
  const validation = validateRecommendationExecution({
    recommendationType,
    actorPermissions: ctx.permissions as Record<string, boolean>,
    requiredPermission,
    recommendationExpiresAt: text(request.data?.expiresAt) || new Date(Date.now() + 3_600_000).toISOString(),
  });
  const corr = correlationId();
  const ref = db().collection('ai_recommendations').doc();
  await ref.set({
    recommendationId: ref.id,
    recommendationType,
    requiredPermission,
    confidence: Number(request.data?.confidence ?? 0.7),
    status: validation.ok ? 'pending' : 'rejected',
    rejectReason: validation.reason ?? null,
    actorId: ctx.staffId,
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    correlationId: corr,
    createdAt: FieldValue.serverTimestamp(),
  });
  return {
    recommendationId: ref.id,
    ok: validation.ok,
    reason: validation.reason,
    onerilenSonrakiAdim: validation.ok ? 'Önerilen adımı manuel onaylayın.' : 'Bu öneri uygulanamaz.',
    gerekliYetki: requiredPermission,
    correlationId: corr,
  };
}

export async function createAgentAiMessageDraftHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'ai.copilot.use');
  const corr = correlationId();
  const draftText = text(request.data?.context)
    ? 'Merhaba, kaydınızla ilgili sizi bilgilendirmek istiyoruz.'
    : 'Merhaba, size nasıl yardımcı olabiliriz?';
  return {
    taslakMesaj: draftText,
    requiresConfirmation: true,
    correlationId: corr,
  };
}

export async function moderatePlatformMessageHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const message = text(request.data?.message);
  const sourceType = text(request.data?.sourceType) || 'chat';
  const sourceId = text(request.data?.sourceId);
  if (!message) throw new HttpsError('invalid-argument', 'Mesaj gerekli.');
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId);
  const mod = moderatePlatformText(message);
  const corr = correlationId();
  const ref = db().collection('ai_moderation_events').doc();
  await ref.set({
    eventId: ref.id,
    actorId: uid,
    sourceType,
    sourceId: sourceId || null,
    originalReferenceHash: correlationId('hash'),
    riskLevel: mod.riskLevel,
    action: mod.action,
    reasons: mod.reasons,
    deterministicHits: mod.deterministicHits,
    redactedPreview: mod.redactedText.slice(0, 280),
    environment,
    isTestData: environment === 'sandbox',
    testRunId: testRunId ?? null,
    immutable: true,
    correlationId: corr,
    createdAt: FieldValue.serverTimestamp(),
  });
  if (mod.requiresUrgentCase) {
    // Bu yol daha önce sadece 'ai_risk_events' yazıyordu, 'crm_cases' hiç
    // açılmıyordu — gerçek bir tehdit hiçbir personelin kuyruğuna düşmüyordu.
    // messaging/platform_message_system.ts'teki aynı mantığı (ikisini birden
    // yazan writeUrgentWorkflow) burada da kullanıyoruz, tekrar yazmıyoruz.
    await writeUrgentWorkflow({
      moderationEventId: ref.id,
      actorId: uid,
      environment,
      testRunId: testRunId || undefined,
      correlation: corr,
      sourceType,
      preview: mod.redactedText.slice(0, 280),
    });
  }
  const safeExplanation = mod.action === 'block_message'
    ? 'Mesajınız platform kurallarına uygun değil.'
    : mod.action === 'redact_sensitive_part'
      ? 'İletişim bilgileri gizlendi.'
      : null;
  return {
    allowed: mod.action === 'allow' || mod.action === 'allow_with_warning',
    action: mod.action,
    redactedText: mod.redactedText,
    safeExplanation,
    moderationEventId: ref.id,
    correlationId: corr,
  };
}

export async function reviewModerationEventHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'ai.moderation.review');
  const eventId = text(request.data?.eventId);
  const decision = text(request.data?.decision);
  const reason = text(request.data?.reason);
  if (!eventId || !decision || !reason) {
    throw new HttpsError('invalid-argument', 'Olay, karar ve neden gerekli.');
  }
  const corr = correlationId();
  const reviewRef = db().collection('ai_moderation_events').doc(eventId);
  await reviewRef.set({
    reviewDecision: decision,
    reviewReason: reason,
    reviewedBy: ctx.staffId,
    reviewedAt: FieldValue.serverTimestamp(),
    correlationId: corr,
  }, { merge: true });
  await writeAiAudit({
    action: 'moderation_reviewed',
    eventId,
    decision,
    reason,
    actorId: ctx.staffId,
    correlationId: corr,
  });
  return { ok: true, correlationId: corr };
}

export async function submitAiFeedbackHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const runId = text(request.data?.runId);
  const feedbackType = text(request.data?.feedbackType);
  if (!runId || !feedbackType) throw new HttpsError('invalid-argument', 'Geri bildirim bilgileri eksik.');
  const environment = requestEnvironment(request);
  const ref = db().collection('ai_feedback').doc();
  await ref.set({
    feedbackId: ref.id,
    runId,
    feedbackType,
    actorId: uid,
    promptVersion: AI_PROMPT_VERSION,
    modelVersion: AI_MODEL_POLICY,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: text(request.data?.testRunId) || null,
    createdAt: FieldValue.serverTimestamp(),
  });
  return { ok: true, feedbackId: ref.id };
}

export async function getAiRunDetailHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'ai.prompts.read');
  const runId = text(request.data?.runId);
  if (!runId) throw new HttpsError('invalid-argument', 'Çalıştırma kimliği gerekli.');
  const snap = await db().collection('ai_assistance_runs').doc(runId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Kayıt bulunamadı.');
  const row = snap.data() as Json;
  return {
    runId,
    purpose: row.purpose,
    outputType: row.outputType,
    confidence: row.confidence,
    safetyResult: row.safetyResult,
    promptVersion: row.promptVersion,
    modelProvider: row.modelProvider,
    createdAt: row.createdAt,
  };
}

export async function getPilotReadinessOverviewHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'pilot_readiness.read');
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const evaluation = await evaluatePilotReadinessInternal(environment, testRunId);
  return evaluation;
}

export async function evaluatePilotReadinessHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'pilot_readiness.evaluate');
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const evaluation = await evaluatePilotReadinessInternal(environment, testRunId);
  const corr = correlationId('pilot');
  const ref = db().collection('pilot_readiness_checks').doc();
  await ref.set({
    checkId: ref.id,
    ...evaluation,
    evaluatedBy: ctx.staffId,
    environment,
    testRunId: testRunId ?? null,
    correlationId: corr,
    createdAt: FieldValue.serverTimestamp(),
  });
  return { ...evaluation, checkRecordId: ref.id, correlationId: corr };
}

async function evaluatePilotReadinessInternal(environment: Environment, testRunId?: string) {
  const providersSnap = await db().collection('providers').limit(100).get();
  const providers = providersSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Json) } as Json))
    .filter((p) => matchesEnvironment(p, environment, testRunId));
  const approvedProviders = providers.filter(
    (p) => text(p.status) === 'approved' || text(p.providerStatus) === 'approved' || p.isActive === true,
  );
  const activeProviders = approvedProviders.length;
  const categoryIds = new Set<string>();
  for (const provider of approvedProviders) {
    const rawCategories = [
      provider.primaryCategory,
      provider.category,
      ...(Array.isArray(provider.serviceCategories) ? provider.serviceCategories : []),
      ...(Array.isArray(provider.categories) ? provider.categories : []),
    ];
    for (const raw of rawCategories) {
      const id = text(raw).toLocaleLowerCase('tr-TR');
      if (id) categoryIds.add(id);
    }
  }
  const certificationsSnap = await db().collection('provider_certifications').limit(500).get();
  const academyProviderIds = new Set(
    certificationsSnap.docs
      .map((d) => d.data() as Json)
      .filter((c) => {
        if (environment === 'live' && c.isTestData === true) return false;
        if (environment === 'sandbox') {
          if (c.isTestData !== true) return false;
          if (testRunId && text(c.testRunId) !== testRunId) return false;
        }
        return text(c.courseId) === 'academy_cleanza_system' && text(c.status) === 'active';
      })
      .map((c) => text(c.providerId))
      .filter(Boolean),
  );
  const academyCompliantProviders = approvedProviders.filter((p) => academyProviderIds.has(text(p.id))).length;
  const schedulingReady = activeProviders > 0 && approvedProviders.every((p) => {
    const districts = Array.isArray(p.serviceDistricts) ? p.serviceDistricts : [];
    const areas = Array.isArray(p.serviceAreas) ? p.serviceAreas : [];
    return districts.length > 0 || areas.length > 0;
  });
  const [pilotStatus, enabledDistricts] = await Promise.all([
    buildIzmirPilotStatus({ environment, testRunId }),
    countEnabledIzmirConsumerDistricts({ environment, testRunId }),
  ]);
  const criticalOpenIssues = Number(pilotStatus.correctionRequiredJobs ?? 0)
    + Number(pilotStatus.complaints ?? 0)
    + Number(pilotStatus.disputes ?? 0)
    + Number(pilotStatus.paymentFailures ?? 0);
  const evaluation = evaluatePilotReadinessChecks({
    enabledDistricts,
    activeProviders,
    categoryCoverage: categoryIds.size,
    academyCompliantProviders,
    schedulingReady,
    // These require explicit acceptance evidence. Environment selection or a
    // closed circuit breaker alone is not proof that the workflow passed.
    paymentSandboxReady: null,
    disputeReady: null,
    pricingReady: null,
    aiReady: null,
    moderationReady: null,
    cleanJobsCompleted: Number(pilotStatus.cleanJobsCompleted ?? 0) || 0,
    criticalOpenIssues,
  });
  return {
    city: 'İzmir',
    overall: evaluation.overall as ReadinessStatus,
    checks: evaluation.checks,
    blockedCount: evaluation.blockedCount,
    warningCount: evaluation.warningCount,
    environment,
    testRunId: testRunId ?? null,
    autoActivation: canAutoActivatePilot(),
  };
}

export async function approvePilotLaunchHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'pilot_launch.approve');
  if (canAutoActivatePilot()) {
    throw new HttpsError('failed-precondition', 'Otomatik pilot aktivasyonu yasak.');
  }
  const reason = text(request.data?.reason);
  const scope = request.data?.scope as Json;
  if (!reason || reason.length < 5) throw new HttpsError('invalid-argument', 'Onay nedeni zorunludur.');
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const corr = correlationId('launch');
  const ref = db().collection('pilot_readiness_checks').doc();
  await ref.set({
    decisionType: 'pilot_launch_approval',
    status: 'approved',
    reason,
    scope: scope ?? { city: 'İzmir' },
    approvedBy: ctx.staffId,
    supervisorId: text(request.data?.supervisorId) || ctx.staffId,
    plannedStartAt: request.data?.plannedStartAt ?? null,
    rollbackPlan: text(request.data?.rollbackPlan) || null,
    environment,
    testRunId: testRunId ?? null,
    immutable: true,
    correlationId: corr,
    createdAt: FieldValue.serverTimestamp(),
  });
  await writeAiAudit({
    action: 'pilot_launch_approved',
    decisionId: ref.id,
    reason,
    actorId: ctx.staffId,
    correlationId: corr,
    environment,
    testRunId: testRunId ?? null,
  });
  return { ok: true, decisionId: ref.id, correlationId: corr, marketAutoActivated: false };
}

export async function getPilotMonitoringOverviewHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'pilot_monitoring.read');
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const [jobsSnap, offersSnap, paymentsSnap, aiRunsSnap, moderationSnap] = await Promise.all([
    db().collection('jobs').limit(250).get(),
    db().collection('offers').limit(500).get(),
    db().collection('payments').limit(250).get(),
    db().collection('ai_assistance_runs').limit(100).get(),
    db().collection('ai_moderation_events').limit(100).get(),
  ]);
  const project = (snap: typeof jobsSnap) => snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Json) } as Json))
    .filter((row) => matchesEnvironment(row, environment, testRunId));
  const { jobs, offers, payments } = scopePilotRowsToCity(
    { jobs: project(jobsSnap), offers: project(offersSnap), payments: project(paymentsSnap) },
    'izmir',
  );
  const aiRuns = project(aiRunsSnap);
  const moderation = project(moderationSnap);
  const funnel = buildPilotFunnelSummary({ jobs, offers, payments });
  const offerRiskJobs = buildPilotOfferRiskQueue({ jobs, offers, limit: 20 });
  return {
    summary: {
      ...funnel,
      aiUsage: aiRuns.length,
      moderationEvents: moderation.length,
      aiFailureRate: aiFailureCount,
    },
    offerRiskJobs,
    environment,
    testRunId: testRunId ?? null,
  };
}

export const createCustomerAiDraft = onCall(createCustomerAiDraftHandler);
export const continueCustomerAiDraft = onCall(continueCustomerAiDraftHandler);
export const confirmCustomerAiDraft = onCall(confirmCustomerAiDraftHandler);
export const getProviderAiBrief = onCall(getProviderAiBriefHandler);
export const createProviderMessageDraft = onCall(createProviderMessageDraftHandler);
export const getAgentAiCaseSummary = onCall(getAgentAiCaseSummaryHandler);
export const getAgentAiNextAction = onCall(getAgentAiNextActionHandler);
export const createAgentAiMessageDraft = onCall(createAgentAiMessageDraftHandler);
export const moderatePlatformMessage = onCall(moderatePlatformMessageHandler);
export const reviewModerationEvent = onCall(reviewModerationEventHandler);
export const submitAiFeedback = onCall(submitAiFeedbackHandler);
export const getAiRunDetail = onCall(getAiRunDetailHandler);
export const getPilotReadinessOverview = onCall(getPilotReadinessOverviewHandler);
export const evaluatePilotReadiness = onCall(evaluatePilotReadinessHandler);
export const approvePilotLaunch = onCall(approvePilotLaunchHandler);
export const getPilotMonitoringOverview = onCall(getPilotMonitoringOverviewHandler);
