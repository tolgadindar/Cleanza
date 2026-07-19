"use strict";
/**
 * Keşif raporu → iş planı taslakları → müşteri onayı → yayınlama.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.approveChildJobScope = exports.repairCustomerProjectFlow = exports.repairStuckImplementationWorkplan = exports.mapProjectTradesToCatalog = exports.unlockDependentChildJobs = exports.regenerateWorkPlanDrafts = exports.prepareFirstWorkPlanJobs = exports.requestWorkPlanRevision = exports.approveWorkPlanJobsForPublishing = exports.selectCustomerExecutionModel = exports.submitDiscoveryReportWithWorkplan = void 0;
exports.unlockDependentJobsForParent = unlockDependentJobsForParent;
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const notification_engine_1 = require("../notifications/notification_engine");
const project_trade_registry_1 = require("../services/project_trade_registry");
const discovery_media_validation_1 = require("./discovery_media_validation");
const discovery_workplan_drafts_1 = require("./discovery_workplan_drafts");
const canonical_work_package_order_1 = require("./canonical_work_package_order");
const db = () => (0, admin_sdk_1.adminFirestore)();
async function releaseOperatorLock(operatorId) {
    const payload = {
        activeDiscoveryJobId: (0, admin_sdk_1.adminFieldValue)().delete(),
        isLockedByDiscoveryJob: false,
        activeJobId: (0, admin_sdk_1.adminFieldValue)().delete(),
        isLockedByActiveJob: false,
        lockReason: (0, admin_sdk_1.adminFieldValue)().delete(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    await db().collection('users').doc(operatorId).set(payload, { merge: true });
    await db().collection('providers').doc(operatorId).set(payload, { merge: true });
}
function workPackageTitleFromDraft(draft, report) {
    const name = String(draft.categoryName ?? draft.serviceName ?? 'İş').trim();
    const n = name
        .toLowerCase()
        .replace(/ı/g, 'i')
        .replace(/ş/g, 's')
        .replace(/ğ/g, 'g')
        .replace(/ü/g, 'u')
        .replace(/ö/g, 'o')
        .replace(/ç/g, 'c');
    const rooms = [];
    const rawRooms = report.rooms ?? report.areas ?? report.locations;
    if (Array.isArray(rawRooms)) {
        for (const r of rawRooms) {
            if (r && typeof r === 'object') {
                const label = String(r.name ??
                    r.label ??
                    '').trim();
                if (label)
                    rooms.push(label);
            }
        }
    }
    const where = rooms.length ? ` — ${rooms.slice(0, 3).join(', ')}` : '';
    if (n.includes('moloz') || n.includes('nakliye') || n.includes('hafriyat')) {
        return `Söküm sonrası molozun toplanması, taşınması ve bertaraf edilmesi${where}`;
    }
    if (n.includes('elektrik')) {
        return `Elektrik altyapısının yenilenmesi${where}`;
    }
    if (n.includes('su') || n.includes('tesisat')) {
        return `Su tesisatı hatlarının düzenlenmesi${where}`;
    }
    if (n.includes('fayans') || n.includes('seramik')) {
        return `Duvar ve zemin seramik uygulamaları${where}`;
    }
    if (n.includes('temizlik')) {
        return `İnşaat sonrası detaylı temizlik${where}`;
    }
    if (n.includes('kirim') || n.includes('sokum') || n.includes('söküm')) {
        return `Kırım ve söküm çalışmaları${where}`;
    }
    return `${name} kapsamındaki uygulama${where}`;
}
function resolveParentProjectTitle(job, report, tradeCount) {
    const fromReport = String(report.customerGoal ?? report.projectTitle ?? '').trim();
    if (fromReport && !isTradeOnlyTitle(fromReport)) {
        return fromReport.toLowerCase().includes('proje')
            ? fromReport
            : `${fromReport} Projesi`;
    }
    const flat = JSON.stringify(report).toLowerCase();
    if (flat.includes('mutfak') && tradeCount >= 2)
        return 'Mutfak Yenileme Projesi';
    if (flat.includes('banyo') && tradeCount >= 2)
        return 'Banyo Yenileme Projesi';
    if (tradeCount >= 3)
        return 'Komple Daire Tadilatı';
    const existing = String(job.projectTitle ?? job.title ?? '').trim();
    if (existing && !isTradeOnlyTitle(existing)) {
        return existing.toLowerCase().includes('proje')
            ? existing
            : `${existing} Projesi`;
    }
    return 'Yenileme Projesi';
}
function isTradeOnlyTitle(title) {
    const n = title
        .trim()
        .toLowerCase()
        .replace(/ı/g, 'i')
        .replace(/ş/g, 's')
        .replace(/ğ/g, 'g')
        .replace(/ü/g, 'u')
        .replace(/ö/g, 'o')
        .replace(/ç/g, 'c');
    const banned = [
        'moloz',
        'moloz / nakliye',
        'elektrik',
        'su tesisati',
        'tesisat',
        'fayans',
        'temizlik',
        'kirim',
        'kirim / sokum',
        'tadilat',
        'nakliye',
    ];
    return banned.includes(n) || n.includes('kesif sonrasi');
}
function buildChildScopeFromReport(draft, report) {
    const rooms = [];
    const rawRooms = report.rooms ?? report.areas ?? report.locations;
    if (Array.isArray(rawRooms)) {
        for (const r of rawRooms) {
            if (r && typeof r === 'object') {
                const n = String(r.name ?? r.label ?? '').trim();
                if (n)
                    rooms.push(n);
            }
            else if (r != null) {
                const n = String(r).trim();
                if (n)
                    rooms.push(n);
            }
        }
    }
    const workItems = [];
    const desc = String(draft.description ?? '').trim();
    if (desc)
        workItems.push(desc);
    else if (String(report.summary ?? '').trim())
        workItems.push(String(report.summary).trim());
    else
        workItems.push(`${draft.categoryName} kapsamında keşif raporuna göre çalışma yapılacak.`);
    const risks = [];
    const riskRaw = report.riskNotes ?? report.risks;
    if (Array.isArray(riskRaw)) {
        for (const r of riskRaw) {
            const t = String(r ?? '').trim();
            if (t)
                risks.push(t);
        }
    }
    else if (typeof riskRaw === 'string' && riskRaw.trim()) {
        risks.push(riskRaw.trim());
    }
    return {
        title: workPackageTitleFromDraft(draft, report),
        categoryId: draft.categoryId || null,
        serviceId: draft.serviceId || null,
        workArea: rooms.length ? rooms.join(', ') : null,
        exactLocations: rooms,
        workItems,
        quantities: [],
        measurements: report.measurements && typeof report.measurements === 'object'
            ? report.measurements
            : {},
        currentCondition: report.currentCondition ?? null,
        requestedResult: report.requestedResult ?? 'Keşif raporundaki hedef sonuca uygun uygulama',
        includedWork: workItems,
        excludedWork: ['Keşif raporunda belirtilmeyen ek işler'],
        requiredMaterials: Array.isArray(report.materials)
            ? report.materials.map((m) => String(m))
            : [],
        materialResponsibility: report.materialResponsibility ?? null,
        risks,
        dependencies: draft.dependsOnPhaseIndex != null
            ? [`Önceki aşama (faz ${draft.dependsOnPhaseIndex + 1}) tamamlanmalı`]
            : [],
        relevantMediaRefs: [],
        customerNotes: null,
        operatorNotes: report.operatorNote ??
            (report.executionModelExplanation &&
                typeof report.executionModelExplanation === 'object'
                ? report.executionModelExplanation.operatorNote
                : null),
        estimatedDuration: null,
        phaseIndex: draft.phaseIndex,
        sequenceIndex: draft.sequenceIndex,
    };
}
function childDraftPayload(args) {
    const { job, draft, jobId, projectId, excludedOperatorId, dependencyJobIds, report } = args;
    const unresolved = !draft.catalogResolved;
    const isTest = job.isTestData === true;
    const parentRunId = String(job.testRunId ?? '').trim();
    const parentCustomerKey = String(job.customerActorKey ?? '').trim();
    return {
        customerId: job.customerId,
        customerName: job.customerName,
        title: workPackageTitleFromDraft(draft, report),
        description: draft.description ?? report.summary ?? job.description,
        category: draft.categoryName,
        categoryName: draft.categoryName,
        serviceName: draft.serviceName,
        serviceType: draft.serviceName,
        categoryId: draft.categoryId || null,
        serviceId: draft.serviceId || null,
        city: job.city,
        district: job.district,
        neighborhood: job.neighborhood,
        // Address is copied but remains hidden until payment + assignment unlock.
        fullAddress: job.fullAddress ?? job.addressLine ?? null,
        addressLine: job.addressLine ?? job.fullAddress ?? null,
        addressNote: job.addressNote ?? null,
        privateLocation: job.privateLocation ?? null,
        location: job.location ?? null,
        lat: job.lat ?? null,
        lng: job.lng ?? null,
        latitude: job.latitude ?? null,
        longitude: job.longitude ?? null,
        fullAddressHidden: true,
        addressLocked: true,
        addressHiddenUntilPayment: true,
        status: unresolved ? 'catalog_mapping_required' : 'draft_waiting_execution_model',
        offerStatus: 'not_published',
        paymentStatus: 'not_started',
        requiresDiscovery: false,
        discoveryRequired: false,
        visibleToNormalProviders: false,
        visibleToDiscoveryOperators: false,
        visibleToDiscoveryProviders: false,
        visibleToTeams: false,
        parentDiscoveryJobId: jobId,
        projectId,
        createdFromDiscoveryReport: true,
        isDraftFromDiscovery: true,
        isProjectChild: true,
        customerApprovedForPublishing: false,
        readyForCustomerApproval: false,
        requiredTrade: draft.tradeId,
        requiredTradeId: draft.tradeId,
        requiredTradeName: draft.categoryName,
        tradeKey: draft.tradeKey,
        catalogMappingRequired: unresolved,
        catalogResolved: draft.catalogResolved,
        phaseIndex: draft.phaseIndex,
        sequenceIndex: draft.sequenceIndex,
        dependsOnPhaseIndex: draft.dependsOnPhaseIndex,
        canStartInParallel: draft.canStartInParallel,
        dependencyJobIds,
        priority: draft.priority ?? draft.sequenceIndex + 1,
        measurements: report.measurements ?? null,
        riskNotes: report.riskNotes ?? null,
        scope: buildChildScopeFromReport(draft, report),
        scopeSummary: draft.description ||
            String(report.summary ?? `${draft.categoryName} kapsamında çalışma`),
        scopeApprovedByCustomer: false,
        excludedProviderIds: [excludedOperatorId],
        discoveryOperatorId: excludedOperatorId,
        isTestData: isTest,
        ...(isTest
            ? {
                testRunId: parentRunId,
                customerActorKey: parentCustomerKey || 'supertest:customer',
            }
            : parentRunId
                ? { testRunId: parentRunId }
                : {}),
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
}
async function createChildDraftsForParent(args) {
    const { jobId, job, report, operatorId, deleteExistingDrafts } = args;
    if (job.isTestData === true && !String(job.testRunId ?? '').trim()) {
        throw new https_1.HttpsError('failed-precondition', 'Test ana işinde testRunId yok — bozuk alt iş oluşturulamaz. Önce Temiz Test başlatın.');
    }
    if (deleteExistingDrafts) {
        const existing = await db()
            .collection('jobs')
            .where('parentDiscoveryJobId', '==', jobId)
            .get();
        const delBatch = db().batch();
        for (const doc of existing.docs) {
            const st = String(doc.data().status ?? '');
            if (st === 'draft_waiting_customer_approval' ||
                st === 'draft_waiting_execution_model' ||
                st === 'waiting_dependency' ||
                st === 'waiting_customer_publish_approval' ||
                st === 'catalog_mapping_required' ||
                st === 'ready_for_offers') {
                // Sadece henüz teklif/ödeme almamış taslakları sil.
                if (!doc.data().acceptedOfferId && !doc.data().providerId) {
                    delBatch.delete(doc.ref);
                }
            }
        }
        await delBatch.commit();
    }
    const selectedTrades = [...new Set((0, discovery_workplan_drafts_1.extractTradeKeys)(report))];
    const drafts = (0, discovery_workplan_drafts_1.buildChildDrafts)(selectedTrades, report);
    const projectId = jobId;
    const childJobIds = [];
    const tradeToJobId = new Map();
    const batch = db().batch();
    for (const draft of drafts) {
        const childRef = db().collection('jobs').doc();
        batch.set(childRef, childDraftPayload({
            job,
            draft,
            jobId,
            projectId,
            excludedOperatorId: operatorId,
            dependencyJobIds: [],
            report,
        }));
        childJobIds.push(childRef.id);
        tradeToJobId.set((0, canonical_work_package_order_1.normalizeTradeId)(draft.tradeId), childRef.id);
    }
    for (let i = 0; i < drafts.length; i++) {
        const draft = drafts[i];
        const depTradeIds = Array.isArray(draft.dependsOnTradeIds)
            ? draft.dependsOnTradeIds
            : [];
        const depIds = depTradeIds
            .map((t) => tradeToJobId.get((0, canonical_work_package_order_1.normalizeTradeId)(t)))
            .filter((id) => Boolean(id));
        const childId = childJobIds[i];
        if (childId && depIds.length > 0) {
            batch.update(db().collection('jobs').doc(childId), {
                dependencyJobIds: depIds,
                readyForCustomerApproval: false,
                status: 'draft_waiting_execution_model',
                offerStatus: 'not_published',
            });
        }
    }
    await batch.commit();
    return childJobIds;
}
/** Keşif raporu gönder + iş planı taslakları (müşteri onayı bekler). */
exports.submitDiscoveryReportWithWorkplan = (0, https_1.onCall)(async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const jobId = String(request.data?.jobId ?? '').trim();
    const report = request.data?.report;
    if (!jobId || !report) {
        throw new https_1.HttpsError('invalid-argument', 'jobId ve report gerekli');
    }
    const explanation = report.executionModelExplanation;
    if (!explanation || typeof explanation !== 'object') {
        throw new https_1.HttpsError('failed-precondition', 'Çalışma modeli bilgilendirmesi zorunludur. Rapor gönderilemedi.');
    }
    const expl = explanation;
    const requiredFlags = [
        'stepByStepExplained',
        'teamModelExplained',
        'paymentDifferenceExplained',
        'customerWillChooseInApp',
    ];
    for (const flag of requiredFlags) {
        if (expl[flag] !== true) {
            throw new https_1.HttpsError('failed-precondition', 'Çalışma modeli bilgilendirmesi tamamlanmadan rapor gönderilemez.');
        }
    }
    const operatorNote = String(expl.operatorNote ?? '').trim();
    if (operatorNote.length < 10) {
        throw new https_1.HttpsError('failed-precondition', 'Müşteriye yapılan açıklama notu zorunludur (en az 10 karakter).');
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = jobSnap.data();
    // Idempotent: do not create a second report / child drafts.
    if ((0, discovery_media_validation_1.isDiscoveryReportAlreadySubmitted)(job)) {
        const existingReport = job.discoveryReport && typeof job.discoveryReport === 'object'
            ? job.discoveryReport
            : {};
        const workPlan = existingReport.workPlan && typeof existingReport.workPlan === 'object'
            ? existingReport.workPlan
            : {};
        const childJobIds = Array.isArray(workPlan.childJobIds)
            ? workPlan.childJobIds.map(String)
            : Array.isArray(job.childJobIds)
                ? job.childJobIds.map(String)
                : [];
        console.log('DISCOVERY_REPORT_IDEMPOTENT_HIT', { jobId, operatorId: uid });
        return {
            ok: true,
            jobId,
            childJobIds,
            status: String(job.status ?? 'execution_model_selection_pending'),
            duplicate: true,
        };
    }
    const assignedId = String(job.assignedDiscoveryOperatorId ?? '').trim();
    if (assignedId !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu keşif görevi size atanmamış');
    }
    let mediaManifest;
    try {
        mediaManifest = (0, discovery_media_validation_1.assertDiscoveryMediaReady)(report);
    }
    catch (e) {
        const err = e;
        throw new https_1.HttpsError('failed-precondition', err.message || 'Zorunlu medya grupları tamamlanmadan rapor gönderilemez.');
    }
    const opSnap = await db().collection('users').doc(uid).get();
    const op = (opSnap.data() ?? {});
    const operatorName = String(op.publicDisplayName ?? op.displayName ?? op.fullName ?? 'Saha Keşif Operatörü').trim();
    const selectedTrades = [...new Set((0, discovery_workplan_drafts_1.extractTradeKeys)(report))];
    const drafts = (0, discovery_workplan_drafts_1.buildChildDrafts)(selectedTrades, report);
    const childJobIds = await createChildDraftsForParent({
        jobId,
        job,
        report,
        operatorId: uid,
    });
    const nextOpen = drafts.length > 0
        ? `${drafts[0].sequenceIndex + 1}. ${drafts[0].serviceName}`
        : null;
    const pendingSteps = drafts
        .slice(1)
        .map((d) => `${d.sequenceIndex + 1}. ${d.serviceName}`);
    const requiredSteps = drafts.map((d) => {
        const desc = d.description ? `: ${d.description}` : '';
        return `${d.sequenceIndex + 1}. ${d.serviceName}${desc}`;
    });
    const existingSummary = report.customerSummary && typeof report.customerSummary === 'object'
        ? report.customerSummary
        : {};
    const customerSummary = {
        ...existingSummary,
        title: 'Keşif Raporu Özeti',
        requiredSteps,
        nextOpenJob: nextOpen,
        pendingSteps,
    };
    const discoveryReport = {
        ...report,
        operatorId: uid,
        operatorName,
        submittedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        requiredTrades: selectedTrades,
        requiredTradeKeys: selectedTrades,
        tradeDetails: (0, discovery_workplan_drafts_1.buildTradeDetails)(report),
        workPlan: {
            projectId: jobId,
            parentDiscoveryJobId: jobId,
            phases: [...new Set(drafts.map((d) => d.phaseIndex))].sort((a, b) => a - b),
            childJobDrafts: drafts,
            childJobIds,
        },
        customerSummary,
        mediaManifest,
        adminReviewRequired: false,
        aiReadyPayload: report,
    };
    await jobRef.update({
        discoveryReport,
        discoveryOperatorId: uid,
        status: 'execution_model_selection_pending',
        discoveryStatus: 'report_submitted',
        workPlanStatus: 'ready_waiting_execution_model',
        customerActionRequired: true,
        customerActionType: 'select_execution_model',
        executionModelStatus: 'waiting_customer_selection',
        customerExecutionModel: null,
        childJobIds,
        discoveryReportCompleted: true,
        visibleToNormalProviders: false,
        visibleToTeams: false,
        requestType: 'project',
        requiresProject: true,
        projectTitle: resolveParentProjectTitle(job, report, selectedTrades.length),
        title: resolveParentProjectTitle(job, report, selectedTrades.length),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        lastStatusAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    await releaseOperatorLock(uid);
    const customerId = String(job.customerId ?? '');
    if (customerId) {
        try {
            const { setCustomerActiveFlow } = await Promise.resolve().then(() => __importStar(require('./customer_active_flow')));
            await setCustomerActiveFlow({
                customerId,
                jobId,
                projectId: jobId,
                flowType: 'discovery_project',
            });
        }
        catch (e) {
            console.error('CUSTOMER_ACTIVE_FLOW_UPDATE_ON_REPORT_FAILED', { jobId, e });
        }
        await (0, notification_engine_1.createNotificationForUser)(customerId, 'jobStatusChanged', {
            relatedJobId: jobId,
            title: 'İş planınız hazır',
            body: 'Keşif raporuna göre iş adımları oluşturuldu. Nasıl ilerlemek istediğinizi seçin.',
            actionRoute: '/job_detail',
        }).catch((e) => console.error('WORKPLAN_NOTIFY_FAILED', e));
    }
    console.log('DISCOVERY_REPORT_WORKPLAN_GENERATED', {
        jobId,
        childCount: childJobIds.length,
        operatorId: uid,
        status: 'execution_model_selection_pending',
    });
    return {
        ok: true,
        jobId,
        childJobIds,
        status: 'execution_model_selection_pending',
        duplicate: false,
    };
});
async function areDependenciesComplete(depIds) {
    if (depIds.length === 0)
        return true;
    for (const depId of depIds) {
        const depSnap = await db().collection('jobs').doc(depId).get();
        const depStatus = String(depSnap.data()?.status ?? '');
        if (depStatus !== 'completed')
            return false;
    }
    return true;
}
function isPublishableStatus(status) {
    return (status === 'draft_waiting_customer_approval' ||
        status === 'waiting_customer_publish_approval' ||
        status === 'waiting_dependency' ||
        status === 'draft_waiting_execution_model');
}
function isTerminalChildStatus(status) {
    return (status === 'completed' ||
        status === 'cancelled' ||
        status === 'customer_cancelled' ||
        status === 'canceled');
}
function childPhase(child) {
    return typeof child.phaseIndex === 'number' ? child.phaseIndex : Number.MAX_SAFE_INTEGER;
}
function childSequence(child) {
    return typeof child.sequenceIndex === 'number'
        ? child.sequenceIndex
        : Number.MAX_SAFE_INTEGER;
}
function compareChildren(a, b) {
    const ap = childPhase(a.data);
    const bp = childPhase(b.data);
    if (ap !== bp)
        return ap - bp;
    const as = childSequence(a.data);
    const bs = childSequence(b.data);
    if (as !== bs)
        return as - bs;
    return a.id.localeCompare(b.id);
}
async function depsSatisfied(child, byId) {
    const depIds = Array.isArray(child.dependencyJobIds)
        ? child.dependencyJobIds
        : [];
    if (depIds.length === 0)
        return true;
    for (const id of depIds) {
        let dep = byId.get(id);
        if (!dep) {
            const snap = await db().collection('jobs').doc(id).get();
            if (!snap.exists)
                return false;
            dep = snap.data();
        }
        if (String(dep.status ?? '') !== 'completed')
            return false;
    }
    return true;
}
function deriveIndexesFromWorkPlan(child, workPlan) {
    if (!workPlan)
        return {};
    const drafts = Array.isArray(workPlan.childJobDrafts)
        ? workPlan.childJobDrafts
        : [];
    const trade = String(child.requiredTrade ?? child.tradeKey ?? '').trim();
    if (!trade)
        return {};
    for (const d of drafts) {
        if (String(d.tradeKey ?? '').trim() !== trade)
            continue;
        return {
            phaseIndex: typeof d.phaseIndex === 'number' ? d.phaseIndex : undefined,
            sequenceIndex: typeof d.sequenceIndex === 'number' ? d.sequenceIndex : undefined,
            canStartInParallel: d.canStartInParallel === true,
        };
    }
    return {};
}
/** İlk uygun iş / paralel grup (phase → sequence → id). */
async function findFirstEligibleChildGroup(children, workPlan) {
    const byId = new Map(children.map((c) => [c.id, c.data]));
    const candidates = [];
    for (const child of children) {
        const st = String(child.data.status ?? '');
        if (isTerminalChildStatus(st))
            continue;
        if (st === 'ready_for_offers' || st === 'offer_received' || child.data.customerApprovedForPublishing === true) {
            continue;
        }
        if (st !== 'draft_waiting_execution_model' &&
            st !== 'draft_waiting_customer_approval' &&
            st !== 'waiting_dependency' &&
            st !== 'waiting_customer_publish_approval' &&
            st !== 'catalog_mapping_required') {
            continue;
        }
        const ok = await depsSatisfied(child.data, byId);
        if (!ok)
            continue;
        const derived = deriveIndexesFromWorkPlan(child.data, workPlan);
        const patch = {};
        if (typeof child.data.phaseIndex !== 'number' && typeof derived.phaseIndex === 'number') {
            patch.phaseIndex = derived.phaseIndex;
        }
        if (typeof child.data.sequenceIndex !== 'number' &&
            typeof derived.sequenceIndex === 'number') {
            patch.sequenceIndex = derived.sequenceIndex;
        }
        if (child.data.canStartInParallel == null && derived.canStartInParallel != null) {
            patch.canStartInParallel = derived.canStartInParallel;
        }
        const merged = { ...child.data, ...patch };
        candidates.push({ id: child.id, data: merged, patch });
    }
    if (candidates.length === 0) {
        return {
            group: [],
            rejectionReason: 'deps_or_status_block_all_children',
        };
    }
    candidates.sort(compareChildren);
    const first = candidates[0];
    const firstPhase = childPhase(first.data);
    const firstSeq = childSequence(first.data);
    const samePhase = candidates.filter((c) => childPhase(c.data) === firstPhase);
    const parallelGroup = samePhase.filter((c) => c.data.canStartInParallel === true &&
        childSequence(c.data) === firstSeq);
    if (parallelGroup.length > 1 && parallelGroup.every((c) => c.data.canStartInParallel === true)) {
        return { group: parallelGroup, rejectionReason: null };
    }
    return { group: [first], rejectionReason: null };
}
function isActiveOrPastOfferChildStatus(status) {
    return (status === 'offer_received' ||
        status === 'payment_pending' ||
        status === 'payment_received' ||
        status === 'provider_on_the_way' ||
        status === 'arrived' ||
        status === 'work_started' ||
        status === 'work_completed' ||
        status === 'otp_pending' ||
        isTerminalChildStatus(status));
}
function firstEligibleChildPatch(child) {
    const unresolved = child?.catalogMappingRequired === true ||
        String(child?.status ?? '') === 'catalog_mapping_required';
    return {
        status: unresolved
            ? 'catalog_mapping_required'
            : 'waiting_customer_publish_approval',
        offerStatus: unresolved ? 'catalog_mapping_required' : 'customer_approval_required',
        readyForCustomerApproval: true,
        customerApprovedForPublishing: false,
        visibleToNormalProviders: false,
        visibleToTeams: false,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
}
function laterChildPatch(status) {
    const keepWaiting = status === 'waiting_dependency' || status === 'draft_waiting_customer_approval'
        ? status
        : 'waiting_dependency';
    return {
        status: keepWaiting,
        offerStatus: 'waiting_dependency',
        readyForCustomerApproval: false,
        customerApprovedForPublishing: false,
        visibleToNormalProviders: false,
        visibleToTeams: false,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
}
/**
 * Idempotently rewrite sequenceIndex + dependencyJobIds from canonical trade order.
 * Does not create/delete children. Returns the first (dependency-ready) child id.
 */
async function repairCanonicalChildOrdering(args) {
    const { parentJobId, children, repairs } = args;
    const nonTerminal = children.filter((c) => !isTerminalChildStatus(String(c.data.status ?? '')));
    if (nonTerminal.length === 0) {
        return { firstChildId: null, orderedIds: [] };
    }
    const tradeByChild = new Map();
    for (const c of nonTerminal) {
        const tradeId = (0, canonical_work_package_order_1.normalizeTradeId)(String(c.data.requiredTradeId ??
            c.data.tradeKey ??
            c.data.requiredTrade ??
            c.data.categoryName ??
            c.data.category ??
            c.data.serviceName ??
            c.id));
        tradeByChild.set(c.id, tradeId);
    }
    const plans = (0, canonical_work_package_order_1.buildOrderedTradePlans)([...tradeByChild.values()]);
    const planByTrade = new Map(plans.map((p) => [p.tradeId, p]));
    const childByTrade = new Map();
    for (const [childId, tradeId] of tradeByChild.entries()) {
        // Prefer first child for a trade if duplicates somehow exist.
        if (!childByTrade.has(tradeId))
            childByTrade.set(tradeId, childId);
    }
    const orderedIds = [];
    for (const plan of plans) {
        const childId = childByTrade.get(plan.tradeId);
        if (childId)
            orderedIds.push(childId);
    }
    // Append any children whose trade was not in plans (should not happen).
    for (const c of nonTerminal) {
        if (!orderedIds.includes(c.id))
            orderedIds.push(c.id);
    }
    const batch = db().batch();
    for (let i = 0; i < orderedIds.length; i++) {
        const childId = orderedIds[i];
        const tradeId = tradeByChild.get(childId) ?? (0, canonical_work_package_order_1.normalizeTradeId)(childId);
        const plan = planByTrade.get(tradeId);
        const depTradeIds = plan?.dependsOnTradeIds ?? (i > 0 ? [tradeByChild.get(orderedIds[i - 1])] : []);
        const depIds = depTradeIds
            .map((t) => childByTrade.get((0, canonical_work_package_order_1.normalizeTradeId)(t)))
            .filter((id) => Boolean(id) && id !== childId);
        // Dependency-ready packages only (empty resolved deps). Later packages stay blocked.
        const isFirst = depIds.length === 0;
        const child = nonTerminal.find((c) => c.id === childId);
        const st = String(child?.data.status ?? '');
        const patch = {
            sequenceIndex: plan?.sequenceIndex ?? i,
            phaseIndex: plan?.phaseIndex ?? i,
            requiredTradeId: tradeId,
            tradeKey: tradeId,
            dependencyJobIds: depIds,
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        };
        if (isFirst) {
            // Keep offerable if already published; otherwise waiting for customer publish.
            if (st === 'ready_for_offers' ||
                st === 'open' ||
                st === 'offer_received' ||
                st === 'payment_pending' ||
                st === 'payment_received' ||
                st === 'provider_on_the_way') {
                patch.visibleToNormalProviders = true;
            }
            else {
                patch.status = 'waiting_customer_publish_approval';
                patch.offerStatus = 'customer_approval_required';
                patch.readyForCustomerApproval = true;
                patch.customerApprovedForPublishing = false;
                patch.visibleToNormalProviders = false;
            }
            repairs.push(`order_first:${childId}:seq=${patch.sequenceIndex}`);
        }
        else {
            // Block later packages even if wrongly published.
            if (st !== 'payment_pending' &&
                st !== 'payment_received' &&
                st !== 'provider_on_the_way' &&
                st !== 'work_started' &&
                st !== 'otp_pending' &&
                !isTerminalChildStatus(st)) {
                Object.assign(patch, laterChildPatch(st));
            }
            patch.visibleToNormalProviders = false;
            repairs.push(`order_later:${childId}:seq=${patch.sequenceIndex}:deps=${depIds.join('|')}`);
        }
        batch.update(db().collection('jobs').doc(childId), patch);
    }
    await batch.commit();
    console.log('REPAIR_CANONICAL_CHILD_ORDERING', { parentJobId, orderedIds });
    return { firstChildId: orderedIds[0] ?? null, orderedIds };
}
/** Müşteri çalışma modeli seçimi (adım adım / ekip). */
exports.selectCustomerExecutionModel = (0, https_1.onCall)(async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const parentJobId = String(request.data?.parentJobId ?? '').trim();
    const model = String(request.data?.model ?? '').trim();
    const waitlistOnly = request.data?.waitlistOnly === true;
    if (!parentJobId || (model !== 'step_by_step' && model !== 'team')) {
        throw new https_1.HttpsError('invalid-argument', 'parentJobId ve model (step_by_step|team) gerekli');
    }
    const parentRef = db().collection('jobs').doc(parentJobId);
    const parentSnap = await parentRef.get();
    if (!parentSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ana iş bulunamadı');
    const parent = parentSnap.data();
    if (String(parent.customerId ?? '') !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu proje size ait değil');
    }
    const status = String(parent.status ?? '');
    const execStatus = String(parent.executionModelStatus ?? '');
    const terminal = ['completed', 'cancelled', 'customer_cancelled', 'project_completed', 'discovery_cancelled'];
    if (terminal.includes(status)) {
        throw new https_1.HttpsError('failed-precondition', 'Tamamlanmış veya iptal edilmiş proje değiştirilemez');
    }
    const canSelect = status === 'execution_model_selection_pending' ||
        status === 'workplan_waiting_first_job_approval' ||
        status === 'workplan_waiting_customer_approval' ||
        status === 'team_offer_waiting' ||
        execStatus === 'waiting_customer_selection' ||
        execStatus === 'not_selected' ||
        execStatus === 'selected' ||
        (!parent.customerExecutionModel && parent.discoveryReport != null);
    if (!canSelect) {
        throw new https_1.HttpsError('failed-precondition', 'Bu aşamada çalışma modeli seçilemez');
    }
    // Team already locked — refuse silent switch to step_by_step.
    const currentModel = String(parent.customerExecutionModel ?? '').trim();
    if ((currentModel === 'team' || String(parent.executionOwnerType ?? '') === 'team') &&
        model === 'step_by_step') {
        throw new https_1.HttpsError('failed-precondition', 'Ekip yöntemi seçildikten sonra doğrudan Adım Adım’a geçilemez. Çalışma yöntemi değişikliği talebi oluşturun.');
    }
    const childrenSnap = await db()
        .collection('jobs')
        .where('parentDiscoveryJobId', '==', parentJobId)
        .get();
    if (model === 'step_by_step') {
        const children = childrenSnap.docs.map((doc) => ({
            id: doc.id,
            data: doc.data(),
        }));
        const report = (parent.discoveryReport ?? null);
        const workPlan = report && report.workPlan && typeof report.workPlan === 'object'
            ? report.workPlan
            : null;
        const { group, rejectionReason } = await findFirstEligibleChildGroup(children, workPlan);
        if (group.length === 0) {
            throw new https_1.HttpsError('failed-precondition', `İlk iş adımı hazırlanamadı (${rejectionReason ?? 'no_eligible_child'}).`);
        }
        const eligibleIds = new Set(group.map((g) => g.id));
        const batch = db().batch();
        for (const child of children) {
            const st = String(child.data.status ?? '');
            if (isTerminalChildStatus(st))
                continue;
            if (st === 'ready_for_offers' && child.data.customerApprovedForPublishing === true) {
                continue;
            }
            if (st !== 'draft_waiting_execution_model' &&
                st !== 'draft_waiting_customer_approval' &&
                st !== 'waiting_dependency' &&
                st !== 'waiting_customer_publish_approval' &&
                st !== 'catalog_mapping_required') {
                continue;
            }
            if (eligibleIds.has(child.id)) {
                const member = group.find((g) => g.id === child.id);
                batch.update(db().collection('jobs').doc(child.id), {
                    ...member.patch,
                    ...firstEligibleChildPatch(member.data),
                });
            }
            else {
                batch.update(db().collection('jobs').doc(child.id), laterChildPatch(st));
            }
        }
        batch.update(parentRef, {
            projectId: parentJobId,
            customerExecutionModel: 'step_by_step',
            executionModelStatus: 'selected',
            executionOwnerType: 'marketplace_providers',
            executionOwnerId: null,
            teamDelegationStatus: 'not_applicable',
            selectedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            status: 'workplan_waiting_first_job_approval',
            workPlanStatus: 'waiting_customer_approval',
            customerActionRequired: true,
            customerActionType: 'approve_first_workplan_jobs',
            teamWaitlist: (0, admin_sdk_1.adminFieldValue)().delete(),
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
        await batch.commit();
        const prepared = group.map((g) => g.id);
        console.log('CUSTOMER_EXECUTION_MODEL_SELECTED', {
            parentJobId,
            model,
            preparedChildIds: prepared,
            firstPhase: childPhase(group[0].data),
            firstSequence: childSequence(group[0].data),
        });
        return {
            ok: true,
            model,
            parentJobId,
            status: 'workplan_waiting_first_job_approval',
            preparedChildIds: prepared,
        };
    }
    // Team mode — same canonical children; no duplicate work packages.
    const { loadCanonicalWorkPackages, buildWorkPackageSnapshot, buildPhaseSnapshot, buildDependencySnapshot, requiredTradesFromWorkPackages, } = await Promise.resolve().then(() => __importStar(require('./project_team_integration')));
    const canonicalChildren = await loadCanonicalWorkPackages(parentJobId);
    const includedWorkPackageIds = canonicalChildren.map((c) => c.id);
    const workPackageSnapshot = buildWorkPackageSnapshot(canonicalChildren);
    const phaseSnapshot = buildPhaseSnapshot(canonicalChildren);
    const dependencySnapshot = buildDependencySnapshot(canonicalChildren);
    const requiredTrades = requiredTradesFromWorkPackages(canonicalChildren);
    const workPlanSnapshot = parent.discoveryReport?.workPlan ?? null;
    const report = (parent.discoveryReport ?? {});
    const discoveryReportId = String(parent.discoveryReportId ?? report.reportId ?? parentJobId);
    const teamDelegationScope = {
        scopeType: 'entire_project',
        includedPhaseIds: phaseSnapshot.map((p) => String(p.phaseId)),
        includedWorkPackageIds,
        excludedWorkPackageIds: [],
        scopeVersion: 1,
        approvedByCustomerAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    const teamProjectPackage = {
        parentJobId,
        projectId: parentJobId,
        discoveryReportId,
        requiredTrades,
        workPlanSnapshot,
        workPackageSnapshot,
        phaseSnapshot,
        dependencySnapshot,
        includedWorkPackageIds,
        delegationScopeType: 'entire_project',
        teamDelegationScope,
        measurements: report.measurements ?? null,
        riskSummary: report.riskNotes ?? null,
        mediaRefs: report.media ?? null,
        phaseCount: phaseSnapshot.length || canonicalChildren.length,
        teamEligibilityRequirements: {
            requiredTrades,
            workPackageIds: includedWorkPackageIds,
            teamEligible: parent.teamEligible === true || routingTeamEligible(parent),
        },
        status: waitlistOnly ? 'waiting_eligible_teams_waitlist' : 'waiting_eligible_teams',
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    const batch = db().batch();
    for (const doc of childrenSnap.docs) {
        const st = String(doc.data().status ?? '');
        if (st === 'draft_waiting_execution_model' ||
            st === 'draft_waiting_customer_approval' ||
            st === 'waiting_dependency' ||
            st === 'ready_for_offers') {
            // Normal ustalara açılmaz — kanonik paketler yerinde kalır.
            if (!doc.data().acceptedOfferId) {
                batch.update(doc.ref, {
                    status: 'draft_waiting_execution_model',
                    offerStatus: 'not_published_to_individuals',
                    visibleToNormalProviders: false,
                    visibleToTeams: false,
                    customerApprovedForPublishing: false,
                    readyForCustomerApproval: false,
                    executionOwnerType: 'team',
                    projectId: parentJobId,
                    parentJobId,
                    updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
                });
            }
        }
    }
    batch.update(parentRef, {
        projectId: parentJobId,
        customerExecutionModel: 'team',
        executionModelStatus: 'selected',
        executionOwnerType: 'team',
        executionOwnerId: null,
        teamDelegationStatus: waitlistOnly ? 'waitlist' : 'package_preparing',
        teamDelegationScope,
        selectedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        status: 'team_offer_waiting',
        workPlanStatus: 'team_mode_waiting',
        customerActionRequired: !waitlistOnly,
        customerActionType: waitlistOnly ? null : 'review_team_offers',
        teamProjectPackage,
        teamWaitlist: waitlistOnly
            ? {
                customerId: uid,
                joinedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
                status: 'waiting',
            }
            : null,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    await batch.commit();
    // Team System Part 2: open collection package for eligible teams (unless waitlist-only).
    let packageId = null;
    if (!waitlistOnly && includedWorkPackageIds.length > 0) {
        try {
            const { publishTeamPackageFromParent } = await Promise.resolve().then(() => __importStar(require('./team_system')));
            packageId = await publishTeamPackageFromParent(parentJobId, parent, {
                ...teamProjectPackage,
                status: 'open_for_team_offers',
            });
            await parentRef.update({
                teamProjectPackageId: packageId,
                'teamProjectPackage.packageId': packageId,
                'teamProjectPackage.status': 'open_for_team_offers',
                teamDelegationStatus: 'waiting_eligible_teams',
                customerActionRequired: true,
                customerActionType: 'review_team_offers',
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            });
            const testRunId = String(parent.testRunId ?? '').trim();
            if (testRunId && parent.isTestData === true) {
                await db()
                    .collection('testRuns')
                    .doc(testRunId)
                    .set({
                    teamProjectPackageId: packageId,
                    projectId: parentJobId,
                    includedWorkPackageIds,
                    currentExpectedRole: 'team_owner',
                    currentExpectedAction: 'Ekip Proje Teklifi Gönder',
                    updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
                }, { merge: true });
            }
        }
        catch (e) {
            console.error('TEAM_PACKAGE_PUBLISH_FAILED', { parentJobId, error: e });
            if (e instanceof https_1.HttpsError)
                throw e;
            throw new https_1.HttpsError('failed-precondition', 'Ekip paketi açılamadı. Gerekli meslekler veya iş paketleri eksik olabilir.');
        }
    }
    console.log('CUSTOMER_EXECUTION_MODEL_SELECTED', {
        parentJobId,
        model,
        waitlistOnly,
        packageId,
    });
    return {
        ok: true,
        model,
        parentJobId,
        status: 'team_offer_waiting',
        waitlistOnly,
        packageId,
    };
});
function routingTeamEligible(parent) {
    const rd = parent.routingDecision;
    if (rd && typeof rd === 'object' && rd.teamEligible === true) {
        return true;
    }
    return false;
}
/** Müşteri onaylı alt işleri teklif almaya açar. */
exports.approveWorkPlanJobsForPublishing = (0, https_1.onCall)(async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const parentJobId = String(request.data?.parentJobId ?? '').trim();
    const childJobIds = Array.isArray(request.data?.childJobIds)
        ? request.data.childJobIds.map((id) => String(id).trim()).filter(Boolean)
        : [];
    if (!parentJobId || childJobIds.length === 0) {
        throw new https_1.HttpsError('invalid-argument', 'parentJobId ve childJobIds gerekli');
    }
    const parentRef = db().collection('jobs').doc(parentJobId);
    const parentSnap = await parentRef.get();
    if (!parentSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ana iş bulunamadı');
    const parent = parentSnap.data();
    if (String(parent.customerId ?? '') !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu iş planı size ait değil');
    }
    const execModel = String(parent.customerExecutionModel ?? '');
    if (execModel === 'team') {
        throw new https_1.HttpsError('failed-precondition', 'Ekip modunda alt işler normal ustalara açılmaz.');
    }
    if (execModel !== 'step_by_step' &&
        String(parent.executionModelStatus ?? '') === 'waiting_customer_selection') {
        throw new https_1.HttpsError('failed-precondition', 'Önce çalışma modelini seçmelisiniz.');
    }
    const published = [];
    const batch = db().batch();
    for (const childId of childJobIds) {
        const childRef = db().collection('jobs').doc(childId);
        const childSnap = await childRef.get();
        if (!childSnap.exists) {
            throw new https_1.HttpsError('not-found', `Alt iş bulunamadı: ${childId}`);
        }
        const child = childSnap.data();
        if (String(child.parentDiscoveryJobId ?? '') !== parentJobId) {
            throw new https_1.HttpsError('permission-denied', 'Alt iş bu keşif projesine ait değil');
        }
        if (String(child.customerId ?? '') !== uid) {
            throw new https_1.HttpsError('permission-denied', 'Alt iş size ait değil');
        }
        const status = String(child.status ?? '');
        if (status === 'catalog_mapping_required' || child.catalogMappingRequired === true) {
            throw new https_1.HttpsError('failed-precondition', 'Hizmet tanımı henüz kataloğa eşleşmedi; yayınlanamaz');
        }
        if (!isPublishableStatus(status)) {
            throw new https_1.HttpsError('failed-precondition', `Bu iş yayınlanamaz (durum: ${status})`);
        }
        if (child.readyForCustomerApproval !== true) {
            throw new https_1.HttpsError('failed-precondition', 'Bu iş henüz müşteri onayına hazır değil');
        }
        if (child.customerApprovedForPublishing === true && status === 'ready_for_offers') {
            continue;
        }
        const depIds = Array.isArray(child.dependencyJobIds)
            ? child.dependencyJobIds
            : [];
        const depsOk = await areDependenciesComplete(depIds);
        if (!depsOk) {
            throw new https_1.HttpsError('failed-precondition', `${child.title ?? childId}: bağımlı işler henüz tamamlanmadı`);
        }
        batch.update(childRef, {
            status: 'ready_for_offers',
            offerStatus: 'waiting_offers',
            customerApprovedForPublishing: true,
            scopeApprovedByCustomer: true,
            readyForCustomerApproval: false,
            isDraftFromDiscovery: false,
            isProjectChild: true,
            visibleToNormalProviders: true,
            parentDiscoveryJobId: parentJobId,
            projectId: String(child.projectId ?? parent.projectId ?? parentJobId),
            publishedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            ...(parent.isTestData === true
                ? (() => {
                    const runId = String(parent.testRunId ?? child.testRunId ?? '').trim();
                    if (!runId) {
                        throw new https_1.HttpsError('failed-precondition', 'Test child yayınlanamaz: parent/child testRunId eksik');
                    }
                    return {
                        customerActorKey: String(child.customerActorKey ?? parent.customerActorKey ?? '').trim() ||
                            'supertest:customer',
                        isTestData: true,
                        testRunId: runId,
                    };
                })()
                : {}),
        });
        published.push(childId);
    }
    batch.update(parentRef, {
        status: 'implementation_workplan_active',
        workPlanStatus: 'active',
        customerActionRequired: false,
        customerActionType: (0, admin_sdk_1.adminFieldValue)().delete(),
        lastCustomerApprovalAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    await batch.commit();
    // Süper test run: beklenen rol → normal usta / teklif
    if (parent.isTestData === true && String(parent.testRunId ?? '').trim()) {
        const runId = String(parent.testRunId).trim();
        await db()
            .collection('testRuns')
            .doc(runId)
            .set({
            currentStepId: 'first_child_published',
            currentExpectedRole: 'provider_normal',
            currentExpectedAction: 'Teklif Gönder',
            childJobIds: published,
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true })
            .catch((e) => console.error('SUPER_TEST_RUN_UPDATE_ON_PUBLISH_FAILED', e));
    }
    try {
        const { setCustomerActiveFlow } = await Promise.resolve().then(() => __importStar(require('./customer_active_flow')));
        await setCustomerActiveFlow({
            customerId: uid,
            jobId: parentJobId,
            projectId: parentJobId,
            flowType: 'implementation_project',
        });
    }
    catch (e) {
        console.error('CUSTOMER_ACTIVE_FLOW_UPDATE_ON_PUBLISH_FAILED', { parentJobId, e });
    }
    console.log('WORKPLAN_JOBS_PUBLISHED', { parentJobId, published, customerId: uid });
    await (0, notification_engine_1.createNotificationForUser)(uid, 'jobStatusChanged', {
        relatedJobId: parentJobId,
        title: 'İş kartı teklif almaya açıldı',
        body: 'Onayladığınız iş kartı uygun ustalara açıldı.',
        actionRoute: '/job_detail',
    }).catch((e) => console.error('PUBLISH_NOTIFY_CUSTOMER_FAILED', e));
    return { ok: true, published, parentJobId };
});
/** Müşteri iş planı düzeltme talebi. */
exports.requestWorkPlanRevision = (0, https_1.onCall)(async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const parentJobId = String(request.data?.parentJobId ?? '').trim();
    const reason = String(request.data?.reason ?? '').trim();
    const note = String(request.data?.note ?? '').trim();
    if (!parentJobId || !reason) {
        throw new https_1.HttpsError('invalid-argument', 'parentJobId ve reason gerekli');
    }
    const parentRef = db().collection('jobs').doc(parentJobId);
    const parentSnap = await parentRef.get();
    if (!parentSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const parent = parentSnap.data();
    if (String(parent.customerId ?? '') !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu iş size ait değil');
    }
    await parentRef.update({
        status: 'workplan_revision_requested',
        workPlanStatus: 'revision_requested',
        customerActionRequired: false,
        customerActionType: (0, admin_sdk_1.adminFieldValue)().delete(),
        workPlanRevisionRequest: {
            reason,
            note,
            requestedBy: uid,
            requestedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        },
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    console.log('WORKPLAN_REVISION_REQUESTED', { parentJobId, reason, customerId: uid });
    return { ok: true, parentJobId };
});
/**
 * Test-only: takılmış adım-adım projede ilk iş kartını hazırla.
 * "İlk İş Kartını Hazırla"
 */
exports.prepareFirstWorkPlanJobs = (0, https_1.onCall)(async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const parentJobId = String(request.data?.parentJobId ?? '').trim();
    if (!parentJobId)
        throw new https_1.HttpsError('invalid-argument', 'parentJobId gerekli');
    const parentRef = db().collection('jobs').doc(parentJobId);
    const parentSnap = await parentRef.get();
    if (!parentSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ana iş bulunamadı');
    const parent = parentSnap.data();
    const isCustomer = String(parent.customerId ?? '') === uid;
    const userSnap = await db().collection('users').doc(uid).get();
    const user = (userSnap.data() ?? {});
    const isAdmin = String(user.role ?? '') === 'admin' ||
        String(user.role ?? '') === 'staff' ||
        String(user.role ?? '') === 'super_admin' ||
        user.isSuperTestAccount === true;
    if (!isCustomer && !isAdmin) {
        throw new https_1.HttpsError('permission-denied', 'Yetki yok');
    }
    if (parent.isTestData !== true || !String(parent.testRunId ?? '').trim()) {
        throw new https_1.HttpsError('failed-precondition', 'Bu onarım yalnızca test verisi (isTestData + testRunId) için geçerlidir');
    }
    if (String(parent.customerExecutionModel ?? '') !== 'step_by_step') {
        throw new https_1.HttpsError('failed-precondition', 'customerExecutionModel step_by_step olmalı');
    }
    const report = (parent.discoveryReport ?? null);
    const workPlan = report && report.workPlan && typeof report.workPlan === 'object'
        ? report.workPlan
        : null;
    if (!workPlan && !Array.isArray(parent.childJobIds)) {
        throw new https_1.HttpsError('failed-precondition', 'workPlan veya childJobIds gerekli');
    }
    const childrenSnap = await db()
        .collection('jobs')
        .where('parentDiscoveryJobId', '==', parentJobId)
        .get();
    const children = childrenSnap.docs.map((doc) => ({
        id: doc.id,
        data: doc.data(),
    }));
    const hasReady = children.some((c) => c.data.readyForCustomerApproval === true);
    const hasPublished = children.some((c) => c.data.customerApprovedForPublishing === true ||
        String(c.data.status ?? '') === 'ready_for_offers');
    if (hasReady) {
        throw new https_1.HttpsError('failed-precondition', 'Zaten onay bekleyen bir iş kartı var');
    }
    if (hasPublished) {
        throw new https_1.HttpsError('failed-precondition', 'Yayımlanmış alt iş varken ilk kart onarımı yapılamaz');
    }
    const { group, rejectionReason } = await findFirstEligibleChildGroup(children, workPlan);
    if (group.length === 0) {
        throw new https_1.HttpsError('failed-precondition', `İlk iş kartı bulunamadı (${rejectionReason ?? 'none'})`);
    }
    const eligibleIds = new Set(group.map((g) => g.id));
    const batch = db().batch();
    for (const child of children) {
        const st = String(child.data.status ?? '');
        if (isTerminalChildStatus(st))
            continue;
        if (eligibleIds.has(child.id)) {
            const member = group.find((g) => g.id === child.id);
            batch.update(db().collection('jobs').doc(child.id), {
                ...member.patch,
                ...firstEligibleChildPatch(member.data),
            });
        }
        else if (st === 'draft_waiting_execution_model' ||
            st === 'draft_waiting_customer_approval' ||
            st === 'waiting_dependency' ||
            st === 'waiting_customer_publish_approval' ||
            st === 'catalog_mapping_required') {
            batch.update(db().collection('jobs').doc(child.id), laterChildPatch(st));
        }
    }
    batch.update(parentRef, {
        status: 'workplan_waiting_first_job_approval',
        workPlanStatus: 'waiting_customer_approval',
        customerActionRequired: true,
        customerActionType: 'approve_first_workplan_jobs',
        executionModelStatus: 'selected',
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    await batch.commit();
    const preparedChildIds = group.map((g) => g.id);
    console.log('PREPARE_FIRST_WORKPLAN_JOBS', { parentJobId, preparedChildIds });
    return {
        ok: true,
        parentJobId,
        preparedChildIds,
        firstPhase: childPhase(group[0].data),
        firstSequence: childSequence(group[0].data),
    };
});
/** Rapor var ama alt iş yoksa taslakları yeniden oluştur (test/admin). */
exports.regenerateWorkPlanDrafts = (0, https_1.onCall)(async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const parentJobId = String(request.data?.parentJobId ?? '').trim();
    if (!parentJobId)
        throw new https_1.HttpsError('invalid-argument', 'parentJobId gerekli');
    const parentRef = db().collection('jobs').doc(parentJobId);
    const parentSnap = await parentRef.get();
    if (!parentSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const parent = parentSnap.data();
    const isCustomer = String(parent.customerId ?? '') === uid;
    const userSnap = await db().collection('users').doc(uid).get();
    const role = String(userSnap.data()?.role ?? '');
    const isAdmin = role === 'admin' || role === 'staff' || role === 'super_admin';
    if (!isCustomer && !isAdmin) {
        throw new https_1.HttpsError('permission-denied', 'Yetki yok');
    }
    const report = (parent.discoveryReport ?? null);
    if (!report) {
        throw new https_1.HttpsError('failed-precondition', 'Keşif raporu yok');
    }
    const operatorId = String(report.operatorId ?? parent.assignedDiscoveryOperatorId ?? parent.discoveryOperatorId ?? 'system');
    const childJobIds = await createChildDraftsForParent({
        jobId: parentJobId,
        job: parent,
        report,
        operatorId,
        deleteExistingDrafts: true,
    });
    const drafts = (0, discovery_workplan_drafts_1.buildChildDrafts)([...new Set((0, discovery_workplan_drafts_1.extractTradeKeys)(report))], report);
    const nextOpen = drafts.length > 0
        ? `${drafts[0].sequenceIndex + 1}. ${drafts[0].serviceName}`
        : null;
    const existingSummary = report.customerSummary && typeof report.customerSummary === 'object'
        ? report.customerSummary
        : {};
    await parentRef.update({
        status: 'execution_model_selection_pending',
        discoveryStatus: 'report_submitted',
        workPlanStatus: 'ready_waiting_execution_model',
        customerActionRequired: true,
        customerActionType: 'select_execution_model',
        executionModelStatus: 'waiting_customer_selection',
        customerExecutionModel: null,
        childJobIds,
        'discoveryReport.workPlan.childJobIds': childJobIds,
        'discoveryReport.workPlan.childJobDrafts': drafts,
        'discoveryReport.customerSummary': {
            ...existingSummary,
            nextOpenJob: nextOpen,
            requiredSteps: drafts.map((d) => `${d.sequenceIndex + 1}. ${d.serviceName}`),
            pendingSteps: drafts
                .slice(1)
                .map((d) => `${d.sequenceIndex + 1}. ${d.serviceName}`),
        },
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    console.log('WORKPLAN_DRAFTS_REGENERATED', { parentJobId, childCount: childJobIds.length });
    return { ok: true, childJobIds, parentJobId };
});
/** Tamamlanan alt iş sonrası bağımlı işleri müşteri onayına aç. */
async function unlockDependentJobsForParent(parentId) {
    const siblings = await db()
        .collection('jobs')
        .where('parentDiscoveryJobId', '==', parentId)
        .get();
    const unlocked = [];
    const batch = db().batch();
    for (const sib of siblings.docs) {
        const data = sib.data();
        const status = String(data.status ?? '');
        if (status !== 'waiting_dependency' && status !== 'draft_waiting_customer_approval') {
            continue;
        }
        const depIds = Array.isArray(data.dependencyJobIds)
            ? data.dependencyJobIds
            : [];
        if (depIds.length === 0)
            continue;
        const allComplete = await areDependenciesComplete(depIds);
        if (!allComplete)
            continue;
        batch.update(sib.ref, {
            status: 'waiting_customer_publish_approval',
            offerStatus: 'customer_approval_required',
            visibleToNormalProviders: false,
            customerApprovedForPublishing: false,
            readyForCustomerApproval: true,
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
        unlocked.push(sib.id);
    }
    if (unlocked.length > 0) {
        batch.update(db().collection('jobs').doc(parentId), {
            customerActionRequired: true,
            customerActionType: 'approve_next_workplan_jobs',
            workPlanStatus: 'next_step_waiting_customer_approval',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
        await batch.commit();
        const parentSnap = await db().collection('jobs').doc(parentId).get();
        const customerId = String(parentSnap.data()?.customerId ?? '');
        if (customerId) {
            await (0, notification_engine_1.createNotificationForUser)(customerId, 'jobStatusChanged', {
                relatedJobId: parentId,
                title: 'Sıradaki iş adımı hazır',
                body: 'Sıradaki iş adımı hazır. Onayladıktan sonra ustalara açılacaktır.',
                actionRoute: '/job_detail',
            }).catch((e) => console.error('NEXT_STEP_NOTIFY_FAILED', e));
        }
    }
    const allSiblings = siblings.docs.map((d) => d.data());
    const allDone = allSiblings.length > 0 && allSiblings.every((s) => String(s.status) === 'completed');
    if (allDone) {
        await db().collection('jobs').doc(parentId).update({
            status: 'project_completed',
            workPlanStatus: 'completed',
            customerActionRequired: false,
            completedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
        const parentSnap = await db().collection('jobs').doc(parentId).get();
        const customerId = String(parentSnap.data()?.customerId ?? '').trim();
        if (customerId) {
            try {
                const { releaseCustomerActiveFlow } = await Promise.resolve().then(() => __importStar(require('./customer_active_flow')));
                await releaseCustomerActiveFlow(customerId, { onlyIfJobId: parentId });
            }
            catch (e) {
                console.error('CUSTOMER_ACTIVE_FLOW_RELEASE_ON_PROJECT_COMPLETE_FAILED', {
                    parentId,
                    e,
                });
            }
        }
    }
    return unlocked;
}
/** Tamamlanan alt iş sonrası bağımlı işleri aç. */
exports.unlockDependentChildJobs = (0, https_1.onCall)(async (request) => {
    const jobId = String(request.data?.jobId ?? '').trim();
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli');
    const jobSnap = await db().collection('jobs').doc(jobId).get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = jobSnap.data();
    const parentId = String(job.parentDiscoveryJobId ?? '').trim();
    if (!parentId) {
        return { ok: true, unlocked: [] };
    }
    const unlocked = await unlockDependentJobsForParent(parentId);
    console.log('CHILD_JOBS_UNLOCKED', { parentId, unlocked });
    return { ok: true, unlocked };
});
/**
 * Test-only: mevcut workplan trade'lerini kanonik kataloğa eşleştir.
 * "Proje İş Kalemlerini Kataloğa Eşleştir"
 */
exports.mapProjectTradesToCatalog = (0, https_1.onCall)(async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const parentJobId = String(request.data?.parentJobId ?? '').trim();
    if (!parentJobId)
        throw new https_1.HttpsError('invalid-argument', 'parentJobId gerekli');
    const parentRef = db().collection('jobs').doc(parentJobId);
    const parentSnap = await parentRef.get();
    if (!parentSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ana iş bulunamadı');
    const parent = parentSnap.data();
    const userSnap = await db().collection('users').doc(uid).get();
    const user = (userSnap.data() ?? {});
    const isCustomer = String(parent.customerId ?? '') === uid;
    const isAdmin = String(user.role ?? '') === 'admin' ||
        String(user.role ?? '') === 'staff' ||
        String(user.role ?? '') === 'super_admin' ||
        user.isSuperTestAccount === true;
    if (!isCustomer && !isAdmin) {
        throw new https_1.HttpsError('permission-denied', 'Yetki yok');
    }
    if (parent.isTestData !== true || !String(parent.testRunId ?? '').trim()) {
        throw new https_1.HttpsError('failed-precondition', 'Bu onarım yalnızca test verisi (isTestData + testRunId) için geçerlidir');
    }
    const report = (parent.discoveryReport ?? {});
    const drafts = (0, discovery_workplan_drafts_1.buildChildDrafts)([], report);
    const childrenSnap = await db()
        .collection('jobs')
        .where('parentDiscoveryJobId', '==', parentJobId)
        .get();
    const children = childrenSnap.docs.map((doc) => ({
        id: doc.id,
        data: doc.data(),
    }));
    const existingByTrade = new Map();
    for (const c of children) {
        const keys = [
            String(c.data.requiredTradeId ?? '').trim(),
            String(c.data.requiredTrade ?? '').trim(),
            String(c.data.tradeKey ?? '').trim(),
            String(c.data.serviceId ?? '').trim(),
            String(c.data.categoryName ?? '').trim(),
            String(c.data.serviceName ?? '').trim(),
        ].filter(Boolean);
        for (const k of keys) {
            const resolved = (0, project_trade_registry_1.resolveProjectTrade)(k);
            const id = resolved?.tradeId ?? k;
            if (!existingByTrade.has(id))
                existingByTrade.set(id, c);
        }
    }
    let mappedTradeCount = 0;
    let unresolvedTradeCount = 0;
    let createdChildCount = 0;
    const batch = db().batch();
    const operatorId = String(parent.discoveryOperatorId ?? parent.assignedDiscoveryOperatorId ?? uid);
    const phaseToJobIds = new Map();
    for (const c of children) {
        const trade = (0, project_trade_registry_1.resolveProjectTrade)(String(c.data.requiredTradeId ?? '')) ??
            (0, project_trade_registry_1.resolveProjectTrade)(String(c.data.requiredTradeName ?? '')) ??
            (0, project_trade_registry_1.resolveProjectTrade)(String(c.data.requiredTrade ?? '')) ??
            (0, project_trade_registry_1.resolveProjectTrade)(String(c.data.tradeKey ?? '')) ??
            (0, project_trade_registry_1.resolveProjectTrade)(String(c.data.categoryName ?? '')) ??
            (0, project_trade_registry_1.resolveProjectTrade)(String(c.data.serviceName ?? ''));
        if (!trade) {
            unresolvedTradeCount += 1;
            batch.update(db().collection('jobs').doc(c.id), {
                catalogMappingRequired: true,
                catalogResolved: false,
                status: String(c.data.status ?? '') === 'ready_for_offers'
                    ? c.data.status
                    : 'catalog_mapping_required',
                visibleToNormalProviders: false,
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            });
            continue;
        }
        const catalog = (0, project_trade_registry_1.resolveCatalogForTrade)(trade);
        mappedTradeCount += 1;
        batch.update(db().collection('jobs').doc(c.id), {
            requiredTradeId: trade.tradeId,
            requiredTradeName: trade.displayName,
            requiredTrade: trade.tradeId,
            tradeKey: trade.tradeId,
            categoryId: trade.categoryId,
            serviceId: trade.serviceId,
            categoryName: trade.displayName,
            serviceName: catalog?.serviceName ?? trade.displayName,
            category: trade.displayName,
            isProjectChild: true,
            catalogMappingRequired: false,
            catalogResolved: true,
            phaseIndex: typeof c.data.phaseIndex === 'number' ? c.data.phaseIndex : trade.defaultPhase,
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            ...(String(c.data.status ?? '') === 'catalog_mapping_required'
                ? { status: 'draft_waiting_execution_model' }
                : {}),
        });
        const phase = typeof c.data.phaseIndex === 'number' ? c.data.phaseIndex : trade.defaultPhase;
        const list = phaseToJobIds.get(phase) ?? [];
        list.push(c.id);
        phaseToJobIds.set(phase, list);
    }
    for (const draft of drafts) {
        if (existingByTrade.has(draft.tradeId))
            continue;
        // Also skip if any child already matches display name loosely
        const already = children.some((c) => {
            const t = (0, project_trade_registry_1.resolveProjectTrade)(String(c.data.requiredTradeId ?? '')) ??
                (0, project_trade_registry_1.resolveProjectTrade)(String(c.data.categoryName ?? '')) ??
                (0, project_trade_registry_1.resolveProjectTrade)(String(c.data.requiredTrade ?? ''));
            return t?.tradeId === draft.tradeId;
        });
        if (already)
            continue;
        const childRef = db().collection('jobs').doc();
        batch.set(childRef, childDraftPayload({
            job: parent,
            draft,
            jobId: parentJobId,
            projectId: parentJobId,
            excludedOperatorId: operatorId,
            dependencyJobIds: [],
            report,
        }));
        createdChildCount += 1;
        if (!draft.catalogResolved)
            unresolvedTradeCount += 1;
        else
            mappedTradeCount += 1;
        const list = phaseToJobIds.get(draft.phaseIndex) ?? [];
        list.push(childRef.id);
        phaseToJobIds.set(draft.phaseIndex, list);
        existingByTrade.set(draft.tradeId, { id: childRef.id, data: { ...draft } });
    }
    // Bağımlılıkları faz sırasına göre bağla (yalnızca henüz bağımlılığı olmayan taslaklarda)
    await batch.commit();
    const afterSnap = await db()
        .collection('jobs')
        .where('parentDiscoveryJobId', '==', parentJobId)
        .get();
    const afterChildren = afterSnap.docs.map((doc) => ({
        id: doc.id,
        data: doc.data(),
    }));
    const depBatch = db().batch();
    const byPhase = new Map();
    for (const c of afterChildren) {
        const p = typeof c.data.phaseIndex === 'number' ? c.data.phaseIndex : 99;
        const list = byPhase.get(p) ?? [];
        list.push(c.id);
        byPhase.set(p, list);
    }
    const phases = Array.from(byPhase.keys()).sort((a, b) => a - b);
    for (let i = 0; i < phases.length; i++) {
        const phase = phases[i];
        const deps = i === 0 ? [] : byPhase.get(phases[i - 1]) ?? [];
        for (const id of byPhase.get(phase) ?? []) {
            const child = afterChildren.find((c) => c.id === id);
            if (!child)
                continue;
            const existingDeps = Array.isArray(child.data.dependencyJobIds)
                ? child.data.dependencyJobIds
                : [];
            if (existingDeps.length > 0)
                continue;
            if (deps.length === 0)
                continue;
            depBatch.update(db().collection('jobs').doc(id), {
                dependencyJobIds: deps,
                dependsOnPhaseIndex: phases[i - 1],
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            });
        }
    }
    await depBatch.commit();
    const finalSnap = await db()
        .collection('jobs')
        .where('parentDiscoveryJobId', '==', parentJobId)
        .get();
    const finalChildren = finalSnap.docs.map((doc) => ({
        id: doc.id,
        data: doc.data(),
    }));
    const workPlan = report.workPlan && typeof report.workPlan === 'object'
        ? report.workPlan
        : null;
    const { group } = await findFirstEligibleChildGroup(finalChildren, workPlan);
    let firstEligibleChild = null;
    if (group.length > 0 && String(parent.customerExecutionModel ?? '') === 'step_by_step') {
        const prepBatch = db().batch();
        const eligibleIds = new Set(group.map((g) => g.id));
        for (const child of finalChildren) {
            const st = String(child.data.status ?? '');
            if (isTerminalChildStatus(st))
                continue;
            if (eligibleIds.has(child.id)) {
                const member = group.find((g) => g.id === child.id);
                prepBatch.update(db().collection('jobs').doc(child.id), {
                    ...member.patch,
                    ...firstEligibleChildPatch(member.data),
                });
            }
        }
        prepBatch.update(parentRef, {
            status: 'workplan_waiting_first_job_approval',
            workPlanStatus: 'waiting_customer_approval',
            customerActionRequired: true,
            customerActionType: 'approve_first_workplan_jobs',
            childJobIds: finalChildren.map((c) => c.id),
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
        await prepBatch.commit();
        const first = group[0];
        firstEligibleChild = {
            id: first.id,
            requiredTradeId: first.data.requiredTradeId ?? first.data.requiredTrade,
            requiredTradeName: first.data.requiredTradeName ?? first.data.categoryName,
            status: 'waiting_customer_publish_approval',
        };
    }
    else if (group.length > 0) {
        const first = group[0];
        firstEligibleChild = {
            id: first.id,
            requiredTradeId: first.data.requiredTradeId ?? first.data.requiredTrade,
            requiredTradeName: first.data.requiredTradeName ?? first.data.categoryName,
            status: first.data.status,
        };
    }
    let matchingProviderCount = 0;
    if (firstEligibleChild) {
        const tradeId = String(firstEligibleChild.requiredTradeId ?? '');
        const trade = (0, project_trade_registry_1.resolveProjectTrade)(tradeId);
        const serviceId = trade?.serviceId ?? '';
        const categoryId = trade?.categoryId ?? '';
        const providers = await db().collection('users').where('isProvider', '==', true).limit(200).get();
        for (const doc of providers.docs) {
            const p = doc.data();
            const tradeIds = Array.isArray(p.tradeIds) ? p.tradeIds.map(String) : [];
            const serviceIds = Array.isArray(p.serviceIds) ? p.serviceIds.map(String) : [];
            const categoryIds = Array.isArray(p.categoryIds) ? p.categoryIds.map(String) : [];
            if ((tradeId && tradeIds.includes(tradeId)) ||
                (serviceId && serviceIds.includes(serviceId)) ||
                (categoryId && categoryIds.includes(categoryId))) {
                matchingProviderCount += 1;
            }
        }
    }
    console.log('MAP_PROJECT_TRADES_TO_CATALOG', {
        parentJobId,
        mappedTradeCount,
        unresolvedTradeCount,
        createdChildCount,
        firstEligibleChild,
        matchingProviderCount,
    });
    return {
        ok: true,
        parentJobId,
        mappedTradeCount,
        unresolvedTradeCount,
        createdChildCount,
        firstEligibleChild,
        matchingProviderCount,
    };
});
/**
 * Test-only: rapor → child → yayın görünürlüğü onarımı.
 * "Takılmış İş Planını Onar"
 */
exports.repairStuckImplementationWorkplan = (0, https_1.onCall)(async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const parentJobId = String(request.data?.parentJobId ?? '').trim();
    if (!parentJobId)
        throw new https_1.HttpsError('invalid-argument', 'parentJobId gerekli');
    const userSnap = await db().collection('users').doc(uid).get();
    const user = (userSnap.data() ?? {});
    const isAdmin = String(user.role ?? '') === 'admin' ||
        String(user.role ?? '') === 'staff' ||
        String(user.role ?? '') === 'super_admin' ||
        user.isSuperTestAccount === true;
    if (!isAdmin && String(user.customerId ?? '') !== uid) {
        // customer of job checked below
    }
    const parentRef = db().collection('jobs').doc(parentJobId);
    const parentSnap = await parentRef.get();
    if (!parentSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ana iş bulunamadı');
    const parent = parentSnap.data();
    if (String(parent.customerId ?? '') !== uid && !isAdmin) {
        throw new https_1.HttpsError('permission-denied', 'Yetki yok');
    }
    if (parent.isTestData !== true || !String(parent.testRunId ?? '').trim()) {
        throw new https_1.HttpsError('failed-precondition', 'Yalnızca isTestData + testRunId test projeleri onarılabilir');
    }
    const repairs = [];
    const report = (parent.discoveryReport ?? null);
    if (!report) {
        throw new https_1.HttpsError('failed-precondition', 'Keşif raporu yok — uydurma rapor oluşturulmaz');
    }
    let childrenSnap = await db()
        .collection('jobs')
        .where('parentDiscoveryJobId', '==', parentJobId)
        .get();
    if (childrenSnap.empty) {
        const operatorId = String(parent.discoveryOperatorId ?? parent.assignedDiscoveryOperatorId ?? uid);
        const childIds = await createChildDraftsForParent({
            jobId: parentJobId,
            job: parent,
            report,
            operatorId,
            deleteExistingDrafts: false,
        });
        repairs.push(`created_child_drafts:${childIds.length}`);
        await parentRef.update({
            childJobIds: childIds,
            status: 'execution_model_selection_pending',
            executionModelStatus: 'waiting_customer_selection',
            customerActionRequired: true,
            customerActionType: 'select_execution_model',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
        repairs.push('execution_model_pending');
        childrenSnap = await db()
            .collection('jobs')
            .where('parentDiscoveryJobId', '==', parentJobId)
            .get();
    }
    const fieldBatch = db().batch();
    const repairedChildJobIds = [];
    const skippedUnsafe = [];
    const parentRunId = String(parent.testRunId).trim();
    const parentProjectId = String(parent.projectId ?? parentJobId);
    for (const doc of childrenSnap.docs) {
        const data = doc.data();
        const patch = {
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        };
        let changed = false;
        // Yalnızca bu parent'a bağlı test child'ları.
        const childParent = String(data.parentDiscoveryJobId ?? '').trim();
        if (childParent && childParent !== parentJobId) {
            skippedUnsafe.push(doc.id);
            continue;
        }
        if (String(data.customerId ?? '') !== String(parent.customerId ?? '') && !isAdmin) {
            skippedUnsafe.push(doc.id);
            continue;
        }
        if (data.isProjectChild !== true) {
            patch.isProjectChild = true;
            changed = true;
            repairs.push(`isProjectChild:${doc.id}`);
        }
        if (childParent !== parentJobId) {
            patch.parentDiscoveryJobId = parentJobId;
            changed = true;
            repairs.push(`parentDiscoveryJobId:${doc.id}`);
        }
        if (String(data.projectId ?? '').trim() !== parentProjectId) {
            patch.projectId = parentProjectId;
            changed = true;
            repairs.push(`projectId:${doc.id}`);
        }
        if (data.createdFromDiscoveryReport !== true) {
            patch.createdFromDiscoveryReport = true;
            changed = true;
        }
        if (data.isTestData !== true) {
            patch.isTestData = true;
            changed = true;
            repairs.push(`isTestData:${doc.id}`);
        }
        const childRun = String(data.testRunId ?? '').trim();
        if (!childRun || childRun !== parentRunId) {
            patch.testRunId = parentRunId;
            changed = true;
            repairs.push(`testRunId:${doc.id}`);
        }
        if (String(data.customerActorKey ?? '').trim() !== 'supertest:customer') {
            patch.customerActorKey = 'supertest:customer';
            changed = true;
            repairs.push(`customerActorKey:${doc.id}`);
        }
        if (String(data.customerId ?? '') !== String(parent.customerId ?? '')) {
            patch.customerId = parent.customerId;
            changed = true;
            repairs.push(`customerId:${doc.id}`);
        }
        if (typeof data.phaseIndex !== 'number') {
            // Canonical ordering pass below sets definitive phase/sequence.
            patch.phaseIndex = 0;
            changed = true;
            repairs.push(`phaseIndex_placeholder:${doc.id}`);
        }
        if (changed) {
            fieldBatch.update(doc.ref, patch);
            repairedChildJobIds.push(doc.id);
        }
    }
    await fieldBatch.commit();
    if (String(parent.customerActorKey ?? '').trim() !== 'supertest:customer') {
        await parentRef.update({
            customerActorKey: 'supertest:customer',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
        repairs.push('parent_customerActorKey');
    }
    childrenSnap = await db()
        .collection('jobs')
        .where('parentDiscoveryJobId', '==', parentJobId)
        .get();
    let children = childrenSnap.docs.map((doc) => ({
        id: doc.id,
        data: doc.data(),
    }));
    // Phase 06: always rewrite unique sequenceIndex + dependencyJobIds from trades.
    const orderRepair = await repairCanonicalChildOrdering({
        parentJobId,
        children,
        repairs,
    });
    childrenSnap = await db()
        .collection('jobs')
        .where('parentDiscoveryJobId', '==', parentJobId)
        .get();
    children = childrenSnap.docs.map((doc) => ({
        id: doc.id,
        data: doc.data(),
    }));
    if (orderRepair.firstChildId) {
        repairs.push(`canonical_first:${orderRepair.firstChildId}`);
    }
    // Idempotent address unlock backfill for paid/assigned children.
    {
        const addrBatch = db().batch();
        let addrUpdates = 0;
        for (const c of children) {
            const st = String(c.data.status ?? '');
            if (st !== 'payment_received' &&
                st !== 'provider_on_the_way' &&
                st !== 'arrived' &&
                st !== 'work_started') {
                continue;
            }
            const missingFull = !String(c.data.fullAddress ?? '').trim() &&
                !String(c.data.addressLine ?? '').trim();
            if (!missingFull && c.data.fullAddressHidden === false)
                continue;
            const composed = [
                parent.neighborhood,
                parent.district,
                parent.city,
            ]
                .map((v) => String(v ?? '').trim())
                .filter(Boolean)
                .join(', ');
            const resolved = String(parent.fullAddress ??
                parent.addressLine ??
                parent.privateLocation ??
                parent.location ??
                c.data.location ??
                composed ??
                '').trim();
            if (!resolved)
                continue;
            addrBatch.update(db().collection('jobs').doc(c.id), {
                fullAddress: resolved,
                addressLine: resolved,
                location: c.data.location ?? parent.location ?? resolved,
                fullAddressHidden: false,
                addressLocked: false,
                addressHiddenUntilPayment: false,
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            });
            repairs.push(`address_backfill:${c.id}`);
            addrUpdates += 1;
        }
        if (addrUpdates > 0)
            await addrBatch.commit();
    }
    const parentSt = String(parent.status ?? '');
    const workPlan = report.workPlan && typeof report.workPlan === 'object'
        ? report.workPlan
        : null;
    // Parent zaten implementation aktif → müşteri onay yolu geçilmiş; ilk grubu yayınla.
    if (parentSt === 'implementation_workplan_active') {
        let eligible = [];
        let eligibleIds = [];
        // Never downgrade packages that already progressed past offers.
        const progressed = children.filter((c) => isActiveOrPastOfferChildStatus(String(c.data.status ?? '')));
        if (progressed.length > 0) {
            repairs.push(`skip_republish_progressed:${progressed.map((c) => c.id).join('|')}`);
            eligible = progressed;
            eligibleIds = progressed.map((c) => c.id);
            // Still re-block later packages that are wrongly offerable.
            const progressedIds = new Set(progressed.map((c) => c.id));
            const reblockBatch = db().batch();
            let reblocked = 0;
            for (const c of children) {
                if (progressedIds.has(c.id))
                    continue;
                const st = String(c.data.status ?? '');
                if (isTerminalChildStatus(st))
                    continue;
                if (c.data.visibleToNormalProviders === true ||
                    st === 'ready_for_offers' ||
                    st === 'open') {
                    reblockBatch.update(db().collection('jobs').doc(c.id), {
                        ...laterChildPatch(st),
                        visibleToNormalProviders: false,
                        customerApprovedForPublishing: false,
                        readyForCustomerApproval: false,
                        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
                    });
                    repairs.push(`reblock_later_after_progress:${c.id}`);
                    reblocked += 1;
                }
            }
            if (reblocked > 0)
                await reblockBatch.commit();
        }
        else {
            eligible = children.filter((c) => {
                const st = String(c.data.status ?? '');
                return (c.data.visibleToNormalProviders === true &&
                    c.data.customerApprovedForPublishing === true &&
                    (st === 'ready_for_offers' || st === 'open') &&
                    String(c.data.offerStatus ?? '') === 'waiting_offers');
            });
            if (eligible.length === 0) {
                const { group } = await findFirstEligibleChildGroup(children, workPlan);
                const targets = group.length > 0
                    ? group
                    : children
                        .filter((c) => {
                        const st = String(c.data.status ?? '');
                        return (!isTerminalChildStatus(st) &&
                            !isActiveOrPastOfferChildStatus(st));
                    })
                        .sort(compareChildren)
                        .slice(0, 1)
                        .map((c) => ({ id: c.id, data: c.data, patch: {} }));
                const pubBatch = db().batch();
                for (const t of targets) {
                    pubBatch.update(db().collection('jobs').doc(t.id), {
                        status: 'ready_for_offers',
                        offerStatus: 'waiting_offers',
                        visibleToNormalProviders: true,
                        customerApprovedForPublishing: true,
                        readyForCustomerApproval: false,
                        isDraftFromDiscovery: false,
                        isProjectChild: true,
                        isTestData: true,
                        testRunId: parentRunId,
                        parentDiscoveryJobId: parentJobId,
                        projectId: parentProjectId,
                        customerId: parent.customerId,
                        customerActorKey: 'supertest:customer',
                        publishedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
                        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
                    });
                    repairs.push(`force_publish:${t.id}`);
                    if (!repairedChildJobIds.includes(t.id))
                        repairedChildJobIds.push(t.id);
                }
                // Diğerlerini waiting_dependency bırak (yanlışlıkla yayınlanmış ready_for_offers dahil)
                const targetIds = new Set(targets.map((t) => t.id));
                for (const c of children) {
                    if (targetIds.has(c.id))
                        continue;
                    const st = String(c.data.status ?? '');
                    if (isTerminalChildStatus(st) || isActiveOrPastOfferChildStatus(st)) {
                        continue;
                    }
                    pubBatch.update(db().collection('jobs').doc(c.id), {
                        ...laterChildPatch(st),
                        visibleToNormalProviders: false,
                        customerApprovedForPublishing: false,
                        readyForCustomerApproval: false,
                        customerActorKey: 'supertest:customer',
                    });
                    repairs.push(`reblock_later:${c.id}`);
                }
                await pubBatch.commit();
                eligible = targets.map((t) => ({ id: t.id, data: t.data }));
            }
            else {
                // Keep only the first dependency-ready group offerable; re-block the rest.
                const { group } = await findFirstEligibleChildGroup(children, workPlan);
                const keepIds = new Set((group.length > 0
                    ? group
                    : [...eligible].sort(compareChildren).slice(0, 1)).map((t) => t.id));
                const vBatch = db().batch();
                for (const c of children) {
                    const st = String(c.data.status ?? '');
                    if (isTerminalChildStatus(st) || isActiveOrPastOfferChildStatus(st)) {
                        continue;
                    }
                    if (keepIds.has(c.id)) {
                        vBatch.update(db().collection('jobs').doc(c.id), {
                            visibleToNormalProviders: true,
                            customerApprovedForPublishing: true,
                            status: 'ready_for_offers',
                            offerStatus: 'waiting_offers',
                            customerActorKey: 'supertest:customer',
                            isProjectChild: true,
                            isTestData: true,
                            testRunId: parentRunId,
                            parentDiscoveryJobId: parentJobId,
                            projectId: String(c.data.projectId ?? parentProjectId),
                            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
                        });
                        repairs.push(`ensure_visibility:${c.id}`);
                        if (!repairedChildJobIds.includes(c.id))
                            repairedChildJobIds.push(c.id);
                    }
                    else {
                        vBatch.update(db().collection('jobs').doc(c.id), {
                            ...laterChildPatch(st),
                            visibleToNormalProviders: false,
                            customerApprovedForPublishing: false,
                            readyForCustomerApproval: false,
                            customerActorKey: 'supertest:customer',
                            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
                        });
                        repairs.push(`reblock_later:${c.id}`);
                    }
                }
                await vBatch.commit();
                eligible = children.filter((c) => keepIds.has(c.id));
            }
            const runId = parentRunId;
            eligibleIds = eligible.map((c) => c.id);
            await db()
                .collection('testRuns')
                .doc(runId)
                .set({
                currentStepId: 'first_child_published',
                currentExpectedRole: 'provider_normal',
                currentExpectedAction: 'Teklif Gönder',
                childJobIds: children.map((c) => c.id),
                eligibleChildJobId: eligibleIds[0] ?? null,
                eligibleChildJobIds: eligibleIds,
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            }, { merge: true });
            repairs.push('testRun_expected_provider_normal');
        } // end else !progressed
        console.log('REPAIR_STUCK_IMPLEMENTATION_WORKPLAN', {
            parentJobId,
            repairs,
            eligibleCount: eligible.length,
        });
        return {
            ok: true,
            parentJobId,
            repairs,
            childCount: children.length,
            eligibleChildJobIds: eligibleIds,
            expectedChildJobId: eligibleIds[0] ?? null,
            openedChildJobId: eligibleIds[0] ?? null,
            repairedDocumentPaths: repairedChildJobIds.map((id) => `jobs/${id}`),
            repairedChildJobIds,
            inheritedTestRunId: parentRunId,
            repairedFields: [
                'testRunId',
                'isTestData',
                'parentDiscoveryJobId',
                'projectId',
                'isProjectChild',
                'customerActorKey',
                'customerId',
            ],
            repairedActorKeys: ['supertest:customer'],
            skippedUnsafeDocuments: skippedUnsafe,
        };
    }
    // Model seçilmemişse müşteriye bırak
    if (!String(parent.customerExecutionModel ?? '').trim()) {
        await parentRef.update({
            status: 'execution_model_selection_pending',
            executionModelStatus: 'waiting_customer_selection',
            customerActionRequired: true,
            customerActionType: 'select_execution_model',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
        repairs.push('prompt_execution_model');
    }
    console.log('REPAIR_STUCK_IMPLEMENTATION_WORKPLAN', { parentJobId, repairs });
    return {
        ok: true,
        parentJobId,
        repairs,
        childCount: children.length,
        eligibleChildJobIds: [],
        repairedChildJobIds,
        inheritedTestRunId: parentRunId,
        repairedActorKeys: ['supertest:customer'],
        skippedUnsafeDocuments: skippedUnsafe,
    };
});
/**
 * Test-only: müşteri proje akışını onar (Aktif İşim / bağımlılık / teklif görünürlüğü).
 * Mevcut teklifleri silmez.
 */
exports.repairCustomerProjectFlow = (0, https_1.onCall)(async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const parentJobId = String(request.data?.parentJobId ?? '').trim();
    if (!parentJobId)
        throw new https_1.HttpsError('invalid-argument', 'parentJobId gerekli');
    const userSnap = await db().collection('users').doc(uid).get();
    const user = (userSnap.data() ?? {});
    const isAdmin = String(user.role ?? '') === 'admin' ||
        String(user.role ?? '') === 'staff' ||
        String(user.role ?? '') === 'super_admin' ||
        user.isSuperTestAccount === true;
    const parentRef = db().collection('jobs').doc(parentJobId);
    const parentSnap = await parentRef.get();
    if (!parentSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ana iş bulunamadı');
    const parent = parentSnap.data();
    if (String(parent.customerId ?? '') !== uid && !isAdmin) {
        throw new https_1.HttpsError('permission-denied', 'Yetki yok');
    }
    if (parent.isTestData !== true || !String(parent.testRunId ?? '').trim()) {
        throw new https_1.HttpsError('failed-precondition', 'Yalnızca izole test projeleri onarılabilir');
    }
    const report = (parent.discoveryReport ?? null);
    if (!report) {
        throw new https_1.HttpsError('failed-precondition', 'Keşif raporu yok');
    }
    const workPlan = report.workPlan && typeof report.workPlan === 'object'
        ? report.workPlan
        : null;
    const childrenSnap = await db()
        .collection('jobs')
        .where('parentDiscoveryJobId', '==', parentJobId)
        .get();
    const children = childrenSnap.docs.map((doc) => ({
        id: doc.id,
        data: doc.data(),
    }));
    const repairs = [];
    const repairedChildren = [];
    const blockedLater = [];
    const offersFound = [];
    const offersRelinked = [];
    const parentRunId = String(parent.testRunId).trim();
    // Teklifleri topla
    for (const child of children) {
        const offers = await db()
            .collection('offers')
            .where('jobId', '==', child.id)
            .get();
        for (const od of offers.docs) {
            const o = od.data();
            offersFound.push({
                offerId: od.id,
                jobId: child.id,
                providerId: o.providerId,
                status: o.status,
                createdAt: o.createdAt ?? null,
                testRunId: o.testRunId ?? null,
            });
            const patch = {};
            if (String(o.parentDiscoveryJobId ?? '') !== parentJobId) {
                patch.parentDiscoveryJobId = parentJobId;
            }
            if (String(o.projectId ?? '') !== parentJobId) {
                patch.projectId = parentJobId;
            }
            if (String(o.customerId ?? '') !== String(parent.customerId ?? '')) {
                patch.customerId = parent.customerId;
            }
            if (Object.keys(patch).length > 0) {
                patch.updatedAt = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
                await od.ref.set(patch, { merge: true });
                offersRelinked.push(od.id);
                repairs.push(`offer_relink:${od.id}`);
            }
        }
    }
    // phase/sequence/scope/bağımlılık onarımı
    const batch = db().batch();
    for (const child of children) {
        const derived = deriveIndexesFromWorkPlan(child.data, workPlan);
        const patch = {
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        };
        let changed = false;
        if (typeof child.data.phaseIndex !== 'number' && typeof derived.phaseIndex === 'number') {
            patch.phaseIndex = derived.phaseIndex;
            changed = true;
            repairs.push(`phaseIndex:${child.id}`);
        }
        if (typeof child.data.sequenceIndex !== 'number' && typeof derived.sequenceIndex === 'number') {
            patch.sequenceIndex = derived.sequenceIndex;
            changed = true;
            repairs.push(`sequenceIndex:${child.id}`);
        }
        if (child.data.canStartInParallel == null && derived.canStartInParallel != null) {
            patch.canStartInParallel = derived.canStartInParallel;
            changed = true;
        }
        if (!child.data.scope || typeof child.data.scope !== 'object') {
            const tradeKey = String(child.data.requiredTrade ?? child.data.tradeKey ?? '');
            const drafts = Array.isArray(workPlan?.childJobDrafts)
                ? workPlan.childJobDrafts
                : [];
            const draftRow = drafts.find((d) => String(d.tradeKey ?? '') === tradeKey);
            const synthetic = {
                tradeKey,
                tradeId: String(child.data.requiredTradeId ?? tradeKey),
                categoryName: String(child.data.categoryName ?? child.data.category ?? 'İş'),
                serviceName: String(child.data.serviceName ?? child.data.categoryName ?? 'İş'),
                categoryId: String(child.data.categoryId ?? ''),
                serviceId: String(child.data.serviceId ?? ''),
                phaseIndex: typeof child.data.phaseIndex === 'number'
                    ? child.data.phaseIndex
                    : (derived.phaseIndex ?? 0),
                sequenceIndex: typeof child.data.sequenceIndex === 'number'
                    ? child.data.sequenceIndex
                    : (derived.sequenceIndex ?? 0),
                dependsOnPhaseIndex: draftRow?.dependsOnPhaseIndex != null
                    ? Number(draftRow.dependsOnPhaseIndex)
                    : null,
                dependsOnTradeIds: Array.isArray(draftRow?.dependsOnTradeIds)
                    ? draftRow.dependsOnTradeIds.map((v) => String(v))
                    : Array.isArray(child.data.dependencyJobIds)
                        ? []
                        : [],
                canStartInParallel: child.data.canStartInParallel === true,
                description: String(child.data.description ?? ''),
                priority: 1,
                catalogResolved: child.data.catalogResolved !== false,
            };
            patch.scope = buildChildScopeFromReport(synthetic, report);
            patch.scopeSummary = String(child.data.scopeSummary ??
                (synthetic.description ||
                    `${synthetic.categoryName} kapsamında çalışma`));
            // Title iyileştirme — jenerik trade başlığını paket başlığına çevir
            const niceTitle = workPackageTitleFromDraft(synthetic, report);
            if (niceTitle) {
                patch.title = niceTitle;
            }
            changed = true;
            repairs.push(`scope:${child.id}`);
        }
        const offerCountSnap = await db()
            .collection('offers')
            .where('jobId', '==', child.id)
            .get();
        const realCount = offerCountSnap.size;
        if (Number(child.data.offerCount ?? 0) !== realCount) {
            patch.offerCount = realCount;
            changed = true;
            repairs.push(`offerCount:${child.id}=${realCount}`);
        }
        if (realCount > 0 && String(child.data.offerStatus ?? '') === 'waiting_offers') {
            patch.offerStatus = 'offers_received';
            if (['ready_for_offers', 'open', 'waiting_offers'].includes(String(child.data.status ?? ''))) {
                patch.status = 'offer_received';
            }
            changed = true;
        }
        if (changed) {
            batch.update(db().collection('jobs').doc(child.id), patch);
            repairedChildren.push(child.id);
            child.data = { ...child.data, ...patch };
        }
    }
    await batch.commit();
    // Yeniden yükle
    const refreshed = (await db().collection('jobs').where('parentDiscoveryJobId', '==', parentJobId).get()).docs.map((doc) => ({ id: doc.id, data: doc.data() }));
    // Premature publish: bağımlılığı tamamlanmamış yayınlı çocukları gizle (teklifler kalır)
    const hideBatch = db().batch();
    for (const child of refreshed) {
        const st = String(child.data.status ?? '');
        const depsOk = await depsSatisfied(child.data, new Map(refreshed.map((c) => [c.id, c.data])));
        const published = child.data.visibleToNormalProviders === true ||
            child.data.customerApprovedForPublishing === true ||
            st === 'ready_for_offers' ||
            st === 'offer_received';
        if (!depsOk && published && !isTerminalChildStatus(st)) {
            const hasOffers = Number(child.data.offerCount ?? 0) > 0 || st === 'offer_received';
            hideBatch.update(db().collection('jobs').doc(child.id), {
                visibleToNormalProviders: false,
                customerApprovedForPublishing: false,
                readyForCustomerApproval: false,
                dependencyBlockedOffers: hasOffers,
                // Teklifleri koru — premature teklif silinmez
                status: hasOffers ? 'offer_received' : 'waiting_dependency',
                offerStatus: hasOffers ? 'offers_received' : 'waiting_dependency',
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            });
            blockedLater.push(child.id);
            repairs.push(`unpublish_blocked:${child.id}`);
        }
    }
    await hideBatch.commit();
    const afterHide = (await db().collection('jobs').where('parentDiscoveryJobId', '==', parentJobId).get()).docs.map((doc) => ({ id: doc.id, data: doc.data() }));
    const { group } = await findFirstEligibleChildGroup(afterHide, workPlan);
    // Aktif: yayınlı/hot veya ilk eligible
    let activeIds = afterHide
        .filter((c) => {
        const st = String(c.data.status ?? '');
        return (c.data.visibleToNormalProviders === true &&
            (st === 'ready_for_offers' ||
                st === 'offer_received' ||
                st === 'payment_pending' ||
                st === 'offer_accepted' ||
                st === 'provider_on_the_way' ||
                st === 'work_started' ||
                st === 'otp_pending'));
    })
        .sort(compareChildren)
        .map((c) => c.id);
    if (activeIds.length === 0 && group.length > 0) {
        const readyBatch = db().batch();
        for (const g of group) {
            readyBatch.update(db().collection('jobs').doc(g.id), {
                ...firstEligibleChildPatch(g.data),
                ...(Object.keys(g.patch).length ? g.patch : {}),
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            });
            repairs.push(`ready_for_approval:${g.id}`);
        }
        // Diğerlerini waiting_dependency
        const gIds = new Set(group.map((g) => g.id));
        for (const c of afterHide) {
            if (gIds.has(c.id) || isTerminalChildStatus(String(c.data.status ?? '')))
                continue;
            readyBatch.update(db().collection('jobs').doc(c.id), laterChildPatch(String(c.data.status ?? '')));
        }
        await readyBatch.commit();
        activeIds = group.map((g) => g.id);
    }
    const completedCount = afterHide.filter((c) => isTerminalChildStatus(String(c.data.status ?? ''))).length;
    const total = afterHide.length || 1;
    const progress = Math.round((completedCount / total) * 100);
    const activeChildJobId = activeIds[0] ?? null;
    const nextChild = afterHide
        .filter((c) => !activeIds.includes(c.id) && !isTerminalChildStatus(String(c.data.status ?? '')))
        .sort(compareChildren)[0];
    let customerActionType = 'none';
    let customerActionRequired = false;
    if (activeChildJobId) {
        const active = afterHide.find((c) => c.id === activeChildJobId);
        const st = String(active?.data.status ?? '');
        const offerCount = Number(active?.data.offerCount ?? 0);
        if (st === 'waiting_customer_publish_approval' || st === 'draft_waiting_customer_approval') {
            customerActionType = 'approve_first_workplan_jobs';
            customerActionRequired = true;
        }
        else if (offerCount > 0 || st === 'offer_received') {
            customerActionType = 'review_child_offers';
            customerActionRequired = true;
        }
        else if (st === 'payment_pending') {
            customerActionType = 'complete_payment';
            customerActionRequired = true;
        }
        else if (st === 'ready_for_offers') {
            customerActionType = 'none';
            customerActionRequired = false;
        }
    }
    await parentRef.update({
        activeChildJobId,
        activeParallelGroupIds: activeIds,
        nextChildJobId: nextChild?.id ?? null,
        completedChildCount: completedCount,
        totalRequiredChildCount: total,
        progressPercent: progress,
        customerActionRequired,
        customerActionType,
        childJobIds: afterHide.map((c) => c.id),
        requestType: 'project',
        requiresProject: true,
        projectTitle: resolveParentProjectTitle(parent, report, afterHide.length),
        title: (() => {
            const current = String(parent.title ?? '');
            if (isTradeOnlyTitle(current)) {
                return resolveParentProjectTitle(parent, report, afterHide.length);
            }
            return current;
        })(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    repairs.push('parent_orchestration_fields');
    repairs.push('parent_project_title');
    const activeChild = afterHide.find((c) => c.id === activeChildJobId);
    console.log('REPAIR_CUSTOMER_PROJECT_FLOW', {
        parentJobId,
        activeChildJobId,
        repairs: repairs.length,
    });
    return {
        ok: true,
        parentJobId,
        trueActiveChildId: activeChildJobId,
        trueActiveChildTitle: activeChild
            ? String(activeChild.data.requiredTradeName ?? activeChild.data.categoryName ?? activeChild.data.title ?? '')
            : null,
        repairedChildren,
        blockedLaterChildren: blockedLater,
        offersFound,
        offersRelinked,
        nextCustomerAction: customerActionType,
        repairs,
    };
});
/** Müşteri alt iş kapsamını onaylar (yayınlamaz). */
exports.approveChildJobScope = (0, https_1.onCall)(async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const childJobId = String(request.data?.childJobId ?? '').trim();
    if (!childJobId)
        throw new https_1.HttpsError('invalid-argument', 'childJobId gerekli');
    const ref = db().collection('jobs').doc(childJobId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const data = snap.data();
    if (String(data.customerId ?? '') !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Yetki yok');
    }
    await ref.update({
        scopeApprovedByCustomer: true,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    return { ok: true, childJobId };
});
