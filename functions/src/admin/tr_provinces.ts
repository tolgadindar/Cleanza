import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Türkiye's 81 provinces and their districts: the one loader of
 * functions/data/tr_provinces_districts.json. Market locations, the usta
 * application form and product listings all name places from this list.
 */
export const TR_PROVINCES_DISTRICTS: Record<string, string[]> = JSON.parse(
  readFileSync(join(__dirname, '../../data/tr_provinces_districts.json'), 'utf8'),
);

const fold = (value: string) => value.trim().toLocaleLowerCase('tr');

const PROVINCE_BY_FOLDED = new Map(
  Object.keys(TR_PROVINCES_DISTRICTS).map((name) => [fold(name), name] as const),
);

export function allProvinceNames(): string[] {
  return Object.keys(TR_PROVINCES_DISTRICTS).sort((a, b) => a.localeCompare(b, 'tr'));
}

/** The province as the list spells it, or null when it is not one of the 81. */
export function canonicalProvince(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  return PROVINCE_BY_FOLDED.get(fold(raw)) ?? null;
}

/**
 * Districts whose official name changed: accounts, saved fees and older app
 * versions still carry the old one. Same list: TurkishCities.renamedDistricts.
 */
export const RENAMED_DISTRICTS: Record<string, Record<string, string>> = {
  Ankara: { Kazan: 'Kahramankazan' },
};

/** The district of that province as the list spells it today, or null when it has none by that name. */
export function canonicalDistrict(province: unknown, raw: unknown): string | null {
  const city = canonicalProvince(province);
  if (!city || typeof raw !== 'string') return null;
  const wanted = fold(raw);
  const renamed = Object.entries(RENAMED_DISTRICTS[city] ?? {}).find(([old]) => fold(old) === wanted)?.[1];
  return renamed ?? TR_PROVINCES_DISTRICTS[city].find((name) => fold(name) === wanted) ?? null;
}
