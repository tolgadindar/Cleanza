"use strict";
/**
 * Phase 04 stub — team package integration is Phase 07.
 * Dynamic import from discovery_workplan team-mode branch.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadCanonicalWorkPackages = loadCanonicalWorkPackages;
exports.buildWorkPackageSnapshot = buildWorkPackageSnapshot;
exports.buildPhaseSnapshot = buildPhaseSnapshot;
exports.buildDependencySnapshot = buildDependencySnapshot;
exports.requiredTradesFromWorkPackages = requiredTradesFromWorkPackages;
async function loadCanonicalWorkPackages(_parentJobId) {
    return [];
}
function buildWorkPackageSnapshot(children) {
    return children.map((c) => ({
        workPackageId: c.id,
        tradeKey: c.tradeKey ?? null,
        status: c.status ?? 'draft',
    }));
}
function buildPhaseSnapshot(children) {
    const phases = new Map();
    for (const c of children) {
        const phaseId = String(c.phaseId ?? `phase_${c.phaseIndex ?? 1}`);
        if (!phases.has(phaseId)) {
            phases.set(phaseId, {
                phaseId,
                phaseIndex: Number(c.phaseIndex ?? 1),
            });
        }
    }
    return [...phases.values()];
}
function buildDependencySnapshot(children) {
    return children.map((c) => ({
        workPackageId: c.id,
        dependsOn: [],
    }));
}
function requiredTradesFromWorkPackages(children) {
    return [
        ...new Set(children
            .map((c) => String(c.tradeKey ?? '').trim())
            .filter((t) => t.length > 0)),
    ];
}
