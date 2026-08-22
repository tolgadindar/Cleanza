import { normalizeTurkishSearch } from './admin_operations';
import { evaluateEvidenceComplete } from '../marketplace/phase10_closure';

export type MarketState = 'closed' | 'provider_only' | 'customer_pilot' | 'fully_open';

export type MarketAction =
  | 'consumer_onboarding'
  | 'corporate_onboarding'
  | 'provider_onboarding'
  | 'normal_job'
  | 'emergency_job'
  | 'checkout_init';

export const CONSUMER_DENIED_MESSAGE = 'Cleanza henüz bu bölgede hizmet vermiyor.';
export const CORPORATE_DENIED_MESSAGE = 'Kurumsal hizmetler bu bölgede henüz aktif değil.';
export const PROVIDER_DENIED_MESSAGE = 'Usta başvuruları bu bölgede şu anda kabul edilmiyor.';
export const IZMIR_PILOT_TARGET = 20;
export const IZMIR_PILOT_REVIEW_MESSAGE =
  'PİLOT HEDEFİ TAMAMLANDI — YÖNETİCİ İNCELEMESİ GEREKİYOR';

export type MarketLocationSettings = {
  scopeType: 'country' | 'city' | 'district';
  country: string;
  city?: string;
  district?: string;
  normalizedCountry: string;
  normalizedCity?: string;
  normalizedDistrict?: string;
  marketState: MarketState;
  consumerOnboarding: boolean;
  corporateOnboarding: boolean;
  providerOnboarding: boolean;
  normalJobs: boolean;
  emergencyJobs: boolean;
  isPilotCity?: boolean;
  pilotTargetCleanJobs?: number;
  environment: 'sandbox' | 'live';
  isTestData: boolean;
  testRunId?: string;
  updatedAt?: unknown;
  updatedByStaffId?: string;
  lastChangeReason?: string;
  /**
   * Kategori bazlı manuel admin açma/kapama (categoryId -> true/false).
   * Anahtar yoksa: otomatik usta-eşleşmesi ile belirlenir (eski davranış,
   * geriye dönük uyumlu). true: admin bu kategoriyi bu bölgede usta
   * eşleşmesinden bağımsız olarak açık işaretlemiş. false: admin kapalı
   * işaretlemiş. Usta-varsa-açılır otomatik sistemin yerini manuel admin
   * kontrolüne bırakması için eklendi (bkz. resolve_service_availability.ts).
   */
  categoryOverrides?: Record<string, boolean>;
};

export type MarketEligibilityResult = {
  allowed: boolean;
  action: MarketAction;
  reasonCode: string;
  message?: string;
  marketState: MarketState;
  scopeResolved: 'country' | 'city' | 'district';
};

type Json = Record<string, unknown>;

const CITY_ALIASES: Record<string, string> = {
  izmir: 'İzmir',
  istanbul: 'İstanbul',
  ankara: 'Ankara',
};

export function normalizeMarketKey(value: unknown): string {
  return normalizeTurkishSearch(value).replace(/\s+/g, '_');
}

export function normalizeCityLabel(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const key = normalizeMarketKey(raw).replace(/_/g, '');
  return CITY_ALIASES[key] ?? raw;
}

export function normalizeDistrictLabel(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  return raw
    .split(/\s+/)
    .map((part) => part.charAt(0).toLocaleUpperCase('tr-TR') + part.slice(1).toLocaleLowerCase('tr-TR'))
    .join(' ');
}

export function marketDocId(
  scopeType: 'country' | 'city' | 'district',
  parts: { country?: string; city?: string; district?: string },
): string {
  if (scopeType === 'country') return `country_${normalizeMarketKey(parts.country ?? 'turkiye')}`;
  if (scopeType === 'city') {
    return `city_${normalizeMarketKey(parts.city ?? '')}`;
  }
  return `district_${normalizeMarketKey(parts.city ?? '')}_${normalizeMarketKey(parts.district ?? '')}`;
}

export function defaultCountrySettings(environment: 'sandbox' | 'live' = 'live'): MarketLocationSettings {
  return {
    scopeType: 'country',
    country: 'Türkiye',
    normalizedCountry: 'turkiye',
    marketState: 'provider_only',
    consumerOnboarding: false,
    corporateOnboarding: false,
    providerOnboarding: true,
    normalJobs: false,
    emergencyJobs: false,
    environment,
    isTestData: environment === 'sandbox',
  };
}

export function defaultCitySettings(city: string, environment: 'sandbox' | 'live' = 'live'): MarketLocationSettings {
  const label = normalizeCityLabel(city);
  const key = normalizeMarketKey(label);
  const isIzmir = key === 'izmir';
  return {
    scopeType: 'city',
    country: 'Türkiye',
    city: label,
    normalizedCountry: 'turkiye',
    normalizedCity: key,
    marketState: isIzmir ? 'customer_pilot' : 'provider_only',
    consumerOnboarding: false,
    corporateOnboarding: false,
    providerOnboarding: true,
    normalJobs: false,
    emergencyJobs: false,
    isPilotCity: isIzmir,
    pilotTargetCleanJobs: isIzmir ? IZMIR_PILOT_TARGET : undefined,
    environment,
    isTestData: environment === 'sandbox',
  };
}

export function defaultDistrictSettings(
  city: string,
  district: string,
  environment: 'sandbox' | 'live' = 'live',
): MarketLocationSettings {
  const cityDefaults = defaultCitySettings(city, environment);
  return {
    ...cityDefaults,
    scopeType: 'district',
    district: normalizeDistrictLabel(district),
    normalizedDistrict: normalizeMarketKey(district),
    consumerOnboarding: false,
    corporateOnboarding: false,
    normalJobs: false,
    emergencyJobs: false,
  };
}

export function parseMarketLocationDoc(id: string, data: Json): MarketLocationSettings {
  const scopeType = String(data.scopeType ?? '') as MarketLocationSettings['scopeType'];
  return {
    scopeType: scopeType || (id.startsWith('district_') ? 'district' : id.startsWith('city_') ? 'city' : 'country'),
    country: String(data.country ?? 'Türkiye'),
    city: data.city != null ? String(data.city) : undefined,
    district: data.district != null ? String(data.district) : undefined,
    normalizedCountry: String(data.normalizedCountry ?? 'turkiye'),
    normalizedCity: data.normalizedCity != null ? String(data.normalizedCity) : undefined,
    normalizedDistrict: data.normalizedDistrict != null ? String(data.normalizedDistrict) : undefined,
    marketState: String(data.marketState ?? 'closed') as MarketState,
    consumerOnboarding: data.consumerOnboarding === true,
    corporateOnboarding: data.corporateOnboarding === true,
    providerOnboarding: data.providerOnboarding === true,
    normalJobs: data.normalJobs === true,
    emergencyJobs: data.emergencyJobs === true,
    isPilotCity: data.isPilotCity === true,
    pilotTargetCleanJobs: Number.isFinite(Number(data.pilotTargetCleanJobs))
      ? Number(data.pilotTargetCleanJobs)
      : undefined,
    environment: data.isTestData === true ? 'sandbox' : 'live',
    isTestData: data.isTestData === true,
    testRunId: data.testRunId != null ? String(data.testRunId) : undefined,
    updatedAt: data.updatedAt,
    updatedByStaffId: data.updatedByStaffId != null ? String(data.updatedByStaffId) : undefined,
    lastChangeReason: data.lastChangeReason != null ? String(data.lastChangeReason) : undefined,
    categoryOverrides: data.categoryOverrides && typeof data.categoryOverrides === 'object'
      ? Object.fromEntries(
          Object.entries(data.categoryOverrides as Json).map(([k, v]) => [k, v === true]),
        )
      : undefined,
  };
}

export function mergeMarketSettings(
  base: MarketLocationSettings,
  override: Partial<MarketLocationSettings>,
): MarketLocationSettings {
  return {
    ...base,
    ...override,
    scopeType: override.scopeType ?? base.scopeType,
    country: override.country ?? base.country,
    city: override.city ?? base.city,
    district: override.district ?? base.district,
    normalizedCountry: override.normalizedCountry ?? base.normalizedCountry,
    normalizedCity: override.normalizedCity ?? base.normalizedCity,
    normalizedDistrict: override.normalizedDistrict ?? base.normalizedDistrict,
    marketState: override.marketState ?? base.marketState,
    consumerOnboarding: override.consumerOnboarding ?? base.consumerOnboarding,
    corporateOnboarding: override.corporateOnboarding ?? base.corporateOnboarding,
    providerOnboarding: override.providerOnboarding ?? base.providerOnboarding,
    normalJobs: override.normalJobs ?? base.normalJobs,
    emergencyJobs: override.emergencyJobs ?? base.emergencyJobs,
    isPilotCity: override.isPilotCity ?? base.isPilotCity,
    pilotTargetCleanJobs: override.pilotTargetCleanJobs ?? base.pilotTargetCleanJobs,
    environment: override.environment ?? base.environment,
    isTestData: override.isTestData ?? base.isTestData,
    testRunId: override.testRunId ?? base.testRunId,
    categoryOverrides:
      base.categoryOverrides || override.categoryOverrides
        ? { ...base.categoryOverrides, ...override.categoryOverrides }
        : undefined,
  };
}

export function resolveEffectiveMarketSettings(params: {
  city: string;
  district: string;
  countryDoc?: MarketLocationSettings | null;
  cityDoc?: MarketLocationSettings | null;
  districtDoc?: MarketLocationSettings | null;
  environment?: 'sandbox' | 'live';
}): MarketLocationSettings {
  const cityLabel = normalizeCityLabel(params.city);
  const districtLabel = normalizeDistrictLabel(params.district);
  const env = params.environment ?? 'live';
  let effective = mergeMarketSettings(
    defaultCountrySettings(env),
    params.countryDoc ?? {},
  );
  effective = mergeMarketSettings(effective, defaultCitySettings(cityLabel, env));
  effective = mergeMarketSettings(effective, params.cityDoc ?? {});
  effective = mergeMarketSettings(effective, defaultDistrictSettings(cityLabel, districtLabel, env));
  effective = mergeMarketSettings(effective, params.districtDoc ?? {});
  return effective;
}

function actionFlag(settings: MarketLocationSettings, action: MarketAction): boolean {
  switch (action) {
    case 'consumer_onboarding':
      return settings.consumerOnboarding;
    case 'corporate_onboarding':
      return settings.corporateOnboarding;
    case 'provider_onboarding':
      return settings.providerOnboarding;
    case 'normal_job':
      return settings.normalJobs;
    case 'emergency_job':
      return settings.emergencyJobs;
    case 'checkout_init':
      return settings.normalJobs;
    default:
      return false;
  }
}

export function resolveScopeUsed(
  settings: MarketLocationSettings,
  districtDoc?: MarketLocationSettings | null,
  cityDoc?: MarketLocationSettings | null,
): 'country' | 'city' | 'district' {
  if (districtDoc) return 'district';
  if (cityDoc) return 'city';
  return settings.scopeType === 'district' ? 'district' : settings.scopeType === 'city' ? 'city' : 'country';
}

export function evaluateMarketEligibility(
  settings: MarketLocationSettings,
  action: MarketAction,
  scopeResolved: 'country' | 'city' | 'district',
): MarketEligibilityResult {
  const allowed = actionFlag(settings, action);
  if (allowed) {
    return {
      allowed: true,
      action,
      reasonCode: 'allowed',
      marketState: settings.marketState,
      scopeResolved,
    };
  }
  const message =
    action === 'corporate_onboarding' ? CORPORATE_DENIED_MESSAGE
      : action === 'provider_onboarding' ? PROVIDER_DENIED_MESSAGE
        : CONSUMER_DENIED_MESSAGE;
  return {
    allowed: false,
    action,
    reasonCode: `market_${settings.marketState}_${action}_denied`,
    message,
    marketState: settings.marketState,
    scopeResolved,
  };
}

export function sanitizeMarketProjection(input: Json): Json {
  const allowed = new Set([
    'scopeType',
    'country',
    'city',
    'district',
    'marketState',
    'consumerOnboarding',
    'corporateOnboarding',
    'providerOnboarding',
    'normalJobs',
    'emergencyJobs',
    'isPilotCity',
    'pilotTargetCleanJobs',
    'environment',
    'isTestData',
    'testRunId',
    'updatedAt',
    'updatedByStaffId',
    'lastChangeReason',
    'enabledConsumerDistrictCount',
    'enabledCorporateDistrictCount',
    'activeJobs',
    'cleanCompletedJobs',
    'unresolvedQualityCases',
    'uncoveredCategories',
    'providerApplicationStatus',
    'categoryOverrides',
    'id',
  ]);
  const out: Json = {};
  for (const [key, value] of Object.entries(input)) {
    // Firestore rejects `undefined` field values outright, and this
    // projection's output is written directly into adminAuditEvents
    // (before/after) as well as returned to the client — skip undefined
    // rather than let a live-environment write (testRunId is `undefined`
    // for non-sandbox) crash the whole handler.
    if (!allowed.has(key) || value === undefined) continue;
    out[key] = value;
  }
  return out;
}

export function isCleanPilotJob(job: Json): boolean {
  const cityKey = normalizeMarketKey(job.city ?? job.serviceCity ?? '');
  if (cityKey !== 'izmir') return false;
  const status = String(job.status ?? '').trim();
  const closureStatus = String(job.closureStatus ?? '').trim();
  if (status !== 'closed' && closureStatus !== 'closed') return false;
  const workflow = (job.workflow as Json | undefined) ?? {};
  const otpConfirmed =
    workflow.otpConfirmed === true ||
    job.otpConfirmed === true ||
    String(job.otpStatus ?? '') === 'confirmed' ||
    String(job.otpStatus ?? '') === 'used';
  if (!otpConfirmed) return false;
  const evidence = evaluateEvidenceComplete(job);
  if (!evidence.ok) return false;
  if (job.correctionRequired === true || job.activeCorrectionId) return false;
  if (String(job.correctionStatus ?? '') === 'open') return false;
  if (job.hasOpenComplaint === true || String(job.complaintStatus ?? '') === 'open') return false;
  if (job.hasOpenDispute === true || String(job.disputeStatus ?? '') === 'open') return false;
  if (job.fraudAlertOpen === true || job.securityAlertOpen === true) return false;
  if (job.unresolvedFraudAlert === true || job.unresolvedSecurityAlert === true) return false;
  const paymentStatus = String(job.paymentStatus ?? '').trim();
  const paymentOk =
    paymentStatus === 'mock_paid' ||
    paymentStatus === 'paid' ||
    paymentStatus === 'paid_held' ||
    paymentStatus === 'completed' ||
    paymentStatus === 'provider_release_approved' ||
    job.isMockPayment === true;
  if (!paymentOk) return false;
  return true;
}

export function pilotReviewRequired(cleanCount: number, target = IZMIR_PILOT_TARGET): boolean {
  return cleanCount >= target;
}
