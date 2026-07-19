"use strict";
/**
 * Minimal project-trade registry for Phase 04 discovery workplan compile.
 * Full catalog sync remains owned by Phase 01 / later package phases.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveProjectTrade = resolveProjectTrade;
exports.resolveCatalogForTrade = resolveCatalogForTrade;
exports.allProjectTrades = allProjectTrades;
const text_normalize_1 = require("../marketplace/text_normalize");
const FALLBACK = {
    tradeId: 'general_trade',
    displayName: 'Genel İş Kalemi',
    serviceId: 'general',
    categoryId: 'general',
    categoryName: 'Genel',
    defaultPhase: 1,
    sortOrder: 100,
    aliases: ['genel', 'tadilat', 'banyo'],
    isActive: true,
    isProjectTrade: true,
    supportsDiscoveryProjects: true,
    supportsStepByStep: true,
    supportsTeamMode: true,
    individualProviderEligible: true,
    teamEligible: true,
    specialDocumentRequired: false,
    providerType: 'provider_normal',
};
function resolveProjectTrade(raw) {
    const key = (0, text_normalize_1.normalizeTr)(String(raw ?? '')).trim();
    if (!key)
        return FALLBACK;
    return {
        ...FALLBACK,
        tradeId: key.replace(/\s+/g, '_').slice(0, 48) || FALLBACK.tradeId,
        displayName: String(raw ?? FALLBACK.displayName).trim() || FALLBACK.displayName,
        aliases: [...FALLBACK.aliases, key],
    };
}
function resolveCatalogForTrade(trade) {
    return {
        categoryId: trade.categoryId,
        serviceId: trade.serviceId,
        categoryName: trade.categoryName,
        serviceName: trade.displayName,
    };
}
function allProjectTrades() {
    return [FALLBACK];
}
