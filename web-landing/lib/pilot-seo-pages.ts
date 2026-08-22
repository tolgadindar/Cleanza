export type PilotSeoPage = {
  slug: string;
  title: string;
  shortName: string;
  description: string;
  intro: string;
  jobs: string[];
};

export const PILOT_SEO_PAGES: PilotSeoPage[] = [
  {
    slug: "konak-elektrik-ustasi",
    title: "İzmir Konak Elektrik Ustası",
    shortName: "Elektrik",
    description:
      "İzmir Konak'ta elektrik arızası, priz, aydınlatma ve tesisat işleri için kontrollü pilot talebi oluşturun; uygun ustalardan teklif alın.",
    intro:
      "Konak'taki elektrik ihtiyaçları kontrollü pilot kapasitesinde değerlendirilir. Adres ve iş kapsamı girildikten sonra güncel usta uygunluğu doğrulanır.",
    jobs: ["Elektrik arıza tespiti", "Priz ve anahtar değişimi", "Aydınlatma montajı", "Sigorta ve hat kontrolü"],
  },
  {
    slug: "konak-tadilat-ustasi",
    title: "İzmir Konak Tadilat Ustası",
    shortName: "Tadilat",
    description:
      "İzmir Konak'ta küçük tadilat ve ev onarım işleri için kontrollü pilot talebi oluşturun; kapsamı netleştirip uygun ustalardan teklif alın.",
    intro:
      "Konak'taki küçük tadilat ve onarım talepleri kontrollü pilot kapasitesinde değerlendirilir. Uygunluk adres, kapsam ve usta müsaitliğine göre doğrulanır.",
    jobs: ["Küçük ev onarımları", "Duvar ve zemin düzenleme", "Mutfak ve banyo yenileme", "Çok kalemli küçük tadilat"],
  },
];

export function findPilotSeoPage(slug: string): PilotSeoPage | undefined {
  return PILOT_SEO_PAGES.find((page) => page.slug === slug);
}
