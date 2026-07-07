import { normalizeTr } from './text_normalize';

const CANONICAL: Record<string, string> = {
  electric: 'elektrik',
  elektrik: 'elektrik',
  renovation: 'tadilat',
  tadilat: 'tadilat',
  plumbing: 'tesisat',
  tesisat: 'tesisat',
  'su tesisati': 'tesisat',
  cleaning: 'temizlik',
  temizlik: 'temizlik',
  painting: 'boya',
  boya: 'boya',
  installation: 'montaj',
  montaj: 'montaj',
};

export function canonicalCategoryKey(value: unknown): string {
  const normalized = normalizeTr(value);
  if (!normalized) return '';
  return CANONICAL[normalized] ?? normalized;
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
