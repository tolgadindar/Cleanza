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
 * The app reads this list from the server, so a job is added here only.
 */
import { HttpsError } from 'firebase-functions/v2/https';
import { canonicalProvince } from '../admin/tr_provinces';
import {
  calculateCleanzaPricing,
  DEFAULT_FINANCE_CONFIG,
  FinanceConfig,
  roundMoney,
} from '../pricing/cleanza_pricing';
import { isProviderUserDoc, productDistricts } from './product_order_core';
import { isApprovedProviderDoc, providerHasAnyCategory } from './provider_match_helpers';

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

export type FixedPriceJob = {
  id: string;
  serviceId: string;
  title: string;
  includes: string;
  excludes: string;
  /** Outside this range the app asks "are you sure?". A typing check, never a price rule. */
  askBelow: number;
  askAbove: number;
};

export const FIXED_PRICE_SERVICES: Record<string, string> = {
  su_tesisati: 'Su Tesisatı',
  elektrik: 'Elektrik',
  boya_badana: 'Boya Badana',
  montaj: 'Montaj',
  klima: 'Klima',
  cilingir: 'Çilingir',
};

const PAINT_LABOUR =
  'Duvar ve tavana iki kat boya, küçük çatlak tamiri, zemin ve eşya örtme. Boş ya da eşyası toplanmış ev.';
const PAINT_EXCLUDES = 'Rutubet, alçı, kapı ve pencere boyası.';

function paintJobs(id: string, home: string, below: number, above: number): FixedPriceJob[] {
  return [
    {
      id: `boya_${id}_iscilik`,
      serviceId: 'boya_badana',
      title: `${home} boya, yalnız işçilik`,
      includes: PAINT_LABOUR,
      excludes: `Boya ve malzeme müşteriden. ${PAINT_EXCLUDES}`,
      askBelow: below,
      askAbove: above,
    },
    {
      id: `boya_${id}_malzemeli`,
      serviceId: 'boya_badana',
      title: `${home} boya, malzeme dahil`,
      includes: `${PAINT_LABOUR} Silikonlu iç cephe boyası ve sarf malzemesi.`,
      excludes: PAINT_EXCLUDES,
      askBelow: Math.round(below * 1.3),
      askAbove: above * 2,
    },
  ];
}

const small = (
  id: string,
  serviceId: string,
  title: string,
  includes: string,
  excludes: string,
): FixedPriceJob => ({ id, serviceId, title, includes, excludes, askBelow: 100, askAbove: 10000 });

/** No job here may need a licence: gas, F-gas, electrical panel and pest control stay out. */
export const FIXED_PRICE_JOBS: readonly FixedPriceJob[] = [
  small('klozet_kapagi', 'su_tesisati', 'Klozet kapağı değişimi', 'Eski kapağın sökülmesi, yeni kapağın takılması.', 'Kapağın kendisi.'),
  small('batarya', 'su_tesisati', 'Batarya değişimi', 'Lavabo, eviye ya da banyo bataryasının sökülmesi, yenisinin takılması, sızdırma kontrolü.', 'Batarya, ankastre batarya, duvar içi boru işi.'),
  small('sifon', 'su_tesisati', 'Sifon değişimi', 'Lavabo ya da eviye sifonunun değişimi, sızdırma kontrolü.', 'Sifonun kendisi.'),
  small('klozet_ic_takim', 'su_tesisati', 'Klozet iç takım değişimi', 'Görünür rezervuarın iç takımının değişimi, su ayarı.', 'İç takımın kendisi, gömme rezervuar.'),
  small('basit_gider_acma', 'su_tesisati', 'Basit gider açma', 'Tek lavabo, eviye ya da duş giderinin el aletiyle açılması.', 'Ana hat, kırma ve kameralı işlem.'),
  small('avize_takma', 'elektrik', 'Avize takma', 'Hazır tavan bağlantısına bir avizenin takılması ve denenmesi.', 'Avize, yeni kablo çekme, 3 metreden yüksek tavan.'),
  small('priz_anahtar', 'elektrik', 'Priz veya anahtar değişimi', 'Bir priz ya da anahtarın aynı yerde değişimi.', 'Priz ya da anahtarın kendisi, yeni hat çekme.'),
  small('spot_degisimi', 'elektrik', 'Spot değişimi', 'Bir spotun aynı yerde değişimi ve denenmesi.', 'Spotun kendisi, yeni delik ve kablo.'),
  {
    id: 'boya_oda_iscilik', serviceId: 'boya_badana', title: 'Tek oda boya, yalnız işçilik',
    includes: `20 m² tabana kadar bir oda. ${PAINT_LABOUR}`, excludes: `Boya ve malzeme müşteriden. ${PAINT_EXCLUDES}`,
    askBelow: 1000, askAbove: 30000,
  },
  {
    id: 'boya_oda_malzemeli', serviceId: 'boya_badana', title: 'Tek oda boya, malzeme dahil',
    includes: `20 m² tabana kadar bir oda. ${PAINT_LABOUR} Silikonlu iç cephe boyası ve sarf malzemesi.`, excludes: PAINT_EXCLUDES,
    askBelow: 1300, askAbove: 60000,
  },
  ...paintJobs('1_1', '1+1 ev (net 60 m²’ye kadar)', 3000, 60000),
  ...paintJobs('2_1', '2+1 ev (net 90 m²’ye kadar)', 4000, 90000),
  ...paintJobs('3_1', '3+1 ev (net 120 m²’ye kadar)', 5000, 120000),
  small('tv_askisi', 'montaj', 'TV duvara asma', '65 inçe kadar TV askısının duvara, TV’nin askıya takılması.', 'Askı aparatı, kablo gizleme, alçıpan duvar güçlendirme.'),
  small('kornis', 'montaj', 'Korniş takma', 'Bir pencereye 3 metreye kadar korniş takılması.', 'Kornişin kendisi, perde dikimi.'),
  small('stor_perde', 'montaj', 'Stor perde takma', 'Bir pencereye hazır stor ya da zebra perdenin takılması.', 'Perdenin kendisi.'),
  small('raf', 'montaj', 'Raf takma', 'Bir duvar rafının takılması.', 'Rafın kendisi.'),
  small('gardirop_kurulum', 'montaj', 'Gardırop kurulumu', 'Kutulu, en fazla 3 kapılı bir gardırobun kurulması ve duvara sabitlenmesi.', 'Gardırop, taşıma, eski dolabın sökülmesi.'),
  small('klima_bakim', 'klima', 'Duvar tipi klima bakımı', 'Bir duvar tipi klimanın iç ve dış ünite temizliği, filtre ve gider kontrolü.', 'Gaz dolumu, parça, sepetli ya da iskeleli erişim.'),
  small('kapi_acma_gunduz', 'cilingir', 'Gündüz kapı açma', '08.00 ile 19.00 arasında kilitli kalmamış, çekilmiş bir daire kapısının açılması.', 'Kilitlenmiş kapı, kasa, yeni kilit. Usta kapıda kimlik ve oturma bilgisi ister.'),
  small('barel_degisimi', 'cilingir', 'Barel değişimi', 'Standart bir barelin sökülmesi, yenisinin takılması.', 'Barelin kendisi, çelik kapı kilit gövdesi.'),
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
  for (const [district, fee] of Object.entries(plainObject(raw, 'Servis ücretleri geçersiz.'))) {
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

export type FixedPriceComparison = {
  /** Ustas with a price for the job who go to the district, lowest total first. */
  offers: { providerId: string; name: string; photoUrl: string | null; total: number }[];
  /** Other districts of the province where the job has a price; only when `offers` is empty. */
  otherDistricts: string[];
};

/**
 * One job in one district across ustas, in customer totals. No average and no
 * "cheapest" label: the range a customer sees is the first and last offer.
 */
export function compareFixedPrices(params: {
  ustas: readonly {
    providerId: string;
    user: Record<string, unknown>;
    saved: { city: string; prices: Record<string, number>; fees: Record<string, number> };
  }[];
  jobId: string;
  city: string;
  district: string;
  config?: FinanceConfig;
}): FixedPriceComparison {
  const { ustas, jobId, city, district, config } = params;
  const priced = ustas
    .filter(({ user, saved }) => saved.city === city && user.isTestAccount !== true)
    .map(({ providerId, user, saved }) => ({ saved, profile: publicProviderProfile(providerId, user, saved, config) }))
    .filter(({ profile }) => profile.services.some((service) => service.jobs.some((job) => job.id === jobId)));
  const offers = priced
    .filter(({ profile }) => profile.totals[district] !== undefined)
    .map(({ profile: { providerId, name, photoUrl, totals } }) => ({
      providerId, name, photoUrl, total: totals[district][jobId],
    }))
    .sort((a, b) => a.total - b.total || a.name.localeCompare(b.name, 'tr'));
  const others = new Set(priced.flatMap(({ saved }) => Object.keys(saved.fees)));
  return {
    offers,
    otherDistricts: offers.length > 0 ? [] : [...others].sort((a, b) => a.localeCompare(b, 'tr')),
  };
}

export type FixedPriceEntry = {
  providerId: string;
  name: string;
  /** Empty when the usta's record names no province. */
  city: string;
  services: string[];
  /** ready: has a price and a district; partial: only one of them; none: neither. */
  status: 'ready' | 'partial' | 'none';
  jobCount: number;
  prices: { title: string; amount: number }[];
  fees: { district: string; amount: number }[];
  confirmedAtMs: number | null;
};

/**
 * One usta's line in the CRM price list; null for an account that cannot set
 * prices or is a test account. A price for a service the usta left no longer counts.
 */
export function fixedPriceEntry(
  providerId: string,
  user: Record<string, unknown>,
  saved: { city?: unknown; prices: Record<string, number>; fees: Record<string, number>; confirmedAtMs: number | null } | null,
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
    services: [...new Set(jobs.map((job) => FIXED_PRICE_SERVICES[job.serviceId]))],
    status: filled === 2 ? 'ready' : filled === 1 ? 'partial' : 'none',
    jobCount: jobs.length,
    prices,
    fees,
    confirmedAtMs: saved?.confirmedAtMs ?? null,
  };
}
