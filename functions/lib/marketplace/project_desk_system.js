"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCustomerProjectDeskStatus = exports.publishProjectDeskJob = exports.proposeProjectStagedPaymentPlan = exports.decideProjectDeskCase = exports.submitAdvisorRecommendation = exports.assignStrategicFieldAdvisor = exports.getProjectDeskCard = exports.listProjectDeskQueue = exports.buildProjectDeskJobPatch = exports.classifyProjectRisk = void 0;
exports.listProjectDeskQueueHandler = listProjectDeskQueueHandler;
exports.getProjectDeskCardHandler = getProjectDeskCardHandler;
exports.assignStrategicFieldAdvisorHandler = assignStrategicFieldAdvisorHandler;
exports.submitAdvisorRecommendationHandler = submitAdvisorRecommendationHandler;
exports.decideProjectDeskCaseHandler = decideProjectDeskCaseHandler;
exports.proposeProjectStagedPaymentPlanHandler = proposeProjectStagedPaymentPlanHandler;
exports.publishProjectDeskJobHandler = publishProjectDeskJobHandler;
exports.getCustomerProjectDeskStatusHandler = getCustomerProjectDeskStatusHandler;
/**
 * Cleanza Project Desk — CRM workspace, advisor workflow, final decisions.
 */
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const staff_permissions_1 = require("../admin/staff_permissions");
const project_desk_core_1 = require("./project_desk_core");
Object.defineProperty(exports, "buildProjectDeskJobPatch", { enumerable: true, get: function () { return project_desk_core_1.buildProjectDeskJobPatch; } });
Object.defineProperty(exports, "classifyProjectRisk", { enumerable: true, get: function () { return project_desk_core_1.classifyProjectRisk; } });
const db = () => (0, admin_sdk_1.adminFirestore)();
const MAX_PAGE = 50;
function text(value) {
    return String(value ?? '').trim();
}
function boundedLimit(value) {
    const n = Number(value ?? 25);
    if (!Number.isFinite(n) || n < 1)
        return 25;
    return Math.min(MAX_PAGE, Math.floor(n));
}
function correlationId() {
    return `pd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
async function writeProjectDeskAudit(entry) {
    const ref = db().collection('project_desk_audit_events').doc();
    await ref.set({
        ...entry,
        immutable: true,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return ref.id;
}
function assertQueue(value) {
    const q = text(value);
    if (!project_desk_core_1.PROJECT_DESK_QUEUES.includes(q)) {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz proje masası kuyruğu.');
    }
    return q;
}
function assertDecision(value) {
    const d = text(value);
    if (!project_desk_core_1.PROJECT_DECISION_TYPES.includes(d)) {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz proje kararı.');
    }
    return d;
}
function currentProjectDesk(job) {
    const desk = job.projectDesk;
    return desk && typeof desk === 'object' && !Array.isArray(desk)
        ? { ...desk }
        : {};
}
function withProjectDesk(job, deskUpdates, rootPatch = {}) {
    return {
        ...rootPatch,
        projectDesk: {
            ...currentProjectDesk(job),
            ...deskUpdates,
        },
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    };
}
async function saveProjectDesk(ref, job, deskUpdates, rootPatch = {}) {
    await ref.set(withProjectDesk(job, deskUpdates, rootPatch), { merge: true });
}
function sanitizeJobForAdvisor(job) {
    const desk = job.projectDesk && typeof job.projectDesk === 'object'
        ? { ...job.projectDesk }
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
function sanitizeJobForCustomer(job) {
    const desk = job.projectDesk && typeof job.projectDesk === 'object'
        ? { ...job.projectDesk }
        : {};
    return {
        status: job.status,
        customerVisibleStatus: desk.customerVisibleStatus ?? project_desk_core_1.CUSTOMER_PROJECT_DESK_MESSAGE,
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
async function loadJob(jobId) {
    const ref = db().collection('jobs').doc(jobId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Proje bulunamadı.');
    return { ref, data: { id: snap.id, ...snap.data() } };
}
function assertProjectDeskJob(job) {
    if (!(0, project_desk_core_1.isProjectDeskMarketplaceBlocked)(job) && text(job.status) !== project_desk_core_1.PROJECT_DESK_STATUS) {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş proje masası kapsamında değil.');
    }
}
function isStrategicFieldAdvisor(ctx) {
    return ctx.roleTemplate === 'strategic_field_advisor';
}
async function assertAdvisorAssigned(ctx, job) {
    if (!isStrategicFieldAdvisor(ctx))
        return;
    const assigned = text(job.assignedAdvisorId);
    if (!assigned || assigned !== ctx.uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu proje size atanmamış.');
    }
}
async function listProjectDeskQueueHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    if (isStrategicFieldAdvisor(ctx)) {
        (0, staff_permissions_1.assertStaffPermission)(ctx, 'project.advisor.view_assigned');
    }
    else {
        (0, staff_permissions_1.assertStaffPermission)(ctx, 'project.read');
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
        const data = { id: doc.id, ...doc.data() };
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
async function getProjectDeskCardHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    const jobId = text(request.data?.jobId);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'İş kimliği gerekli.');
    const { data: job } = await loadJob(jobId);
    assertProjectDeskJob(job);
    if (isStrategicFieldAdvisor(ctx)) {
        (0, staff_permissions_1.assertStaffPermission)(ctx, 'project.advisor.view_assigned');
        await assertAdvisorAssigned(ctx, job);
        return { success: true, card: sanitizeJobForAdvisor(job) };
    }
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'project.read');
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
async function assignStrategicFieldAdvisorHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'project.assign_advisor');
    const jobId = text(request.data?.jobId);
    const advisorId = text(request.data?.advisorId);
    if (!jobId || !advisorId) {
        throw new https_1.HttpsError('invalid-argument', 'İş ve danışman kimliği gerekli.');
    }
    const advisorSnap = await db().collection('project_desk_advisors').doc(advisorId).get();
    if (!advisorSnap.exists)
        throw new https_1.HttpsError('not-found', 'Danışman profili bulunamadı.');
    const advisor = advisorSnap.data();
    if (text(advisor.status) !== 'active') {
        throw new https_1.HttpsError('failed-precondition', 'Danışman aktif değil.');
    }
    const { ref, data: job } = await loadJob(jobId);
    assertProjectDeskJob(job);
    const queue = 'danismana_gonderildi';
    await saveProjectDesk(ref, job, {
        queue,
        assignedAdvisorId: advisorId,
        assignedAdvisorAt: firestore_1.FieldValue.serverTimestamp(),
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
    await (0, staff_permissions_1.writeStaffAudit)({
        actorId: ctx.uid,
        action: 'project.assign_advisor',
        targetType: 'job',
        targetId: jobId,
        details: { advisorId, auditId },
    });
    return { success: true, jobId, advisorId, queue, auditId };
}
async function submitAdvisorRecommendationHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'project.advisor.recommend');
    if (!isStrategicFieldAdvisor(ctx)) {
        throw new https_1.HttpsError('permission-denied', 'Yalnızca saha danışmanları öneri gönderebilir.');
    }
    const jobId = text(request.data?.jobId);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'İş kimliği gerekli.');
    const { ref, data: job } = await loadJob(jobId);
    await assertAdvisorAssigned(ctx, job);
    const recommendation = {
        estimatedCostMin: Number(request.data?.estimatedCostMin ?? 0) || null,
        estimatedCostMax: Number(request.data?.estimatedCostMax ?? 0) || null,
        estimatedDurationDays: Number(request.data?.estimatedDurationDays ?? 0) || null,
        requiredTeamSize: Number(request.data?.requiredTeamSize ?? 0) || null,
        requiredTrades: Array.isArray(request.data?.requiredTrades)
            ? request.data.requiredTrades.map((v) => text(v)).filter(Boolean)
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
        submittedAt: firestore_1.FieldValue.serverTimestamp(),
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
async function decideProjectDeskCaseHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'project.final_decide');
    const jobId = text(request.data?.jobId);
    const decision = assertDecision(request.data?.decision);
    const notes = text(request.data?.notes) || null;
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'İş kimliği gerekli.');
    const { ref, data: job } = await loadJob(jobId);
    assertProjectDeskJob(job);
    const deskUpdates = {
        lastDecision: decision,
        lastDecisionAt: firestore_1.FieldValue.serverTimestamp(),
        lastDecisionBy: ctx.uid,
    };
    let queue = text(currentProjectDesk(job).queue)
        || 'yeni_inceleme';
    const rootPatch = {};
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
            }
            else {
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
    await (0, staff_permissions_1.writeStaffAudit)({
        actorId: ctx.uid,
        action: 'project.final_decide',
        targetType: 'job',
        targetId: jobId,
        details: { decision, notes, auditId },
    });
    return { success: true, jobId, decision, queue, auditId };
}
async function proposeProjectStagedPaymentPlanHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    const stages = request.data?.stages;
    if (!Array.isArray(stages) || stages.length === 0) {
        throw new https_1.HttpsError('invalid-argument', 'Aşamalı ödeme planı gerekli.');
    }
    const jobId = text(request.data?.jobId);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'İş kimliği gerekli.');
    if (isStrategicFieldAdvisor(ctx)) {
        (0, staff_permissions_1.assertStaffPermission)(ctx, 'project.advisor.recommend');
        const { data: job } = await loadJob(jobId);
        await assertAdvisorAssigned(ctx, job);
    }
    else {
        (0, staff_permissions_1.assertStaffPermission)(ctx, 'project.approve_payment_plan');
    }
    const normalizedStages = stages.map((raw, index) => {
        const stage = (raw ?? {});
        const key = text(stage.key) || project_desk_core_1.STAGED_PAYMENT_STAGE_KEYS[index] || `stage_${index + 1}`;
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
        proposedAt: firestore_1.FieldValue.serverTimestamp(),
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
async function publishProjectDeskJobHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'project.publish');
    const jobId = text(request.data?.jobId);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'İş kimliği gerekli.');
    const { ref, data: job } = await loadJob(jobId);
    if (!text(job.projectDesk?.lastDecision)) {
        throw new https_1.HttpsError('failed-precondition', 'Yayınlamadan önce proje kararı gerekli.');
    }
    await saveProjectDesk(ref, job, {
        marketplaceBlocked: false,
        publishedAt: firestore_1.FieldValue.serverTimestamp(),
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
    await (0, staff_permissions_1.writeStaffAudit)({
        actorId: ctx.uid,
        action: 'project.publish',
        targetType: 'job',
        targetId: jobId,
        details: { auditId },
    });
    return { success: true, jobId, auditId };
}
async function getCustomerProjectDeskStatusHandler(request) {
    const uid = text(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const jobId = text(request.data?.jobId);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'İş kimliği gerekli.');
    const { data: job } = await loadJob(jobId);
    const customerId = text(job.customerId ?? job.userId);
    if (customerId !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu işe erişim yetkiniz yok.');
    }
    if (!(0, project_desk_core_1.isProjectDeskMarketplaceBlocked)(job) && text(job.status) !== project_desk_core_1.PROJECT_DESK_STATUS) {
        return { success: true, managed: false };
    }
    return { success: true, managed: true, status: sanitizeJobForCustomer(job) };
}
exports.listProjectDeskQueue = (0, https_1.onCall)({ region: 'us-central1' }, listProjectDeskQueueHandler);
exports.getProjectDeskCard = (0, https_1.onCall)({ region: 'us-central1' }, getProjectDeskCardHandler);
exports.assignStrategicFieldAdvisor = (0, https_1.onCall)({ region: 'us-central1' }, assignStrategicFieldAdvisorHandler);
exports.submitAdvisorRecommendation = (0, https_1.onCall)({ region: 'us-central1' }, submitAdvisorRecommendationHandler);
exports.decideProjectDeskCase = (0, https_1.onCall)({ region: 'us-central1' }, decideProjectDeskCaseHandler);
exports.proposeProjectStagedPaymentPlan = (0, https_1.onCall)({ region: 'us-central1' }, proposeProjectStagedPaymentPlanHandler);
exports.publishProjectDeskJob = (0, https_1.onCall)({ region: 'us-central1' }, publishProjectDeskJobHandler);
exports.getCustomerProjectDeskStatus = (0, https_1.onCall)({ region: 'us-central1' }, getCustomerProjectDeskStatusHandler);
