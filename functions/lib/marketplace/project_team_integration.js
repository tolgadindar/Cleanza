"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadCanonicalWorkPackages = loadCanonicalWorkPackages;
exports.pickWorkPackageTradeToken = pickWorkPackageTradeToken;
exports.buildWorkPackageSnapshot = buildWorkPackageSnapshot;
exports.buildPhaseSnapshot = buildPhaseSnapshot;
exports.buildDependencySnapshot = buildDependencySnapshot;
exports.requiredTradesFromWorkPackages = requiredTradesFromWorkPackages;
exports.groupWorkPackagesIntoMilestonePlan = groupWorkPackagesIntoMilestonePlan;
exports.stampTeamOwnershipOnWorkPackages = stampTeamOwnershipOnWorkPackages;
exports.syncCanonicalWorkPackageFromAssignment = syncCanonicalWorkPackageFromAssignment;
exports.progressFromCanonicalWorkPackages = progressFromCanonicalWorkPackages;
exports.markIncludedWorkPackagesCompleted = markIncludedWorkPackagesCompleted;
/**
 * Canonical project ↔ team execution bridge.
 * Parent job = project. Child jobs = work packages.
 * teamProjects / milestones / assignments attach to those IDs — they do not replace them.
 */
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const service_catalog_id_resolver_1 = require("../services/service_catalog_id_resolver");
const db = () => (0, admin_sdk_1.adminFirestore)();
async function loadCanonicalWorkPackages(parentJobId) {
    const snap = await db()
        .collection('jobs')
        .where('parentDiscoveryJobId', '==', parentJobId)
        .get();
    const rows = snap.docs.map((d) => ({
        id: d.id,
        data: d.data(),
    }));
    rows.sort((a, b) => {
        const pa = Number(a.data.phaseIndex ?? 999);
        const pb = Number(b.data.phaseIndex ?? 999);
        if (pa !== pb)
            return pa - pb;
        return Number(a.data.sequenceIndex ?? 999) - Number(b.data.sequenceIndex ?? 999);
    });
    return rows;
}
/** Prefer explicit trade tokens; skip placeholder catalog ids like `general`. */
function pickWorkPackageTradeToken(data) {
    const candidates = [
        data.requiredTradeId,
        data.requiredTrade,
        data.tradeKey,
        data.tradeId,
        data.serviceId,
        data.categoryId,
        data.requiredTradeName,
        data.categoryName,
        data.serviceName,
    ];
    for (const cand of candidates) {
        const s = String(cand ?? '').trim();
        if (!s)
            continue;
        const lower = s.toLowerCase();
        if (lower === 'general' || lower === 'general_trade')
            continue;
        return s;
    }
    return '';
}
function buildWorkPackageSnapshot(children) {
    return children.map((c) => {
        const rawTrade = pickWorkPackageTradeToken(c.data);
        const serviceId = (0, service_catalog_id_resolver_1.resolveCanonicalServiceId)(rawTrade);
        return {
            workPackageId: c.id,
            title: String(c.data.title ?? c.data.requiredTradeName ?? 'İş paketi'),
            categoryId: serviceId ?? c.data.categoryId ?? c.data.serviceId ?? null,
            subcategoryId: c.data.subcategoryId ?? null,
            serviceId: serviceId ?? c.data.serviceId ?? null,
            requiredTrade: serviceId ?? c.data.requiredTrade ?? null,
            requiredTradeName: serviceId
                ? (0, service_catalog_id_resolver_1.displayNameTr)(serviceId)
                : c.data.requiredTradeName ?? null,
            phaseIndex: Number(c.data.phaseIndex ?? 0),
            sequenceIndex: Number(c.data.sequenceIndex ?? 0),
            phaseId: c.data.phaseId ?? `phase_${c.data.phaseIndex ?? 0}`,
            scopeSummary: c.data.scopeSummary ??
                c.data.workDescription ??
                c.data.description ??
                null,
            dependencyWorkPackageIds: Array.isArray(c.data.dependencyJobIds)
                ? c.data.dependencyJobIds
                : Array.isArray(c.data.dependencyWorkPackageIds)
                    ? c.data.dependencyWorkPackageIds
                    : [],
            quantities: c.data.quantities ?? c.data.measurementValues ?? null,
            measurementUnits: c.data.measurementUnits ?? c.data.quantityUnit ?? null,
            risks: c.data.risks ?? null,
            estimatedDuration: c.data.estimatedDuration ?? null,
        };
    });
}
function buildPhaseSnapshot(children) {
    const byPhase = new Map();
    for (const c of children) {
        const p = Number(c.data.phaseIndex ?? 0);
        const list = byPhase.get(p) ?? [];
        list.push(c);
        byPhase.set(p, list);
    }
    return Array.from(byPhase.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([phaseIndex, pkgs]) => ({
        phaseId: `phase_${phaseIndex}`,
        phaseIndex,
        title: String(pkgs[0]?.data.phaseTitle ?? `Aşama ${phaseIndex + 1}`),
        workPackageIds: pkgs.map((p) => p.id),
    }));
}
function buildDependencySnapshot(children) {
    return children.map((c) => ({
        workPackageId: c.id,
        dependencyWorkPackageIds: Array.isArray(c.data.dependencyJobIds)
            ? c.data.dependencyJobIds.map(String)
            : [],
    }));
}
function requiredTradesFromWorkPackages(children) {
    const raw = children.map((c) => pickWorkPackageTradeToken(c.data)).filter(Boolean);
    const canonical = (0, service_catalog_id_resolver_1.normalizeRequirementList)(raw);
    return canonical.length > 0 ? canonical : Array.from(new Set(raw));
}
/** Group sorted WPs into milestone buckets by phaseIndex (financial groups). */
function groupWorkPackagesIntoMilestonePlan(children) {
    if (children.length === 0) {
        return [
            {
                title: 'Proje uygulaması',
                phaseIndex: 0,
                includedWorkPackageIds: [],
                percentage: 100,
                canStartInParallel: false,
                requiredCategoryIds: [],
            },
        ];
    }
    const byPhase = new Map();
    for (const c of children) {
        const p = Number(c.data.phaseIndex ?? 0);
        const list = byPhase.get(p) ?? [];
        list.push(c);
        byPhase.set(p, list);
    }
    const phases = Array.from(byPhase.entries()).sort((a, b) => a[0] - b[0]);
    const n = phases.length;
    const base = Math.floor(100 / n);
    let rem = 100 - base * n;
    return phases.map(([phaseIndex, pkgs], i) => {
        const pct = base + (i < rem ? 1 : 0);
        const trades = pkgs
            .map((p) => String(p.data.requiredTrade ?? p.data.categoryId ?? '').trim())
            .filter(Boolean);
        return {
            title: String(pkgs[0]?.data.phaseTitle ??
                pkgs[0]?.data.title ??
                `Aşama ${phaseIndex + 1}`),
            phaseIndex,
            includedWorkPackageIds: pkgs.map((p) => p.id),
            percentage: pct,
            canStartInParallel: pkgs.every((p) => p.data.canStartInParallel === true),
            requiredCategoryIds: Array.from(new Set(trades)),
        };
    });
}
async function stampTeamOwnershipOnWorkPackages(params) {
    const batch = db().batch();
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    for (const wpId of params.includedWorkPackageIds) {
        batch.set(db().collection('jobs').doc(wpId), {
            projectId: params.parentJobId,
            parentJobId: params.parentJobId,
            executionOwnerType: 'team',
            executionOwnerId: params.teamId,
            assignedTeamId: params.teamId,
            teamProjectId: params.teamProjectId,
            visibleToNormalProviders: false,
            visibleToTeams: false,
            updatedAt: now,
        }, { merge: true });
    }
    await batch.commit();
}
async function syncCanonicalWorkPackageFromAssignment(params) {
    const wpId = String(params.workPackageId ?? '').trim();
    if (!wpId)
        return;
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    await db()
        .collection('jobs')
        .doc(wpId)
        .set({
        projectId: params.parentJobId,
        parentJobId: params.parentJobId,
        teamProjectId: params.teamProjectId,
        assignedTeamId: params.teamId,
        executionOwnerType: 'team',
        executionOwnerId: params.teamId,
        status: params.status,
        firestoreStatus: params.status,
        ...params.extra,
        updatedAt: now,
    }, { merge: true });
}
async function progressFromCanonicalWorkPackages(parentJobId) {
    const children = await loadCanonicalWorkPackages(parentJobId);
    const total = children.length || 1;
    const completed = children.filter((c) => {
        const st = String(c.data.status ?? '').toLowerCase();
        return (st === 'completed' ||
            st === 'job_completed' ||
            st === 'customer_approved' ||
            c.data.customerAcceptanceStatus === 'accepted');
    }).length;
    return {
        completed,
        total: children.length,
        percent: Math.round((completed / total) * 100),
    };
}
async function markIncludedWorkPackagesCompleted(includedWorkPackageIds) {
    if (!includedWorkPackageIds.length)
        return;
    const batch = db().batch();
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    for (const id of includedWorkPackageIds) {
        batch.set(db().collection('jobs').doc(id), {
            status: 'completed',
            customerAcceptanceStatus: 'accepted',
            completedAt: now,
            updatedAt: now,
        }, { merge: true });
    }
    await batch.commit();
}
