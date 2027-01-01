import type { Metadata } from "next";
import "./globals.css";
import CookieConsentBanner from "@/components/CookieConsentBanner";
import JsonLd from "@/components/JsonLd";
import { EMAIL_INFO, EMAIL_SUPPORT, PRODUCT_NAME, REGISTERED_LEGAL_ENTITY, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "Cleanza",
  authors: [{ name: REGISTERED_LEGAL_ENTITY, url: SITE_URL }],
  creator: REGISTERED_LEGAL_ENTITY,
  publisher: REGISTERED_LEGAL_ENTITY,
  category: "home services",
  referrer: "origin-when-cross-origin",
  formatDetection: {
    address: false,
    email: false,
    telephone: false,
  },
  title: {
    default: "Türkiye Geneli Usta ve Hizmet Platformu | Cleanza",
    template: "%s | Cleanza",
  },
  description:
    "Türkiye genelinde büyüyen usta ve hizmet platformu: ilçenizde açık olan hizmetleri görün, onaylı ustaya ulaşın, işinizi uygulamadan takip edin.",
  alternates: { canonical: SITE_URL },
  openGraph: {
    title: "Türkiye Geneli Usta ve Hizmet Platformu | Cleanza",
    description:
      "Türkiye genelinde büyüyen usta ve hizmet platformu: ilçenizde açık olan hizmetleri görün, onaylı ustaya ulaşın, işinizi uygulamadan takip edin.",
    url: SITE_URL,
    siteName: "Cleanza",
    locale: "tr_TR",
    type: "website",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Cleanza" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Türkiye Geneli Usta ve Hizmet Platformu | Cleanza",
    description: "Türkiye genelinde büyüyen usta ve hizmet platformu: ilçenizde açık olan hizmetleri görün, onaylı ustaya ulaşın, işinizi uygulamadan takip edin.",
    images: ["/og-image.png"],
  },
  robots: { index: true, follow: true },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/favicon.png",
    apple: "/apple-touch-icon.png",
  },
};

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${SITE_URL}/#organization`,
  name: PRODUCT_NAME,
  url: SITE_URL,
  logo: `${SITE_URL}/cleanza-logo.png`,
  email: EMAIL_INFO,
  contactPoint: [
    {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: EMAIL_SUPPORT,
      availableLanguage: "Turkish",
    },
  ],
  description:
    "Bağımsız hizmet sağlayıcılar ile müşterileri buluşturan teknoloji platformu.",
  legalName: REGISTERED_LEGAL_ENTITY,
  sameAs: [
    "https://www.instagram.com/cleanza.com.tr/",
    "https://www.facebook.com/cleanza.com.tr",
    "https://www.linkedin.com/company/140513956/",
    "https://www.youtube.com/channel/UCQYMIbS5rl_QIW-szXhqt2g",
    "https://www.tiktok.com/@cleanzaturkiye",
  ],
};

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: PRODUCT_NAME,
  url: SITE_URL,
  inLanguage: "tr-TR",
  publisher: { "@id": `${SITE_URL}/#organization` },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr">
      <body className="antialiased">
        <JsonLd data={[organizationJsonLd, websiteJsonLd]} />
        {children}
        <CookieConsentBanner />
      </body>
    </html>
  );
}
