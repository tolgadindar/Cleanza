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
import { HttpsError } from 'firebase-functions/v2/https';
import {
  calculateCleanzaPricing,
  CleanzaPricingResult,
  DEFAULT_FINANCE_CONFIG,
  FinanceConfig,
  roundMoney,
} from '../pricing/cleanza_pricing';
import { IZMIR_DISTRICT_CENTROIDS } from '../admin/izmir_district_centroids';
import { TR_PROVINCES_DISTRICTS, canonicalDistrict, canonicalProvince } from '../admin/tr_provinces';
import { isApprovedProviderDoc } from './provider_match_helpers';

export const PRODUCT_INSTALL_JOB_KIND = 'product_install';
export const PRODUCT_SELLER_CAPABILITY = 'product_seller';
export const PRODUCT_PILOT_CITY = 'İzmir';
/** Eski istemciler `productType` göndermez; alanı olmayan ilan = avize. */
export const DEFAULT_PRODUCT_TYPE = 'avize';
export const PRODUCT_ORDER_OFFER_PREFIX = 'product_';

export const SELLER_RESPONSE_WINDOW_MS = 24 * 60 * 60 * 1000;
export const UNPAID_ORDER_TTL_MS = 24 * 60 * 60 * 1000;
export const AUTO_CONFIRM_DAY_MS = 24 * 60 * 60 * 1000;
export const AUTO_CONFIRM_DAYS = 3;

export const MIN_LISTING_IMAGES = 3;
export const MAX_LISTING_IMAGES = 10;
export const MAX_ORDER_LINES = 10;
export const MAX_LINE_QUANTITY = 20;
export const MAX_UNIT_PRICE = 500000;
export const MAX_INSTALL_FEE = 50000;

export const AVIZE_SUBTYPES = [
  'sarkit',
  'plafonyer',
  'aplik',
  'led',
  'kristal',
  'modern',
  'klasik',
  'diger',
] as const;

export type ProductTypeConfig = {
  label: string;
  /** Montajı yapan hizmet kategorisi (`service_catalog` serviceId). */
  serviceId: ProductServiceId;
  subTypes: readonly string[];
  /** 2. el ilan açılabilir mi (hijyen/güvenlik/gaz türlerinde kapalı). */
  allowsUsed: boolean;
  /**
   * Belgeli (regüle) iş: siparişte ve ilan kaydında belge kapısına
   * (`regulated_work_gate.ts`) bu katalog göstergesi geçirilir. Gösterge
   * türün hizmetinin `service_catalog` göstergelerinden (ya da alt
   * uzmanlık göstergelerinden) gelmeli.
   */
  regulatedIndicator?: string;
};

/** Ürün satılabilen hizmetler → iş kaydındaki kategori adı. */
export const PRODUCT_SERVICES = {
  elektrik: 'Elektrik',
  klima: 'Klima',
  beyaz_esya: 'Beyaz Eşya',
  su_aritma: 'Su Arıtma',
  su_tesisati: 'Su Tesisatı',
  cilingir: 'Çilingir',
  montaj: 'Montaj',
  marangoz_dolap: 'Marangoz / Dolap',
  demir_dograma: 'Demir Doğrama',
} as const;
export type ProductServiceId = keyof typeof PRODUCT_SERVICES;

/**
 * Ürün kategorisi → hizmet + alt türler. Elektrik türleri sahip onayı
 * 2026-12-08 (Faz A); diğer hizmetler + 2. el sahip onayı 2026-12-08
 * (Faz B). Gazlı ocak ve 2. el kombi kapsam dışı. İstemci aynası:
 * `ProductMarketplace.types` — birlikte değişir.
 */
export const PRODUCT_TYPES: Record<string, ProductTypeConfig> = {
  // --- Elektrik ---
  avize: { label: 'Avize', serviceId: 'elektrik', subTypes: AVIZE_SUBTYPES, allowsUsed: true },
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

export const PRODUCT_CONDITIONS = ['new', 'used'] as const;
export type ProductCondition = (typeof PRODUCT_CONDITIONS)[number];
/** 2. el üründe ustanın vereceği en az garanti (sahip kararı 2026-12-08). */
export const MIN_USED_WARRANTY_MONTHS = 3;
export const MAX_USED_WARRANTY_MONTHS = 60;
export const MAX_USED_USAGE_MONTHS = 600;
export const MAX_USED_DEFECTS_LENGTH = 500;

/** Alanı olmayan (eski) ilan = sıfır. */
export function listingCondition(listing: Record<string, unknown>): ProductCondition {
  return text(listing.condition) === 'used' ? 'used' : 'new';
}

export function productTypeServiceId(productType: string): ProductServiceId {
  return PRODUCT_TYPES[productType]?.serviceId ?? 'elektrik';
}

/** Kayıttaki tür (yoksa avize). Bilinmeyen değer olduğu gibi döner. */
export function listingProductType(listing: Record<string, unknown>): string {
  return text(listing.productType) || DEFAULT_PRODUCT_TYPE;
}

export function productTypeLabel(productType: string): string {
  return PRODUCT_TYPES[productType]?.label ?? 'Ürün';
}

/**
 * Belge kapısına verilecek iş kayıtları: belgeli her farklı tür için bir
 * kayıt (türün kendi hizmetiyle; gösterge açıklamaya girer, kapı serbest
 * metinde gösterge arar). Göstergesi olmayan türler basit montajdır ve
 * kapıya gitmez. Her tür ayrı kayıt: ör. klima + kombi sepetinde kapı
 * hem F-gaz hem doğalgaz belgesini ayrı ayrı arar.
 */
export function productGateJobs(productTypes: string[], title: string): Array<Record<string, unknown>> {
  return [...new Set(productTypes)]
    .filter((t) => Boolean(PRODUCT_TYPES[t]?.regulatedIndicator))
    .map((t) => {
      const cfg = PRODUCT_TYPES[t];
      return {
        serviceId: cfg.serviceId,
        category: PRODUCT_SERVICES[cfg.serviceId],
        title,
        description: `${cfg.label} montajı (${cfg.regulatedIndicator})`,
      };
    });
}

/**
 * Sipariş işinin hizmeti: sepetteki türler tek hizmetteyse o hizmet,
 * karışıksa genel Montaj (iş kaydı etiketi; belge kapısı türe göre ayrı).
 */
export function productOrderService(productTypes: string[]): { serviceId: ProductServiceId; category: string } {
  const services = [...new Set(productTypes.map(productTypeServiceId))];
  const serviceId: ProductServiceId = services.length === 1 ? services[0] : 'montaj';
  return { serviceId, category: PRODUCT_SERVICES[serviceId] };
}

/** Sipariş işinin hizmet adı: tek tür → "<Tür> montajı", karışık → genel. */
export function productOrderServiceName(productTypes: string[]): string {
  const unique = [...new Set(productTypes)];
  return unique.length === 1 ? `${productTypeLabel(unique[0])} montajı` : 'Ürün montajı';
}

export const PRODUCT_LISTING_STATUSES = [
  'pending_review',
  'active',
  'paused',
  'rejected',
] as const;

export type ProductOrderStage =
  | 'awaiting_payment'
  | 'awaiting_seller'
  | 'accepted'
  | 'installed'
  | 'completed'
  | 'cancelled';

/**
 * Firebase Storage indirme URL'si gerçekten `prefix` altındaki bir nesneyi mi
 * gösteriyor? Yalnız yol kısmına bakar (sorgu dizesine gömülen sahte yol
 * kabul edilmez): https://firebasestorage.googleapis.com/v0/b/<bucket>/o/<encodedPath>
 */
export function isOwnStorageObjectUrl(url: string, prefix: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'firebasestorage.googleapis.com') return false;
  const match = /^\/v0\/b\/[^/]+\/o\/([^/]+)$/.exec(parsed.pathname);
  if (!match) return false;
  let objectPath: string;
  try {
    objectPath = decodeURIComponent(match[1]);
  } catch {
    return false;
  }
  if (objectPath.includes('..')) return false;
  return objectPath.startsWith(prefix) && objectPath.length > prefix.length;
}

/** İptal başladıysa (iade sürüyor) sipariş başka bir aşamaya geçemez. */
/** Sunucudaki users belgesinden usta mı? (admin_operations / phone_otp ile aynı üçlü.) */
export function isProviderUserDoc(user: Record<string, unknown>): boolean {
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
export const BLOCKING_SELLER_CAPABILITY_STATUSES = ['rejected', 'suspended', 'revoked'] as const;

export function productSellerAllowed(
  user: Record<string, unknown>,
  capabilityStatus: string | null,
): { ok: true } | { ok: false; reason: 'not_provider' | 'blocked' | 'not_approved' } {
  if (!isProviderUserDoc(user)) return { ok: false, reason: 'not_provider' };
  const status = String(capabilityStatus ?? '').trim();
  if ((BLOCKING_SELLER_CAPABILITY_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, reason: 'blocked' };
  }
  if (status === 'approved' || isApprovedProviderDoc({ uid: '', ...user })) return { ok: true };
  return { ok: false, reason: 'not_approved' };
}

/**
 * Which ad an order came from: the campaign labels of the landing link, and of
 * the Meta click id only that there was one. Nothing about the buyer, so the
 * product page sends it whatever the cookie answer was. Only these keys, only
 * [A-Za-z0-9_.-], at most 100 characters each; everything else is dropped.
 */
export const ORDER_ATTRIBUTION_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;
export const ORDER_ATTRIBUTION_MAX_LENGTH = 100;
export type OrderAttribution = Partial<Record<(typeof ORDER_ATTRIBUTION_KEYS)[number], string>> & { fbclid?: true };

export function orderAttribution(raw: unknown): OrderAttribution | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const found: OrderAttribution = {};
  for (const key of ORDER_ATTRIBUTION_KEYS) {
    const value = input[key];
    if (typeof value !== 'string') continue;
    const clean = value.slice(0, 1000).replace(/[^A-Za-z0-9_.-]/g, '').slice(0, ORDER_ATTRIBUTION_MAX_LENGTH);
    if (clean) found[key] = clean;
  }
  if (input.fbclid === true) found.fbclid = true;
  return Object.keys(found).length > 0 ? found : null;
}

export const CANCEL_LOCK_TTL_MS = 10 * 60 * 1000;

export function isCancelInProgress(job: Record<string, unknown>, nowMs: number): boolean {
  const order = (job.productOrder ?? {}) as Record<string, unknown>;
  const at = Number(order.cancelLockAtMs ?? 0);
  return at > 0 && nowMs - at < CANCEL_LOCK_TTL_MS;
}

export function izmirDistricts(): string[] {
  return Object.keys(IZMIR_DISTRICT_CENTROIDS);
}

/**
 * The province a listing or a seller's install zones belong to. Sellers are
 * collected from all of Türkiye (owner, 2026-12-21); records from the İzmir
 * pilot carry 'İzmir' or nothing, and nothing means İzmir.
 */
export function productCity(raw: unknown): string {
  return canonicalProvince(raw) ?? PRODUCT_PILOT_CITY;
}

/** The districts a seller in that province can install in; none for a non-province. */
export function productDistricts(city: unknown): string[] {
  const province = canonicalProvince(city);
  if (!province) return [];
  return province === PRODUCT_PILOT_CITY ? izmirDistricts() : [...TR_PROVINCES_DISTRICTS[province]];
}

export function isProductInstallJob(job: Record<string, unknown> | undefined | null): boolean {
  return String(job?.jobKind ?? '') === PRODUCT_INSTALL_JOB_KIND;
}

export function productOrderOfferId(jobId: string): string {
  return `${PRODUCT_ORDER_OFFER_PREFIX}${jobId}`;
}

export function productOrderStage(job: Record<string, unknown>): ProductOrderStage | '' {
  const order = (job.productOrder ?? {}) as Record<string, unknown>;
  return String(order.stage ?? '') as ProductOrderStage | '';
}

/**
 * CRM "usta adına ürün ekle": ekip üyesi ustanın gönderdiği fotoğraf/fiyatla
 * ilanı ustanın hesabına girer. Boş = normal (usta kendisi). Geçersiz kimlik
 * (yol ayıracı, aşırı uzun) reddedilir; yetki kontrolü callable'da yapılır.
 */
export function parseOnBehalfOfProviderId(raw: unknown): string | null {
  const id = String(raw ?? '').trim();
  if (!id) return null;
  if (id.length > 128 || !/^[A-Za-z0-9_-]+$/.test(id)) {
    throw new HttpsError('invalid-argument', 'Geçersiz usta kimliği.');
  }
  return id;
}

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function money(value: unknown, field: string, max: number, allowZero: boolean): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0) || n > max) {
    throw new HttpsError('invalid-argument', `${field} geçersiz.`);
  }
  return roundMoney(n);
}

export type ProductListingInput = {
  title: string;
  description: string;
  productType: string;
  subType: string;
  dimensions: string;
  images: string[];
  productPrice: number;
  extraInstallFee: number;
  inStock: boolean;
  condition: ProductCondition;
  /** Yalnız 2. el ilanda dolu; sıfır ilanda null. */
  usedDetails: UsedProductDetails | null;
};

/** 2. el beyanı — müşteriye aynen gösterilir. */
export type UsedProductDetails = {
  usageMonths: number;
  defects: string;
  warrantyMonths: number;
};

function wholeNumber(value: unknown, field: string, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new HttpsError('invalid-argument', `${field} ${min}–${max} arasında tam sayı olmalı.`);
  }
  return n;
}

/**
 * 2. el kuralları (sahip onayı 2026-12-08): yalnız `allowsUsed` türlerde;
 * kullanım süresi, kusur beyanı ve en az 3 ay usta garantisi zorunlu.
 * "Yenilenmiş" ifadesi yönetmelikle korunduğu için durum adı yalnız "2. el".
 */
export function normalizeUsedDetails(
  raw: Record<string, unknown>,
  typeConfig: ProductTypeConfig,
): { condition: ProductCondition; usedDetails: UsedProductDetails | null } {
  const conditionRaw = text(raw.condition) || 'new';
  if (!(PRODUCT_CONDITIONS as readonly string[]).includes(conditionRaw)) {
    throw new HttpsError('invalid-argument', 'Ürün durumu geçersiz.');
  }
  if (conditionRaw === 'new') return { condition: 'new', usedDetails: null };
  if (!typeConfig.allowsUsed) {
    throw new HttpsError('invalid-argument', `${typeConfig.label} kategorisinde yalnız sıfır ürün satılabilir.`);
  }
  const used = (raw.usedDetails ?? {}) as Record<string, unknown>;
  const defects = text(used.defects);
  if (defects.length < 3 || defects.length > MAX_USED_DEFECTS_LENGTH) {
    throw new HttpsError(
      'invalid-argument',
      `Kusur beyanı 3–${MAX_USED_DEFECTS_LENGTH} karakter olmalı (kusur yoksa "Kusur yok" yazın).`,
    );
  }
  return {
    condition: 'used',
    usedDetails: {
      usageMonths: wholeNumber(used.usageMonths, 'Kullanım süresi (ay)', 0, MAX_USED_USAGE_MONTHS),
      defects,
      warrantyMonths: wholeNumber(
        used.warrantyMonths,
        'Garanti süresi (ay)',
        MIN_USED_WARRANTY_MONTHS,
        MAX_USED_WARRANTY_MONTHS,
      ),
    },
  };
}

/**
 * Usta ürün formu — sunucu doğrulaması. Görseller yalnız ustanın kendi
 * Storage yoluna (`productListings/{uid}/...`) işaret edebilir; başka
 * birinin dosyası ya da dış bağlantı kabul edilmez.
 */
export function normalizeProductListingInput(
  raw: Record<string, unknown>,
  providerId: string,
): ProductListingInput {
  const title = text(raw.title);
  if (title.length < 5 || title.length > 80) {
    throw new HttpsError('invalid-argument', 'Başlık 5–80 karakter olmalı.');
  }
  const description = text(raw.description);
  if (description.length < 20 || description.length > 2000) {
    throw new HttpsError('invalid-argument', 'Açıklama 20–2000 karakter olmalı.');
  }
  const productType = text(raw.productType) || DEFAULT_PRODUCT_TYPE;
  const typeConfig = PRODUCT_TYPES[productType];
  if (!typeConfig) {
    throw new HttpsError('invalid-argument', 'Ürün kategorisi geçersiz.');
  }
  const subType = text(raw.subType);
  if (!typeConfig.subTypes.includes(subType)) {
    throw new HttpsError('invalid-argument', 'Ürün türü geçersiz.');
  }
  const dimensions = text(raw.dimensions);
  if (dimensions.length > 120) {
    throw new HttpsError('invalid-argument', 'Ölçü bilgisi en fazla 120 karakter olabilir.');
  }
  const images = Array.isArray(raw.images)
    ? (raw.images as unknown[]).map((v) => text(v)).filter(Boolean)
    : [];
  if (images.length < MIN_LISTING_IMAGES || images.length > MAX_LISTING_IMAGES) {
    throw new HttpsError(
      'invalid-argument',
      `En az ${MIN_LISTING_IMAGES}, en fazla ${MAX_LISTING_IMAGES} görsel gerekli.`,
    );
  }
  for (const url of images) {
    if (!isOwnStorageObjectUrl(url, `productListings/${providerId}/`)) {
      throw new HttpsError('invalid-argument', 'Görseller yalnız kendi yüklediğiniz dosyalar olabilir.');
    }
  }
  return {
    title,
    description,
    productType,
    subType,
    dimensions,
    images,
    productPrice: money(raw.productPrice, 'Ürün fiyatı', MAX_UNIT_PRICE, false),
    extraInstallFee: money(raw.extraInstallFee ?? 0, 'Ek montaj ücreti', MAX_INSTALL_FEE, true),
    inStock: raw.inStock !== false,
    ...normalizeUsedDetails(raw, typeConfig),
  };
}

/** İlçe → montaj ücreti. Boş / 0 = o ilçeye gitmiyor (kayda girmez). İlçeler satıcının ilinden olmalı. */
export function normalizeInstallZoneFees(raw: unknown, city: string = PRODUCT_PILOT_CITY): Record<string, number> {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new HttpsError('invalid-argument', 'Montaj bölgeleri geçersiz.');
  }
  const allowed = new Set(productDistricts(city));
  const out: Record<string, number> = {};
  for (const [typed, fee] of Object.entries(raw as Record<string, unknown>)) {
    const district = canonicalDistrict(city, typed) ?? typed;
    if (!allowed.has(district)) {
      throw new HttpsError('invalid-argument', `Bilinmeyen ilçe: ${district}`);
    }
    if (fee == null || fee === '' || Number(fee) === 0) continue;
    out[district] = money(fee, `${district} montaj ücreti`, MAX_INSTALL_FEE, false);
  }
  return out;
}

/**
 * Herkese açık kayıtlarda yalnız müşteri fiyatı durur (komisyon + KDV dahil,
 * tek adet oranıyla). Kesin fiyatı sipariş anında sunucu hesaplar.
 */
export function customerDisplayPrice(
  providerAmount: number,
  config: FinanceConfig = DEFAULT_FINANCE_CONFIG,
): number {
  if (!(providerAmount > 0)) return 0;
  return calculateCleanzaPricing(providerAmount, config, { itemCount: 1 }).customerTotal;
}

export type QuoteLineInput = {
  listingId: string;
  title: string;
  /** Kayıttaki ürün kategorisi (yoksa avize); belge kapısı + hizmet adı için. */
  productType?: string;
  /** İlandaki durum (yoksa sıfır) + 2. el garanti — sipariş kaydına girer. */
  condition?: ProductCondition;
  warrantyMonths?: number | null;
  imageUrl: string;
  quantity: number;
  productPrice: number;
  extraInstallFee: number;
};

export type QuoteLine = QuoteLineInput & {
  unitInstallFee: number;
  unitProviderAmount: number;
  lineProviderAmount: number;
};

export type ProductOrderQuote = {
  lines: QuoteLine[];
  itemCount: number;
  providerAmount: number;
  pricing: CleanzaPricingResult;
};

/** Montaj her adet için (sahip kararı); komisyon kademesi toplam adede göre. */
export function computeProductOrderQuote(params: {
  lines: QuoteLineInput[];
  zoneFee: number;
  /** Product only, collected from the seller (see product_installation.ts). */
  withoutInstallation?: boolean;
  config?: FinanceConfig;
}): ProductOrderQuote {
  if (params.lines.length === 0 || params.lines.length > MAX_ORDER_LINES) {
    throw new HttpsError('invalid-argument', 'Sepet geçersiz.');
  }
  if (!params.withoutInstallation && !(params.zoneFee > 0)) {
    throw new HttpsError('failed-precondition', 'Satıcı seçilen ilçeye montaj yapmıyor.');
  }
  const lines: QuoteLine[] = params.lines.map((line) => {
    const quantity = Math.floor(Number(line.quantity));
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > MAX_LINE_QUANTITY) {
      throw new HttpsError('invalid-argument', `Adet 1–${MAX_LINE_QUANTITY} arasında olmalı.`);
    }
    const unitInstallFee = params.withoutInstallation ? 0 : params.zoneFee;
    const extraInstallFee = params.withoutInstallation ? 0 : line.extraInstallFee;
    const unitProviderAmount = roundMoney(line.productPrice + extraInstallFee + unitInstallFee);
    return {
      ...line,
      quantity,
      extraInstallFee,
      unitInstallFee,
      unitProviderAmount,
      lineProviderAmount: roundMoney(unitProviderAmount * quantity),
    };
  });
  const itemCount = lines.reduce((sum, l) => sum + l.quantity, 0);
  const providerAmount = roundMoney(lines.reduce((sum, l) => sum + l.lineProviderAmount, 0));
  const pricing = calculateCleanzaPricing(providerAmount, params.config ?? DEFAULT_FINANCE_CONFIG, {
    itemCount,
    // Worked out next to every full quote only to split it.
    quiet: params.withoutInstallation === true,
  });
  return { lines, itemCount, providerAmount, pricing };
}

export function canCustomerCancelProductOrder(stage: string): boolean {
  return stage === 'awaiting_payment' || stage === 'awaiting_seller' || stage === 'accepted';
}

export function canSellerRespond(stage: string): boolean {
  return stage === 'awaiting_seller';
}

export function canMarkInstalled(stage: string): boolean {
  return stage === 'accepted';
}

/** How many times a seller may move the install time after accepting. */
export const MAX_SELLER_RESCHEDULES = 2;

/**
 * A distance sale is performed within 30 days of the order (Mesafeli
 * Sözleşmeler Yönetmeliği md. 16/1). The install days on offer, the seller's
 * approval and a later date change all stop there.
 */
export const INSTALL_LIMIT_DAYS = 30;

/** The last millisecond of the Nth day after [ms]'s day, Istanbul time (UTC+3 all year). */
export function endOfIstanbulDayAfter(ms: number, days: number): number {
  const day = 24 * 60 * 60 * 1000;
  const offset = 3 * 60 * 60 * 1000;
  return (Math.floor((ms + offset) / day) + days + 1) * day - offset - 1;
}

export function latestInstallMs(orderedAtMs: number): number {
  return endOfIstanbulDayAfter(orderedAtMs, INSTALL_LIMIT_DAYS);
}

export type SellerRescheduleCheck = 'ok' | 'stage' | 'limit' | 'date';

/**
 * After accepting, a seller who cannot make the agreed time used to have no
 * way to say so in the app. They may now move the install time, to a time
 * still ahead and at most 30 days after the order, at most MAX_SELLER_RESCHEDULES times (the
 * buyer is told each time and may cancel for a full refund); or step back
 * from the order, which refunds the buyer in full.
 */
export function checkSellerReschedule(params: {
  stage: string;
  reschedulesUsed: number;
  newAtMs: number;
  nowMs: number;
  orderedAtMs: number;
}): SellerRescheduleCheck {
  if (params.stage !== 'accepted') return 'stage';
  if (params.reschedulesUsed >= MAX_SELLER_RESCHEDULES) return 'limit';
  if (!(params.newAtMs > params.nowMs) || params.newAtMs > latestInstallMs(params.orderedAtMs || params.nowMs)) return 'date';
  return 'ok';
}

/** Stepping back is open between accepting and marking the product installed. */
export function canSellerWithdraw(stage: string): boolean {
  return stage === 'accepted';
}

/**
 * The buyer's full address and phone open to the seller when the seller
 * accepts the order, not when the buyer pays: a seller could otherwise read
 * the address of a paid order and then refuse it. Mirrored in firestore.rules
 * (isProductOrderAwaitingSeller).
 */
export function sellerSeesBuyerAddress(stage: string): boolean {
  return stage === 'accepted' || stage === 'installed';
}

export function isSellerResponseExpired(sellerDeadlineMs: number, nowMs: number): boolean {
  return sellerDeadlineMs > 0 && nowMs >= sellerDeadlineMs;
}

export function isUnpaidOrderExpired(createdAtMs: number, nowMs: number): boolean {
  return createdAtMs > 0 && nowMs - createdAtMs >= UNPAID_ORDER_TTL_MS;
}

const HOUR_MS = 60 * 60 * 1000;
/** Europe/Istanbul is UTC+3 all year. */
const ISTANBUL_OFFSET_MS = 3 * HOUR_MS;
export const SELLER_REMINDER_AFTER_PAID_MS = 3 * HOUR_MS;
export const SELLER_LAST_REMINDER_BEFORE_DEADLINE_MS = 4 * HOUR_MS;
export const INSTALL_OVERDUE_AFTER_MS = 24 * HOUR_MS;
const QUIET_FROM_HOUR = 22;
const QUIET_UNTIL_HOUR = 8;
const LAST_REMINDER_EVENING_HOUR = 20;

/** No reminder SMS between 22:00 and 08:00 Istanbul time. */
export function isQuietHourInIstanbul(ms: number): boolean {
  const hour = new Date(ms + ISTANBUL_OFFSET_MS).getUTCHours();
  return hour >= QUIET_FROM_HOUR || hour < QUIET_UNTIL_HOUR;
}

/**
 * When the last "your order is about to lapse" reminder is due: four hours
 * before the deadline, or, when that falls in the night, at 20:00 the evening
 * before, so a seller whose deadline is at 02:00 still hears about it awake.
 */
export function sellerLastReminderDueMs(deadlineMs: number): number {
  const due = deadlineMs - SELLER_LAST_REMINDER_BEFORE_DEADLINE_MS;
  if (!isQuietHourInIstanbul(due)) return due;
  const local = new Date(due + ISTANBUL_OFFSET_MS);
  const evening = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), LAST_REMINDER_EVENING_HOUR);
  const sameDay = local.getUTCHours() >= QUIET_FROM_HOUR;
  return (sameDay ? evening : evening - 24 * HOUR_MS) - ISTANBUL_OFFSET_MS;
}

export type SellerReminderAction = 'none' | 'remind_1' | 'remind_2';

/**
 * A paid order waits 24 hours for the seller. One push and one SMS at payment
 * is all the seller used to get: a missed message meant a lost sale and a
 * buyer refunded after a day of waiting. Reminder 1 comes three hours after
 * payment, reminder 2 (the last) as in sellerLastReminderDueMs; never at night.
 */
export function resolveSellerReminder(params: {
  paidAtMs: number;
  deadlineMs: number;
  nowMs: number;
  remindersSent: number;
}): SellerReminderAction {
  const { paidAtMs, deadlineMs, nowMs, remindersSent } = params;
  if (!(deadlineMs > 0) || nowMs >= deadlineMs || isQuietHourInIstanbul(nowMs)) return 'none';
  if (remindersSent < 2 && nowMs >= sellerLastReminderDueMs(deadlineMs)) return 'remind_2';
  if (remindersSent < 1 && paidAtMs > 0 && nowMs - paidAtMs >= SELLER_REMINDER_AFTER_PAID_MS) return 'remind_1';
  return 'none';
}

/** Accepted, the install time passed a day ago, still not marked installed. */
export function isInstallOverdue(scheduledAtMs: number, nowMs: number): boolean {
  return scheduledAtMs > 0 && nowMs - scheduledAtMs >= INSTALL_OVERDUE_AFTER_MS;
}

/**
 * The three silent days start when the product could have been installed: a
 * seller who marks an order installed before the agreed install time does not
 * start the clock early (the buyer's code still completes the order at once).
 */
export function autoConfirmClockStartMs(installedAtMs: number, scheduledAtMs: number): number {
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
export function smsCodeIsDeliveryAcceptance(params: {
  isProductOrder: boolean;
  actorIsProvider: boolean;
  actorIsCustomer: boolean;
  matchedSmsCode: boolean;
  customerApprovedWork?: boolean;
}): boolean {
  if (!params.actorIsProvider || params.actorIsCustomer || !params.matchedSmsCode) return false;
  return params.isProductOrder || params.customerApprovedWork === true;
}

export type AutoConfirmAction = 'none' | 'remind_1' | 'remind_2' | 'complete';

/**
 * 3 gün sessizlik kuralı (yalnız product_install): 1. ve 2. gün hatırlatma,
 * 3. gün otomatik tamamlama. Açık sorun varsa hiçbir şey yapılmaz.
 */
export function resolveAutoConfirmAction(params: {
  installedAtMs: number;
  nowMs: number;
  remindersSent: number;
  hasOpenIssue: boolean;
}): AutoConfirmAction {
  if (params.hasOpenIssue || !(params.installedAtMs > 0)) return 'none';
  const elapsedDays = Math.floor((params.nowMs - params.installedAtMs) / AUTO_CONFIRM_DAY_MS);
  if (elapsedDays >= AUTO_CONFIRM_DAYS) return 'complete';
  if (elapsedDays >= 2 && params.remindersSent < 2) return 'remind_2';
  if (elapsedDays >= 1 && params.remindersSent < 1) return 'remind_1';
  return 'none';
}

/** Ürün siparişinde "takılı ürün" fotoğrafı tek ve zorunlu kanıttır. */
export const PRODUCT_INSTALLED_EVIDENCE_LABEL = 'installed_product';

export function productInstallEvidenceOk(job: Record<string, unknown>): boolean {
  const workflow = (job.workflow ?? {}) as Record<string, unknown>;
  const after = Array.isArray(workflow.afterMedia)
    ? (workflow.afterMedia as Array<Record<string, unknown>>)
    : [];
  return after.some(
    (m) => text(m.label) === PRODUCT_INSTALLED_EVIDENCE_LABEL && text(m.url).length > 0,
  );
}
