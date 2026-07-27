import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle, Section } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import { buildPageMetadata } from "@/lib/seo";
import { EMAIL_SUPPORT } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "Garanti ve Uyuşmazlık",
  description: "Hasar, garanti ve şikâyet süreçlerine ilişkin bilgilendirme.",
  path: "/garanti-ve-uyusmazlik",
});

export default function GarantiVeUyusmazlikPage() {
  return (
    <PageShell
      breadcrumbs={[{ label: "Ana Sayfa", href: "/" }, { label: "Garanti ve Uyuşmazlık" }]}
    >
      <PageTitle
        title="Garanti ve uyuşmazlık"
        lead="Hizmet sonrası bildirimler, kanıtlar ve platform kayıtları üzerinden değerlendirilir."
      />
      <Section title="Hasar ve eksiklik bildirimi" id="damage">
        <p>
          Hizmet sırasında veya sonrasında hasar veya eksiklik fark ederseniz, mümkün olan en kısa
          sürede destek ekibine fotoğraf veya video gibi kanıtlarla bildirin. Süre ve koşullar işin
          türüne göre değişebilir.
        </p>
      </Section>
      <Section title="İnceleme süreci" id="review">
        <p>
          Bildirimler platform kayıtları, mesajlaşma geçmişi ve sunulan kanıtlarla incelenir. Sonuç;
          kısmi iade, tam iade, telafi hizmeti veya red şeklinde olabilir. Her durumda mutlak garanti
          verilmez.
        </p>
      </Section>
      <Section title="Uyuşmazlık çözümü" id="dispute">
        <p>
          Müşteri ve usta arasındaki anlaşmazlıklarda Cleanza moderasyon sağlar. Hizmetin bizzat ifasından
          usta sorumludur; platform süreç ve kayıt yönetiminden sorumludur.
        </p>
        <p>
          Detaylı iptal ve iade koşulları için{" "}
          <Link href="/teslimat-iade" className="text-[var(--accent)] hover:underline">
            Teslimat ve İade
          </Link>{" "}
          sayfasına bakın.
        </p>
      </Section>
      <Section title="Destek iletişimi" id="support">
        <p>
          Bildirimleriniz için:{" "}
          <a href={`mailto:${EMAIL_SUPPORT}`} className="text-[var(--accent)] hover:underline">
            {EMAIL_SUPPORT}
          </a>
        </p>
      </Section>
    </PageShell>
  );
}
