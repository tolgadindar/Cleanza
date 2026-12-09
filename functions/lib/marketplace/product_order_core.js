"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PRODUCT_INSTALLED_EVIDENCE_LABEL = exports.CANCEL_LOCK_TTL_MS = exports.BLOCKING_SELLER_CAPABILITY_STATUSES = exports.PRODUCT_LISTING_STATUSES = exports.MAX_USED_DEFECTS_LENGTH = exports.MAX_USED_USAGE_MONTHS = exports.MAX_USED_WARRANTY_MONTHS = exports.MIN_USED_WARRANTY_MONTHS = exports.PRODUCT_CONDITIONS = exports.PRODUCT_TYPES = exports.PRODUCT_SERVICES = exports.AVIZE_SUBTYPES = exports.MAX_INSTALL_FEE = exports.MAX_UNIT_PRICE = exports.MAX_LINE_QUANTITY = exports.MAX_ORDER_LINES = exports.MAX_LISTING_IMAGES = exports.MIN_LISTING_IMAGES = exports.AUTO_CONFIRM_DAYS = exports.AUTO_CONFIRM_DAY_MS = exports.UNPAID_ORDER_TTL_MS = exports.SELLER_RESPONSE_WINDOW_MS = exports.PRODUCT_ORDER_OFFER_PREFIX = exports.DEFAULT_PRODUCT_TYPE = exports.PRODUCT_PILOT_CITY = exports.PRODUCT_SELLER_CAPABILITY = exports.PRODUCT_INSTALL_JOB_KIND = void 0;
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
exports.isCancelInProgress = isCancelInProgress;
exports.izmirDistricts = izmirDistricts;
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
exports.isSellerResponseExpired = isSellerResponseExpired;
exports.isUnpaidOrderExpired = isUnpaidOrderExpired;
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
exports.CANCEL_LOCK_TTL_MS = 10 * 60 * 1000;
function isCancelInProgress(job, nowMs) {
    const order = (job.productOrder ?? {});
    const at = Number(order.cancelLockAtMs ?? 0);
    return at > 0 && nowMs - at < exports.CANCEL_LOCK_TTL_MS;
}
function izmirDistricts() {
    return Object.keys(izmir_district_centroids_1.IZMIR_DISTRICT_CENTROIDS);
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
/** İlçe → montaj ücreti. Boş / 0 = o ilçeye gitmiyor (kayda girmez). */
function normalizeInstallZoneFees(raw) {
    if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) {
        throw new https_1.HttpsError('invalid-argument', 'Montaj bölgeleri geçersiz.');
    }
    const allowed = new Set(izmirDistricts());
    const out = {};
    for (const [district, fee] of Object.entries(raw)) {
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
    if (!(params.zoneFee > 0)) {
        throw new https_1.HttpsError('failed-precondition', 'Satıcı seçilen ilçeye montaj yapmıyor.');
    }
    const lines = params.lines.map((line) => {
        const quantity = Math.floor(Number(line.quantity));
        if (!Number.isFinite(quantity) || quantity < 1 || quantity > exports.MAX_LINE_QUANTITY) {
            throw new https_1.HttpsError('invalid-argument', `Adet 1–${exports.MAX_LINE_QUANTITY} arasında olmalı.`);
        }
        const unitProviderAmount = (0, cleanza_pricing_1.roundMoney)(line.productPrice + line.extraInstallFee + params.zoneFee);
        return {
            ...line,
            quantity,
            unitInstallFee: params.zoneFee,
            unitProviderAmount,
            lineProviderAmount: (0, cleanza_pricing_1.roundMoney)(unitProviderAmount * quantity),
        };
    });
    const itemCount = lines.reduce((sum, l) => sum + l.quantity, 0);
    const providerAmount = (0, cleanza_pricing_1.roundMoney)(lines.reduce((sum, l) => sum + l.lineProviderAmount, 0));
    const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(providerAmount, params.config ?? cleanza_pricing_1.DEFAULT_FINANCE_CONFIG, {
        itemCount,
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
function isSellerResponseExpired(sellerDeadlineMs, nowMs) {
    return sellerDeadlineMs > 0 && nowMs >= sellerDeadlineMs;
}
function isUnpaidOrderExpired(createdAtMs, nowMs) {
    return createdAtMs > 0 && nowMs - createdAtMs >= exports.UNPAID_ORDER_TTL_MS;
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
