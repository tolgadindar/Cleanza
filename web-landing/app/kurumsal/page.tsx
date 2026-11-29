import type { Metadata } from "next";
import CtaButton from "@/components/CtaButton";
import { PageTitle, Section } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import { buildPageMetadata } from "@/lib/seo";
import { APP_LINKS } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "Kurumsal Hizmet Yönetimi",
  description:
    "Şirket, site ve işletmeler için hizmet taleplerini, ekip yetkilerini, bakım planlarını ve iş geçmişini tek çalışma alanında yönetin.",
  path: "/kurumsal",
});

const benefits = [
  {
    title: "Talepler tek merkezde",
    body: "Doğrudan hizmet, teklif toplama ve periyodik bakım taleplerini aynı kurumsal çalışma alanından yönetin.",
  },
  {
    title: "Konum bazlı takip",
    body: "Ofis, şube, site veya tesis gibi hizmet konumlarını tanımlayın; iş geçmişini konuma göre izleyin.",
  },
  {
    title: "Yetkili ekip erişimi",
    body: "Organizasyon üyelerini rol ve izinlerle yönetin; talep, onay ve finans adımlarını doğru kişilere açın.",
  },
  {
    title: "Kayıtlı süreç",
    body: "Açık işler, onay bekleyenler, tamamlanan işler ve uygun işlerde fatura belgeleri aynı alanda görünür.",
  },
];

const audiences = [
  "Apartman ve site yönetimleri",
  "Ofis ve şube ağları",
  "Mağaza ve işletmeler",
  "Depo, tesis ve konaklama işletmeleri",
];

export default function KurumsalPage() {
  return (
    <PageShell breadcrumbs={[{ label: "Ana Sayfa", href: "/" }, { label: "Kurumsal" }]}>
      <section className="backdrop-card relative overflow-hidden rounded-3xl p-7 sm:p-10">
        <div className="absolute inset-0 bg-gradient-to-br from-[var(--accent)]/20 via-transparent to-white/5" />
        <div className="relative max-w-4xl">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
            Cleanza Kurumsal
          </p>
          <PageTitle
            title="Bakım ve hizmet taleplerini tek çalışma alanından yönetin"
            lead="Farklı konumlar, çok sayıda talep ve ekip içi onaylar dağınık kalmasın. Cleanza Kurumsal, iş sürecini talep açılışından geçmiş kayıtlara kadar görünür hale getirir."
          />
          <div className="flex flex-wrap gap-3">
            <CtaButton href={APP_LINKS.corporateEntry} trackingRole="corporate">
              Kurumsal Hesap Oluştur
            </CtaButton>
            <CtaButton href="/iletisim" external={false} variant="secondary" trackingRole="corporate">
              Ekibimizle Görüşün
            </CtaButton>
          </div>
          <p className="mt-3 text-xs text-white/65">
            Kurumsal hesap açılışı organizasyon bilgileri ve yetkili kullanıcı doğrulaması gerektirir.
          </p>
        </div>
      </section>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {benefits.map((benefit) => (
          <article key={benefit.title} className="backdrop-card rounded-2xl p-6">
            <h2 className="text-xl font-bold text-white">{benefit.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-white/75">{benefit.body}</p>
          </article>
        ))}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <Section title="Kimler için?">
          <ul className="grid gap-3 sm:grid-cols-2">
            {audiences.map((audience) => (
              <li key={audience} className="rounded-xl border border-white/10 bg-white/5 p-4 font-semibold text-white">
                {audience}
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Nasıl başlarsınız?">
          <ol className="space-y-3">
            <li><strong>1.</strong> Kurumsal hesabınızı oluşturun.</li>
            <li><strong>2.</strong> Organizasyon ve ilk hizmet konumunu tanımlayın.</li>
            <li><strong>3.</strong> Ekibinizi ve erişim rollerini belirleyin.</li>
            <li><strong>4.</strong> Hizmet veya bakım talebinizi açın ve süreci takip edin.</li>
          </ol>
          <CtaButton href={APP_LINKS.corporateEntry} trackingRole="corporate">
            Kurumsal Çalışma Alanına Geç
          </CtaButton>
        </Section>
      </div>

      <div className="mt-8">
        <Section title="Şeffaf ve doğrulanabilir süreç">
          <p>
            Cleanza bir teknoloji platformudur; bağımsız hizmet sağlayıcılarla kurumsal müşterileri
            kayıtlı bir iş akışında buluşturur. Hizmet kapsamı, uygunluk ve fiyat her talep için ayrıca
            değerlendirilir; mutlak sonuç veya sabit süre garantisi verilmez.
          </p>
        </Section>
      </div>
    </PageShell>
  );
}
