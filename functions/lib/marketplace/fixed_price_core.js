"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FIXED_PRICE_JOBS = exports.FIXED_PRICE_SERVICES = exports.FIXED_PRICE_TERMS = exports.FIXED_PRICE_TERMS_VERSION = exports.MAX_JOB_SUGGESTION_LENGTH = exports.MAX_SERVICE_FEE = exports.MAX_FIXED_PRICE = void 0;
exports.fixedPriceJob = fixedPriceJob;
exports.fixedPriceJobsFor = fixedPriceJobsFor;
exports.normalizeFixedPrices = normalizeFixedPrices;
exports.normalizeServiceFees = normalizeServiceFees;
exports.pricesToConfirm = pricesToConfirm;
exports.fixedPriceCustomerTotal = fixedPriceCustomerTotal;
exports.publicProviderName = publicProviderName;
exports.publicProviderProfile = publicProviderProfile;
exports.fixedPriceCatalog = fixedPriceCatalog;
exports.compareFixedPrices = compareFixedPrices;
exports.fixedPriceEntry = fixedPriceEntry;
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
const https_1 = require("firebase-functions/v2/https");
const tr_provinces_1 = require("../admin/tr_provinces");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const product_order_core_1 = require("./product_order_core");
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
exports.FIXED_PRICE_SERVICES = {
    su_tesisati: 'Su Tesisatı',
    elektrik: 'Elektrik',
    boya_badana: 'Boya Badana',
    montaj: 'Montaj',
    klima: 'Klima',
    cilingir: 'Çilingir',
};
const PAINT_LABOUR = 'Duvar ve tavana iki kat boya, küçük çatlak tamiri, zemin ve eşya örtme. Boş ya da eşyası toplanmış ev.';
const PAINT_EXCLUDES = 'Rutubet, alçı, kapı ve pencere boyası.';
function paintJobs(id, home, below, above) {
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
const small = (id, serviceId, title, includes, excludes) => ({ id, serviceId, title, includes, excludes, askBelow: 100, askAbove: 10000 });
/** No job here may need a licence: gas, F-gas, electrical panel and pest control stay out. */
exports.FIXED_PRICE_JOBS = [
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
const JOB_BY_ID = new Map(exports.FIXED_PRICE_JOBS.map((job) => [job.id, job]));
function fixedPriceJob(id) {
    return JOB_BY_ID.get(id);
}
/** The jobs an usta may price: approved account, and a service area they offer. */
function fixedPriceJobsFor(user) {
    const provider = { ...user, uid: '' };
    if (!(0, product_order_core_1.isProviderUserDoc)(user) || !(0, provider_match_helpers_1.isApprovedProviderDoc)(provider))
        return [];
    return exports.FIXED_PRICE_JOBS.filter((job) => (0, provider_match_helpers_1.providerHasAnyCategory)(provider, [job.serviceId]));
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
    for (const [district, fee] of Object.entries(plainObject(raw, 'Servis ücretleri geçersiz.'))) {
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
        city: saved.city,
        services: Object.entries(exports.FIXED_PRICE_SERVICES)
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
    return Object.entries(exports.FIXED_PRICE_SERVICES).map(([serviceId, name]) => ({
        serviceId,
        name,
        jobs: exports.FIXED_PRICE_JOBS
            .filter((job) => job.serviceId === serviceId)
            .map(({ id, title, includes, excludes }) => ({ id, title, includes, excludes })),
    }));
}
/**
 * One job in one district across ustas, in customer totals. No average and no
 * "cheapest" label: the range a customer sees is the first and last offer.
 */
function compareFixedPrices(params) {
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
/**
 * One usta's line in the CRM price list; null for an account that cannot set
 * prices or is a test account. A price for a service the usta left no longer counts.
 */
function fixedPriceEntry(providerId, user, saved) {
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
        services: [...new Set(jobs.map((job) => exports.FIXED_PRICE_SERVICES[job.serviceId]))],
        status: filled === 2 ? 'ready' : filled === 1 ? 'partial' : 'none',
        jobCount: jobs.length,
        prices,
        fees,
        confirmedAtMs: saved?.confirmedAtMs ?? null,
    };
}
