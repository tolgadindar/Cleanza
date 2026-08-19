import type { Metadata } from "next";
import CtaButton from "@/components/CtaButton";
import { PageTitle, Section } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import { buildPageMetadata } from "@/lib/seo";
import { APP_LINKS } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "Fiyat Araştır",
  description: "Bağlayıcı olmayan tahmini fiyat aralığı nasıl öğrenilir.",
  path: "/fiyat-arastir",
});

export default function FiyatArastirPage() {
  return (
    <PageShell breadcrumbs={[{ label: "Ana Sayfa", href: "/" }, { label: "Fiyat Araştır" }]}>
      <PageTitle
        title="Fiyat araştırması"
        lead="Cleanza Rehber ile bağlayıcı olmayan tahmini fiyat aralığı öğrenebilirsiniz."
      />
      <Section title="Nasıl çalışır?" id="how">
        <ul className="list-disc space-y-2 pl-5">
          <li>Uygulamada hizmet kategorisi ve temel kapsam seçilir.</li>
          <li>Sistem tahmini bir fiyat aralığı gösterir; bu bilgi yalnızca araştırma amaçlıdır.</li>
          <li>Otomatik iş talebi oluşturulmaz; talep oluşturmak ayrı bir adımdır.</li>
          <li>Nihai fiyat; kapsam, konum, malzeme ve saha koşullarına göre değişebilir.</li>
        </ul>
      </Section>
      <Section title="Önemli bilgilendirme" id="disclaimer">
        <p>
          Gösterilen aralıklar bağlayıcı teklif değildir. Ustaların vereceği teklifler, yerinde
          değerlendirme sonrası güncellenebilir. Cleanza fiyat garantisi vermez.
        </p>
        <CtaButton href={APP_LINKS.priceResearch} trackingRole="pricing">Uygulamada Fiyat Araştır</CtaButton>
      </Section>
    </PageShell>
  );
}
