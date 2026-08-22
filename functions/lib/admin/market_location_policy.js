"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IZMIR_PILOT_REVIEW_MESSAGE = exports.IZMIR_PILOT_TARGET = exports.PROVIDER_DENIED_MESSAGE = exports.CORPORATE_DENIED_MESSAGE = exports.CONSUMER_DENIED_MESSAGE = void 0;
exports.normalizeMarketKey = normalizeMarketKey;
exports.normalizeCityLabel = normalizeCityLabel;
exports.normalizeDistrictLabel = normalizeDistrictLabel;
exports.marketDocId = marketDocId;
exports.defaultCountrySettings = defaultCountrySettings;
exports.defaultCitySettings = defaultCitySettings;
exports.defaultDistrictSettings = defaultDistrictSettings;
exports.parseMarketLocationDoc = parseMarketLocationDoc;
exports.mergeMarketSettings = mergeMarketSettings;
exports.resolveEffectiveMarketSettings = resolveEffectiveMarketSettings;
exports.resolveScopeUsed = resolveScopeUsed;
exports.evaluateMarketEligibility = evaluateMarketEligibility;
exports.sanitizeMarketProjection = sanitizeMarketProjection;
exports.isCleanPilotJob = isCleanPilotJob;
exports.pilotReviewRequired = pilotReviewRequired;
const admin_operations_1 = require("./admin_operations");
const phase10_closure_1 = require("../marketplace/phase10_closure");
exports.CONSUMER_DENIED_MESSAGE = 'Cleanza henüz bu bölgede hizmet vermiyor.';
exports.CORPORATE_DENIED_MESSAGE = 'Kurumsal hizmetler bu bölgede henüz aktif değil.';
exports.PROVIDER_DENIED_MESSAGE = 'Usta başvuruları bu bölgede şu anda kabul edilmiyor.';
exports.IZMIR_PILOT_TARGET = 20;
exports.IZMIR_PILOT_REVIEW_MESSAGE = 'PİLOT HEDEFİ TAMAMLANDI — YÖNETİCİ İNCELEMESİ GEREKİYOR';
const CITY_ALIASES = {
    izmir: 'İzmir',
    istanbul: 'İstanbul',
    ankara: 'Ankara',
};
function normalizeMarketKey(value) {
    return (0, admin_operations_1.normalizeTurkishSearch)(value).replace(/\s+/g, '_');
}
function normalizeCityLabel(value) {
    const raw = String(value ?? '').trim();
    if (!raw)
        return '';
    const key = normalizeMarketKey(raw).replace(/_/g, '');
    return CITY_ALIASES[key] ?? raw;
}
function normalizeDistrictLabel(value) {
    const raw = String(value ?? '').trim();
    if (!raw)
        return '';
    return raw
        .split(/\s+/)
        .map((part) => part.charAt(0).toLocaleUpperCase('tr-TR') + part.slice(1).toLocaleLowerCase('tr-TR'))
        .join(' ');
}
function marketDocId(scopeType, parts) {
    if (scopeType === 'country')
        return `country_${normalizeMarketKey(parts.country ?? 'turkiye')}`;
    if (scopeType === 'city') {
        return `city_${normalizeMarketKey(parts.city ?? '')}`;
    }
    return `district_${normalizeMarketKey(parts.city ?? '')}_${normalizeMarketKey(parts.district ?? '')}`;
}
function defaultCountrySettings(environment = 'live') {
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
function defaultCitySettings(city, environment = 'live') {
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
        pilotTargetCleanJobs: isIzmir ? exports.IZMIR_PILOT_TARGET : undefined,
        environment,
        isTestData: environment === 'sandbox',
    };
}
function defaultDistrictSettings(city, district, environment = 'live') {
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
function parseMarketLocationDoc(id, data) {
    const scopeType = String(data.scopeType ?? '');
    return {
        scopeType: scopeType || (id.startsWith('district_') ? 'district' : id.startsWith('city_') ? 'city' : 'country'),
        country: String(data.country ?? 'Türkiye'),
        city: data.city != null ? String(data.city) : undefined,
        district: data.district != null ? String(data.district) : undefined,
        normalizedCountry: String(data.normalizedCountry ?? 'turkiye'),
        normalizedCity: data.normalizedCity != null ? String(data.normalizedCity) : undefined,
        normalizedDistrict: data.normalizedDistrict != null ? String(data.normalizedDistrict) : undefined,
        marketState: String(data.marketState ?? 'closed'),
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
            ? Object.fromEntries(Object.entries(data.categoryOverrides).map(([k, v]) => [k, v === true]))
            : undefined,
    };
}
function mergeMarketSettings(base, override) {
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
        categoryOverrides: base.categoryOverrides || override.categoryOverrides
            ? { ...base.categoryOverrides, ...override.categoryOverrides }
            : undefined,
    };
}
function resolveEffectiveMarketSettings(params) {
    const cityLabel = normalizeCityLabel(params.city);
    const districtLabel = normalizeDistrictLabel(params.district);
    const env = params.environment ?? 'live';
    let effective = mergeMarketSettings(defaultCountrySettings(env), params.countryDoc ?? {});
    effective = mergeMarketSettings(effective, defaultCitySettings(cityLabel, env));
    effective = mergeMarketSettings(effective, params.cityDoc ?? {});
    effective = mergeMarketSettings(effective, defaultDistrictSettings(cityLabel, districtLabel, env));
    effective = mergeMarketSettings(effective, params.districtDoc ?? {});
    return effective;
}
function actionFlag(settings, action) {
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
function resolveScopeUsed(settings, districtDoc, cityDoc) {
    if (districtDoc)
        return 'district';
    if (cityDoc)
        return 'city';
    return settings.scopeType === 'district' ? 'district' : settings.scopeType === 'city' ? 'city' : 'country';
}
function evaluateMarketEligibility(settings, action, scopeResolved) {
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
    const message = action === 'corporate_onboarding' ? exports.CORPORATE_DENIED_MESSAGE
        : action === 'provider_onboarding' ? exports.PROVIDER_DENIED_MESSAGE
            : exports.CONSUMER_DENIED_MESSAGE;
    return {
        allowed: false,
        action,
        reasonCode: `market_${settings.marketState}_${action}_denied`,
        message,
        marketState: settings.marketState,
        scopeResolved,
    };
}
function sanitizeMarketProjection(input) {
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
    const out = {};
    for (const [key, value] of Object.entries(input)) {
        // Firestore rejects `undefined` field values outright, and this
        // projection's output is written directly into adminAuditEvents
        // (before/after) as well as returned to the client — skip undefined
        // rather than let a live-environment write (testRunId is `undefined`
        // for non-sandbox) crash the whole handler.
        if (!allowed.has(key) || value === undefined)
            continue;
        out[key] = value;
    }
    return out;
}
function isCleanPilotJob(job) {
    const cityKey = normalizeMarketKey(job.city ?? job.serviceCity ?? '');
    if (cityKey !== 'izmir')
        return false;
    const status = String(job.status ?? '').trim();
    const closureStatus = String(job.closureStatus ?? '').trim();
    if (status !== 'closed' && closureStatus !== 'closed')
        return false;
    const workflow = job.workflow ?? {};
    const otpConfirmed = workflow.otpConfirmed === true ||
        job.otpConfirmed === true ||
        String(job.otpStatus ?? '') === 'confirmed' ||
        String(job.otpStatus ?? '') === 'used';
    if (!otpConfirmed)
        return false;
    const evidence = (0, phase10_closure_1.evaluateEvidenceComplete)(job);
    if (!evidence.ok)
        return false;
    if (job.correctionRequired === true || job.activeCorrectionId)
        return false;
    if (String(job.correctionStatus ?? '') === 'open')
        return false;
    if (job.hasOpenComplaint === true || String(job.complaintStatus ?? '') === 'open')
        return false;
    if (job.hasOpenDispute === true || String(job.disputeStatus ?? '') === 'open')
        return false;
    if (job.fraudAlertOpen === true || job.securityAlertOpen === true)
        return false;
    if (job.unresolvedFraudAlert === true || job.unresolvedSecurityAlert === true)
        return false;
    const paymentStatus = String(job.paymentStatus ?? '').trim();
    const paymentOk = paymentStatus === 'mock_paid' ||
        paymentStatus === 'paid' ||
        paymentStatus === 'paid_held' ||
        paymentStatus === 'completed' ||
        paymentStatus === 'provider_release_approved' ||
        job.isMockPayment === true;
    if (!paymentOk)
        return false;
    return true;
}
function pilotReviewRequired(cleanCount, target = exports.IZMIR_PILOT_TARGET) {
    return cleanCount >= target;
}
