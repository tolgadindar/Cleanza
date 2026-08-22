import type { Metadata } from "next";
import Link from "next/link";
import CtaButton from "@/components/CtaButton";
import { PageTitle, Section } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import { PILOT_CITY, PILOT_DISCLAIMER } from "@/lib/pilot-locations";
import { buildPageMetadata } from "@/lib/seo";
import { APP_LINKS } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "İzmir Hizmet Bölgeleri",
  description: "Cleanza'nın İzmir kontrollü pilot hizmet bölgelerini ve Konak'taki güncel elektrik ile tadilat kapsamını inceleyin.",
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
        <div className="flex flex-wrap gap-3">
          <Link href="/izmir/konak-elektrik-ustasi" className="font-semibold text-[var(--accent)] hover:underline">
            Konak elektrik ustası →
          </Link>
          <Link href="/izmir/konak-tadilat-ustasi" className="font-semibold text-[var(--accent)] hover:underline">
            Konak tadilat ustası →
          </Link>
        </div>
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
