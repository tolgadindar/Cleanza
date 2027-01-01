"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPilotMonitoringOverview = exports.approvePilotLaunch = exports.evaluatePilotReadiness = exports.getPilotReadinessOverview = exports.getAiRunDetail = exports.submitAiFeedback = exports.reviewModerationEvent = exports.moderatePlatformMessage = exports.createAgentAiMessageDraft = exports.getAgentAiNextAction = exports.getAgentAiCaseSummary = exports.createProviderMessageDraft = exports.getProviderAiBrief = exports.confirmCustomerAiDraft = exports.continueCustomerAiDraft = exports.createCustomerAiDraft = void 0;
exports.createCustomerAiDraftHandler = createCustomerAiDraftHandler;
exports.continueCustomerAiDraftHandler = continueCustomerAiDraftHandler;
exports.confirmCustomerAiDraftHandler = confirmCustomerAiDraftHandler;
exports.getProviderAiBriefHandler = getProviderAiBriefHandler;
exports.createProviderMessageDraftHandler = createProviderMessageDraftHandler;
exports.getAgentAiCaseSummaryHandler = getAgentAiCaseSummaryHandler;
exports.getAgentAiNextActionHandler = getAgentAiNextActionHandler;
exports.createAgentAiMessageDraftHandler = createAgentAiMessageDraftHandler;
exports.moderatePlatformMessageHandler = moderatePlatformMessageHandler;
exports.reviewModerationEventHandler = reviewModerationEventHandler;
exports.submitAiFeedbackHandler = submitAiFeedbackHandler;
exports.getAiRunDetailHandler = getAiRunDetailHandler;
exports.getPilotReadinessOverviewHandler = getPilotReadinessOverviewHandler;
exports.evaluatePilotReadinessHandler = evaluatePilotReadinessHandler;
exports.approvePilotLaunchHandler = approvePilotLaunchHandler;
exports.getPilotMonitoringOverviewHandler = getPilotMonitoringOverviewHandler;
/**
 * Phase 18 — AI governance callables (customer, provider, agent, moderation, pilot).
 */
const crypto_1 = require("crypto");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const market_location_management_1 = require("../admin/market_location_management");
const staff_permissions_1 = require("../admin/staff_permissions");
const create_customer_job_request_1 = require("../marketplace/create_customer_job_request");
const usta_opening_1 = require("../marketplace/usta_opening");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const ai_core_1 = require("./ai_core");
const pilot_core_1 = require("./pilot_core");
const platform_message_system_1 = require("../messaging/platform_message_system");
const db = () => (0, admin_sdk_1.adminFirestore)();
let aiFailureCount = 0;
function correlationId(prefix = 'ai') {
    return `${prefix}_${(0, crypto_1.randomUUID)().replace(/-/g, '').slice(0, 16)}`;
}
function requestEnvironment(request, ctxEnvironment) {
    const fromRequest = (0, ai_core_1.text)(request.data?.environment);
    if (fromRequest === 'live' || fromRequest === 'sandbox')
        return fromRequest;
    if ((0, ai_core_1.text)(request.data?.testRunId))
        return 'sandbox';
    return ctxEnvironment === 'live' ? 'live' : 'sandbox';
}
function matchesEnvironment(row, environment, testRunId) {
    if (environment === 'live')
        return row.isTestData !== true;
    if (row.isTestData !== true)
        return false;
    return !testRunId || (0, ai_core_1.text)(row.testRunId ?? row.activeSuperTestRunId) === testRunId;
}
async function writeAiAudit(entry) {
    const ref = db().collection('ai_audit_events').doc();
    await ref.set({
        ...entry,
        eventId: ref.id,
        serverTimestamp: firestore_1.FieldValue.serverTimestamp(),
    });
    return ref.id;
}
async function recordAiRun(params) {
    const ref = db().collection('ai_assistance_runs').doc();
    await ref.set({
        runId: ref.id,
        actorType: params.actorType,
        actorId: params.actorId,
        purpose: params.purpose,
        sourceRefs: params.sourceRefs ?? null,
        sanitizedInputSummary: params.sanitizedSummary,
        modelProvider: ai_core_1.AI_MODEL_POLICY,
        promptVersion: ai_core_1.AI_PROMPT_VERSION,
        outputType: params.outputType,
        confidence: params.confidence ?? null,
        safetyResult: params.safetyResult,
        environment: params.environment,
        isTestData: params.environment === 'sandbox',
        testRunId: params.testRunId ?? null,
        correlationId: params.correlationId,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return ref.id;
}
function assertAiAvailable() {
    if ((0, ai_core_1.circuitBreakerOpen)(aiFailureCount)) {
        throw new https_1.HttpsError('unavailable', ai_core_1.CUSTOMER_AI_FALLBACK_TR);
    }
}
async function loadDraft(conversationId, uid) {
    const snap = await db().collection('ai_conversations').doc(conversationId).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Taslak bulunamadı.');
    const row = snap.data();
    if ((0, ai_core_1.text)(row.customerId) !== uid)
        throw new https_1.HttpsError('permission-denied', 'Erişim reddedildi.');
    return { id: conversationId, ...row };
}
async function createCustomerAiDraftHandler(request) {
    const uid = (0, ai_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    assertAiAvailable();
    const description = (0, ai_core_1.text)(request.data?.description);
    if (!description)
        throw new https_1.HttpsError('invalid-argument', 'Açıklama gerekli.');
    const environment = requestEnvironment(request);
    const testRunId = (0, ai_core_1.text)(request.data?.testRunId) || undefined;
    const corr = correlationId();
    const { sanitized, removedFieldGroups } = (0, ai_core_1.sanitizeForAi)({ description, city: request.data?.city, district: request.data?.district }, 'customer_assistant');
    const built = (0, ai_core_1.buildCustomerDraft)({
        description,
        city: (0, ai_core_1.text)(request.data?.city) || 'İzmir',
        district: (0, ai_core_1.text)(request.data?.district),
        priceRangeText: (0, ai_core_1.text)(request.data?.priceRangeText) || null,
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
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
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
    return (0, ai_core_1.sanitizeCustomerAiProjection)({
        conversationId: convRef.id,
        runId,
        assistantMessage: built.assistantMessage,
        clarifyingQuestion: built.clarifyingQuestion,
        draft: built.draft,
        isBindingPrice: false,
        correlationId: corr,
    });
}
async function continueCustomerAiDraftHandler(request) {
    const uid = (0, ai_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    assertAiAvailable();
    const conversationId = (0, ai_core_1.text)(request.data?.conversationId);
    const answer = (0, ai_core_1.text)(request.data?.answer);
    if (!conversationId || !answer)
        throw new https_1.HttpsError('invalid-argument', 'Taslak ve yanıt gerekli.');
    const row = await loadDraft(conversationId, uid);
    const draft = { ...row.draft };
    const missing = (draft.missingFields ?? []);
    if (!(0, ai_core_1.text)(draft.serviceDistrict) && answer.length >= 2 && missing.includes('serviceDistrict')) {
        draft.serviceDistrict = answer;
        draft.missingFields = missing.filter((f) => f !== 'serviceDistrict');
    }
    else if (missing.includes('category') || !(0, ai_core_1.text)(draft.category) || (0, ai_core_1.text)(draft.category) === 'Belirsiz') {
        const classified = (0, ai_core_1.classifyCustomerIntent)(answer);
        if (classified.category) {
            draft.category = classified.category;
            draft.subcategory = classified.subcategory;
            draft.confidence = classified.confidence;
            draft.missingFields = (draft.missingFields ?? []).filter((f) => f !== 'category');
        }
    }
    const corr = correlationId();
    await db().collection('ai_conversations').doc(conversationId).set({
        draft,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        correlationId: corr,
    }, { merge: true });
    return (0, ai_core_1.sanitizeCustomerAiProjection)({
        conversationId,
        draft,
        assistantMessage: 'Teşekkürler. Taslağı kontrol edip onaylayabilirsiniz.',
        clarifyingQuestion: null,
        isBindingPrice: false,
        correlationId: corr,
    });
}
async function confirmCustomerAiDraftHandler(request) {
    const uid = (0, ai_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const conversationId = (0, ai_core_1.text)(request.data?.conversationId);
    if (!conversationId)
        throw new https_1.HttpsError('invalid-argument', 'Taslak gerekli.');
    if (request.data?.confirmed !== true) {
        throw new https_1.HttpsError('failed-precondition', 'Taslak onayı gerekli.');
    }
    const row = await loadDraft(conversationId, uid);
    const draft = row.draft;
    const city = (0, ai_core_1.text)(draft.serviceCity);
    const district = (0, ai_core_1.text)(draft.serviceDistrict);
    const environment = requestEnvironment(request);
    const testRunId = (0, ai_core_1.text)(request.data?.testRunId) || (0, ai_core_1.text)(row.testRunId);
    await (0, usta_opening_1.assertServiceRequestAllowed)({
        categoryId: (0, ai_core_1.text)(draft.category),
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
        confirmedAt: firestore_1.FieldValue.serverTimestamp(),
        correlationId: corr,
    }, { merge: true });
    const jobRequest = {
        ...request,
        data: {
            ...request.data,
            category: (0, ai_core_1.text)(draft.category),
            subCategory: (0, ai_core_1.text)(draft.subcategory),
            description: (0, ai_core_1.text)(draft.customerDescription),
            city,
            district,
            urgency: draft.urgency,
            environment,
            testRunId,
            aiConversationId: conversationId,
            isLargeUncertain: draft.discoveryRequired === true,
        },
    };
    const jobResult = await (0, create_customer_job_request_1.handleCreateCustomerJobRequest)(jobRequest);
    await writeAiAudit({
        action: 'customer_ai_draft_confirmed',
        conversationId,
        jobId: jobResult?.jobId ?? null,
        actorId: uid,
        correlationId: corr,
        environment,
        testRunId: testRunId ?? null,
    });
    return { ok: true, conversationId, jobResult, correlationId: corr, isBindingPrice: false };
}
async function getProviderAiBriefHandler(request) {
    const uid = (0, ai_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    assertAiAvailable();
    const environment = requestEnvironment(request);
    const testRunId = (0, ai_core_1.text)(request.data?.testRunId);
    let query = db().collection('jobs').where('assignedProviderId', '==', uid).limit(20);
    if (environment === 'sandbox' && testRunId) {
        query = query.where('testRunId', '==', testRunId);
    }
    const snap = await query.get();
    const jobs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const brief = (0, ai_core_1.buildProviderBrief)(jobs);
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
    return (0, ai_core_1.sanitizeProviderAiProjection)({ ...brief, correlationId: corr });
}
async function createProviderMessageDraftHandler(request) {
    const uid = (0, ai_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const jobId = (0, ai_core_1.text)(request.data?.jobId);
    const tone = (0, ai_core_1.text)(request.data?.tone) || 'professional';
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'İş gerekli.');
    const job = await db().collection('jobs').doc(jobId).get();
    if (!job.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    const data = job.data();
    if ((0, ai_core_1.text)(data.assignedProviderId) !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu işe erişiminiz yok.');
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
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        status: 'pending',
        correlationId: corr,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return (0, ai_core_1.sanitizeProviderAiProjection)({
        recommendationId: ref.id,
        draftText,
        requiresConfirmation: true,
        correlationId: corr,
    });
}
async function getAgentAiCaseSummaryHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'ai.copilot.use');
    const caseId = (0, ai_core_1.text)(request.data?.caseId);
    const corr = correlationId();
    const summary = (0, ai_core_1.buildAgentCopilotSummary)({
        caseType: caseId ? 'CRM vaka' : 'genel',
        missingEvidence: request.data?.missingEvidence,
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
async function getAgentAiNextActionHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'ai.copilot.use');
    const recommendationType = (0, ai_core_1.text)(request.data?.recommendationType) || 'suggest_case_update';
    const requiredPermission = (0, ai_core_1.text)(request.data?.requiredPermission) || 'cases.update';
    const validation = (0, ai_core_1.validateRecommendationExecution)({
        recommendationType,
        actorPermissions: ctx.permissions,
        requiredPermission,
        recommendationExpiresAt: (0, ai_core_1.text)(request.data?.expiresAt) || new Date(Date.now() + 3600000).toISOString(),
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
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        correlationId: corr,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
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
async function createAgentAiMessageDraftHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'ai.copilot.use');
    const corr = correlationId();
    const draftText = (0, ai_core_1.text)(request.data?.context)
        ? 'Merhaba, kaydınızla ilgili sizi bilgilendirmek istiyoruz.'
        : 'Merhaba, size nasıl yardımcı olabiliriz?';
    return {
        taslakMesaj: draftText,
        requiresConfirmation: true,
        correlationId: corr,
    };
}
async function moderatePlatformMessageHandler(request) {
    const uid = (0, ai_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const message = (0, ai_core_1.text)(request.data?.message);
    const sourceType = (0, ai_core_1.text)(request.data?.sourceType) || 'chat';
    const sourceId = (0, ai_core_1.text)(request.data?.sourceId);
    if (!message)
        throw new https_1.HttpsError('invalid-argument', 'Mesaj gerekli.');
    const environment = requestEnvironment(request);
    const testRunId = (0, ai_core_1.text)(request.data?.testRunId);
    const mod = (0, ai_core_1.moderatePlatformText)(message);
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
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    if (mod.requiresUrgentCase) {
        // Bu yol daha önce sadece 'ai_risk_events' yazıyordu, 'crm_cases' hiç
        // açılmıyordu — gerçek bir tehdit hiçbir personelin kuyruğuna düşmüyordu.
        // messaging/platform_message_system.ts'teki aynı mantığı (ikisini birden
        // yazan writeUrgentWorkflow) burada da kullanıyoruz, tekrar yazmıyoruz.
        await (0, platform_message_system_1.writeUrgentWorkflow)({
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
async function reviewModerationEventHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'ai.moderation.review');
    const eventId = (0, ai_core_1.text)(request.data?.eventId);
    const decision = (0, ai_core_1.text)(request.data?.decision);
    const reason = (0, ai_core_1.text)(request.data?.reason);
    if (!eventId || !decision || !reason) {
        throw new https_1.HttpsError('invalid-argument', 'Olay, karar ve neden gerekli.');
    }
    const corr = correlationId();
    const reviewRef = db().collection('ai_moderation_events').doc(eventId);
    await reviewRef.set({
        reviewDecision: decision,
        reviewReason: reason,
        reviewedBy: ctx.staffId,
        reviewedAt: firestore_1.FieldValue.serverTimestamp(),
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
async function submitAiFeedbackHandler(request) {
    const uid = (0, ai_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const runId = (0, ai_core_1.text)(request.data?.runId);
    const feedbackType = (0, ai_core_1.text)(request.data?.feedbackType);
    if (!runId || !feedbackType)
        throw new https_1.HttpsError('invalid-argument', 'Geri bildirim bilgileri eksik.');
    const environment = requestEnvironment(request);
    const ref = db().collection('ai_feedback').doc();
    await ref.set({
        feedbackId: ref.id,
        runId,
        feedbackType,
        actorId: uid,
        promptVersion: ai_core_1.AI_PROMPT_VERSION,
        modelVersion: ai_core_1.AI_MODEL_POLICY,
        environment,
        isTestData: environment === 'sandbox',
        testRunId: (0, ai_core_1.text)(request.data?.testRunId) || null,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return { ok: true, feedbackId: ref.id };
}
async function getAiRunDetailHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'ai.prompts.read');
    const runId = (0, ai_core_1.text)(request.data?.runId);
    if (!runId)
        throw new https_1.HttpsError('invalid-argument', 'Çalıştırma kimliği gerekli.');
    const snap = await db().collection('ai_assistance_runs').doc(runId).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Kayıt bulunamadı.');
    const row = snap.data();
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
async function getPilotReadinessOverviewHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'pilot_readiness.read');
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = (0, ai_core_1.text)(request.data?.testRunId) || ctx.testRunId;
    const evaluation = await evaluatePilotReadinessInternal(environment, testRunId);
    return evaluation;
}
async function evaluatePilotReadinessHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'pilot_readiness.evaluate');
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = (0, ai_core_1.text)(request.data?.testRunId) || ctx.testRunId;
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
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return { ...evaluation, checkRecordId: ref.id, correlationId: corr };
}
async function evaluatePilotReadinessInternal(environment, testRunId) {
    const providersSnap = await db().collection('providers').limit(100).get();
    const providers = providersSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) => matchesEnvironment(p, environment, testRunId));
    const approvedProviders = providers.filter((p) => (0, ai_core_1.text)(p.status) === 'approved' || (0, ai_core_1.text)(p.providerStatus) === 'approved' || p.isActive === true);
    const activeProviders = approvedProviders.length;
    const categoryIds = new Set();
    for (const provider of approvedProviders) {
        const rawCategories = [
            provider.primaryCategory,
            provider.category,
            ...(Array.isArray(provider.serviceCategories) ? provider.serviceCategories : []),
            ...(Array.isArray(provider.categories) ? provider.categories : []),
        ];
        for (const raw of rawCategories) {
            const id = (0, ai_core_1.text)(raw).toLocaleLowerCase('tr-TR');
            if (id)
                categoryIds.add(id);
        }
    }
    const certificationsSnap = await db().collection('provider_certifications').limit(500).get();
    const academyProviderIds = new Set(certificationsSnap.docs
        .map((d) => d.data())
        .filter((c) => {
        if (environment === 'live' && c.isTestData === true)
            return false;
        if (environment === 'sandbox') {
            if (c.isTestData !== true)
                return false;
            if (testRunId && (0, ai_core_1.text)(c.testRunId) !== testRunId)
                return false;
        }
        return (0, ai_core_1.text)(c.courseId) === 'academy_cleanza_system' && (0, ai_core_1.text)(c.status) === 'active';
    })
        .map((c) => (0, ai_core_1.text)(c.providerId))
        .filter(Boolean));
    const academyCompliantProviders = approvedProviders.filter((p) => academyProviderIds.has((0, ai_core_1.text)(p.id))).length;
    const schedulingReady = activeProviders > 0 && approvedProviders.every((p) => {
        const districts = Array.isArray(p.serviceDistricts) ? p.serviceDistricts : [];
        const areas = Array.isArray(p.serviceAreas) ? p.serviceAreas : [];
        return districts.length > 0 || areas.length > 0;
    });
    const [pilotStatus, enabledDistricts] = await Promise.all([
        (0, market_location_management_1.buildIzmirPilotStatus)({ environment, testRunId }),
        (0, market_location_management_1.countEnabledIzmirConsumerDistricts)({ environment, testRunId }),
    ]);
    const criticalOpenIssues = Number(pilotStatus.correctionRequiredJobs ?? 0)
        + Number(pilotStatus.complaints ?? 0)
        + Number(pilotStatus.disputes ?? 0)
        + Number(pilotStatus.paymentFailures ?? 0);
    const evaluation = (0, pilot_core_1.evaluatePilotReadinessChecks)({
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
        overall: evaluation.overall,
        checks: evaluation.checks,
        blockedCount: evaluation.blockedCount,
        warningCount: evaluation.warningCount,
        environment,
        testRunId: testRunId ?? null,
        autoActivation: (0, pilot_core_1.canAutoActivatePilot)(),
    };
}
async function approvePilotLaunchHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'pilot_launch.approve');
    if ((0, pilot_core_1.canAutoActivatePilot)()) {
        throw new https_1.HttpsError('failed-precondition', 'Otomatik pilot aktivasyonu yasak.');
    }
    const reason = (0, ai_core_1.text)(request.data?.reason);
    const scope = request.data?.scope;
    if (!reason || reason.length < 5)
        throw new https_1.HttpsError('invalid-argument', 'Onay nedeni zorunludur.');
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = (0, ai_core_1.text)(request.data?.testRunId) || ctx.testRunId;
    const corr = correlationId('launch');
    const ref = db().collection('pilot_readiness_checks').doc();
    await ref.set({
        decisionType: 'pilot_launch_approval',
        status: 'approved',
        reason,
        scope: scope ?? { city: 'İzmir' },
        approvedBy: ctx.staffId,
        supervisorId: (0, ai_core_1.text)(request.data?.supervisorId) || ctx.staffId,
        plannedStartAt: request.data?.plannedStartAt ?? null,
        rollbackPlan: (0, ai_core_1.text)(request.data?.rollbackPlan) || null,
        environment,
        testRunId: testRunId ?? null,
        immutable: true,
        correlationId: corr,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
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
async function getPilotMonitoringOverviewHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'pilot_monitoring.read');
    const environment = requestEnvironment(request, ctx.environment);
    const testRunId = (0, ai_core_1.text)(request.data?.testRunId) || ctx.testRunId;
    const [jobsSnap, offersSnap, paymentsSnap, aiRunsSnap, moderationSnap] = await Promise.all([
        db().collection('jobs').limit(250).get(),
        db().collection('offers').limit(500).get(),
        db().collection('payments').limit(250).get(),
        db().collection('ai_assistance_runs').limit(100).get(),
        db().collection('ai_moderation_events').limit(100).get(),
    ]);
    const project = (snap) => snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((row) => matchesEnvironment(row, environment, testRunId));
    const { jobs, offers, payments } = (0, pilot_core_1.scopePilotRowsToCity)({ jobs: project(jobsSnap), offers: project(offersSnap), payments: project(paymentsSnap) }, 'izmir');
    const aiRuns = project(aiRunsSnap);
    const moderation = project(moderationSnap);
    const funnel = (0, pilot_core_1.buildPilotFunnelSummary)({ jobs, offers, payments });
    const offerRiskJobs = (0, pilot_core_1.buildPilotOfferRiskQueue)({ jobs, offers, limit: 20 });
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
exports.createCustomerAiDraft = (0, https_1.onCall)(createCustomerAiDraftHandler);
exports.continueCustomerAiDraft = (0, https_1.onCall)(continueCustomerAiDraftHandler);
exports.confirmCustomerAiDraft = (0, https_1.onCall)(confirmCustomerAiDraftHandler);
exports.getProviderAiBrief = (0, https_1.onCall)(getProviderAiBriefHandler);
exports.createProviderMessageDraft = (0, https_1.onCall)(createProviderMessageDraftHandler);
exports.getAgentAiCaseSummary = (0, https_1.onCall)(getAgentAiCaseSummaryHandler);
exports.getAgentAiNextAction = (0, https_1.onCall)(getAgentAiNextActionHandler);
exports.createAgentAiMessageDraft = (0, https_1.onCall)(createAgentAiMessageDraftHandler);
exports.moderatePlatformMessage = (0, https_1.onCall)(moderatePlatformMessageHandler);
exports.reviewModerationEvent = (0, https_1.onCall)(reviewModerationEventHandler);
exports.submitAiFeedback = (0, https_1.onCall)(submitAiFeedbackHandler);
exports.getAiRunDetail = (0, https_1.onCall)(getAiRunDetailHandler);
exports.getPilotReadinessOverview = (0, https_1.onCall)(getPilotReadinessOverviewHandler);
exports.evaluatePilotReadiness = (0, https_1.onCall)(evaluatePilotReadinessHandler);
exports.approvePilotLaunch = (0, https_1.onCall)(approvePilotLaunchHandler);
exports.getPilotMonitoringOverview = (0, https_1.onCall)(getPilotMonitoringOverviewHandler);
