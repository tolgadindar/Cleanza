"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.evaluatePilotReadinessChecks = evaluatePilotReadinessChecks;
exports.canAutoActivatePilot = canAutoActivatePilot;
/**
 * Phase 18 — İzmir pilot readiness evaluation (advisory only).
 */
const market_location_policy_1 = require("../admin/market_location_policy");
function evaluatePilotReadinessChecks(ctx) {
    const checks = [
        mk('districts', 'Etkin ilçeler', ctx.enabledDistricts >= 1 ? 'ready' : 'blocked', `${ctx.enabledDistricts} ilçe`),
        mk('providers', 'Onaylı usta', ctx.activeProviders >= 3 ? 'ready' : ctx.activeProviders >= 1 ? 'warning' : 'blocked', `${ctx.activeProviders} usta`),
        mk('categories', 'Kategori kapsamı', ctx.categoryCoverage >= 3 ? 'ready' : 'warning', `${ctx.categoryCoverage} kategori`),
        mk('academy', 'Akademi uyumu', ctx.academyCompliantProviders >= ctx.activeProviders && ctx.activeProviders > 0 ? 'ready' : 'warning', `${ctx.academyCompliantProviders}/${ctx.activeProviders}`),
        mk('scheduling', 'Takvim hazırlığı', ctx.schedulingReady ? 'ready' : 'warning', ctx.schedulingReady ? 'OK' : 'Eksik'),
        mk('payment', 'iyzico Sandbox', ctx.paymentSandboxReady ? 'ready' : 'blocked', ctx.paymentSandboxReady ? 'PASS' : 'Eksik'),
        mk('disputes', 'Uyuşmazlık akışı', ctx.disputeReady ? 'ready' : 'warning', ctx.disputeReady ? 'OK' : 'Test gerekli'),
        mk('pricing', 'Fiyat tahmini', ctx.pricingReady ? 'ready' : 'warning', ctx.pricingReady ? 'OK' : 'Eksik'),
        mk('ai', 'AI asistan', ctx.aiReady ? 'ready' : 'warning', ctx.aiReady ? 'OK' : 'Eksik'),
        mk('moderation', 'Moderasyon', ctx.moderationReady ? 'ready' : 'warning', ctx.moderationReady ? 'OK' : 'Eksik'),
        mk('clean_jobs', 'İlk 20 temiz iş', ctx.cleanJobsCompleted >= market_location_policy_1.IZMIR_PILOT_TARGET ? 'ready' : 'warning', `${ctx.cleanJobsCompleted}/${market_location_policy_1.IZMIR_PILOT_TARGET}`),
        mk('p0', 'Kritik açık sorun', ctx.criticalOpenIssues === 0 ? 'ready' : 'blocked', `${ctx.criticalOpenIssues} P0`),
    ];
    let blockedCount = 0;
    let warningCount = 0;
    for (const c of checks) {
        if (c.status === 'blocked')
            blockedCount += 1;
        if (c.status === 'warning')
            warningCount += 1;
    }
    let overall = 'ready';
    if (blockedCount > 0)
        overall = 'blocked';
    else if (warningCount > 0)
        overall = 'warning';
    return { checks, overall, blockedCount, warningCount };
}
function mk(checkId, label, status, detail) {
    return { checkId, label, status, detail };
}
function canAutoActivatePilot() {
    return false;
}
