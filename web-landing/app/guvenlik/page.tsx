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
        <Section title="Ödeme koruması — iyzico güvencesiyle" id="payment">
          <p>
            Ödemeler Cleanza&apos;nın kendi altyapısında değil, BDDK tarafından lisanslı bir ödeme
            kuruluşu olan <strong>iyzico</strong> üzerinden işlenir. Kart bilgileriniz Cleanza&apos;ya
            hiç ulaşmaz; doğrudan iyzico&apos;nun PCI-DSS sertifikalı güvenli altyapısında saklanır.
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>Kart numaranız ve CVV bilginiz Cleanza sunucularında tutulmaz.</li>
            <li>Uygun işlerde ödeme, iş tamamlanıp onaylanana kadar güvence altında tutulur.</li>
            <li>iyzico, Türkiye&apos;nin en yaygın kullanılan ödeme altyapılarından biridir ve
              uluslararası kart şebekeleriyle (Visa, Mastercard vb.) doğrudan entegredir.</li>
          </ul>
          <p className="text-sm text-white/70">
            Ödeme akışı işin durumuna göre uygulama içinde gösterilir; platform dışında ödeme
            önerilmez veya kabul edilmez.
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
