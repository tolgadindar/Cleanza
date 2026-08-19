import type { Metadata } from "next";
import CtaButton from "@/components/CtaButton";
import { PageTitle, Section } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import { PILOT_CITY, PILOT_DISCLAIMER } from "@/lib/pilot-locations";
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
        <p>Hizmet alanı sabit bir ilçe listesiyle değil, kategori bazında doğrulanmış usta kapasitesiyle açılır.</p>
        <p className="text-sm text-white/70">{PILOT_DISCLAIMER}</p>
      </Section>
      <Section title="Uygunluk kontrolü" id="check">
        <p>
          Adresinizin hizmet kapsamında olup olmadığını uygulama içinde talep oluştururken
          doğrulayabilirsiniz. Kapsam zaman içinde güncellenebilir.
        </p>
        <CtaButton href={APP_LINKS.customerLogin} trackingRole="customer">Uygulamada Kontrol Et</CtaButton>
      </Section>
    </PageShell>
  );
}
