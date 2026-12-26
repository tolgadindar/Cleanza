/** Canonical public site configuration — legal entity from config/legal_company_config.json */
import legalCompany from "../../config/legal_company_config.json";

export const SITE_URL = legalCompany.website;
// cleanza-app-35ca2.web.app is hardcoded provider-only in
// lib/core/routing/app_host_context.dart (2026-09-28) — any logged-out
// visitor there, on ANY path, sees ProviderQuickLeadScreen. Keep it for
// provider links only.
export const APP_URL = "https://cleanza-app-35ca2.web.app";
// The customer web app (hosting site cleanza-d4662). It moves to
// https://app.cleanza.com.tr once that domain is connected to the SAME site.
// The redirects /t, /takip and /indir in firebase.json must name the same
// address: sessions are kept per address (web_deep_link_routes_contract_test).
export const CUSTOMER_APP_URL = "https://cleanza-d4662.web.app";
export const GOOGLE_PLAY_URL =
  "https://play.google.com/store/apps/details?id=com.birtakimyazilim.cleanza";

export const EMAIL_INFO = legalCompany.legalEmail;
/** Resmi iletişim ve destek — kanonik tek adres */
export const EMAIL_SUPPORT = legalCompany.legalEmail;

export const SUPPORT_PHONE_DISPLAY = legalCompany.supportPhoneDisplay;
export const SUPPORT_PHONE_NORMALIZED = legalCompany.supportPhoneNormalized;

/** Kamuya açık sosyal medya ve web WhatsApp hattı. 0850 destek hattı (SUPPORT_PHONE_*)
 * 4 Ekim 2026'dan itibaren yapay zekâ asistanı (ElevenLabs/Netgsm) tarafından karşılanır
 * ve footer ile iletişim sayfasında gösterilir. */
export const PUBLIC_WHATSAPP_DISPLAY = "0544 199 50 35";
export const PUBLIC_WHATSAPP_NORMALIZED = "905441995035";
export const PUBLIC_WHATSAPP_URL =
  `https://wa.me/${PUBLIC_WHATSAPP_NORMALIZED}?text=${encodeURIComponent(
    "Merhaba Cleanza, hizmet almak veya usta başvurusu hakkında bilgi almak istiyorum.",
  )}`;

export const REGISTERED_LEGAL_ENTITY = legalCompany.legalEntityTitle;
export const PUBLIC_BRAND_NAME = legalCompany.brandAlt;
export const PRODUCT_NAME = legalCompany.brandName;

export const COMPANY_MERSIS = legalCompany.mersisNumber;
export const COMPANY_TAX_OFFICE = legalCompany.taxOffice;
export const COMPANY_TAX_NUMBER = legalCompany.taxNumber;
export const COMPANY_REGISTERED_ADDRESS = legalCompany.registeredAddress;
export const COMPANY_TRADE_REGISTRY_OFFICE = legalCompany.tradeRegistryOffice;
export const COMPANY_TRADE_REGISTRY_NUMBER = legalCompany.tradeRegistryNumber;

/** @deprecated Use REGISTERED_LEGAL_ENTITY */
export const LEGAL_ENTITY_PLACEHOLDER = REGISTERED_LEGAL_ENTITY;

export const APP_LINKS = {
  customerLogin: `${CUSTOMER_APP_URL}/#/login`,
  providerLogin: `${APP_URL}/#/login`,
  providerEntry: `${APP_URL}/#/provider-entry`,
  customerHome: `${CUSTOMER_APP_URL}/#/customer-home`,
  providerHome: `${APP_URL}/#/provider-home`,
  providerInterview: `${APP_URL}/#/provider-interview`,
  priceResearch: `${CUSTOMER_APP_URL}/#/price-research`,
  /** Kayıt olmadan, yalnızca telefon doğrulamasıyla doğrudan talep akışı. */
  guestJobStart: `${CUSTOMER_APP_URL}/#/guest-job-start`,
  /** Mevcut kurumsal kimlik ve onboarding akışına doğrudan giriş. */
  corporateEntry: `${CUSTOMER_APP_URL}/#/corporate-entry`,
} as const;

/** Public routes included in sitemap (excludes legal legacy paths if duplicated). */
export const PUBLIC_ROUTES: { path: string; title: string; description: string }[] = [
  {
    path: "/",
    title: "İzmir Usta ve Hizmet Platformu | Cleanza",
    description:
      "İzmir'de elektrik ve tadilat başta olmak üzere hizmet talebi oluşturun; uygunluğu doğrulanan ustalardan teklif alın.",
  },
  {
    path: "/izmir/konak-elektrik-ustasi",
    title: "Konak Elektrik Ustası",
    description: "İzmir Konak'ta elektrik arızası, priz, aydınlatma ve tesisat işleri için kontrollü pilot talebi oluşturun.",
  },
  {
    path: "/izmir/konak-tadilat-ustasi",
    title: "Konak Tadilat Ustası",
    description: "İzmir Konak'ta küçük tadilat ve ev onarım işleri için kontrollü pilot talebi oluşturun.",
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
    path: "/kurumsal",
    title: "Kurumsal Hizmet Yönetimi",
    description:
      "Şirket, site ve işletmeler için hizmet taleplerini, ekip yetkilerini, bakım planlarını ve iş geçmişini tek çalışma alanında yönetin.",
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
    path: "/hesap-silme",
    title: "Hesap Silme",
    description: "Hesap ve kişisel veri silme talebi.",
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
