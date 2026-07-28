/** Canonical public site configuration (Web P2). */
export const SITE_URL = "https://cleanza.com.tr";
export const APP_URL = "https://app.cleanza.com.tr";

export const EMAIL_INFO = "info@cleanza.com.tr";
export const EMAIL_SUPPORT = "destek@cleanza.com.tr";

export const REGISTERED_LEGAL_ENTITY = "Tdi Bilişim Ticaret Limited Şirketi";
export const PUBLIC_BRAND_NAME = "Cleanza Company";
export const PRODUCT_NAME = "Cleanza";

/** @deprecated Use REGISTERED_LEGAL_ENTITY */
export const LEGAL_ENTITY_PLACEHOLDER = REGISTERED_LEGAL_ENTITY;

export const APP_LINKS = {
  customerLogin: `${APP_URL}/#/login`,
  providerLogin: `${APP_URL}/#/login`,
  providerEntry: `${APP_URL}/#/provider-entry`,
  customerHome: `${APP_URL}/#/customer-home`,
  providerHome: `${APP_URL}/#/provider-home`,
  providerInterview: `${APP_URL}/#/provider-interview`,
  priceResearch: `${APP_URL}/#/price-research`,
} as const;

/** Public routes included in sitemap (excludes legal legacy paths if duplicated). */
export const PUBLIC_ROUTES: { path: string; title: string; description: string }[] = [
  {
    path: "/",
    title: "Cleanza | Hizmet Platformu",
    description:
      "Temizlik, tadilat, tesisat ve daha fazlası için güvenilir hizmet talebi oluşturun; ustalardan teklif alın.",
  },
  {
    path: "/hizmetler",
    title: "Hizmetler",
    description: "Cleanza üzerinden talep edebileceğiniz hizmet kategorileri.",
  },
  {
    path: "/ustalar-icin",
    title: "Ustalar İçin",
    description: "Cleanza platformuna usta olarak katılım süreci ve gereksinimler.",
  },
  {
    path: "/nasil-calisir",
    title: "Nasıl Çalışır",
    description: "Müşteri ve usta akışlarında Cleanza platformunun çalışma modeli.",
  },
  {
    path: "/fiyat-arastir",
    title: "Fiyat Araştır",
    description: "Bağlayıcı olmayan tahmini fiyat aralığı nasıl öğrenilir.",
  },
  {
    path: "/guvenlik",
    title: "Güvenlik",
    description: "Doğrulama, mesajlaşma, ödeme koruması ve iş kanıtları.",
  },
  {
    path: "/garanti-ve-uyusmazlik",
    title: "Garanti ve Uyuşmazlık",
    description: "Hasar, garanti ve şikâyet süreçlerine ilişkin bilgilendirme.",
  },
  {
    path: "/hizmet-bolgeleri",
    title: "Hizmet Bölgeleri",
    description: "Cleanza pilot hizmet alanları ve kapsam bilgisi.",
  },
  {
    path: "/sss",
    title: "Sık Sorulan Sorular",
    description: "Fiyat, ödeme, doğrulama, iptal ve destek hakkında SSS.",
  },
  {
    path: "/iletisim",
    title: "İletişim",
    description: "Cleanza ile iletişime geçin.",
  },
  {
    path: "/hakkimizda",
    title: "Hakkımızda",
    description: "Cleanza platformu hakkında bilgi.",
  },
  {
    path: "/gizlilik",
    title: "Gizlilik",
    description: "Gizlilik ve KVKK bilgilendirmesi.",
  },
  {
    path: "/mesafeli-satis",
    title: "Mesafeli Satış",
    description: "Mesafeli satış sözleşmesi bilgileri.",
  },
  {
    path: "/teslimat-iade",
    title: "Teslimat ve İade",
    description: "Teslimat ve iade şartları.",
  },
];

export function canonicalUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${normalized === "/" ? "" : normalized}`;
}
