/**
 * Fixed prices ustas set for defined jobs (owner decision 2026-12-27): pure
 * rules, no I/O.
 *
 * Cleanza writes the job list and each job's scope once; the usta only types
 * amounts, so two ustas' prices for one job are comparable. The usta types
 * what they are paid; the customer total comes from pricing/cleanza_pricing.ts
 * alone. The service fee of a district is added once per order, however many
 * jobs the order holds (unlike `providerInstallZones`, which is per product).
 *
 * The jobs and their scopes are in fixed_price_jobs.ts.
 */
import { HttpsError } from 'firebase-functions/v2/https';
import { canonicalDistrict, canonicalProvince } from '../admin/tr_provinces';
import {
  calculateCleanzaPricing,
  DEFAULT_FINANCE_CONFIG,
  FinanceConfig,
  roundMoney,
} from '../pricing/cleanza_pricing';
import { FIXED_PRICE_JOBS, FIXED_PRICE_SERVICES, FixedPriceJob } from './fixed_price_jobs';
import { isProviderUserDoc, productDistricts } from './product_order_core';
import { tierAllows, TIER_LABELS, UstaTier, ustaTierOf } from './usta_tier_core';
import { isActiveProvider, isApprovedProviderDoc, providerHasAnyCategory } from './provider_match_helpers';

export const MAX_FIXED_PRICE = 500000;
export const MAX_SERVICE_FEE = 5000;
export const MAX_JOB_SUGGESTION_LENGTH = 200;

/**
 * What an usta agrees to before the first save. Change the version with the
 * text: every usta is then asked again.
 */
export const FIXED_PRICE_TERMS_VERSION = '2026-12-27';
export const FIXED_PRICE_TERMS: readonly string[] = [
  'Yazdığım fiyat, işin kapsamında yazanların tamamı için geçerlidir. Kapıda fiyat artırmam; ek iş çıkarsa uygulamadan ek iş kaydı açarım.',
  'Kısa adım, fotoğrafım, puanım, hizmet verdiğim ilçeler ve fiyatlarım müşterilere gösterilebilir. Telefonum ve soyadım gösterilmez.',
  'İş anlatılandan farklı çıkar ve müşteri vazgeçerse, yerinde çektiğim fotoğrafı Cleanza onaylarsa yalnız servis ücreti bana kalır.',
];

const JOB_BY_ID = new Map(FIXED_PRICE_JOBS.map((job) => [job.id, job]));

export function fixedPriceJob(id: string): FixedPriceJob | undefined {
  return JOB_BY_ID.get(id);
}

/** The jobs an usta may price: approved account, and a service area they offer. */
export function fixedPriceJobsFor(user: Record<string, unknown>): FixedPriceJob[] {
  const provider = { ...user, uid: '' };
  if (!isProviderUserDoc(user) || !isApprovedProviderDoc(provider)) return [];
  return FIXED_PRICE_JOBS.filter((job) => providerHasAnyCategory(provider, [job.serviceId]));
}

const amounts = (raw: unknown): Record<string, number> =>
  Object.fromEntries(Object.entries((raw ?? {}) as Record<string, unknown>).filter((e): e is [string, number] => typeof e[1] === 'number'));

/**
 * Jobs above the usta's tier that were priced before tiers existed: those
 * prices stay (owner, 1 Jan 2027). A list without the field is from that time.
 */
export function keptJobIds(saved: Record<string, unknown>): string[] {
  return Array.isArray(saved.keptJobIds)
    ? saved.keptJobIds.filter((id): id is string => typeof id === 'string')
    : Object.keys(amounts(saved.prices)).filter((id) => (JOB_BY_ID.get(id)?.scope ?? 'basit') !== 'basit');
}

/** May this usta have a price for the job: their tier allows it, or the price is from before tiers. */
export function mayPriceJob(user: Record<string, unknown>, job: FixedPriceJob, kept: readonly string[]): boolean {
  return tierAllows(ustaTierOf(user), job.scope) || kept.includes(job.id);
}

/**
 * The stored prices that count now. Everything that shows, sells or opens a
 * place by price reads them here, so a lost badge takes its prices off sale.
 */
export function livePrices(user: Record<string, unknown>, saved: Record<string, unknown>): Record<string, number> {
  const kept = keptJobIds(saved);
  return Object.fromEntries(Object.entries(amounts(saved.prices)).filter(([id]) => {
    const job = JOB_BY_ID.get(id);
    return job !== undefined && mayPriceJob(user, job, kept);
  }));
}

/**
 * A price nobody confirmed for this long is not shown to customers and cannot be
 * ordered (plan of 1 Jan 2027). The usta is asked a little earlier.
 */
const DAY_MS = 24 * 60 * 60 * 1000;
export const PRICE_VALID_MS = 60 * DAY_MS;
export const PRICE_CONFIRM_ASK_MS = 50 * DAY_MS;

/** A Firestore time in ms, or null. */
export const timeMs = (value: unknown): number | null =>
  (value as { toMillis?: () => number } | null | undefined)?.toMillis?.() ?? null;

/** Every save writes the time; a list without one is from before the rule and counts as fresh. */
export function isStalePrice(confirmedAtMs: number | null, nowMs: number, limitMs = PRICE_VALID_MS): boolean {
  return confirmedAtMs !== null && nowMs - confirmedAtMs > limitMs;
}

function wholeLira(value: unknown, label: string, min: number, max: number): number {
  // Number(null), Number('') and Number(true) are numbers; a price is not.
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new HttpsError('invalid-argument', `${label}: ${min} ile ${max} arasında tam bir tutar yazın.`);
  }
  return value;
}

function plainObject(raw: unknown, message: string): Record<string, unknown> {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) throw new HttpsError('invalid-argument', message);
  return raw as Record<string, unknown>;
}

/** Job id -> what the usta is paid. A job left out has no price. */
export function normalizeFixedPrices(raw: unknown, allowed: readonly FixedPriceJob[]): Record<string, number> {
  const byId = new Map(allowed.map((job) => [job.id, job]));
  const out: Record<string, number> = {};
  for (const [id, price] of Object.entries(plainObject(raw, 'Fiyat listesi geçersiz.'))) {
    const job = byId.get(id);
    if (!job) {
      throw new HttpsError('invalid-argument', `${fixedPriceJob(id)?.title ?? 'Bu iş'} hizmet alanlarınızda yok.`);
    }
    out[id] = wholeLira(price, job.title, 1, MAX_FIXED_PRICE);
  }
  return out;
}

/** District -> service fee. 0 means "I come for free"; a district left out is not served. */
export function normalizeServiceFees(raw: unknown, city: string): Record<string, number> {
  const allowed = new Set(productDistricts(city));
  const out: Record<string, number> = {};
  for (const [typed, fee] of Object.entries(plainObject(raw, 'Servis ücretleri geçersiz.'))) {
    const district = canonicalDistrict(city, typed) ?? typed;
    if (!allowed.has(district)) throw new HttpsError('invalid-argument', `Bilinmeyen ilçe: ${district}`);
    out[district] = wholeLira(fee, `${district} servis ücreti`, 0, MAX_SERVICE_FEE);
  }
  return out;
}

/** Changed prices that look like a slip of the finger and were not confirmed. */
export function pricesToConfirm(
  prices: Record<string, number>,
  previous: Record<string, unknown>,
  confirmed: readonly string[],
): string[] {
  return Object.entries(prices)
    .filter(([id, price]) => {
      const job = fixedPriceJob(id);
      if (!job || previous[id] === price || confirmed.includes(id)) return false;
      return price < job.askBelow || price > job.askAbove;
    })
    .map(([id]) => id);
}

/**
 * What the customer pays for jobs of one usta in one district; null when the
 * usta has no price for one of them or does not go there.
 */
export function fixedPriceCustomerTotal(params: {
  prices: Record<string, number>;
  fees: Record<string, number>;
  jobIds: readonly string[];
  district: string;
  config?: FinanceConfig;
}): number | null {
  const { prices, fees, jobIds, district } = params;
  if (jobIds.length === 0 || fees[district] === undefined) return null;
  if (jobIds.some((id) => prices[id] === undefined)) return null;
  const amount = roundMoney(jobIds.reduce((sum, id) => sum + prices[id], fees[district]));
  return calculateCleanzaPricing(amount, params.config ?? DEFAULT_FINANCE_CONFIG, { quiet: true }).customerTotal;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** "Mehmet Kaya" -> "Mehmet K.", as the app's PublicDisplayName does. */
export function publicProviderName(user: Record<string, unknown>): string {
  const words = (value: string) => value.split(/\s+/).filter(Boolean);
  const names = [text(user.firstName), text(user.lastName)].filter(Boolean).join(' ')
    || text(user.publicDisplayName) || text(user.displayName) || text(user.fullName);
  // An account made from an e-mail or a phone number may carry it as its name.
  if (!names || /[@\d]/.test(names)) return 'Usta';
  const parts = words(names);
  const cap = (word: string) => word.charAt(0).toLocaleUpperCase('tr') + word.slice(1);
  if (parts.length === 1) return cap(parts[0]);
  return `${cap(parts[0])} ${parts[parts.length - 1].charAt(0).toLocaleUpperCase('tr')}.`;
}

export type PublicProviderProfile = {
  providerId: string;
  name: string;
  photoUrl: string | null;
  rating: number | null;
  reviewCount: number;
  /** The badge; the first tier has none. */
  tier: UstaTier;
  city: string;
  services: { serviceId: string; name: string; jobs: { id: string; title: string; includes: string; excludes: string }[] }[];
  /** District -> job id -> customer total for that job alone, service fee included. */
  totals: Record<string, Record<string, number>>;
};

/**
 * What anyone may see of an usta. Built field by field: the `users` record
 * also holds the phone, e-mail and address, so it is never spread or passed on.
 */
export function publicProviderProfile(
  providerId: string,
  user: Record<string, unknown>,
  saved: { city: string; prices: Record<string, number>; fees: Record<string, number> },
  config: FinanceConfig = DEFAULT_FINANCE_CONFIG,
): PublicProviderProfile {
  const jobs = fixedPriceJobsFor(user).filter((job) => saved.prices[job.id] !== undefined);
  const rating = Number(user.rating);
  const reviews = Number(user.reviewCount);
  const reviewCount = Number.isInteger(reviews) && reviews > 0 ? reviews : 0;
  const photo = text(user.photoUrl) || text(user.profilePhotoUrl);
  return {
    providerId,
    name: publicProviderName(user),
    photoUrl: photo.startsWith('https://') ? photo : null,
    rating: reviewCount > 0 && rating > 0 && rating <= 5 ? rating : null,
    reviewCount,
    tier: ustaTierOf(user),
    city: saved.city,
    services: Object.entries(FIXED_PRICE_SERVICES)
      .map(([serviceId, name]) => ({
        serviceId,
        name,
        jobs: jobs
          .filter((job) => job.serviceId === serviceId)
          .map(({ id, title, includes, excludes }) => ({ id, title, includes, excludes })),
      }))
      .filter((service) => service.jobs.length > 0),
    totals: Object.fromEntries(
      Object.keys(saved.fees).sort((a, b) => a.localeCompare(b, 'tr')).map((district) => [
        district,
        Object.fromEntries(jobs.map((job) => [
          job.id,
          fixedPriceCustomerTotal({ ...saved, jobIds: [job.id], district, config }) as number,
        ])),
      ]),
    ),
  };
}

/** Every job a customer can look up, whether or not an usta has priced it yet. */
export function fixedPriceCatalog() {
  return Object.entries(FIXED_PRICE_SERVICES).map(([serviceId, name]) => ({
    serviceId,
    name,
    jobs: FIXED_PRICE_JOBS
      .filter((job) => job.serviceId === serviceId)
      .map(({ id, title, includes, excludes }) => ({ id, title, includes, excludes })),
  }));
}

export type PricedCoverage = { city: string; districts: string[]; serviceIds: string[] };

/**
 * What an usta opens with their prices, or null. The owner's rule (1 Jan 2027):
 * a district is open for a category only while an usta with a price in that
 * category goes there; an approved usta without a price opens nothing. This is
 * the one definition: the customer's list and the opening of places for
 * requests and ads both ask here. Prices nobody confirmed lately and paused or
 * suspended ustas do not count. Test accounts are the caller's to keep apart.
 */
export function pricedCoverage(
  user: Record<string, unknown>,
  saved: { city?: unknown; prices: Record<string, number>; fees: Record<string, number>; confirmedAtMs: number | null },
  nowMs: number,
): PricedCoverage | null {
  const city = canonicalProvince(saved.city);
  if (!city || !isActiveProvider({ ...user, uid: '' }) || isStalePrice(saved.confirmedAtMs, nowMs)) return null;
  const jobs = fixedPriceJobsFor(user).filter((job) => saved.prices[job.id] !== undefined);
  const districts = Object.keys(saved.fees);
  if (jobs.length === 0 || districts.length === 0) return null;
  return { city, districts, serviceIds: [...new Set(jobs.map((job) => job.serviceId))] };
}

type PricedUsta = {
  providerId: string;
  user: Record<string, unknown>;
  saved: { city: string; prices: Record<string, number>; fees: Record<string, number> };
};

const isCompared = ({ user, saved }: PricedUsta, city: string, forTest: boolean): boolean =>
  saved.city === city && (user.isTestAccount === true) === forTest;

export type DistrictUsta = {
  providerId: string;
  name: string;
  photoUrl: string | null;
  tier: UstaTier;
  services: string[];
  /** Customer totals in this district, each for that job alone. */
  jobs: { title: string; total: number }[];
};

/**
 * Every usta with a price who goes to the district, whatever the job. An usta
 * without a price is left out (owner decision 1 Jan 2027).
 */
export function pricedUstasOf(params: {
  ustas: readonly PricedUsta[];
  city: string;
  district: string;
  config?: FinanceConfig;
  forTest?: boolean;
}): { ustas: DistrictUsta[]; otherDistricts: string[] } {
  const { city, district, config, forTest = false } = params;
  const profiles = params.ustas
    .filter((usta) => isCompared(usta, city, forTest))
    .map(({ providerId, user, saved }) => publicProviderProfile(providerId, user, saved, config))
    .filter((profile) => profile.services.length > 0);
  const ustas = profiles
    .filter(({ totals }) => totals[district] !== undefined)
    .map(({ providerId, name, photoUrl, tier, services, totals }) => ({
      providerId,
      name,
      photoUrl,
      tier,
      services: services.map((service) => service.name),
      jobs: services.flatMap((service) => service.jobs).map(({ id, title }) => ({ title, total: totals[district][id] })),
    }))
    .sort((a, b) => b.jobs.length - a.jobs.length || a.name.localeCompare(b.name, 'tr'));
  const others = new Set(profiles.flatMap(({ totals }) => Object.keys(totals)));
  return { ustas, otherDistricts: ustas.length > 0 ? [] : [...others].sort((a, b) => a.localeCompare(b, 'tr')) };
}

export type FixedPriceComparison = {
  /** Ustas with a price for the job who go to the district, lowest total first. */
  offers: { providerId: string; name: string; photoUrl: string | null; tier: UstaTier; total: number }[];
  /** Other districts of the province where the job has a price; only when `offers` is empty. */
  otherDistricts: string[];
};

/**
 * One job in one district across ustas, in customer totals. No average and no
 * "cheapest" label: the range a customer sees is the first and last offer.
 */
export function compareFixedPrices(params: {
  ustas: readonly PricedUsta[];
  jobId: string;
  city: string;
  district: string;
  config?: FinanceConfig;
  /** A test account compares test ustas; everyone else never sees them. */
  forTest?: boolean;
}): FixedPriceComparison {
  const { ustas, jobId, city, district, config, forTest = false } = params;
  const priced = ustas
    .filter((usta) => isCompared(usta, city, forTest))
    .map(({ providerId, user, saved }) => ({ saved, profile: publicProviderProfile(providerId, user, saved, config) }))
    .filter(({ profile }) => profile.services.some((service) => service.jobs.some((job) => job.id === jobId)));
  const offers = priced
    .filter(({ profile }) => profile.totals[district] !== undefined)
    .map(({ profile: { providerId, name, photoUrl, tier, totals } }) => ({
      providerId, name, photoUrl, tier, total: totals[district][jobId],
    }))
    .sort((a, b) => a.total - b.total || a.name.localeCompare(b.name, 'tr'));
  const others = new Set(priced.flatMap(({ saved }) => Object.keys(saved.fees)));
  return {
    offers,
    otherDistricts: offers.length > 0 ? [] : [...others].sort((a, b) => a.localeCompare(b, 'tr')),
  };
}

export const FIXED_PRICE_REMINDER_PAUSE_MS = 24 * 60 * 60 * 1000;

/** What the usta still has to enter; null once there is a price and a district. */
export function missingFixedPriceStep(jobCount: number, feeCount: number): 'start' | 'jobs' | 'fees' | null {
  if (jobCount > 0 && feeCount > 0) return null;
  if (jobCount > 0) return 'fees';
  return feeCount > 0 ? 'jobs' : 'start';
}

/** The usta's own numbers, a price for a service they left not counted. */
export function fixedPriceProgress(
  user: Record<string, unknown>,
  saved: { prices: Record<string, number>; fees: Record<string, number> },
) {
  return {
    jobCount: fixedPriceJobsFor(user).filter((job) => saved.prices[job.id] !== undefined).length,
    feeCount: Object.keys(saved.fees).length,
  };
}

/** First times, in ms, of the home page reminder; null = never. */
export type FixedPriceReminderTimes = { shownAtMs: number | null; openedAtMs: number | null; completedAtMs: number | null };

export type FixedPriceEntry = {
  providerId: string;
  name: string;
  /** Empty when the usta's record names no province. */
  city: string;
  /** The tier's name as the team reads it. */
  tier: string;
  services: string[];
  /** ready: has a price and a district; partial: only one of them; none: neither. */
  status: 'ready' | 'partial' | 'none';
  /** Not confirmed for PRICE_VALID_MS: customers do not see the list. */
  stale: boolean;
  jobCount: number;
  prices: { title: string; amount: number }[];
  fees: { district: string; amount: number }[];
  confirmedAtMs: number | null;
  /** The home page card: who saw it, who tapped it, who finished after seeing it. */
  reminder: { seen: boolean; opened: boolean; completed: boolean };
};

/**
 * One usta's line in the CRM price list; null for an account that cannot set
 * prices or is a test account. A price for a service the usta left no longer counts.
 */
export function fixedPriceEntry(
  providerId: string,
  user: Record<string, unknown>,
  saved: { city?: unknown; prices: Record<string, number>; fees: Record<string, number>; confirmedAtMs: number | null } | null,
  card: FixedPriceReminderTimes = { shownAtMs: null, openedAtMs: null, completedAtMs: null },
  nowMs = Date.now(),
): FixedPriceEntry | null {
  const jobs = fixedPriceJobsFor(user);
  if (jobs.length === 0 || user.isTestAccount === true) return null;
  const prices = jobs
    .filter((job) => saved?.prices[job.id] !== undefined)
    .map((job) => ({ title: job.title, amount: saved!.prices[job.id] }));
  const fees = Object.entries(saved?.fees ?? {})
    .map(([district, amount]) => ({ district, amount }))
    .sort((a, b) => a.district.localeCompare(b.district, 'tr'));
  const filled = [prices.length > 0, fees.length > 0].filter(Boolean).length;
  return {
    providerId,
    name: [text(user.firstName), text(user.lastName)].filter(Boolean).join(' ')
      || text(user.displayName) || text(user.fullName) || text(user.publicDisplayName) || 'İsimsiz usta',
    city: canonicalProvince(saved?.city) ?? canonicalProvince(user.serviceCity) ?? canonicalProvince(user.city) ?? '',
    tier: TIER_LABELS[ustaTierOf(user)],
    services: [...new Set(jobs.map((job) => FIXED_PRICE_SERVICES[job.serviceId]))],
    status: filled === 2 ? 'ready' : filled === 1 ? 'partial' : 'none',
    stale: filled > 0 && isStalePrice(saved?.confirmedAtMs ?? null, nowMs),
    jobCount: jobs.length,
    prices,
    fees,
    confirmedAtMs: saved?.confirmedAtMs ?? null,
    reminder: {
      seen: card.shownAtMs !== null,
      opened: card.openedAtMs !== null,
      // Prices finished before the card existed are not the card's result.
      completed: filled === 2 && card.shownAtMs !== null && card.completedAtMs !== null
        && card.completedAtMs >= card.shownAtMs,
    },
  };
}

/** Shown this often in 30 days without one order: worth a call about the price. */
export const SEEN_WITHOUT_ORDER = 20;
/** After a talk the usta is left alone this long. */
export const CONTACT_PAUSE_MS = 7 * DAY_MS;

/** Why the team should talk to an usta today, most useful first. */
export const CALL_REASONS = ['seen_no_order', 'stale', 'partial', 'none'] as const;
export type CallReason = (typeof CALL_REASONS)[number];

/** Null: nothing to talk about, asked not to be called, or spoken to lately. */
export function fixedPriceCallReason(params: {
  entry: Pick<FixedPriceEntry, 'status' | 'stale'>;
  seen: number;
  orders: number;
  contactedAtMs: number | null;
  optedOut: boolean;
  nowMs: number;
}): CallReason | null {
  const { entry, seen, orders, contactedAtMs, optedOut, nowMs } = params;
  if (optedOut || (contactedAtMs !== null && nowMs - contactedAtMs < CONTACT_PAUSE_MS)) return null;
  if (entry.status !== 'ready') return entry.status;
  if (entry.stale) return 'stale';
  return seen >= SEEN_WITHOUT_ORDER && orders === 0 ? 'seen_no_order' : null;
}
