import type { Metadata } from "next";
import CtaButton from "@/components/CtaButton";
import { PageTitle, Section } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import { buildPageMetadata } from "@/lib/seo";
import { APP_LINKS } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "Ustalar İçin",
  description: "Cleanza platformuna usta olarak katılım süreci ve gereksinimler.",
  path: "/ustalar-icin",
});

const steps = [
  {
    title: "Başvuru",
    body: "Uygulama üzerinden usta profili oluşturun ve temel bilgilerinizi girin.",
  },
  {
    title: "Belge ve referans inceleme",
    body: "Kimlik, mesleki yeterlilik ve gerekli belgeler platform ekibi tarafından incelenir.",
  },
  {
    title: "Hizmet ve konum seçimi",
    body: "Sunduğunuz kategorileri ve hizmet verebileceğiniz bölgeleri tanımlayın.",
  },
  {
    title: "Cleanza Academy",
    body: "Platform kuralları, güvenlik ve hizmet standartlarına ilişkin eğitimleri tamamlayın.",
  },
  {
    title: "Onay",
    body: "Uygunluk kontrolleri tamamlandığında teklif vermeye başlayabilirsiniz.",
  },
  {
    title: "Teklif ve program disiplini",
    body: "Uygun işlere teklif verin; kabul edilen işlerde zamanında ve kayıt altına alınmış şekilde ilerleyin.",
  },
];

export default function UstalarIcinPage() {
  return (
    <PageShell breadcrumbs={[{ label: "Ana Sayfa", href: "/" }, { label: "Ustalar İçin" }]}>
      <PageTitle
        title="Usta olarak katılın"
        lead="Cleanza, bağımsız ustaların müşterilerle buluştuğu bir teknoloji platformudur. Onay süreci şeffaf ve kayıt altındadır."
      />
      <div className="grid gap-4 md:grid-cols-2">
        {steps.map((step, i) => (
          <article key={step.title} className="backdrop-card rounded-2xl p-5">
            <p className="text-sm font-semibold text-[var(--accent)]">Adım {i + 1}</p>
            <h2 className="mt-1 text-lg font-semibold text-white">{step.title}</h2>
            <p className="mt-2 text-sm text-white/75">{step.body}</p>
          </article>
        ))}
      </div>
      <Section title="Beklentiler">
        <ul className="list-disc space-y-2 pl-5">
          <li>Doğru belge ve güncel iletişim bilgisi sunmak</li>
          <li>Platform mesajlaşma kurallarına uymak</li>
          <li>Kabul edilen işlerde zamanında ve profesyonel hizmet</li>
          <li>İş kanıtları ve tamamlama adımlarını eksiksiz yürütmek</li>
        </ul>
        <p className="text-sm text-white/70">
          Cleanza tüm başvuruları onaylamaz; pilot kapsam ve kategori ihtiyacına göre değerlendirme yapılır.
        </p>
        <CtaButton href={APP_LINKS.providerEntry} trackingRole="provider">Usta Başvurusuna Başla</CtaButton>
      </Section>
    </PageShell>
  );
}
