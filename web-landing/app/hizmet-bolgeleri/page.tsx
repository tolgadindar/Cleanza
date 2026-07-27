import type { Metadata } from "next";
import CtaButton from "@/components/CtaButton";
import { PageTitle, Section } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import { PILOT_CITY, PILOT_DISCLAIMER, PILOT_DISTRICTS } from "@/lib/pilot-locations";
import { buildPageMetadata } from "@/lib/seo";
import { APP_LINKS } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "Hizmet Bölgeleri",
  description: "Cleanza pilot hizmet alanları ve kapsam bilgisi.",
  path: "/hizmet-bolgeleri",
});

export default function HizmetBolgeleriPage() {
  return (
    <PageShell breadcrumbs={[{ label: "Ana Sayfa", href: "/" }, { label: "Hizmet Bölgeleri" }]}>
      <PageTitle
        title="Pilot hizmet bölgeleri"
        lead="Cleanza şu anda pilot aşamada belirli bölgelerde hizmet sunmaktadır. Ülke genelinde tam kapsam iddiasında bulunulmaz."
      />
      <Section title={`${PILOT_CITY} pilot kapsamı`} id="pilot">
        <p>Öncelikli ilçeler:</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {PILOT_DISTRICTS.map((district) => (
            <li key={district} className="rounded-lg bg-white/5 px-4 py-2 text-white">
              {district}
            </li>
          ))}
        </ul>
        <p className="text-sm text-white/70">{PILOT_DISCLAIMER}</p>
      </Section>
      <Section title="Uygunluk kontrolü" id="check">
        <p>
          Adresinizin hizmet kapsamında olup olmadığını uygulama içinde talep oluştururken
          doğrulayabilirsiniz. Kapsam zaman içinde güncellenebilir.
        </p>
        <CtaButton href={APP_LINKS.customerLogin}>Uygulamada Kontrol Et</CtaButton>
      </Section>
    </PageShell>
  );
}
