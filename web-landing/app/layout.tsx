import type { Metadata } from "next";
import "./globals.css";
import JsonLd from "@/components/JsonLd";
import { EMAIL_INFO, EMAIL_SUPPORT, PRODUCT_NAME, REGISTERED_LEGAL_ENTITY, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "İzmir Usta ve Hizmet Platformu | Cleanza",
    template: "%s | Cleanza",
  },
  description:
    "İzmir'de elektrik ve tadilat başta olmak üzere hizmet ihtiyacınızı oluşturun; uygunluğu doğrulanan bağımsız ustalardan teklif alın.",
  alternates: { canonical: SITE_URL },
  openGraph: {
    title: "İzmir Usta ve Hizmet Platformu | Cleanza",
    description:
      "İzmir'de kontrollü pilot kapsamında hizmet talebi oluşturun, uygun ustalardan teklif alın.",
    url: SITE_URL,
    siteName: "Cleanza",
    locale: "tr_TR",
    type: "website",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Cleanza" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "İzmir Usta ve Hizmet Platformu | Cleanza",
    description: "İzmir'de kontrollü pilot hizmet talebi ve teklif platformu.",
    images: ["/og-image.png"],
  },
  robots: { index: true, follow: true },
  icons: {
    icon: "/favicon.png",
    apple: "/apple-touch-icon.png",
  },
};

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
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
  name: PRODUCT_NAME,
  url: SITE_URL,
  inLanguage: "tr-TR",
  publisher: { "@type": "Organization", name: "Cleanza", url: SITE_URL },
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
      </body>
    </html>
  );
}
