import type { Metadata } from "next";
import CtaButton from "@/components/CtaButton";
import { PageTitle, Section } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import { buildPageMetadata } from "@/lib/seo";
import { APP_LINKS, GOOGLE_PLAY_URL } from "@/lib/site";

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
      <aside
        aria-label="Cleanza Android uygulaması"
        className="sticky top-[89px] z-40 -mx-3 mb-8 flex flex-col gap-3 rounded-2xl border border-[var(--accent)]/70 bg-[#25332a]/95 px-4 py-3 shadow-2xl shadow-black/35 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:px-5"
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-lg text-[#25332a]"
          >
            ↓
          </span>
          <div>
            <p className="font-bold text-white">Cleanza ustalara ücretsiz</p>
            <p className="text-sm text-white/75">Android uygulamasını indir, başvurunu hemen tamamla.</p>
          </div>
        </div>
        <CtaButton href={GOOGLE_PLAY_URL} trackingRole="provider">
          Google Play&apos;den İndir
        </CtaButton>
      </aside>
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
        <CtaButton href={APP_LINKS.providerEntry} variant="secondary" trackingRole="provider">
          Web Üzerinden Başvur
        </CtaButton>
        <p className="text-xs text-white/60">
          Android uygulaması Google Play&apos;den güvenli şekilde indirilir. Başvuru ücretsizdir;
          kontenjan ve uygunluk değerlendirmesi uygulanır.
        </p>
      </Section>
    </PageShell>
  );
}
