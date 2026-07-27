import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle, Section } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Güvenlik",
  description: "Doğrulama, mesajlaşma, ödeme koruması ve iş kanıtları.",
  path: "/guvenlik",
});

export default function GuvenlikPage() {
  return (
    <PageShell breadcrumbs={[{ label: "Ana Sayfa", href: "/" }, { label: "Güvenlik" }]}>
      <PageTitle
        title="Güven ve güvenlik"
        lead="Cleanza; doğrulama, kayıt altına alma ve şeffaf süreçlerle güvenli bir deneyim hedefler. Mutlak sonuç garantisi verilmez."
      />
      <div className="space-y-6">
        <Section title="Doğrulanmış usta başvurusu" id="onboarding">
          <p>
            Ustalar başvuru, belge inceleme ve uygunluk kontrollerinden geçer. Onay kriterleri kategori
            ve pilot kapsama göre değişebilir.
          </p>
        </Section>
        <Section title="Platform mesajlaşması" id="messaging">
          <p>
            Müşteri ve usta arasındaki iletişim platform kuralları çerçevesinde yürütülür. Kişisel
            iletişim bilgilerinin kötüye kullanımı moderasyon kapsamındadır.
          </p>
        </Section>
        <Section title="Ödeme koruması" id="payment">
          <p>
            Onaylanan işlemlerde ödeme güvenli ödeme altyapısı üzerinden işlenir. Kart bilgileri
            Cleanza tarafından saklanmaz. Ödeme akışı işin durumuna göre uygulama içinde gösterilir.
          </p>
        </Section>
        <Section title="İş kanıtları ve tamamlama" id="evidence">
          <p>
            İş sürecinde kanıt ve tamamlama onayı adımları kayıt altına alınır. Bu kayıtlar uyuşmazlık
            incelemelerinde referans olarak kullanılabilir.
          </p>
        </Section>
        <Section title="Şikâyet ve uyuşmazlık" id="disputes">
          <p>
            Sorun bildirimleri destek kanalları veya uygulama içi süreçlerle iletilir. İnceleme sonucuna
            göre telafi veya iade değerlendirilir.
          </p>
          <Link href="/garanti-ve-uyusmazlik" className="font-semibold text-[var(--accent)] hover:underline">
            Garanti ve uyuşmazlık süreçleri →
          </Link>
        </Section>
      </div>
    </PageShell>
  );
}
