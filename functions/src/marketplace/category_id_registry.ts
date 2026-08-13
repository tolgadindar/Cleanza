import { normalizeTr } from './text_normalize';

const CANONICAL: Record<string, string> = {
  electric: 'elektrik',
  elektrik: 'elektrik',
  renovation: 'tadilat',
  tadilat: 'tadilat',
  plumbing: 'su_tesisati',
  tesisat: 'su_tesisati',
  'su tesisati': 'su_tesisati',
  'su tesisatı': 'su_tesisati',
  su_tesisati: 'su_tesisati',
  cleaning: 'temizlik',
  temizlik: 'temizlik',
  painting: 'boya_badana',
  boya: 'boya_badana',
  'boya badana': 'boya_badana',
  boya_badana: 'boya_badana',
  installation: 'montaj',
  montaj: 'montaj',
  white_goods: 'beyaz_esya',
  beyaz_esya: 'beyaz_esya',
  'beyaz esya': 'beyaz_esya',
  hvac: 'klima',
  klima: 'klima',
  'kombi ve klima': 'klima',
  landscape: 'peyzaj',
  peyzaj: 'peyzaj',
  door_window: 'kapi_pencere',
  'kapi pencere': 'kapi_pencere',
  kapi_pencere: 'kapi_pencere',
  pest_control: 'pest_control',
  ilaclama: 'pest_control',
  ilaçlama: 'pest_control',
  hasere: 'pest_control',
  'ilaclama hasere': 'pest_control',
  'ilaçlama haşere': 'pest_control',
  periodic_maintenance: 'periodic_maintenance',
  'periyodik bakim': 'periodic_maintenance',
  'periyodik bakım': 'periodic_maintenance',
  periyodik_bakim: 'periodic_maintenance',
};

export const ELIGIBLE_PRICE_RESEARCH_CATEGORY_IDS = [
  'temizlik',
  'su_tesisati',
  'elektrik',
  'boya_badana',
  'montaj',
  'tadilat',
  'beyaz_esya',
  'klima',
  'peyzaj',
  'kapi_pencere',
  'pest_control',
  'periodic_maintenance',
] as const;

export function canonicalCategoryKey(value: unknown): string {
  const normalized = normalizeTr(value).replace(/\//g, ' ').replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  if (CANONICAL[normalized]) return CANONICAL[normalized];
  if (normalized.includes('ilaclama') || normalized.includes('hasere')) {
    return 'pest_control';
  }
  if (normalized.includes('boya') && normalized.includes('badana')) {
    return 'boya_badana';
  }
  if (normalized.includes('kapi') && normalized.includes('pencere')) {
    return 'kapi_pencere';
  }
  if (normalized.includes('periyodik') && normalized.includes('bakim')) {
    return 'periodic_maintenance';
  }
  if (normalized.includes('su') && normalized.includes('tesisat')) {
    return 'su_tesisati';
  }
  if (normalized.includes('kombi') || normalized.includes('klima')) {
    return 'klima';
  }
  return normalized.replace(/\s+/g, '_');
}

export function isEligiblePriceResearchCategory(categoryId: string): boolean {
  const key = canonicalCategoryKey(categoryId);
  return (ELIGIBLE_PRICE_RESEARCH_CATEGORY_IDS as readonly string[]).includes(key);
}

export function matchCategoryKeys(value: unknown): string[] {
  const normalized = normalizeTr(value);
  if (!normalized) return [];
  const canonical = canonicalCategoryKey(normalized);
  const keys = new Set<string>([normalized, canonical]);
  for (const [alias, target] of Object.entries(CANONICAL)) {
    if (target === canonical) keys.add(alias);
  }
  return [...keys];
}
