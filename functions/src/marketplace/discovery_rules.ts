import { normalizeTr } from './text_normalize';

const DISCOVERY_CATEGORY_IDS = new Set([
  'tadilat',
  'renovation',
  'komple_tadilat',
  'komple-tadilat',
  'boya_badana',
  'painting',
]);

const DISCOVERY_SERVICE_IDS = new Set([
  'komple_tadilat',
  'komple-tadilat',
  'banyo_tadilati',
  'mutfak_tadilati',
  'tam_tadilat',
]);

const DISCOVERY_CATEGORY_NAMES = new Set([
  'tadilat',
  'komple tadilat',
  'elektrik tesisat yenileme',
  'su tesisati yenileme',
  'su tesisatı yenileme',
  'boya badana',
]);

function normalizeCategoryLabel(value: unknown): string {
  return normalizeTr(value).replace(/\//g, ' ').replace(/\s+/g, ' ').trim();
}

export function deriveServiceId(serviceName: unknown): string {
  const normalized = normalizeTr(serviceName);
  if (!normalized) return '';
  return normalized.replace(/[^a-z0-9]+/g, '_').replace(/_+/g, '_');
}

export function requiresDiscoveryForJob(input: {
  categoryId?: unknown;
  categoryName?: unknown;
  serviceId?: unknown;
  serviceName?: unknown;
  categoryMetadata?: Record<string, unknown> | null;
}): boolean {
  if (input.categoryMetadata?.requiresDiscovery === true) return true;

  const categoryId = normalizeTr(input.categoryId);
  if (categoryId && DISCOVERY_CATEGORY_IDS.has(categoryId)) return true;

  const serviceId = normalizeTr(input.serviceId);
  if (serviceId && DISCOVERY_SERVICE_IDS.has(serviceId)) return true;

  const categoryName = normalizeCategoryLabel(input.categoryName);
  if (categoryName) {
    if (DISCOVERY_CATEGORY_NAMES.has(categoryName)) return true;
    if (categoryName.includes('tadilat') || categoryName.includes('komple')) return true;
  }

  const serviceName = normalizeTr(input.serviceName);
  if (serviceName.includes('dekoratif boya')) return true;
  if (serviceName.includes('tadilat') || serviceName.includes('komple')) return true;

  return false;
}

export function isDiscoveryRequired(input: {
  categoryId?: unknown;
  categoryName?: unknown;
  serviceId?: unknown;
  serviceName?: unknown;
  categoryMetadata?: Record<string, unknown> | null;
}): { requiresDiscovery: boolean; reasonCodes: string[] } {
  const requiresDiscovery = requiresDiscoveryForJob(input);
  const reasonCodes: string[] = [];
  if (!requiresDiscovery) {
    return { requiresDiscovery: false, reasonCodes };
  }

  if (input.categoryMetadata?.requiresDiscovery === true) {
    reasonCodes.push('category_config');
  }

  const categoryId = normalizeTr(input.categoryId);
  if (categoryId && DISCOVERY_CATEGORY_IDS.has(categoryId)) {
    reasonCodes.push('category_or_service_rule');
  }

  const categoryName = normalizeTr(input.categoryName);
  if (categoryName && (categoryName.includes('tadilat') || categoryName.includes('komple'))) {
    reasonCodes.push('category_or_service_rule');
  }

  if (reasonCodes.length === 0) {
    reasonCodes.push('category_or_service_rule');
  }

  return { requiresDiscovery: true, reasonCodes };
}
