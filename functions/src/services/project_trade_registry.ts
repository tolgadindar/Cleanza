/**
 * Minimal project-trade registry for Phase 04 discovery workplan compile.
 * Full catalog sync remains owned by Phase 01 / later package phases.
 */

import { normalizeTr } from '../marketplace/text_normalize';

export type ProjectTradeDefinition = {
  tradeId: string;
  displayName: string;
  serviceId: string;
  categoryId: string;
  categoryName: string;
  defaultPhase: number;
  sortOrder: number;
  aliases: string[];
  isActive: boolean;
  isProjectTrade: boolean;
  supportsDiscoveryProjects: boolean;
  supportsStepByStep: boolean;
  supportsTeamMode: boolean;
  individualProviderEligible: boolean;
  teamEligible: boolean;
  specialDocumentRequired: boolean;
  providerType: string;
};

const FALLBACK: ProjectTradeDefinition = {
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

export function resolveProjectTrade(raw: string): ProjectTradeDefinition {
  const key = normalizeTr(String(raw ?? '')).trim();
  if (!key) return FALLBACK;
  return {
    ...FALLBACK,
    tradeId: key.replace(/\s+/g, '_').slice(0, 48) || FALLBACK.tradeId,
    displayName: String(raw ?? FALLBACK.displayName).trim() || FALLBACK.displayName,
    aliases: [...FALLBACK.aliases, key],
  };
}

export function resolveCatalogForTrade(trade: ProjectTradeDefinition): {
  categoryId: string;
  serviceId: string;
  categoryName: string;
  serviceName: string;
} {
  return {
    categoryId: trade.categoryId,
    serviceId: trade.serviceId,
    categoryName: trade.categoryName,
    serviceName: trade.displayName,
  };
}

export function allProjectTrades(): ProjectTradeDefinition[] {
  return [FALLBACK];
}
