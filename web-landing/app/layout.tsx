import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import JsonLd from "@/components/JsonLd";
import { EMAIL_INFO, EMAIL_SUPPORT, PRODUCT_NAME, REGISTERED_LEGAL_ENTITY, SITE_URL } from "@/lib/site";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Cleanza | Hizmet Platformu",
    template: "%s | Cleanza",
  },
  description:
    "Cleanza ile temizlik, tadilat, tesisat ve daha fazlası için hizmet talebi oluşturun; doğrulanmış ustalardan teklif alın.",
  alternates: { canonical: SITE_URL },
  openGraph: {
    title: "Cleanza | Hizmet Platformu",
    description:
      "Temizlik, tadilat, tesisat ve daha fazlası için güvenilir hizmet talebi oluşturun.",
    url: SITE_URL,
    siteName: "Cleanza",
    locale: "tr_TR",
    type: "website",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Cleanza" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Cleanza | Hizmet Platformu",
    description: "Güvenilir hizmet talebi ve teklif platformu.",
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
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <JsonLd data={[organizationJsonLd, websiteJsonLd]} />
        {children}
      </body>
    </html>
  );
}
