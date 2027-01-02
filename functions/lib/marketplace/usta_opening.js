"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MARKET_OPENED_BY_USTA = exports.OPENING_CATEGORIES = void 0;
exports.chosenDistricts = chosenDistricts;
exports.worksIn = worksIn;
exports.coverageOf = coverageOf;
exports.openedByPrices = openedByPrices;
exports.loadOpeningUstas = loadOpeningUstas;
exports.ustaOpeningEnabled = ustaOpeningEnabled;
exports.openedByUsta = openedByUsta;
exports.assertServiceRequestAllowed = assertServiceRequestAllowed;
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
const https_1 = require("firebase-functions/v2/https");
const market_location_management_1 = require("../admin/market_location_management");
const tr_provinces_1 = require("../admin/tr_provinces");
const provider_finance_private_1 = require("../payments/provider_finance_private");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const category_id_registry_1 = require("./category_id_registry");
const discovery_rules_1 = require("./discovery_rules");
const fixed_price_core_1 = require("./fixed_price_core");
const fixed_price_places_1 = require("./fixed_price_places");
const provider_match_helpers_1 = require("./provider_match_helpers");
/** The categories customers pick from (JobIntakeConfig.mainCategoryLabels in the app). */
exports.OPENING_CATEGORIES = {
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
exports.MARKET_OPENED_BY_USTA = 'usta_coverage';
/** province|district pairs this usta chose, as the official list spells them. */
function chosenDistricts(provider) {
    const out = new Set();
    const serviceDistricts = Array.isArray(provider.serviceDistricts) ? provider.serviceDistricts : [];
    // `users.district` is where the usta lives; it counts only when they chose nothing else.
    const source = serviceDistricts.length > 0 ? { ...provider, district: undefined } : provider;
    for (const area of (0, provider_match_helpers_1.getProviderServiceAreas)(source)) {
        const city = (0, tr_provinces_1.canonicalProvince)(area.city);
        const district = city ? (0, tr_provinces_1.canonicalDistrict)(city, area.district) : null;
        if (city && district)
            out.add(`${city}|${district}`);
    }
    return out;
}
function isRealUsta(usta) {
    return usta.isTestAccount !== true && usta.isTestData !== true;
}
/** A real, approved usta of the category, priced or not. */
function worksIn(usta, categoryId) {
    return isRealUsta(usta) && (0, provider_match_helpers_1.isEligibleNormalProvider)(usta) && (0, provider_match_helpers_1.providerHasAnyCategory)(usta, [categoryId]);
}
/** Pure rule for one place and category. */
function coverageOf(ustas, place) {
    const closed = { priced: 0, ready: 0, siteVisitCovered: false, open: false };
    const city = (0, tr_provinces_1.canonicalProvince)(place.city);
    const district = city ? (0, tr_provinces_1.canonicalDistrict)(city, place.district) : null;
    const categoryId = (0, category_id_registry_1.canonicalCategoryKey)(place.categoryId);
    if (!city || !district || !(categoryId in exports.OPENING_CATEGORIES))
        return closed;
    const workers = ustas.filter((u) => u.priced?.city === city &&
        u.priced.districts.includes(district) &&
        u.priced.serviceIds.includes(categoryId) &&
        worksIn(u, categoryId));
    const ready = workers.filter((u) => u.financeComplete).length;
    const needsSiteVisit = place.needsSiteVisit === true || (0, discovery_rules_1.requiresDiscoveryForJob)({ categoryId });
    const siteVisitCovered = !needsSiteVisit ||
        ustas.some((u) => isRealUsta(u) && (0, provider_match_helpers_1.isEligibleDiscoveryProvider)(u) && chosenDistricts(u).has(`${city}|${district}`));
    return {
        priced: workers.length,
        ready,
        siteVisitCovered,
        open: ready > 0 && siteVisitCovered && !NEVER_AUTOMATIC.has(categoryId),
    };
}
const amounts = (raw) => Object.fromEntries(Object.entries((raw ?? {})).filter((e) => typeof e[1] === 'number'));
/** `pricedCoverage` of a stored price list, in today's district names and without the places staff closed. */
function openedByPrices(user, saved, settings, nowMs) {
    if (!saved)
        return null;
    const list = { city: saved.city, prices: (0, fixed_price_core_1.livePrices)(user, saved), fees: amounts(saved.fees), confirmedAtMs: (0, fixed_price_core_1.timeMs)(saved.confirmedAt) };
    const priced = (0, fixed_price_core_1.pricedCoverage)(user, list, nowMs);
    if (!priced)
        return null;
    const districts = priced.districts.map((name) => (0, tr_provinces_1.canonicalDistrict)(priced.city, name) ?? name);
    return { ...priced, districts: (0, fixed_price_places_1.withoutClosedPlaces)(settings, priced.city, districts) };
}
/** Every approved usta, with the two private facts the rule needs. */
async function loadOpeningUstas() {
    const db = (0, admin_sdk_1.adminFirestore)();
    const snap = await db
        .collection('users')
        .where('providerStatus', '==', 'approved')
        .where('isProviderApproved', '==', true)
        .get();
    if (snap.empty)
        return [];
    const ofEach = (collection) => db.getAll(...snap.docs.map((doc) => db.collection(collection).doc(doc.id)));
    const [finance, saved, settings] = await Promise.all([
        ofEach('providerFinancePrivate'),
        ofEach('providerFixedPrices'),
        db.collection('system_settings').doc('fixedPrices').get(),
    ]);
    const prices = new Map(saved.map((d) => [d.id, d.data()]));
    const now = Date.now();
    const complete = new Set(finance.filter((d) => (0, provider_finance_private_1.isCompleteFinanceProfile)(d.data() ?? {})).map((d) => d.id));
    return snap.docs.map((doc) => ({
        ...doc.data(),
        uid: doc.id,
        financeComplete: complete.has(doc.id),
        priced: openedByPrices(doc.data(), prices.get(doc.id), settings.data() ?? {}, now),
    }));
}
async function ustaOpeningEnabled() {
    const snap = await (0, admin_sdk_1.adminFirestore)().collection('system_settings').doc('ustaOpening').get();
    return snap.data()?.enabled === true;
}
// The home page asks about every category of a district at once.
const CACHE_MS = 60000;
let cache = null;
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
/** true when an usta opens this category in a district that is closed otherwise. Never throws. */
async function openedByUsta(query, load = openingState) {
    const overrides = query.categoryOverrides ?? {};
    if (overrides[query.categoryId] === false || overrides[(0, category_id_registry_1.canonicalCategoryKey)(query.categoryId)] === false) {
        return false;
    }
    try {
        const { enabled, ustas } = await load();
        return enabled && coverageOf(ustas, query).open;
    }
    catch (error) {
        console.error('USTA_OPENING_CHECK_FAILED', { message: error instanceof Error ? error.message : String(error) });
        return false;
    }
}
/**
 * The gate for a live service request: `market_locations` first, then the
 * ustas. Returns how the place was opened, or throws the market's own refusal.
 */
async function assertServiceRequestAllowed(params, deps = {}) {
    const assertMarket = deps.assertMarket ?? market_location_management_1.assertMarketLocationAllowed;
    try {
        const { categoryOverrides } = await assertMarket(params);
        return { categoryOverrides, openedByUsta: false };
    }
    catch (error) {
        const refused = error instanceof https_1.HttpsError && error.code === 'failed-precondition';
        if (!refused || params.action !== 'normal_job' || (params.environment ?? 'live') !== 'live')
            throw error;
        const categoryOverrides = (error.details?.categoryOverrides ?? {});
        if (!(await (deps.opened ?? openedByUsta)({ ...params, categoryOverrides })))
            throw error;
        return { categoryOverrides: {}, openedByUsta: true };
    }
}
