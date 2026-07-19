/**
 * Kanonik proje iş kalemleri — Dart ProjectTradeRegistry ile uyumlu.
 */

import { normalizeTr } from '../marketplace/text_normalize';
import { resolveServiceConfig, allServices } from './service_catalog';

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

function trade(
  partial: Omit<
    ProjectTradeDefinition,
    | 'isActive'
    | 'isProjectTrade'
    | 'supportsDiscoveryProjects'
    | 'supportsStepByStep'
    | 'supportsTeamMode'
    | 'individualProviderEligible'
    | 'teamEligible'
    | 'specialDocumentRequired'
    | 'providerType'
  > &
    Partial<ProjectTradeDefinition>,
): ProjectTradeDefinition {
  return {
    isActive: true,
    isProjectTrade: true,
    supportsDiscoveryProjects: true,
    supportsStepByStep: true,
    supportsTeamMode: true,
    individualProviderEligible: true,
    teamEligible: true,
    specialDocumentRequired: false,
    providerType: 'provider_normal',
    ...partial,
  };
}

export const PROJECT_TRADES: ProjectTradeDefinition[] = [
  trade({
    tradeId: 'demolition_removal',
    displayName: 'Kırım / Söküm',
    serviceId: 'kirim_sokum',
    categoryId: 'kirim_sokum',
    categoryName: 'Kırım / Söküm',
    defaultPhase: 0,
    sortOrder: 10,
    aliases: ['kirim', 'sokum', 'kirim / sokum', 'kirim/sokum', 'yikim', 'sokum isleri', 'needs_demolition', 'demolition', 'demolition_removal', 'kirim_sokum'],
  }),
  trade({
    tradeId: 'debris_transport',
    displayName: 'Moloz / Nakliye',
    serviceId: 'moloz_nakliye',
    categoryId: 'moloz_nakliye',
    categoryName: 'Moloz / Nakliye',
    defaultPhase: 1,
    sortOrder: 20,
    aliases: [
      'moloz',
      'moloz tasima',
      'moloz/nakliye',
      'moloz / nakliye',
      'hafriyat',
      'nakliye',
      'needs_hauling',
      'moloz / nakliye destek',
      'removal',
      'debris_removal',
      'waste_removal',
      'moloz_nakliye',
      'moloz_tahliye',
    ],
  }),
  trade({
    tradeId: 'electrical_infrastructure',
    displayName: 'Elektrik Altyapısı',
    serviceId: 'elektrik',
    categoryId: 'elektrik',
    categoryName: 'Elektrik',
    defaultPhase: 2,
    sortOrder: 30,
    aliases: ['elektrik', 'elektrik altyapisi', 'elektrik tesisat', 'needs_electrical'],
  }),
  trade({
    tradeId: 'plumbing_infrastructure',
    displayName: 'Su Tesisatı Altyapısı',
    serviceId: 'su_tesisati',
    categoryId: 'su_tesisati',
    categoryName: 'Su Tesisatı',
    defaultPhase: 2,
    sortOrder: 40,
    aliases: [
      'su tesisati',
      'tesisat',
      'su tesisati altyapisi',
      'needs_plumbing',
      'plumbing',
      'plumbing_infrastructure',
      'su_tesisati',
    ],
  }),
  trade({
    tradeId: 'waterproofing',
    displayName: 'Su Yalıtımı',
    serviceId: 'su_yalitimi',
    categoryId: 'su_yalitimi',
    categoryName: 'Su Yalıtımı',
    defaultPhase: 3,
    sortOrder: 50,
    aliases: ['su izolasyonu', 'izolasyon', 'su yalitimi', 'yalitim', 'membran', 'needs_waterproofing'],
  }),
  trade({
    tradeId: 'rough_plaster',
    displayName: 'Alçı / Sıva',
    serviceId: 'alci_siva',
    categoryId: 'alci_siva',
    categoryName: 'Alçı / Sıva',
    defaultPhase: 4,
    sortOrder: 60,
    aliases: ['alci', 'siva', 'alci / siva', 'alci siva', 'needs_masonry'],
  }),
  trade({
    tradeId: 'screed_floor_preparation',
    displayName: 'Şap / Zemin Hazırlığı',
    serviceId: 'sap_zemin',
    categoryId: 'sap_zemin',
    categoryName: 'Şap / Zemin Hazırlığı',
    defaultPhase: 4,
    sortOrder: 65,
    aliases: ['sap', 'zemin', 'sap / zemin', 'zemin hazirlik', 'needs_screed'],
  }),
  trade({
    tradeId: 'tile_ceramic',
    displayName: 'Fayans / Seramik',
    serviceId: 'fayans_seramik',
    categoryId: 'fayans_seramik',
    categoryName: 'Fayans / Seramik',
    defaultPhase: 5,
    sortOrder: 70,
    aliases: [
      'fayans',
      'seramik',
      'fayans / seramik',
      'needs_tile',
      'tiling',
      'tile',
      'tile_ceramic',
      'fayans_seramik',
    ],
  }),
  trade({
    tradeId: 'painting_finishing',
    displayName: 'Boya / Final Uygulama',
    serviceId: 'boya_badana',
    categoryId: 'boya_badana',
    categoryName: 'Boya Badana',
    defaultPhase: 6,
    sortOrder: 80,
    aliases: ['boya', 'badana', 'boya badana', 'boya / final', 'dis cephe', 'needs_paint'],
  }),
  trade({
    tradeId: 'carpentry_cabinet',
    displayName: 'Marangoz / Dolap',
    serviceId: 'marangoz_dolap',
    categoryId: 'marangoz_dolap',
    categoryName: 'Marangoz / Dolap',
    defaultPhase: 7,
    sortOrder: 90,
    aliases: ['marangoz', 'dolap', 'marangoz / dolap', 'mobilya', 'needs_carpentry'],
  }),
  trade({
    tradeId: 'installation_assembly',
    displayName: 'Montaj',
    serviceId: 'montaj',
    categoryId: 'montaj',
    categoryName: 'Montaj',
    defaultPhase: 7,
    sortOrder: 100,
    aliases: ['montaj', 'cam balkon', 'needs_glazing', 'assembly'],
  }),
  trade({
    tradeId: 'post_construction_cleaning',
    displayName: 'İnşaat Sonrası Temizlik',
    serviceId: 'temizlik',
    categoryId: 'temizlik',
    categoryName: 'Temizlik',
    defaultPhase: 8,
    sortOrder: 110,
    aliases: [
      'temizlik',
      'final temizlik',
      'insaat sonrasi temizlik',
      'post construction',
      'needs_cleaning',
    ],
  }),
];

function normalizeKey(raw?: unknown): string {
  return normalizeTr(String(raw ?? ''))
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function byTradeId(tradeId?: unknown): ProjectTradeDefinition | null {
  const id = String(tradeId ?? '').trim();
  if (!id) return null;
  return PROJECT_TRADES.find((t) => t.tradeId === id) ?? null;
}

export function resolveProjectTrade(raw?: unknown): ProjectTradeDefinition | null {
  const n = normalizeKey(raw);
  if (!n) return null;

  for (const t of PROJECT_TRADES) {
    if (normalizeKey(t.tradeId) === n) return t;
    if (normalizeKey(t.displayName) === n) return t;
    if (normalizeKey(t.serviceId) === n) return t;
    if (normalizeKey(t.categoryName) === n) return t;
    for (const a of t.aliases) {
      if (normalizeKey(a) === n) return t;
    }
  }

  for (const t of PROJECT_TRADES) {
    for (const a of t.aliases) {
      const an = normalizeKey(a);
      if (an.length >= 4 && (n.includes(an) || an.includes(n))) return t;
    }
    const dn = normalizeKey(t.displayName);
    if (dn.length >= 4 && (n.includes(dn) || dn.includes(n))) return t;
  }
  return null;
}

export function normalizeToTradeId(raw?: unknown): string | null {
  return resolveProjectTrade(raw)?.tradeId ?? null;
}

export function resolveCatalogForTrade(trade: ProjectTradeDefinition) {
  return (
    resolveServiceConfig({ serviceId: trade.serviceId, serviceName: trade.displayName }) ??
    allServices().find((s) => s.serviceId === trade.serviceId) ??
    null
  );
}

export function allActiveProjectTrades(): ProjectTradeDefinition[] {
  return PROJECT_TRADES.filter((t) => t.isActive && t.isProjectTrade);
}

export function allActiveTradeIds(): string[] {
  return allActiveProjectTrades().map((t) => t.tradeId);
}

export function allActiveServiceIds(): string[] {
  return Array.from(new Set(allActiveProjectTrades().map((t) => t.serviceId)));
}

export function allActiveCategoryIds(): string[] {
  return Array.from(new Set(allActiveProjectTrades().map((t) => t.categoryId)));
}
