import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Cleanza — Türkiye Geneli Usta ve Hizmet Platformu",
    short_name: "Cleanza",
    description:
      "Türkiye genelinde büyüyen usta ve hizmet platformu: ilçenizde açık olan hizmetleri görün, onaylı ustaya ulaşın, işinizi uygulamadan takip edin.",
    start_url: "/",
    display: "standalone",
    background_color: "#25332a",
    theme_color: "#2f3e2e",
    lang: "tr-TR",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
