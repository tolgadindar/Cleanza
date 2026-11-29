import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Cleanza — İzmir Usta ve Hizmet Platformu",
    short_name: "Cleanza",
    description:
      "İzmir'de hizmet talebi oluşturun, uygun ustalardan teklif alın ve süreci uygulama üzerinden takip edin.",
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
