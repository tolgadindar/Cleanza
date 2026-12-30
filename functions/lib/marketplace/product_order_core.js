"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PRODUCT_INSTALLED_EVIDENCE_LABEL = exports.INSTALL_OVERDUE_AFTER_MS = exports.SELLER_LAST_REMINDER_BEFORE_DEADLINE_MS = exports.SELLER_REMINDER_AFTER_PAID_MS = exports.INSTALL_LIMIT_DAYS = exports.MAX_SELLER_RESCHEDULES = exports.CANCEL_LOCK_TTL_MS = exports.ORDER_ATTRIBUTION_MAX_LENGTH = exports.ORDER_ATTRIBUTION_KEYS = exports.BLOCKING_SELLER_CAPABILITY_STATUSES = exports.PRODUCT_LISTING_STATUSES = exports.MAX_USED_DEFECTS_LENGTH = exports.MAX_USED_USAGE_MONTHS = exports.MAX_USED_WARRANTY_MONTHS = exports.MIN_USED_WARRANTY_MONTHS = exports.PRODUCT_CONDITIONS = exports.PRODUCT_TYPES = exports.PRODUCT_SERVICES = exports.AVIZE_SUBTYPES = exports.MAX_INSTALL_FEE = exports.MAX_UNIT_PRICE = exports.MAX_LINE_QUANTITY = exports.MAX_ORDER_LINES = exports.MAX_LISTING_IMAGES = exports.MIN_LISTING_IMAGES = exports.AUTO_CONFIRM_DAYS = exports.AUTO_CONFIRM_DAY_MS = exports.UNPAID_ORDER_TTL_MS = exports.SELLER_RESPONSE_WINDOW_MS = exports.PRODUCT_ORDER_OFFER_PREFIX = exports.DEFAULT_PRODUCT_TYPE = exports.PRODUCT_PILOT_CITY = exports.PRODUCT_SELLER_CAPABILITY = exports.PRODUCT_INSTALL_JOB_KIND = void 0;
exports.listingCondition = listingCondition;
exports.productTypeServiceId = productTypeServiceId;
exports.listingProductType = listingProductType;
exports.productTypeLabel = productTypeLabel;
exports.productGateJobs = productGateJobs;
exports.productOrderService = productOrderService;
exports.productOrderServiceName = productOrderServiceName;
exports.isOwnStorageObjectUrl = isOwnStorageObjectUrl;
exports.isProviderUserDoc = isProviderUserDoc;
exports.productSellerAllowed = productSellerAllowed;
exports.orderAttribution = orderAttribution;
exports.isCancelInProgress = isCancelInProgress;
exports.izmirDistricts = izmirDistricts;
exports.productCity = productCity;
exports.productDistricts = productDistricts;
exports.isProductInstallJob = isProductInstallJob;
exports.productOrderOfferId = productOrderOfferId;
exports.productOrderStage = productOrderStage;
exports.parseOnBehalfOfProviderId = parseOnBehalfOfProviderId;
exports.normalizeUsedDetails = normalizeUsedDetails;
exports.normalizeProductListingInput = normalizeProductListingInput;
exports.normalizeInstallZoneFees = normalizeInstallZoneFees;
exports.customerDisplayPrice = customerDisplayPrice;
exports.computeProductOrderQuote = computeProductOrderQuote;
exports.canCustomerCancelProductOrder = canCustomerCancelProductOrder;
exports.canSellerRespond = canSellerRespond;
exports.canMarkInstalled = canMarkInstalled;
exports.endOfIstanbulDayAfter = endOfIstanbulDayAfter;
exports.latestInstallMs = latestInstallMs;
exports.checkSellerReschedule = checkSellerReschedule;
exports.canSellerWithdraw = canSellerWithdraw;
exports.sellerSeesBuyerAddress = sellerSeesBuyerAddress;
exports.isSellerResponseExpired = isSellerResponseExpired;
exports.isUnpaidOrderExpired = isUnpaidOrderExpired;
exports.isQuietHourInIstanbul = isQuietHourInIstanbul;
exports.sellerLastReminderDueMs = sellerLastReminderDueMs;
exports.resolveSellerReminder = resolveSellerReminder;
exports.isInstallOverdue = isInstallOverdue;
exports.autoConfirmClockStartMs = autoConfirmClockStartMs;
exports.smsCodeIsDeliveryAcceptance = smsCodeIsDeliveryAcceptance;
exports.resolveAutoConfirmAction = resolveAutoConfirmAction;
exports.productInstallEvidenceOk = productInstallEvidenceOk;
/**
 * Ürün + Montaj pazaryeri (Faz A) — saf kurallar, I/O yok.
 *
 * Sipariş, `jobs` içinde `jobKind: 'product_install'` olan, teklif aşaması
 * olmadan satıcı ustaya doğrudan atanmış sabit fiyatlı bir iştir (bkz.
 * docs/URUN_MONTAJ_FAZ_A_UYGULAMA_PLANI.md). Fiyat yalnız
 * pricing/cleanza_pricing.ts ile hesaplanır (DO_NOT_DUPLICATE); bu dosya
 * sadece usta tutarını (ürün + ek montaj + ilçe montajı) × adet toplar.
 *
 * Alt aşama `productOrder.stage`:
 *   awaiting_payment → awaiting_seller → accepted → installed → completed
 *   (her aşamadan installed öncesine kadar) → cancelled
 */
const https_1 = require("firebase-functions/v2/https");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const izmir_district_centroids_1 = require("../admin/izmir_district_centroids");
const tr_provinces_1 = require("../admin/tr_provinces");
const provider_match_helpers_1 = require("./provider_match_helpers");
exports.PRODUCT_INSTALL_JOB_KIND = 'product_install';
exports.PRODUCT_SELLER_CAPABILITY = 'product_seller';
exports.PRODUCT_PILOT_CITY = 'İzmir';
/** Eski istemciler `productType` göndermez; alanı olmayan ilan = avize. */
exports.DEFAULT_PRODUCT_TYPE = 'avize';
exports.PRODUCT_ORDER_OFFER_PREFIX = 'product_';
exports.SELLER_RESPONSE_WINDOW_MS = 24 * 60 * 60 * 1000;
exports.UNPAID_ORDER_TTL_MS = 24 * 60 * 60 * 1000;
exports.AUTO_CONFIRM_DAY_MS = 24 * 60 * 60 * 1000;
exports.AUTO_CONFIRM_DAYS = 3;
exports.MIN_LISTING_IMAGES = 3;
exports.MAX_LISTING_IMAGES = 10;
exports.MAX_ORDER_LINES = 10;
exports.MAX_LINE_QUANTITY = 20;
exports.MAX_UNIT_PRICE = 500000;
exports.MAX_INSTALL_FEE = 50000;
exports.AVIZE_SUBTYPES = [
    'sarkit',
    'plafonyer',
    'aplik',
    'led',
    'kristal',
    'modern',
    'klasik',
    'diger',
];
/** Ürün satılabilen hizmetler → iş kaydındaki kategori adı. */
exports.PRODUCT_SERVICES = {
    elektrik: 'Elektrik',
    klima: 'Klima',
    beyaz_esya: 'Beyaz Eşya',
    su_aritma: 'Su Arıtma',
    su_tesisati: 'Su Tesisatı',
    cilingir: 'Çilingir',
    montaj: 'Montaj',
    marangoz_dolap: 'Marangoz / Dolap',
    demir_dograma: 'Demir Doğrama',
};
/**
 * Ürün kategorisi → hizmet + alt türler. Elektrik türleri sahip onayı
 * 2026-12-08 (Faz A); diğer hizmetler + 2. el sahip onayı 2026-12-08
 * (Faz B). Gazlı ocak ve 2. el kombi kapsam dışı. İstemci aynası:
 * `ProductMarketplace.types` — birlikte değişir.
 */
exports.PRODUCT_TYPES = {
    // --- Elektrik ---
    avize: { label: 'Avize', serviceId: 'elektrik', subTypes: exports.AVIZE_SUBTYPES, allowsUsed: true },
    aydinlatma: {
        label: 'Aydınlatma & LED',
        serviceId: 'elektrik',
        subTypes: ['spot', 'led_panel', 'serit_led', 'ray_spot', 'dis_mekan', 'diger'],
        allowsUsed: true,
    },
    priz_anahtar: {
        label: 'Priz & Anahtar',
        serviceId: 'elektrik',
        subTypes: ['priz', 'anahtar', 'dimmer', 'usb_priz', 'diger'],
        allowsUsed: false,
    },
    sigorta: {
        label: 'Sigorta & Kaçak Akım',
        serviceId: 'elektrik',
        subTypes: ['otomatik_sigorta', 'kacak_akim', 'parafudr', 'sigorta_kutusu', 'diger'],
        allowsUsed: false,
        regulatedIndicator: 'panel_yenileme',
    },
    su_isitici: {
        label: 'Elektrikli Şofben & Termosifon',
        serviceId: 'elektrik',
        subTypes: ['ani_su_isitici', 'termosifon'],
        allowsUsed: false,
    },
    aspirator: {
        label: 'Aspiratör & Davlumbaz',
        serviceId: 'elektrik',
        subTypes: ['davlumbaz', 'banyo_fani', 'pencere_tipi'],
        allowsUsed: false,
    },
    vantilator: {
        label: 'Tavan Vantilatörü',
        serviceId: 'elektrik',
        subTypes: ['isikli', 'isiksiz'],
        allowsUsed: true,
    },
    akilli_ev: {
        label: 'Akıllı Ev',
        serviceId: 'elektrik',
        subTypes: ['akilli_priz_anahtar', 'akilli_aydinlatma', 'kapi_zili_kamera', 'sensor_hub'],
        allowsUsed: false,
    },
    // --- Klima / Kombi ---
    klima: {
        label: 'Klima',
        serviceId: 'klima',
        subTypes: ['split_inverter', 'split_on_off', 'salon_tipi', 'multi_split'],
        allowsUsed: true,
        // F-gaz mesleki yeterlilik (Florlu Sera Gazları Yönetmeliği) — klima
        // `klima_fgaz` alt uzmanlığı; normal klima bakım işleri etkilenmez.
        regulatedIndicator: 'klima_fgaz_montaj',
    },
    kombi: {
        label: 'Kombi',
        serviceId: 'klima',
        subTypes: ['yogusmali', 'diger'],
        allowsUsed: false,
        regulatedIndicator: 'kombi',
    },
    // --- Beyaz eşya (gazlı ocak yok) ---
    camasir_kurutma: {
        label: 'Çamaşır & Kurutma Makinesi',
        serviceId: 'beyaz_esya',
        subTypes: ['camasir_makinesi', 'kurutmali_camasir', 'kurutma_makinesi'],
        allowsUsed: true,
    },
    bulasik_makinesi: {
        label: 'Bulaşık Makinesi',
        serviceId: 'beyaz_esya',
        subTypes: ['solo', 'ankastre'],
        allowsUsed: true,
    },
    buzdolabi: {
        label: 'Buzdolabı',
        serviceId: 'beyaz_esya',
        subTypes: ['no_frost', 'statik', 'ankastre', 'mini'],
        allowsUsed: true,
    },
    ankastre_pisirme: {
        label: 'Ankastre Fırın & Elektrikli Ocak',
        serviceId: 'beyaz_esya',
        subTypes: ['ankastre_firin', 'elektrikli_ocak', 'ankastre_mikrodalga'],
        allowsUsed: true,
    },
    // --- Su arıtma / Su tesisatı (hijyen: yalnız sıfır) ---
    su_aritma: {
        label: 'Su Arıtma',
        serviceId: 'su_aritma',
        subTypes: ['tezgah_alti', 'tezgah_ustu', 'filtre_seti'],
        allowsUsed: false,
    },
    batarya: {
        label: 'Batarya & Duş Seti',
        serviceId: 'su_tesisati',
        subTypes: ['lavabo_bataryasi', 'eviye_bataryasi', 'banyo_bataryasi', 'dus_seti', 'termostatik'],
        allowsUsed: false,
    },
    vitrifiye: {
        label: 'Klozet, Rezervuar & Lavabo',
        serviceId: 'su_tesisati',
        subTypes: ['klozet', 'gomme_rezervuar', 'lavabo', 'dus_teknesi'],
        allowsUsed: false,
    },
    // --- Çilingir (güvenlik: yalnız sıfır) ---
    kilit: {
        label: 'Kilit & Kapı Güvenliği',
        serviceId: 'cilingir',
        subTypes: ['barel', 'celik_kapi_kilidi', 'akilli_kilit', 'kapi_durbunu', 'kapi_kolu'],
        allowsUsed: false,
    },
    // --- Montaj ---
    tv_aski: {
        label: 'TV Askı Aparatı',
        serviceId: 'montaj',
        subTypes: ['sabit', 'hareketli', 'tavan'],
        allowsUsed: true,
    },
    perde_kornis: {
        label: 'Korniş & Stor Perde',
        serviceId: 'montaj',
        subTypes: ['kornis', 'perde_rayi', 'stor', 'zebra', 'jaluzi'],
        allowsUsed: false,
    },
    raf: {
        label: 'Raf',
        serviceId: 'montaj',
        subTypes: ['duvar_rafi', 'kitaplik', 'banyo_rafi'],
        allowsUsed: true,
    },
    // Mobilya + ev eşyası (sahip onayı 2026-12-12: spotçu / mobilyacı satıcılar,
    // sıfır + 2. el, teslim + kurulum). Yatak ve halı gibi tekstil yok: 2. el izni
    // tür bazında, hijyen türleri kapalı kalır.
    mobilya: {
        label: 'Mobilya',
        serviceId: 'montaj',
        subTypes: [
            'koltuk_takimi',
            'kose_koltuk',
            'yemek_masasi',
            'sandalye',
            'sehpa',
            'tv_unitesi',
            'calisma_masasi',
            'baza_karyola',
            'cocuk_genc_odasi',
            'diger',
        ],
        allowsUsed: true,
    },
    ev_esyasi: {
        label: 'Ev Eşyası',
        serviceId: 'montaj',
        subTypes: ['televizyon', 'kucuk_ev_aleti', 'ayna', 'dekorasyon', 'diger'],
        allowsUsed: true,
    },
    // --- Marangoz / Dolap ---
    ic_kapi: {
        label: 'İç Kapı',
        serviceId: 'marangoz_dolap',
        subTypes: ['amerikan_panel', 'lake', 'ahsap'],
        allowsUsed: true,
    },
    dolap: {
        label: 'Dolap',
        serviceId: 'marangoz_dolap',
        subTypes: ['gardirop', 'mutfak_dolabi', 'banyo_dolabi', 'vestiyer', 'ayakkabilik'],
        allowsUsed: true,
    },
    // --- Demir doğrama (sahip 2026-12-21: demir kapı yapıp satan ustalar; ısmarlama
    // üretim, yalnız sıfır) ---
    demir_kapi: {
        label: 'Demir Kapı',
        serviceId: 'demir_dograma',
        subTypes: ['bina_giris_kapisi', 'bahce_kapisi', 'garaj_kapisi', 'diger'],
        allowsUsed: false,
    },
    demir_korkuluk: {
        label: 'Korkuluk & Ferforje',
        serviceId: 'demir_dograma',
        subTypes: ['balkon_korkulugu', 'merdiven_korkulugu', 'pencere_demiri', 'ferforje', 'diger'],
        allowsUsed: false,
    },
};
exports.PRODUCT_CONDITIONS = ['new', 'used'];
/** 2. el üründe ustanın vereceği en az garanti (sahip kararı 2026-12-08). */
exports.MIN_USED_WARRANTY_MONTHS = 3;
exports.MAX_USED_WARRANTY_MONTHS = 60;
exports.MAX_USED_USAGE_MONTHS = 600;
exports.MAX_USED_DEFECTS_LENGTH = 500;
/** Alanı olmayan (eski) ilan = sıfır. */
function listingCondition(listing) {
    return text(listing.condition) === 'used' ? 'used' : 'new';
}
function productTypeServiceId(productType) {
    return exports.PRODUCT_TYPES[productType]?.serviceId ?? 'elektrik';
}
/** Kayıttaki tür (yoksa avize). Bilinmeyen değer olduğu gibi döner. */
function listingProductType(listing) {
    return text(listing.productType) || exports.DEFAULT_PRODUCT_TYPE;
}
function productTypeLabel(productType) {
    return exports.PRODUCT_TYPES[productType]?.label ?? 'Ürün';
}
/**
 * Belge kapısına verilecek iş kayıtları: belgeli her farklı tür için bir
 * kayıt (türün kendi hizmetiyle; gösterge açıklamaya girer, kapı serbest
 * metinde gösterge arar). Göstergesi olmayan türler basit montajdır ve
 * kapıya gitmez. Her tür ayrı kayıt: ör. klima + kombi sepetinde kapı
 * hem F-gaz hem doğalgaz belgesini ayrı ayrı arar.
 */
function productGateJobs(productTypes, title) {
    return [...new Set(productTypes)]
        .filter((t) => Boolean(exports.PRODUCT_TYPES[t]?.regulatedIndicator))
        .map((t) => {
        const cfg = exports.PRODUCT_TYPES[t];
        return {
            serviceId: cfg.serviceId,
            category: exports.PRODUCT_SERVICES[cfg.serviceId],
            title,
            description: `${cfg.label} montajı (${cfg.regulatedIndicator})`,
        };
    });
}
/**
 * Sipariş işinin hizmeti: sepetteki türler tek hizmetteyse o hizmet,
 * karışıksa genel Montaj (iş kaydı etiketi; belge kapısı türe göre ayrı).
 */
function productOrderService(productTypes) {
    const services = [...new Set(productTypes.map(productTypeServiceId))];
    const serviceId = services.length === 1 ? services[0] : 'montaj';
    return { serviceId, category: exports.PRODUCT_SERVICES[serviceId] };
}
/** Sipariş işinin hizmet adı: tek tür → "<Tür> montajı", karışık → genel. */
function productOrderServiceName(productTypes) {
    const unique = [...new Set(productTypes)];
    return unique.length === 1 ? `${productTypeLabel(unique[0])} montajı` : 'Ürün montajı';
}
exports.PRODUCT_LISTING_STATUSES = [
    'pending_review',
    'active',
    'paused',
    'rejected',
];
/**
 * Firebase Storage indirme URL'si gerçekten `prefix` altındaki bir nesneyi mi
 * gösteriyor? Yalnız yol kısmına bakar (sorgu dizesine gömülen sahte yol
 * kabul edilmez): https://firebasestorage.googleapis.com/v0/b/<bucket>/o/<encodedPath>
 */
function isOwnStorageObjectUrl(url, prefix) {
    let parsed;
    try {
        parsed = new URL(url);
    }
    catch {
        return false;
    }
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'firebasestorage.googleapis.com')
        return false;
    const match = /^\/v0\/b\/[^/]+\/o\/([^/]+)$/.exec(parsed.pathname);
    if (!match)
        return false;
    let objectPath;
    try {
        objectPath = decodeURIComponent(match[1]);
    }
    catch {
        return false;
    }
    if (objectPath.includes('..'))
        return false;
    return objectPath.startsWith(prefix) && objectPath.length > prefix.length;
}
/** İptal başladıysa (iade sürüyor) sipariş başka bir aşamaya geçemez. */
/** Sunucudaki users belgesinden usta mı? (admin_operations / phone_otp ile aynı üçlü.) */
function isProviderUserDoc(user) {
    const roles = Array.isArray(user.roles) ? user.roles.map((r) => String(r)) : [];
    return user.userType === 'provider' || user.isProvider === true || roles.includes('provider');
}
/**
 * Açık pazaryeri (sahip kararı 2026-12-08): ayrı satıcı başvurusu yok —
 * onaylı (askıda/reddedilmiş olmayan) her usta ürün satabilir; ilanlar yine
 * Cleanza onayından geçer. Ekibin `providerCapabilities/{uid}_product_seller`
 * kaydında açıkça verdiği engel (reddet/askıya al) geçerli kalır. Eski yol
 * (onaylı satıcı kaydı) geriye uyum için yeterli sayılır.
 */
exports.BLOCKING_SELLER_CAPABILITY_STATUSES = ['rejected', 'suspended', 'revoked'];
function productSellerAllowed(user, capabilityStatus) {
    if (!isProviderUserDoc(user))
        return { ok: false, reason: 'not_provider' };
    const status = String(capabilityStatus ?? '').trim();
    if (exports.BLOCKING_SELLER_CAPABILITY_STATUSES.includes(status)) {
        return { ok: false, reason: 'blocked' };
    }
    if (status === 'approved' || (0, provider_match_helpers_1.isApprovedProviderDoc)({ uid: '', ...user }))
        return { ok: true };
    return { ok: false, reason: 'not_approved' };
}
/**
 * Which ad an order came from: the campaign labels of the landing link, and of
 * the Meta click id only that there was one. Nothing about the buyer, so the
 * product page sends it whatever the cookie answer was. Only these keys, only
 * [A-Za-z0-9_.-], at most 100 characters each; everything else is dropped.
 */
exports.ORDER_ATTRIBUTION_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
exports.ORDER_ATTRIBUTION_MAX_LENGTH = 100;
function orderAttribution(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        return null;
    const input = raw;
    const found = {};
    for (const key of exports.ORDER_ATTRIBUTION_KEYS) {
        const value = input[key];
        if (typeof value !== 'string')
            continue;
        const clean = value.slice(0, 1000).replace(/[^A-Za-z0-9_.-]/g, '').slice(0, exports.ORDER_ATTRIBUTION_MAX_LENGTH);
        if (clean)
            found[key] = clean;
    }
    if (input.fbclid === true)
        found.fbclid = true;
    return Object.keys(found).length > 0 ? found : null;
}
exports.CANCEL_LOCK_TTL_MS = 10 * 60 * 1000;
function isCancelInProgress(job, nowMs) {
    const order = (job.productOrder ?? {});
    const at = Number(order.cancelLockAtMs ?? 0);
    return at > 0 && nowMs - at < exports.CANCEL_LOCK_TTL_MS;
}
function izmirDistricts() {
    return Object.keys(izmir_district_centroids_1.IZMIR_DISTRICT_CENTROIDS);
}
/**
 * The province a listing or a seller's install zones belong to. Sellers are
 * collected from all of Türkiye (owner, 2026-12-21); records from the İzmir
 * pilot carry 'İzmir' or nothing, and nothing means İzmir.
 */
function productCity(raw) {
    return (0, tr_provinces_1.canonicalProvince)(raw) ?? exports.PRODUCT_PILOT_CITY;
}
/** The districts a seller in that province can install in; none for a non-province. */
function productDistricts(city) {
    const province = (0, tr_provinces_1.canonicalProvince)(city);
    if (!province)
        return [];
    return province === exports.PRODUCT_PILOT_CITY ? izmirDistricts() : [...tr_provinces_1.TR_PROVINCES_DISTRICTS[province]];
}
function isProductInstallJob(job) {
    return String(job?.jobKind ?? '') === exports.PRODUCT_INSTALL_JOB_KIND;
}
function productOrderOfferId(jobId) {
    return `${exports.PRODUCT_ORDER_OFFER_PREFIX}${jobId}`;
}
function productOrderStage(job) {
    const order = (job.productOrder ?? {});
    return String(order.stage ?? '');
}
/**
 * CRM "usta adına ürün ekle": ekip üyesi ustanın gönderdiği fotoğraf/fiyatla
 * ilanı ustanın hesabına girer. Boş = normal (usta kendisi). Geçersiz kimlik
 * (yol ayıracı, aşırı uzun) reddedilir; yetki kontrolü callable'da yapılır.
 */
function parseOnBehalfOfProviderId(raw) {
    const id = String(raw ?? '').trim();
    if (!id)
        return null;
    if (id.length > 128 || !/^[A-Za-z0-9_-]+$/.test(id)) {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz usta kimliği.');
    }
    return id;
}
function text(value) {
    return String(value ?? '').trim();
}
function money(value, field, max, allowZero) {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0) || n > max) {
        throw new https_1.HttpsError('invalid-argument', `${field} geçersiz.`);
    }
    return (0, cleanza_pricing_1.roundMoney)(n);
}
function wholeNumber(value, field, min, max) {
    const n = Number(value);
    if (!Number.isInteger(n) || n < min || n > max) {
        throw new https_1.HttpsError('invalid-argument', `${field} ${min}–${max} arasında tam sayı olmalı.`);
    }
    return n;
}
/**
 * 2. el kuralları (sahip onayı 2026-12-08): yalnız `allowsUsed` türlerde;
 * kullanım süresi, kusur beyanı ve en az 3 ay usta garantisi zorunlu.
 * "Yenilenmiş" ifadesi yönetmelikle korunduğu için durum adı yalnız "2. el".
 */
function normalizeUsedDetails(raw, typeConfig) {
    const conditionRaw = text(raw.condition) || 'new';
    if (!exports.PRODUCT_CONDITIONS.includes(conditionRaw)) {
        throw new https_1.HttpsError('invalid-argument', 'Ürün durumu geçersiz.');
    }
    if (conditionRaw === 'new')
        return { condition: 'new', usedDetails: null };
    if (!typeConfig.allowsUsed) {
        throw new https_1.HttpsError('invalid-argument', `${typeConfig.label} kategorisinde yalnız sıfır ürün satılabilir.`);
    }
    const used = (raw.usedDetails ?? {});
    const defects = text(used.defects);
    if (defects.length < 3 || defects.length > exports.MAX_USED_DEFECTS_LENGTH) {
        throw new https_1.HttpsError('invalid-argument', `Kusur beyanı 3–${exports.MAX_USED_DEFECTS_LENGTH} karakter olmalı (kusur yoksa "Kusur yok" yazın).`);
    }
    return {
        condition: 'used',
        usedDetails: {
            usageMonths: wholeNumber(used.usageMonths, 'Kullanım süresi (ay)', 0, exports.MAX_USED_USAGE_MONTHS),
            defects,
            warrantyMonths: wholeNumber(used.warrantyMonths, 'Garanti süresi (ay)', exports.MIN_USED_WARRANTY_MONTHS, exports.MAX_USED_WARRANTY_MONTHS),
        },
    };
}
/**
 * Usta ürün formu — sunucu doğrulaması. Görseller yalnız ustanın kendi
 * Storage yoluna (`productListings/{uid}/...`) işaret edebilir; başka
 * birinin dosyası ya da dış bağlantı kabul edilmez.
 */
function normalizeProductListingInput(raw, providerId) {
    const title = text(raw.title);
    if (title.length < 5 || title.length > 80) {
        throw new https_1.HttpsError('invalid-argument', 'Başlık 5–80 karakter olmalı.');
    }
    const description = text(raw.description);
    if (description.length < 20 || description.length > 2000) {
        throw new https_1.HttpsError('invalid-argument', 'Açıklama 20–2000 karakter olmalı.');
    }
    const productType = text(raw.productType) || exports.DEFAULT_PRODUCT_TYPE;
    const typeConfig = exports.PRODUCT_TYPES[productType];
    if (!typeConfig) {
        throw new https_1.HttpsError('invalid-argument', 'Ürün kategorisi geçersiz.');
    }
    const subType = text(raw.subType);
    if (!typeConfig.subTypes.includes(subType)) {
        throw new https_1.HttpsError('invalid-argument', 'Ürün türü geçersiz.');
    }
    const dimensions = text(raw.dimensions);
    if (dimensions.length > 120) {
        throw new https_1.HttpsError('invalid-argument', 'Ölçü bilgisi en fazla 120 karakter olabilir.');
    }
    const images = Array.isArray(raw.images)
        ? raw.images.map((v) => text(v)).filter(Boolean)
        : [];
    if (images.length < exports.MIN_LISTING_IMAGES || images.length > exports.MAX_LISTING_IMAGES) {
        throw new https_1.HttpsError('invalid-argument', `En az ${exports.MIN_LISTING_IMAGES}, en fazla ${exports.MAX_LISTING_IMAGES} görsel gerekli.`);
    }
    for (const url of images) {
        if (!isOwnStorageObjectUrl(url, `productListings/${providerId}/`)) {
            throw new https_1.HttpsError('invalid-argument', 'Görseller yalnız kendi yüklediğiniz dosyalar olabilir.');
        }
    }
    return {
        title,
        description,
        productType,
        subType,
        dimensions,
        images,
        productPrice: money(raw.productPrice, 'Ürün fiyatı', exports.MAX_UNIT_PRICE, false),
        extraInstallFee: money(raw.extraInstallFee ?? 0, 'Ek montaj ücreti', exports.MAX_INSTALL_FEE, true),
        inStock: raw.inStock !== false,
        ...normalizeUsedDetails(raw, typeConfig),
    };
}
/** İlçe → montaj ücreti. Boş / 0 = o ilçeye gitmiyor (kayda girmez). İlçeler satıcının ilinden olmalı. */
function normalizeInstallZoneFees(raw, city = exports.PRODUCT_PILOT_CITY) {
    if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) {
        throw new https_1.HttpsError('invalid-argument', 'Montaj bölgeleri geçersiz.');
    }
    const allowed = new Set(productDistricts(city));
    const out = {};
    for (const [typed, fee] of Object.entries(raw)) {
        const district = (0, tr_provinces_1.canonicalDistrict)(city, typed) ?? typed;
        if (!allowed.has(district)) {
            throw new https_1.HttpsError('invalid-argument', `Bilinmeyen ilçe: ${district}`);
        }
        if (fee == null || fee === '' || Number(fee) === 0)
            continue;
        out[district] = money(fee, `${district} montaj ücreti`, exports.MAX_INSTALL_FEE, false);
    }
    return out;
}
/**
 * Herkese açık kayıtlarda yalnız müşteri fiyatı durur (komisyon + KDV dahil,
 * tek adet oranıyla). Kesin fiyatı sipariş anında sunucu hesaplar.
 */
function customerDisplayPrice(providerAmount, config = cleanza_pricing_1.DEFAULT_FINANCE_CONFIG) {
    if (!(providerAmount > 0))
        return 0;
    return (0, cleanza_pricing_1.calculateCleanzaPricing)(providerAmount, config, { itemCount: 1 }).customerTotal;
}
/** Montaj her adet için (sahip kararı); komisyon kademesi toplam adede göre. */
function computeProductOrderQuote(params) {
    if (params.lines.length === 0 || params.lines.length > exports.MAX_ORDER_LINES) {
        throw new https_1.HttpsError('invalid-argument', 'Sepet geçersiz.');
    }
    if (!params.withoutInstallation && !(params.zoneFee > 0)) {
        throw new https_1.HttpsError('failed-precondition', 'Satıcı seçilen ilçeye montaj yapmıyor.');
    }
    const lines = params.lines.map((line) => {
        const quantity = Math.floor(Number(line.quantity));
        if (!Number.isFinite(quantity) || quantity < 1 || quantity > exports.MAX_LINE_QUANTITY) {
            throw new https_1.HttpsError('invalid-argument', `Adet 1–${exports.MAX_LINE_QUANTITY} arasında olmalı.`);
        }
        const unitInstallFee = params.withoutInstallation ? 0 : params.zoneFee;
        const extraInstallFee = params.withoutInstallation ? 0 : line.extraInstallFee;
        const unitProviderAmount = (0, cleanza_pricing_1.roundMoney)(line.productPrice + extraInstallFee + unitInstallFee);
        return {
            ...line,
            quantity,
            extraInstallFee,
            unitInstallFee,
            unitProviderAmount,
            lineProviderAmount: (0, cleanza_pricing_1.roundMoney)(unitProviderAmount * quantity),
        };
    });
    const itemCount = lines.reduce((sum, l) => sum + l.quantity, 0);
    const providerAmount = (0, cleanza_pricing_1.roundMoney)(lines.reduce((sum, l) => sum + l.lineProviderAmount, 0));
    const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(providerAmount, params.config ?? cleanza_pricing_1.DEFAULT_FINANCE_CONFIG, {
        itemCount,
        // Worked out next to every full quote only to split it.
        quiet: params.withoutInstallation === true,
    });
    return { lines, itemCount, providerAmount, pricing };
}
function canCustomerCancelProductOrder(stage) {
    return stage === 'awaiting_payment' || stage === 'awaiting_seller' || stage === 'accepted';
}
function canSellerRespond(stage) {
    return stage === 'awaiting_seller';
}
function canMarkInstalled(stage) {
    return stage === 'accepted';
}
/** How many times a seller may move the install time after accepting. */
exports.MAX_SELLER_RESCHEDULES = 2;
/**
 * A distance sale is performed within 30 days of the order (Mesafeli
 * Sözleşmeler Yönetmeliği md. 16/1). The install days on offer, the seller's
 * approval and a later date change all stop there.
 */
exports.INSTALL_LIMIT_DAYS = 30;
/** The last millisecond of the Nth day after [ms]'s day, Istanbul time (UTC+3 all year). */
function endOfIstanbulDayAfter(ms, days) {
    const day = 24 * 60 * 60 * 1000;
    const offset = 3 * 60 * 60 * 1000;
    return (Math.floor((ms + offset) / day) + days + 1) * day - offset - 1;
}
function latestInstallMs(orderedAtMs) {
    return endOfIstanbulDayAfter(orderedAtMs, exports.INSTALL_LIMIT_DAYS);
}
/**
 * After accepting, a seller who cannot make the agreed time used to have no
 * way to say so in the app. They may now move the install time, to a time
 * still ahead and at most 30 days after the order, at most MAX_SELLER_RESCHEDULES times (the
 * buyer is told each time and may cancel for a full refund); or step back
 * from the order, which refunds the buyer in full.
 */
function checkSellerReschedule(params) {
    if (params.stage !== 'accepted')
        return 'stage';
    if (params.reschedulesUsed >= exports.MAX_SELLER_RESCHEDULES)
        return 'limit';
    if (!(params.newAtMs > params.nowMs) || params.newAtMs > latestInstallMs(params.orderedAtMs || params.nowMs))
        return 'date';
    return 'ok';
}
/** Stepping back is open between accepting and marking the product installed. */
function canSellerWithdraw(stage) {
    return stage === 'accepted';
}
/**
 * The buyer's full address and phone open to the seller when the seller
 * accepts the order, not when the buyer pays: a seller could otherwise read
 * the address of a paid order and then refuse it. Mirrored in firestore.rules
 * (isProductOrderAwaitingSeller).
 */
function sellerSeesBuyerAddress(stage) {
    return stage === 'accepted' || stage === 'installed';
}
function isSellerResponseExpired(sellerDeadlineMs, nowMs) {
    return sellerDeadlineMs > 0 && nowMs >= sellerDeadlineMs;
}
function isUnpaidOrderExpired(createdAtMs, nowMs) {
    return createdAtMs > 0 && nowMs - createdAtMs >= exports.UNPAID_ORDER_TTL_MS;
}
const HOUR_MS = 60 * 60 * 1000;
/** Europe/Istanbul is UTC+3 all year. */
const ISTANBUL_OFFSET_MS = 3 * HOUR_MS;
exports.SELLER_REMINDER_AFTER_PAID_MS = 3 * HOUR_MS;
exports.SELLER_LAST_REMINDER_BEFORE_DEADLINE_MS = 4 * HOUR_MS;
exports.INSTALL_OVERDUE_AFTER_MS = 24 * HOUR_MS;
const QUIET_FROM_HOUR = 22;
const QUIET_UNTIL_HOUR = 8;
const LAST_REMINDER_EVENING_HOUR = 20;
/** No reminder SMS between 22:00 and 08:00 Istanbul time. */
function isQuietHourInIstanbul(ms) {
    const hour = new Date(ms + ISTANBUL_OFFSET_MS).getUTCHours();
    return hour >= QUIET_FROM_HOUR || hour < QUIET_UNTIL_HOUR;
}
/**
 * When the last "your order is about to lapse" reminder is due: four hours
 * before the deadline, or, when that falls in the night, at 20:00 the evening
 * before, so a seller whose deadline is at 02:00 still hears about it awake.
 */
function sellerLastReminderDueMs(deadlineMs) {
    const due = deadlineMs - exports.SELLER_LAST_REMINDER_BEFORE_DEADLINE_MS;
    if (!isQuietHourInIstanbul(due))
        return due;
    const local = new Date(due + ISTANBUL_OFFSET_MS);
    const evening = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), LAST_REMINDER_EVENING_HOUR);
    const sameDay = local.getUTCHours() >= QUIET_FROM_HOUR;
    return (sameDay ? evening : evening - 24 * HOUR_MS) - ISTANBUL_OFFSET_MS;
}
/**
 * A paid order waits 24 hours for the seller. One push and one SMS at payment
 * is all the seller used to get: a missed message meant a lost sale and a
 * buyer refunded after a day of waiting. Reminder 1 comes three hours after
 * payment, reminder 2 (the last) as in sellerLastReminderDueMs; never at night.
 */
function resolveSellerReminder(params) {
    const { paidAtMs, deadlineMs, nowMs, remindersSent } = params;
    if (!(deadlineMs > 0) || nowMs >= deadlineMs || isQuietHourInIstanbul(nowMs))
        return 'none';
    if (remindersSent < 2 && nowMs >= sellerLastReminderDueMs(deadlineMs))
        return 'remind_2';
    if (remindersSent < 1 && paidAtMs > 0 && nowMs - paidAtMs >= exports.SELLER_REMINDER_AFTER_PAID_MS)
        return 'remind_1';
    return 'none';
}
/** Accepted, the install time passed a day ago, still not marked installed. */
function isInstallOverdue(scheduledAtMs, nowMs) {
    return scheduledAtMs > 0 && nowMs - scheduledAtMs >= exports.INSTALL_OVERDUE_AFTER_MS;
}
/**
 * The three silent days start when the product could have been installed: a
 * seller who marks an order installed before the agreed install time does not
 * start the clock early (the buyer's code still completes the order at once).
 */
function autoConfirmClockStartMs(installedAtMs, scheduledAtMs) {
    return installedAtMs > 0 ? Math.max(installedAtMs, scheduledAtMs) : 0;
}
/**
 * The buyer's SMS says "Memnunsaniz kodu ustaya verin": handing the code to
 * the seller is the buyer's approval of the delivery. So when the seller types
 * the code that was sent to the buyer's phone, the order completes without the
 * buyer's in-app "Teslimatı onayla" step. That step only exists in the app, and
 * a buyer who ordered on the static product page has no app, so the seller's
 * code entry used to fail every time and the order waited three days.
 * Not for a buyer confirming in the app themself, and not for test codes.
 *
 * A service job is the same once the customer has approved the work in the app
 * (`customerApprovedWork`): no screen of that flow asks for a second written
 * acceptance, so requiring one left every service job open.
 */
function smsCodeIsDeliveryAcceptance(params) {
    if (!params.actorIsProvider || params.actorIsCustomer || !params.matchedSmsCode)
        return false;
    return params.isProductOrder || params.customerApprovedWork === true;
}
/**
 * 3 gün sessizlik kuralı (yalnız product_install): 1. ve 2. gün hatırlatma,
 * 3. gün otomatik tamamlama. Açık sorun varsa hiçbir şey yapılmaz.
 */
function resolveAutoConfirmAction(params) {
    if (params.hasOpenIssue || !(params.installedAtMs > 0))
        return 'none';
    const elapsedDays = Math.floor((params.nowMs - params.installedAtMs) / exports.AUTO_CONFIRM_DAY_MS);
    if (elapsedDays >= exports.AUTO_CONFIRM_DAYS)
        return 'complete';
    if (elapsedDays >= 2 && params.remindersSent < 2)
        return 'remind_2';
    if (elapsedDays >= 1 && params.remindersSent < 1)
        return 'remind_1';
    return 'none';
}
/** Ürün siparişinde "takılı ürün" fotoğrafı tek ve zorunlu kanıttır. */
exports.PRODUCT_INSTALLED_EVIDENCE_LABEL = 'installed_product';
function productInstallEvidenceOk(job) {
    const workflow = (job.workflow ?? {});
    const after = Array.isArray(workflow.afterMedia)
        ? workflow.afterMedia
        : [];
    return after.some((m) => text(m.label) === exports.PRODUCT_INSTALLED_EVIDENCE_LABEL && text(m.url).length > 0);
}
