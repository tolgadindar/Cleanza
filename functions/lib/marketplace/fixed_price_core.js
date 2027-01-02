"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CALL_REASONS = exports.CONTACT_PAUSE_MS = exports.SEEN_WITHOUT_ORDER = exports.FIXED_PRICE_REMINDER_PAUSE_MS = exports.timeMs = exports.PRICE_CONFIRM_ASK_MS = exports.PRICE_VALID_MS = exports.FIXED_PRICE_TERMS = exports.FIXED_PRICE_TERMS_VERSION = exports.MAX_JOB_SUGGESTION_LENGTH = exports.MAX_SERVICE_FEE = exports.MAX_FIXED_PRICE = void 0;
exports.fixedPriceJob = fixedPriceJob;
exports.fixedPriceJobsFor = fixedPriceJobsFor;
exports.keptJobIds = keptJobIds;
exports.mayPriceJob = mayPriceJob;
exports.livePrices = livePrices;
exports.isStalePrice = isStalePrice;
exports.normalizeFixedPrices = normalizeFixedPrices;
exports.normalizeServiceFees = normalizeServiceFees;
exports.pricesToConfirm = pricesToConfirm;
exports.fixedPriceCustomerTotal = fixedPriceCustomerTotal;
exports.publicProviderName = publicProviderName;
exports.publicProviderProfile = publicProviderProfile;
exports.fixedPriceCatalog = fixedPriceCatalog;
exports.pricedCoverage = pricedCoverage;
exports.pricedUstasOf = pricedUstasOf;
exports.compareFixedPrices = compareFixedPrices;
exports.missingFixedPriceStep = missingFixedPriceStep;
exports.fixedPriceProgress = fixedPriceProgress;
exports.fixedPriceEntry = fixedPriceEntry;
exports.fixedPriceCallReason = fixedPriceCallReason;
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
const https_1 = require("firebase-functions/v2/https");
const tr_provinces_1 = require("../admin/tr_provinces");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const fixed_price_jobs_1 = require("./fixed_price_jobs");
const product_order_core_1 = require("./product_order_core");
const usta_tier_core_1 = require("./usta_tier_core");
const provider_match_helpers_1 = require("./provider_match_helpers");
exports.MAX_FIXED_PRICE = 500000;
exports.MAX_SERVICE_FEE = 5000;
exports.MAX_JOB_SUGGESTION_LENGTH = 200;
/**
 * What an usta agrees to before the first save. Change the version with the
 * text: every usta is then asked again.
 */
exports.FIXED_PRICE_TERMS_VERSION = '2026-12-27';
exports.FIXED_PRICE_TERMS = [
    'Yazdığım fiyat, işin kapsamında yazanların tamamı için geçerlidir. Kapıda fiyat artırmam; ek iş çıkarsa uygulamadan ek iş kaydı açarım.',
    'Kısa adım, fotoğrafım, puanım, hizmet verdiğim ilçeler ve fiyatlarım müşterilere gösterilebilir. Telefonum ve soyadım gösterilmez.',
    'İş anlatılandan farklı çıkar ve müşteri vazgeçerse, yerinde çektiğim fotoğrafı Cleanza onaylarsa yalnız servis ücreti bana kalır.',
];
const JOB_BY_ID = new Map(fixed_price_jobs_1.FIXED_PRICE_JOBS.map((job) => [job.id, job]));
function fixedPriceJob(id) {
    return JOB_BY_ID.get(id);
}
/** The jobs an usta may price: approved account, and a service area they offer. */
function fixedPriceJobsFor(user) {
    const provider = { ...user, uid: '' };
    if (!(0, product_order_core_1.isProviderUserDoc)(user) || !(0, provider_match_helpers_1.isApprovedProviderDoc)(provider))
        return [];
    return fixed_price_jobs_1.FIXED_PRICE_JOBS.filter((job) => (0, provider_match_helpers_1.providerHasAnyCategory)(provider, [job.serviceId]));
}
const amounts = (raw) => Object.fromEntries(Object.entries((raw ?? {})).filter((e) => typeof e[1] === 'number'));
/**
 * Jobs above the usta's tier that were priced before tiers existed: those
 * prices stay (owner, 1 Jan 2027). A list without the field is from that time.
 */
function keptJobIds(saved) {
    return Array.isArray(saved.keptJobIds)
        ? saved.keptJobIds.filter((id) => typeof id === 'string')
        : Object.keys(amounts(saved.prices)).filter((id) => (JOB_BY_ID.get(id)?.scope ?? 'basit') !== 'basit');
}
/** May this usta have a price for the job: their tier allows it, or the price is from before tiers. */
function mayPriceJob(user, job, kept) {
    return (0, usta_tier_core_1.tierAllows)((0, usta_tier_core_1.ustaTierOf)(user), job.scope) || kept.includes(job.id);
}
/**
 * The stored prices that count now. Everything that shows, sells or opens a
 * place by price reads them here, so a lost badge takes its prices off sale.
 */
function livePrices(user, saved) {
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
exports.PRICE_VALID_MS = 60 * DAY_MS;
exports.PRICE_CONFIRM_ASK_MS = 50 * DAY_MS;
/** A Firestore time in ms, or null. */
const timeMs = (value) => value?.toMillis?.() ?? null;
exports.timeMs = timeMs;
/** Every save writes the time; a list without one is from before the rule and counts as fresh. */
function isStalePrice(confirmedAtMs, nowMs, limitMs = exports.PRICE_VALID_MS) {
    return confirmedAtMs !== null && nowMs - confirmedAtMs > limitMs;
}
function wholeLira(value, label, min, max) {
    // Number(null), Number('') and Number(true) are numbers; a price is not.
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
        throw new https_1.HttpsError('invalid-argument', `${label}: ${min} ile ${max} arasında tam bir tutar yazın.`);
    }
    return value;
}
function plainObject(raw, message) {
    if (raw == null || typeof raw !== 'object' || Array.isArray(raw))
        throw new https_1.HttpsError('invalid-argument', message);
    return raw;
}
/** Job id -> what the usta is paid. A job left out has no price. */
function normalizeFixedPrices(raw, allowed) {
    const byId = new Map(allowed.map((job) => [job.id, job]));
    const out = {};
    for (const [id, price] of Object.entries(plainObject(raw, 'Fiyat listesi geçersiz.'))) {
        const job = byId.get(id);
        if (!job) {
            throw new https_1.HttpsError('invalid-argument', `${fixedPriceJob(id)?.title ?? 'Bu iş'} hizmet alanlarınızda yok.`);
        }
        out[id] = wholeLira(price, job.title, 1, exports.MAX_FIXED_PRICE);
    }
    return out;
}
/** District -> service fee. 0 means "I come for free"; a district left out is not served. */
function normalizeServiceFees(raw, city) {
    const allowed = new Set((0, product_order_core_1.productDistricts)(city));
    const out = {};
    for (const [typed, fee] of Object.entries(plainObject(raw, 'Servis ücretleri geçersiz.'))) {
        const district = (0, tr_provinces_1.canonicalDistrict)(city, typed) ?? typed;
        if (!allowed.has(district))
            throw new https_1.HttpsError('invalid-argument', `Bilinmeyen ilçe: ${district}`);
        out[district] = wholeLira(fee, `${district} servis ücreti`, 0, exports.MAX_SERVICE_FEE);
    }
    return out;
}
/** Changed prices that look like a slip of the finger and were not confirmed. */
function pricesToConfirm(prices, previous, confirmed) {
    return Object.entries(prices)
        .filter(([id, price]) => {
        const job = fixedPriceJob(id);
        if (!job || previous[id] === price || confirmed.includes(id))
            return false;
        return price < job.askBelow || price > job.askAbove;
    })
        .map(([id]) => id);
}
/**
 * What the customer pays for jobs of one usta in one district; null when the
 * usta has no price for one of them or does not go there.
 */
function fixedPriceCustomerTotal(params) {
    const { prices, fees, jobIds, district } = params;
    if (jobIds.length === 0 || fees[district] === undefined)
        return null;
    if (jobIds.some((id) => prices[id] === undefined))
        return null;
    const amount = (0, cleanza_pricing_1.roundMoney)(jobIds.reduce((sum, id) => sum + prices[id], fees[district]));
    return (0, cleanza_pricing_1.calculateCleanzaPricing)(amount, params.config ?? cleanza_pricing_1.DEFAULT_FINANCE_CONFIG, { quiet: true }).customerTotal;
}
function text(value) {
    return typeof value === 'string' ? value.trim() : '';
}
/** "Mehmet Kaya" -> "Mehmet K.", as the app's PublicDisplayName does. */
function publicProviderName(user) {
    const words = (value) => value.split(/\s+/).filter(Boolean);
    const names = [text(user.firstName), text(user.lastName)].filter(Boolean).join(' ')
        || text(user.publicDisplayName) || text(user.displayName) || text(user.fullName);
    // An account made from an e-mail or a phone number may carry it as its name.
    if (!names || /[@\d]/.test(names))
        return 'Usta';
    const parts = words(names);
    const cap = (word) => word.charAt(0).toLocaleUpperCase('tr') + word.slice(1);
    if (parts.length === 1)
        return cap(parts[0]);
    return `${cap(parts[0])} ${parts[parts.length - 1].charAt(0).toLocaleUpperCase('tr')}.`;
}
/**
 * What anyone may see of an usta. Built field by field: the `users` record
 * also holds the phone, e-mail and address, so it is never spread or passed on.
 */
function publicProviderProfile(providerId, user, saved, config = cleanza_pricing_1.DEFAULT_FINANCE_CONFIG) {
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
        tier: (0, usta_tier_core_1.ustaTierOf)(user),
        city: saved.city,
        services: Object.entries(fixed_price_jobs_1.FIXED_PRICE_SERVICES)
            .map(([serviceId, name]) => ({
            serviceId,
            name,
            jobs: jobs
                .filter((job) => job.serviceId === serviceId)
                .map(({ id, title, includes, excludes }) => ({ id, title, includes, excludes })),
        }))
            .filter((service) => service.jobs.length > 0),
        totals: Object.fromEntries(Object.keys(saved.fees).sort((a, b) => a.localeCompare(b, 'tr')).map((district) => [
            district,
            Object.fromEntries(jobs.map((job) => [
                job.id,
                fixedPriceCustomerTotal({ ...saved, jobIds: [job.id], district, config }),
            ])),
        ])),
    };
}
/** Every job a customer can look up, whether or not an usta has priced it yet. */
function fixedPriceCatalog() {
    return Object.entries(fixed_price_jobs_1.FIXED_PRICE_SERVICES).map(([serviceId, name]) => ({
        serviceId,
        name,
        jobs: fixed_price_jobs_1.FIXED_PRICE_JOBS
            .filter((job) => job.serviceId === serviceId)
            .map(({ id, title, includes, excludes }) => ({ id, title, includes, excludes })),
    }));
}
/**
 * What an usta opens with their prices, or null. The owner's rule (1 Jan 2027):
 * a district is open for a category only while an usta with a price in that
 * category goes there; an approved usta without a price opens nothing. This is
 * the one definition: the customer's list and the opening of places for
 * requests and ads both ask here. Prices nobody confirmed lately and paused or
 * suspended ustas do not count. Test accounts are the caller's to keep apart.
 */
function pricedCoverage(user, saved, nowMs) {
    const city = (0, tr_provinces_1.canonicalProvince)(saved.city);
    if (!city || !(0, provider_match_helpers_1.isActiveProvider)({ ...user, uid: '' }) || isStalePrice(saved.confirmedAtMs, nowMs))
        return null;
    const jobs = fixedPriceJobsFor(user).filter((job) => saved.prices[job.id] !== undefined);
    const districts = Object.keys(saved.fees);
    if (jobs.length === 0 || districts.length === 0)
        return null;
    return { city, districts, serviceIds: [...new Set(jobs.map((job) => job.serviceId))] };
}
const isCompared = ({ user, saved }, city, forTest) => saved.city === city && (user.isTestAccount === true) === forTest;
/**
 * Every usta with a price who goes to the district, whatever the job. An usta
 * without a price is left out (owner decision 1 Jan 2027).
 */
function pricedUstasOf(params) {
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
/**
 * One job in one district across ustas, in customer totals. No average and no
 * "cheapest" label: the range a customer sees is the first and last offer.
 */
function compareFixedPrices(params) {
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
exports.FIXED_PRICE_REMINDER_PAUSE_MS = 24 * 60 * 60 * 1000;
/** What the usta still has to enter; null once there is a price and a district. */
function missingFixedPriceStep(jobCount, feeCount) {
    if (jobCount > 0 && feeCount > 0)
        return null;
    if (jobCount > 0)
        return 'fees';
    return feeCount > 0 ? 'jobs' : 'start';
}
/** The usta's own numbers, a price for a service they left not counted. */
function fixedPriceProgress(user, saved) {
    return {
        jobCount: fixedPriceJobsFor(user).filter((job) => saved.prices[job.id] !== undefined).length,
        feeCount: Object.keys(saved.fees).length,
    };
}
/**
 * One usta's line in the CRM price list; null for an account that cannot set
 * prices or is a test account. A price for a service the usta left no longer counts.
 */
function fixedPriceEntry(providerId, user, saved, card = { shownAtMs: null, openedAtMs: null, completedAtMs: null }, nowMs = Date.now()) {
    const jobs = fixedPriceJobsFor(user);
    if (jobs.length === 0 || user.isTestAccount === true)
        return null;
    const prices = jobs
        .filter((job) => saved?.prices[job.id] !== undefined)
        .map((job) => ({ title: job.title, amount: saved.prices[job.id] }));
    const fees = Object.entries(saved?.fees ?? {})
        .map(([district, amount]) => ({ district, amount }))
        .sort((a, b) => a.district.localeCompare(b.district, 'tr'));
    const filled = [prices.length > 0, fees.length > 0].filter(Boolean).length;
    return {
        providerId,
        name: [text(user.firstName), text(user.lastName)].filter(Boolean).join(' ')
            || text(user.displayName) || text(user.fullName) || text(user.publicDisplayName) || 'İsimsiz usta',
        city: (0, tr_provinces_1.canonicalProvince)(saved?.city) ?? (0, tr_provinces_1.canonicalProvince)(user.serviceCity) ?? (0, tr_provinces_1.canonicalProvince)(user.city) ?? '',
        tier: usta_tier_core_1.TIER_LABELS[(0, usta_tier_core_1.ustaTierOf)(user)],
        services: [...new Set(jobs.map((job) => fixed_price_jobs_1.FIXED_PRICE_SERVICES[job.serviceId]))],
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
exports.SEEN_WITHOUT_ORDER = 20;
/** After a talk the usta is left alone this long. */
exports.CONTACT_PAUSE_MS = 7 * DAY_MS;
/** Why the team should talk to an usta today, most useful first. */
exports.CALL_REASONS = ['seen_no_order', 'stale', 'partial', 'none'];
/** Null: nothing to talk about, asked not to be called, or spoken to lately. */
function fixedPriceCallReason(params) {
    const { entry, seen, orders, contactedAtMs, optedOut, nowMs } = params;
    if (optedOut || (contactedAtMs !== null && nowMs - contactedAtMs < exports.CONTACT_PAUSE_MS))
        return null;
    if (entry.status !== 'ready')
        return entry.status;
    if (entry.stale)
        return 'stale';
    return seen >= exports.SEEN_WITHOUT_ORDER && orders === 0 ? 'seen_no_order' : null;
}
