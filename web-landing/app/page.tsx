import Image from "next/image";
import Link from "next/link";
import CtaButton from "@/components/CtaButton";
import { Section } from "@/components/ContentBlocks";
import JsonLd from "@/components/JsonLd";
import PageShell from "@/components/PageShell";
import { FAQ_ITEMS } from "@/lib/faq";
import { PILOT_CITY, PILOT_DISCLAIMER } from "@/lib/pilot-locations";
import { SERVICE_CATEGORIES } from "@/lib/services";
import { APP_LINKS, GOOGLE_PLAY_URL, SITE_URL } from "@/lib/site";

const customerSteps = [
  { title: "İhtiyacını seç", desc: "Hizmet kategorisi ve kapsamını belirle." },
  { title: "Talebini oluştur", desc: "Konum, açıklama ve gerekli bilgileri gir." },
  { title: "Teklifleri değerlendir", desc: "Ustaların tekliflerini karşılaştır." },
  { title: "İşi güvenli tamamla", desc: "Onay, mesajlaşma ve tamamlama adımlarını takip et." },
];

const providerSteps = [
  { title: "Başvuru ve belge", desc: "Kimlik, referans ve gerekli belgeleri sun." },
  { title: "Eğitim ve uygunluk", desc: "Cleanza Academy ve uygunluk kontrolleri." },
  { title: "Uygun işlere teklif", desc: "Hizmet alanına uygun taleplere teklif ver." },
  { title: "İşi tamamla", desc: "Kanıt, onay ve ödeme sürecini platform üzerinden yürüt." },
];

const faqPreview = FAQ_ITEMS.slice(0, 4);

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqPreview.map((item) => ({
    "@type": "Question",
    name: item.q,
    acceptedAnswer: { "@type": "Answer", text: item.a },
  })),
};

const androidAppJsonLd = {
  "@context": "https://schema.org",
  "@type": "MobileApplication",
  name: "Cleanza",
  operatingSystem: "Android",
  applicationCategory: "LifestyleApplication",
  description:
    "Müşterilerin hizmet talebi oluşturduğu, ustaların başvuru ve iş süreçlerini yönettiği Cleanza Android uygulaması.",
  installUrl: GOOGLE_PLAY_URL,
  url: GOOGLE_PLAY_URL,
  publisher: { "@id": `${SITE_URL}/#organization` },
  inLanguage: "tr-TR",
};

export default function HomePage() {
  return (
    <PageShell>
      <JsonLd data={[faqJsonLd, androidAppJsonLd]} />

      <aside
        aria-label="Cleanza Android uygulaması"
        className="sticky top-[89px] z-40 -mx-3 -mt-10 mb-8 flex flex-col gap-3 rounded-b-2xl border-x border-b border-[var(--accent)]/70 bg-[#25332a]/95 px-4 py-3 shadow-2xl shadow-black/35 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:px-5"
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-lg font-black text-[#25332a]"
          >
            ↓
          </span>
          <div>
            <p className="font-bold text-white">Cleanza şimdi Google Play&apos;de</p>
            <p className="text-sm text-white/75">Hizmet almak veya usta olarak katılmak için hemen indir.</p>
          </div>
        </div>
        <CtaButton href={GOOGLE_PLAY_URL} trackingRole="provider">
          Hemen İndir
        </CtaButton>
      </aside>

      <section className="backdrop-card relative mb-10 overflow-hidden rounded-3xl p-8 sm:p-12">
        <div className="absolute inset-0 bg-gradient-to-r from-[var(--accent)]/15 via-transparent to-white/5" />
        <div className="relative flex flex-col gap-6">
          <div className="flex items-center gap-4">
            <div className="drop-shadow-xl">
              <Image src="/cleanza-logo.png" alt="Cleanza" width={120} height={120} priority />
            </div>
            <div>
              <p className="text-xl font-bold text-white">Cleanza</p>
              <p className="text-sm font-semibold text-[var(--accent)]">Güvenilir hizmet platformu</p>
            </div>
          </div>
          <h1 className="max-w-3xl text-3xl font-bold leading-tight text-white sm:text-5xl">
            İzmir&apos;de ihtiyacın olan hizmeti bul; teklifleri karşılaştır, işini takip et.
          </h1>
          <p className="max-w-2xl text-base text-white/85 sm:text-lg">
            Cleanza, kontrollü İzmir pilotunda bağımsız ustalar ile müşterileri buluşturan bir
            teknoloji platformudur. İlk kapasite Konak&apos;ta elektrik ve tadilat odağında açılır;
            diğer kategori–ilçe eşleşmeleri uygunluk doğrulandıkça kademeli olarak eklenir.
          </p>
          <div className="flex flex-wrap gap-3">
            <CtaButton href={APP_LINKS.customerLogin} trackingRole="customer">Hizmet Al</CtaButton>
            <CtaButton href={APP_LINKS.providerEntry} variant="secondary" trackingRole="provider">
              Usta Olarak Katıl
            </CtaButton>
            <CtaButton href={GOOGLE_PLAY_URL} variant="ghost" trackingRole="provider">
              Android Uygulamasını İndir
            </CtaButton>
            <CtaButton href={APP_LINKS.priceResearch} variant="ghost" trackingRole="pricing">
              Fiyat Araştır
            </CtaButton>
          </div>
          <p className="text-xs text-white/60">
            Fiyat araştırması uygulamada Cleanza Rehber üzerinden yapılır; otomatik iş talebi oluşturulmaz.
          </p>
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="Müşteri için nasıl çalışır?" id="customer-flow">
          <ol className="grid gap-3">
            {customerSteps.map((step, i) => (
              <li key={step.title} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="font-semibold text-white">
                  {i + 1}. {step.title}
                </p>
                <p className="mt-1 text-sm text-white/75">{step.desc}</p>
              </li>
            ))}
          </ol>
        </Section>
        <Section title="Usta için nasıl çalışır?" id="provider-flow">
          <ol className="grid gap-3">
            {providerSteps.map((step, i) => (
              <li key={step.title} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="font-semibold text-white">
                  {i + 1}. {step.title}
                </p>
                <p className="mt-1 text-sm text-white/75">{step.desc}</p>
              </li>
            ))}
          </ol>
        </Section>
      </div>

      <div className="mt-8">
        <Section title="Güven ve güvenlik" id="trust">
          <ul className="list-disc space-y-2 pl-5">
            <li>Doğrulanmış usta başvuru ve belge inceleme süreci</li>
            <li>Platform içi mesajlaşma ve moderasyon kuralları</li>
            <li>Onay sonrası güvenli ödeme akışı (uygun işlerde)</li>
            <li>İş kanıtları ve tamamlama onayı adımları</li>
            <li>Şikâyet, uyuşmazlık ve hasar bildirimi kanalları</li>
          </ul>
          <p className="text-sm text-white/70">
            Cleanza mutlak sonuç garantisi vermez; süreçler şeffaflık ve kayıt altına alma esasına dayanır.
          </p>
          <Link href="/guvenlik" className="inline-block font-semibold text-[var(--accent)] hover:underline">
            Güvenlik detayları →
          </Link>
        </Section>
      </div>

      <div className="mt-8">
        <Section title="Hizmet kategorileri" id="services">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SERVICE_CATEGORIES.map((cat) => (
              <article key={cat.id} className="group overflow-hidden rounded-2xl border border-white/10 bg-white/5">
                <div className="relative aspect-[10/7] overflow-hidden bg-[var(--card)]">
                  <Image
                    src={cat.image}
                    alt={`${cat.name} hizmeti`}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-4">
                  <h3 className="font-semibold text-white">
                    {cat.slug ? (
                      <Link href={`/hizmetler/${cat.slug}`} className="hover:text-[var(--accent)] hover:underline">
                        {cat.name}
                      </Link>
                    ) : cat.name}
                  </h3>
                  <p className="mt-1 text-sm text-white/75">{cat.summary}</p>
                  {!cat.slug && <p className="mt-2 text-xs font-semibold text-[var(--accent)]">Kademeli pilot kapsamı</p>}
                </div>
              </article>
            ))}
          </div>
          <p className="mt-4 text-sm text-white/70">
            15 kategori platform kapsamındadır. Talep açılabilirliği adres, kategori belgesi ve anlık onaylı usta kapasitesine göre uygulamada doğrulanır.
          </p>
          <Link href="/hizmetler" className="mt-4 inline-block font-semibold text-[var(--accent)] hover:underline">
            Tüm hizmetler →
          </Link>
        </Section>
      </div>

      <div className="mt-8">
        <Section title="Usta olarak katılın" id="provider-recruitment">
          <p>
            Başvuru, belge inceleme, hizmet/konum seçimi, Cleanza Academy eğitimleri ve onay adımlarından
            geçen ustalar uygun işlere teklif verebilir.
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>Başvuru ve belge/referans inceleme</li>
            <li>Hizmet kategorisi ve pilot bölge seçimi</li>
            <li>Academy eğitimleri ve platform kuralları</li>
            <li>Onay sonrası teklif ve program disiplini</li>
          </ul>
          <CtaButton href={APP_LINKS.providerEntry} variant="secondary" trackingRole="provider">
            Usta Başvurusuna Başla
          </CtaButton>
          <CtaButton href={GOOGLE_PLAY_URL} variant="ghost" trackingRole="provider">
            Google Play&apos;den İndir
          </CtaButton>
          <Link href="/ustalar-icin" className="ml-4 inline-block font-semibold text-[var(--accent)] hover:underline">
            Detaylar →
          </Link>
        </Section>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <Section title="Fiyat araştırması" id="pricing">
          <p>
            Müşteriler uygulamada bağlayıcı olmayan tahmini fiyat aralığı öğrenebilir. Bu adım otomatik
            iş talebi oluşturmaz.
          </p>
          <CtaButton href={APP_LINKS.priceResearch} trackingRole="pricing">Uygulamada Fiyat Araştır</CtaButton>
        </Section>
        <Section title="Pilot hizmet bölgeleri" id="pilot">
          <p><strong>{PILOT_CITY} kontrollü pilot</strong> kapsamında kapasitesi doğrulanan kategori–ilçe eşleşmeleri kademeli açılır.</p>
          <p className="text-sm text-white/70">{PILOT_DISCLAIMER}</p>
          <Link href="/hizmet-bolgeleri" className="inline-block font-semibold text-[var(--accent)] hover:underline">
            Bölge detayları →
          </Link>
        </Section>
      </div>

      <div className="mt-8">
        <Section title="Sık sorulan sorular" id="faq">
          <div className="grid gap-3 md:grid-cols-2">
            {faqPreview.map((item) => (
              <article key={item.q} className="rounded-2xl bg-white/5 p-4">
                <h3 className="font-semibold text-white">{item.q}</h3>
                <p className="mt-2 text-sm text-white/75">{item.a}</p>
              </article>
            ))}
          </div>
          <Link href="/sss" className="mt-4 inline-block font-semibold text-[var(--accent)] hover:underline">
            Tüm SSS →
          </Link>
        </Section>
      </div>

      <p className="mt-8 text-center text-xs text-white/50">
        Resmi site: <a href={SITE_URL}>{SITE_URL}</a>
      </p>
    </PageShell>
  );
}
