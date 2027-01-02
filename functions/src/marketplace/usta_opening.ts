/**
 * "Where an usta has entered prices, the category opens; an usta without a
 * price opens nothing" (owner, 1 Jan 2027).
 *
 * A district staff have not opened in `market_locations` still takes requests
 * for a category as long as one real usta has a price for it there
 * (`pricedCoverage`) and can take the job. Only the service category opens:
 * emergency jobs, product sales and corporate onboarding keep following `market_locations`. A district staff opened by
 * hand is untouched, and so is a category they closed there by hand.
 *
 * Stricter than provider_match_helpers.ts on purpose. That file shows an usta
 * every job of the province; here the usta must have priced the district
 * itself, or one usta in Fatih would open all 39 districts of İstanbul.
 *
 * Switch: system_settings/ustaOpening.enabled (off until staff turn it on).
 */
import { HttpsError } from 'firebase-functions/v2/https';

import { assertMarketLocationAllowed } from '../admin/market_location_management';
import { canonicalDistrict, canonicalProvince } from '../admin/tr_provinces';
import { isCompleteFinanceProfile } from '../payments/provider_finance_private';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { canonicalCategoryKey } from './category_id_registry';
import { requiresDiscoveryForJob } from './discovery_rules';
import { livePrices, PricedCoverage, pricedCoverage, timeMs } from './fixed_price_core';
import { withoutClosedPlaces } from './fixed_price_places';
import {
  getProviderServiceAreas,
  isEligibleDiscoveryProvider,
  isEligibleNormalProvider,
  providerHasAnyCategory,
  ProviderUserDoc,
} from './provider_match_helpers';

type Json = Record<string, unknown>;

/** The categories customers pick from (JobIntakeConfig.mainCategoryLabels in the app). */
export const OPENING_CATEGORIES: Record<string, string> = {
  temizlik: 'Temizlik',
  su_tesisati: 'Su Tesisatı',
  elektrik: 'Elektrik',
  boya_badana: 'Boya/Badana',
  montaj: 'Montaj',
  tadilat: 'Tadilat',
  beyaz_esya: 'Beyaz Eşya',
  klima: 'Kombi ve Klima',
  peyzaj: 'Peyzaj',
  kapi_pencere: 'Kapı/Pencere',
  pest_control: 'İlaçlama / Haşere',
  periodic_maintenance: 'Periyodik Bakım',
  cilingir: 'Çilingir',
  su_aritma: 'Su Arıtma',
  demir_dograma: 'Demir Doğrama',
};

/** Need a licence checked per job (regulated_credentials.ts): staff open these by hand. */
const NEVER_AUTOMATIC = new Set(['pest_control', 'periodic_maintenance']);

export const MARKET_OPENED_BY_USTA = 'usta_coverage';

export type OpeningUsta = ProviderUserDoc & { financeComplete: boolean; priced: PricedCoverage | null };

/** province|district pairs this usta chose, as the official list spells them. */
export function chosenDistricts(provider: ProviderUserDoc): Set<string> {
  const out = new Set<string>();
  const serviceDistricts = Array.isArray(provider.serviceDistricts) ? provider.serviceDistricts : [];
  // `users.district` is where the usta lives; it counts only when they chose nothing else.
  const source =
    serviceDistricts.length > 0 ? { ...provider, district: undefined } : provider;
  for (const area of getProviderServiceAreas(source)) {
    const city = canonicalProvince(area.city);
    const district = city ? canonicalDistrict(city, area.district) : null;
    if (city && district) out.add(`${city}|${district}`);
  }
  return out;
}

export type CoverageCell = {
  /** Approved ustas with a price for the category in the district. */
  priced: number;
  /** Of these, the ones who can really take a job (IBAN and tax details filled in). */
  ready: number;
  /** false: the category needs a site visit first and nobody does visits there. */
  siteVisitCovered: boolean;
  open: boolean;
};

function isRealUsta(usta: ProviderUserDoc): boolean {
  return usta.isTestAccount !== true && usta.isTestData !== true;
}

/** A real, approved usta of the category, priced or not. */
export function worksIn(usta: ProviderUserDoc, categoryId: string): boolean {
  return isRealUsta(usta) && isEligibleNormalProvider(usta) && providerHasAnyCategory(usta, [categoryId]);
}

/** Pure rule for one place and category. */
export function coverageOf(
  ustas: OpeningUsta[],
  place: { city: string; district: string; categoryId: string; needsSiteVisit?: boolean },
): CoverageCell {
  const closed: CoverageCell = { priced: 0, ready: 0, siteVisitCovered: false, open: false };
  const city = canonicalProvince(place.city);
  const district = city ? canonicalDistrict(city, place.district) : null;
  const categoryId = canonicalCategoryKey(place.categoryId);
  if (!city || !district || !(categoryId in OPENING_CATEGORIES)) return closed;

  const workers = ustas.filter(
    (u) =>
      u.priced?.city === city &&
      u.priced.districts.includes(district) &&
      u.priced.serviceIds.includes(categoryId) &&
      worksIn(u, categoryId),
  );
  const ready = workers.filter((u) => u.financeComplete).length;
  const needsSiteVisit = place.needsSiteVisit === true || requiresDiscoveryForJob({ categoryId });
  const siteVisitCovered =
    !needsSiteVisit ||
    ustas.some((u) => isRealUsta(u) && isEligibleDiscoveryProvider(u) && chosenDistricts(u).has(`${city}|${district}`));
  return {
    priced: workers.length,
    ready,
    siteVisitCovered,
    open: ready > 0 && siteVisitCovered && !NEVER_AUTOMATIC.has(categoryId),
  };
}

const amounts = (raw: unknown): Record<string, number> =>
  Object.fromEntries(Object.entries((raw ?? {}) as Json).filter((e): e is [string, number] => typeof e[1] === 'number'));

/** `pricedCoverage` of a stored price list, in today's district names and without the places staff closed. */
export function openedByPrices(user: Json, saved: Json | undefined, settings: Json, nowMs: number): PricedCoverage | null {
  if (!saved) return null;
  const list = { city: saved.city, prices: livePrices(user, saved), fees: amounts(saved.fees), confirmedAtMs: timeMs(saved.confirmedAt) };
  const priced = pricedCoverage(user, list, nowMs);
  if (!priced) return null;
  const districts = priced.districts.map((name) => canonicalDistrict(priced.city, name) ?? name);
  return { ...priced, districts: withoutClosedPlaces(settings, priced.city, districts) };
}

/** Every approved usta, with the two private facts the rule needs. */
export async function loadOpeningUstas(): Promise<OpeningUsta[]> {
  const db = adminFirestore();
  const snap = await db
    .collection('users')
    .where('providerStatus', '==', 'approved')
    .where('isProviderApproved', '==', true)
    .get();
  if (snap.empty) return [];
  const ofEach = (collection: string) => db.getAll(...snap.docs.map((doc) => db.collection(collection).doc(doc.id)));
  const [finance, saved, settings] = await Promise.all([
    ofEach('providerFinancePrivate'),
    ofEach('providerFixedPrices'),
    db.collection('system_settings').doc('fixedPrices').get(),
  ]);
  const prices = new Map(saved.map((d) => [d.id, d.data()]));
  const now = Date.now();
  const complete = new Set(finance.filter((d) => isCompleteFinanceProfile(d.data() ?? {})).map((d) => d.id));
  return snap.docs.map((doc) => ({
    ...doc.data(),
    uid: doc.id,
    financeComplete: complete.has(doc.id),
    priced: openedByPrices(doc.data(), prices.get(doc.id), settings.data() ?? {}, now),
  }));
}

export async function ustaOpeningEnabled(): Promise<boolean> {
  const snap = await adminFirestore().collection('system_settings').doc('ustaOpening').get();
  return snap.data()?.enabled === true;
}

// The home page asks about every category of a district at once.
const CACHE_MS = 60_000;
let cache: { at: number; value: Promise<{ enabled: boolean; ustas: OpeningUsta[] }> } | null = null;

function openingState() {
  if (!cache || Date.now() - cache.at > CACHE_MS) {
    const value = (async () => {
      const enabled = await ustaOpeningEnabled();
      return { enabled, ustas: enabled ? await loadOpeningUstas() : [] };
    })();
    cache = { at: Date.now(), value };
    value.catch(() => {
      cache = null;
    });
  }
  return cache.value;
}

export type OpeningQuery = {
  city: string;
  district: string;
  categoryId: string;
  needsSiteVisit?: boolean;
  /** What staff set by hand for this district; `false` keeps the category closed. */
  categoryOverrides?: Record<string, boolean>;
};

/** true when an usta opens this category in a district that is closed otherwise. Never throws. */
export async function openedByUsta(
  query: OpeningQuery,
  load: () => Promise<{ enabled: boolean; ustas: OpeningUsta[] }> = openingState,
): Promise<boolean> {
  const overrides = query.categoryOverrides ?? {};
  if (overrides[query.categoryId] === false || overrides[canonicalCategoryKey(query.categoryId)] === false) {
    return false;
  }
  try {
    const { enabled, ustas } = await load();
    return enabled && coverageOf(ustas, query).open;
  } catch (error) {
    console.error('USTA_OPENING_CHECK_FAILED', { message: error instanceof Error ? error.message : String(error) });
    return false;
  }
}

/**
 * The gate for a live service request: `market_locations` first, then the
 * ustas. Returns how the place was opened, or throws the market's own refusal.
 */
export async function assertServiceRequestAllowed(
  params: Parameters<typeof assertMarketLocationAllowed>[0] & { categoryId: string; needsSiteVisit?: boolean },
  deps: { assertMarket?: typeof assertMarketLocationAllowed; opened?: typeof openedByUsta } = {},
): Promise<{ categoryOverrides: Record<string, boolean>; openedByUsta: boolean }> {
  const assertMarket = deps.assertMarket ?? assertMarketLocationAllowed;
  try {
    const { categoryOverrides } = await assertMarket(params);
    return { categoryOverrides, openedByUsta: false };
  } catch (error) {
    const refused = error instanceof HttpsError && error.code === 'failed-precondition';
    if (!refused || params.action !== 'normal_job' || (params.environment ?? 'live') !== 'live') throw error;
    const categoryOverrides = ((error.details as Json | undefined)?.categoryOverrides ?? {}) as Record<string, boolean>;
    if (!(await (deps.opened ?? openedByUsta)({ ...params, categoryOverrides }))) throw error;
    return { categoryOverrides: {}, openedByUsta: true };
  }
}
