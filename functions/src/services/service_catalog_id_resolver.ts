/**
 * Legacy alias / display-label → canonical catalog service IDs.
 * Mirrors Dart ServiceCatalogIdResolver.
 */
import {
  allActiveProjectTrades,
  resolveProjectTrade,
} from './project_trade_registry';
import { normalizeTr } from '../marketplace/text_normalize';

const EXTRA_ALIASES: Record<string, string> = {
  demolition: 'kirim_sokum',
  demolition_work: 'kirim_sokum',
  demolition_removal: 'kirim_sokum',
  kirim_sokum: 'kirim_sokum',
  removal: 'moloz_nakliye',
  debris_removal: 'moloz_nakliye',
  waste_removal: 'moloz_nakliye',
  debris_transport: 'moloz_nakliye',
  moloz_nakliye: 'moloz_nakliye',
  moloz_tahliye: 'moloz_nakliye',
  electrical: 'elektrik',
  electricity: 'elektrik',
  electrical_infrastructure: 'elektrik',
  elektrik: 'elektrik',
  plumbing: 'su_tesisati',
  plumbing_infrastructure: 'su_tesisati',
  tesisat: 'su_tesisati',
  su_tesisati: 'su_tesisati',
  waterproofing: 'su_yalitimi',
  su_yalitimi: 'su_yalitimi',
  tile: 'fayans_seramik',
  tiling: 'fayans_seramik',
  ceramic: 'fayans_seramik',
  tile_ceramic: 'fayans_seramik',
  fayans: 'fayans_seramik',
  fayans_seramik: 'fayans_seramik',
  rough_plaster: 'alci_siva',
  screed_floor_preparation: 'sap_zemin',
  painting_finishing: 'boya_badana',
  installation: 'montaj',
  assembly: 'montaj',
  montaj: 'montaj',
  cleaning: 'temizlik',
  post_construction_cleaning: 'temizlik',
  temizlik: 'temizlik',
};

function normalizeKey(raw?: unknown): string {
  return normalizeTr(String(raw ?? ''))
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Split comma-joined legacy blobs such as "demolition,removal". */
export function expandRequirementTokens(raw: unknown[]): string[] {
  const out: string[] = [];
  for (const item of raw) {
    const s = String(item ?? '').trim();
    if (!s) continue;
    for (const part of s.split(/[,;/|]+/)) {
      const t = part.trim();
      if (t) out.push(t);
    }
  }
  return out;
}

export function resolveCanonicalServiceId(raw?: unknown): string | null {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  const key = normalizeKey(trimmed).replace(/ /g, '_');
  const compact = normalizeKey(trimmed).replace(/ /g, '');

  if (EXTRA_ALIASES[lower]) return EXTRA_ALIASES[lower];
  if (EXTRA_ALIASES[key]) return EXTRA_ALIASES[key];
  if (EXTRA_ALIASES[compact]) return EXTRA_ALIASES[compact];

  const trade = resolveProjectTrade(trimmed);
  if (trade) return trade.serviceId;
  return null;
}

export function displayNameTr(rawOrCanonical?: unknown): string {
  const serviceId =
    resolveCanonicalServiceId(rawOrCanonical) ??
    String(rawOrCanonical ?? '').trim();
  if (!serviceId) return 'gerekli uzmanlık';

  const map: Record<string, string> = {
    kirim_sokum: 'Kırım ve Söküm',
    moloz_nakliye: 'Moloz ve Atık Tahliyesi',
    elektrik: 'Elektrik Altyapısı',
    su_tesisati: 'Su Tesisatı Altyapısı',
    tesisat: 'Su Tesisatı Altyapısı',
    su_yalitimi: 'Su Yalıtımı',
    fayans_seramik: 'Fayans ve Seramik Uygulaması',
    fayans: 'Fayans ve Seramik Uygulaması',
    montaj: 'Montaj',
    temizlik: 'İnşaat Sonrası Detaylı Temizlik',
    alci_siva: 'Kaba Sıva ve Yüzey Düzeltme',
    sap_zemin: 'Şap ve Zemin Hazırlığı',
    boya_badana: 'Boya ve Final Düzeltmeleri',
  };
  if (map[serviceId]) return map[serviceId];

  const trade = resolveProjectTrade(serviceId);
  if (trade) return trade.displayName;

  const lower = serviceId.toLowerCase();
  if (
    lower === 'demolition' ||
    lower === 'removal' ||
    lower === 'electrical' ||
    lower === 'plumbing'
  ) {
    return 'gerekli uzmanlık';
  }
  return serviceId;
}

export function normalizeRequirementList(raw: Iterable<unknown>): string[] {
  const tokens = expandRequirementTokens(Array.from(raw));
  const out = new Set<string>();
  for (const t of tokens) {
    const id = resolveCanonicalServiceId(t);
    if (id) out.add(id);
  }
  return Array.from(out);
}

export function allTeamEligibleServiceIds(): string[] {
  return Array.from(
    new Set(
      allActiveProjectTrades()
        .filter((t) => t.teamEligible)
        .map((t) => t.serviceId),
    ),
  );
}
