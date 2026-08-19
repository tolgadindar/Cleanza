import type { Metadata } from "next";
import CtaButton from "@/components/CtaButton";
import { PageTitle, Section } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import { buildPageMetadata } from "@/lib/seo";
import { APP_LINKS } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "Nasıl Çalışır",
  description: "Müşteri ve usta akışlarında Cleanza platformunun çalışma modeli.",
  path: "/nasil-calisir",
});

export default function NasilCalisirPage() {
  return (
    <PageShell breadcrumbs={[{ label: "Ana Sayfa", href: "/" }, { label: "Nasıl Çalışır" }]}>
      <PageTitle
        title="Nasıl çalışır?"
        lead="Cleanza müşteri taleplerini bağımsız ustalarla eşleştirir; ödeme, mesajlaşma ve tamamlama adımlarını platform üzerinden yönetir."
      />
      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="Müşteri akışı" id="musteri">
          <ol className="list-decimal space-y-3 pl-5">
            <li>
              <strong>İhtiyacını seç</strong> — Hizmet kategorisi ve kapsamı belirlenir.
            </li>
            <li>
              <strong>Talebini oluştur</strong> — Konum, açıklama ve gerekli bilgiler girilir.
            </li>
            <li>
              <strong>Teklifleri değerlendir</strong> — Ustaların teklifleri karşılaştırılır.
            </li>
            <li>
              <strong>İşi güvenli tamamla</strong> — Onay, mesajlaşma ve tamamlama adımları takip edilir.
            </li>
          </ol>
          <CtaButton href={APP_LINKS.customerLogin} trackingRole="customer">Hizmet Al</CtaButton>
        </Section>
        <Section title="Usta akışı" id="usta">
          <ol className="list-decimal space-y-3 pl-5">
            <li>
              <strong>Başvuru ve belge</strong> — Kimlik ve gerekli belgeler sunulur.
            </li>
            <li>
              <strong>Eğitim ve uygunluk</strong> — Academy ve uygunluk kontrolleri tamamlanır.
            </li>
            <li>
              <strong>Uygun işlere teklif</strong> — Hizmet alanına uygun taleplere teklif verilir.
            </li>
            <li>
              <strong>İşi tamamla ve ödeme</strong> — Kanıt, onay ve ödeme süreci platformda yürütülür.
            </li>
          </ol>
          <CtaButton href={APP_LINKS.providerEntry} variant="secondary" trackingRole="provider">
            Usta Olarak Katıl
          </CtaButton>
        </Section>
      </div>
    </PageShell>
  );
}
