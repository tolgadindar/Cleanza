import type { Metadata } from "next";
import Link from "next/link";
import CtaButton from "@/components/CtaButton";
import { PageTitle, Section } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import { PILOT_DISCLAIMER } from "@/lib/pilot-locations";
import { buildPageMetadata } from "@/lib/seo";
import { APP_LINKS } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "Hizmet Bölgeleri",
  description: "Cleanza'nın hizmet verdiği bölgeler: İzmir'de hizmet talebi açılabilir, diğer illerde ilçeler onaylı usta oldukça açılır.",
  path: "/hizmet-bolgeleri",
});

export default function HizmetBolgeleriPage() {
  return (
    <PageShell breadcrumbs={[{ label: "Ana Sayfa", href: "/" }, { label: "Hizmet Bölgeleri" }]}>
      <PageTitle
        title="Hizmet bölgeleri"
        lead="İzmir'de hizmet talebi açabilirsiniz. Usta başvurusunu 81 ilden alıyoruz."
      />
      <Section title="Bir ilçe nasıl açılır?" id="pilot">
        <p>Bir hizmet, o ilçeyi seçen onaylı bir usta olunca o ilçede açılır. Bu yüzden aynı ilçede elektrik açık, boya kapalı olabilir.</p>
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
