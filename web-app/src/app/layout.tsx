import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/contexts/AuthContext";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Cleanza - Hizmet Platformu | Usta Bul, Teklif Al",
    template: "%s | Cleanza"
  },
  description: "Temizlik, tadilat, tesisat, elektrik, boya ve daha fazlası için dakikalar içinde usta bul ve teklif al. Güvenli ödeme, 7/24 destek.",
  keywords: ["temizlik hizmeti", "tadilat", "tesisat ustası", "elektrik ustası", "boya badana", "ev temizliği", "ofis temizliği", "cleanza", "usta bul", "hizmet platformu", "güvenli ödeme", "online hizmet"],
  authors: [{ name: "Cleanza" }],
  creator: "Cleanza",
  publisher: "Cleanza",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  metadataBase: new URL("https://cleanza.com.tr"),
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Cleanza - Hizmet Platformu | Usta Bul, Teklif Al",
    description: "Temizlik, tadilat, tesisat ve daha fazlası için dakikalar içinde usta bul. Güvenli ödeme, 7/24 destek.",
    url: "https://cleanza.com.tr",
    siteName: "Cleanza",
    locale: "tr_TR",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Cleanza - Hizmet Platformu",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Cleanza - Hizmet Platformu | Usta Bul, Teklif Al",
    description: "Temizlik, tadilat, tesisat ve daha fazlası için dakikalar içinde usta bul.",
    images: ["/og-image.png"],
    creator: "@cleanza",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    // Google Search Console verification - update with actual code
    // google: "your-google-verification-code",
  },
  category: "technology",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr">
      <head>
        {/* Structured Data for Organization */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Organization",
              name: "Cleanza",
              url: "https://cleanza.com.tr",
              logo: "https://cleanza.com.tr/cleanza-logo.png",
              description: "Bağımsız hizmet sağlayıcılarla müşterileri buluşturan güvenilir platform",
              contactPoint: {
                "@type": "ContactPoint",
                telephone: "+90-850-555-1234",
                contactType: "customer service",
                availableLanguage: "Turkish",
              },
              sameAs: [
                "https://instagram.com/cleanza",
                "https://twitter.com/cleanza",
                "https://linkedin.com/company/cleanza",
              ],
            }),
          }}
        />
        {/* Structured Data for WebApplication */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebApplication",
              name: "Cleanza",
              applicationCategory: "BusinessApplication",
              operatingSystem: "Web, iOS, Android",
              offers: {
                "@type": "Offer",
                price: "0",
                priceCurrency: "TRY",
              },
            }),
          }}
        />
      </head>
      <body className={`${inter.variable} antialiased`}>
        <AuthProvider>
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
