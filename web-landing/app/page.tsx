import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import AvizeVitrini from "@/components/AvizeVitrini";
import CtaButton from "@/components/CtaButton";
import HizmetBulWidget from "@/components/HizmetBulWidget";
import { Section } from "@/components/ContentBlocks";
import JsonLd from "@/components/JsonLd";
import PageShell from "@/components/PageShell";
import { FAQ_ITEMS } from "@/lib/faq";
import { PILOT_CITY, PILOT_DISCLAIMER } from "@/lib/pilot-locations";
import { SERVICE_CATEGORIES } from "@/lib/services";
import { fetchAvizeShowcase } from "@/lib/avize";
import { APP_LINKS, GOOGLE_PLAY_URL, SITE_URL } from "@/lib/site";

const HOME_TITLE = "İzmir Avize: Ürün ve Montaj Fiyatı";
const HOME_DESCRIPTION =
  "İzmir'de avize, sarkıt ve plafonyer seç; ürün ve montaj toplam fiyatını gör. Siparişini online ver, usta gelip taksın.";

// Home page only; every other page keeps the layout's defaults.
export const metadata: Metadata = {
  title: { absolute: `${HOME_TITLE} | Cleanza` },
  description: HOME_DESCRIPTION,
  alternates: { canonical: SITE_URL },
  openGraph: {
    title: `${HOME_TITLE} | Cleanza`,
    description: HOME_DESCRIPTION,
    url: SITE_URL,
    siteName: "Cleanza",
    locale: "tr_TR",
    type: "website",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Cleanza" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${HOME_TITLE} | Cleanza`,
    description: HOME_DESCRIPTION,
    images: ["/og-image.png"],
  },
};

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

export default async function HomePage() {
  // Read once at build time so the avize cards are in the page itself; the
  // browser refreshes them from the live shop window (components/AvizeVitrini.tsx).
  const avizeShowcase = await fetchAvizeShowcase();
  return (
    <PageShell>
      <JsonLd data={[faqJsonLd, androidAppJsonLd]} />

      <AvizeVitrini initial={avizeShowcase} />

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
          <h2 className="max-w-3xl text-3xl font-bold leading-tight text-white sm:text-5xl">
            İzmir&apos;de ihtiyacın olan hizmeti bul; teklifleri karşılaştır, işini takip et.
          </h2>
          <p className="max-w-2xl text-base text-white/85 sm:text-lg">
            Cleanza, kontrollü İzmir pilotunda bağımsız ustalar ile müşterileri buluşturan bir
            teknoloji platformudur. İlk kapasite Konak&apos;ta elektrik ve tadilat odağında açılır;
            diğer kategori–ilçe eşleşmeleri uygunluk doğrulandıkça kademeli olarak eklenir.
          </p>
          <div className="flex flex-wrap gap-3">
            <CtaButton href={APP_LINKS.guestJobStart} trackingRole="customer">
              Ücretsiz Talep Oluştur
            </CtaButton>
            <CtaButton href="/kurumsal" external={false} variant="secondary" trackingRole="corporate">
              Kurumsal Çözümler
            </CtaButton>
          </div>
          <p className="text-xs text-white/65">
            Kayıt olmadan başlayın; talebinizi yayınlamadan önce telefonunuzu doğrulayın.
          </p>
        </div>
      </section>

      <div className="mb-8 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
            Kararı karşılaştırarak vermek isteyenlere
          </p>
          <h2 className="mt-2 text-lg font-bold text-white">Teklifleri karşılaştır</h2>
          <p className="mt-1 text-sm text-white/75">
            Fiyatın yanında nelerin dahil olduğunu ve işin ne zaman yapılacağını gör. Birden fazla
            ustadan gelen teklifi karşılaştırıp sen seç.
          </p>
          <CtaButton href={APP_LINKS.guestJobStart} trackingRole="customer">İhtiyacımı anlatayım →</CtaButton>
        </div>
        <div className="rounded-2xl border border-[var(--accent)]/40 bg-white/5 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
            Aramaya daha az zaman ayırmak isteyenlere
          </p>
          <h2 className="mt-2 text-lg font-bold text-white">Cleanza yönlendirsin</h2>
          <p className="mt-1 text-sm text-white/75">
            Ne yapılacağını anlat; sabit fiyatlı kategorilerde Cleanza Rehber seni doğrudan uygun
            hizmete yönlendirsin, karşılaştırmayla uğraşma.
          </p>
          <a href="#hizmet-bul-input" className="mt-3 inline-block font-semibold text-[var(--accent)] hover:underline">
            Aşağıdan hemen dene ↓
          </a>
        </div>
      </div>

      <div className="mb-10 rounded-2xl border border-[var(--accent)] bg-white/5 p-5">
        <h2 className="text-xl font-bold text-white">Cleanza Halletsin</h2>
        <p className="mt-1 max-w-2xl text-sm text-white/80">
          Teklif beklemek istemiyorsan talebini aç ve son adımda &quot;Cleanza Halletsin&quot;i seç.
          Ustaları biz arayalım, fiyatı sana biz sunalım.
        </p>
        <div className="mt-3">
          <CtaButton href={APP_LINKS.guestJobStart} trackingRole="customer">
            Cleanza Halletsin →
          </CtaButton>
        </div>
      </div>

      <div className="mb-10">
        <HizmetBulWidget />
      </div>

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
        <Section title="Cleanza'yı farklı kılan" id="farkimiz">
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              {
                title: "Yapay zeka destekli anlık yönlendirme",
                desc: "Cleanza Rehber, ihtiyacını yazman yeter — doğru kategoriyi ve süreci anında anlatır, beklemeye gerek kalmaz.",
              },
              {
                title: "Teklif karşılaştırma, tek taraflı fiyat dayatması değil",
                desc: "Teklif bazlı kategorilerde birden fazla ustadan gelen teklifi karşılaştırırsın; sabit fiyatlı kategorilerde fiyat baştan nettir.",
              },
              {
                title: "Ödeme iş onaylanana kadar güvende",
                desc: "Uygun işlerde ödeme, iş tamamlanıp onaylanana kadar güvence altında tutulur; kanıt fotoğrafı ve onay adımları kayıt altındadır.",
              },
              {
                title: "Adresin, iş kesinleşene kadar gizli",
                desc: "Tam adresin, ödeme/onay aşamasına gelmeden ustayla paylaşılmaz.",
              },
              {
                title: "Belgeli usta denetimi",
                desc: "Riskli/düzenlemeye tabi kategorilerde (elektrik, gaz/kombi, ilaçlama vb.) usta mesleki yeterlilik belgesi olmadan teklif veremez.",
              },
              {
                title: "Kontrollü, İzmir odaklı büyüme",
                desc: "Tüm Türkiye'ye aynı anda değil; kapasitesi doğrulanan kategori–ilçe eşleşmeleri kademeli açılır — kalite hız uğruna feda edilmez.",
              },
            ].map((item) => (
              <div key={item.title} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="font-semibold text-white">{item.title}</p>
                <p className="mt-1 text-sm text-white/75">{item.desc}</p>
              </div>
            ))}
          </div>
        </Section>
      </div>

      <div className="mt-8">
        <Section title="Güven ve güvenlik" id="trust">
          <ul className="list-disc space-y-2 pl-5">
            <li>Doğrulanmış usta başvuru ve belge inceleme süreci</li>
            <li>Platform içi mesajlaşma ve moderasyon kuralları</li>
            <li>
              <strong>iyzico güvencesiyle ödeme</strong> — kart bilgileriniz Cleanza&apos;ya değil,
              BDDK lisanslı, PCI-DSS sertifikalı iyzico altyapısına gider; uygun işlerde ödeme iş
              tamamlanıp onaylanana kadar güvence altında tutulur.
            </li>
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
            {SERVICE_CATEGORIES.map((cat) => {
              const cardBody = (
                <>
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
                    <h3 className="font-semibold text-white group-hover:text-[var(--accent)]">{cat.name}</h3>
                    <p className="mt-1 text-sm text-white/75">{cat.summary}</p>
                    {!cat.slug && <p className="mt-2 text-xs font-semibold text-[var(--accent)]">Kademeli pilot kapsamı</p>}
                  </div>
                </>
              );
              const cardClassName =
                "group block overflow-hidden rounded-2xl border border-white/10 bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]";
              return cat.slug ? (
                <Link key={cat.id} href={`/hizmetler/${cat.slug}`} className={cardClassName}>
                  {cardBody}
                </Link>
              ) : (
                <article key={cat.id} className={cardClassName}>
                  {cardBody}
                </article>
              );
            })}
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

      <div className="mt-8">
        <div className="backdrop-card relative overflow-hidden rounded-3xl p-8 text-center sm:p-10">
          <div className="absolute inset-0 bg-gradient-to-r from-[var(--accent)]/15 via-transparent to-white/5" />
          <div className="relative flex flex-col items-center gap-4">
            <h2 className="text-2xl font-bold text-white sm:text-3xl">Hemen başlayın</h2>
            <div className="flex flex-wrap justify-center gap-3">
              <CtaButton href={APP_LINKS.guestJobStart} trackingRole="customer">
                Kayıt Olmadan Talep Oluştur
              </CtaButton>
              <CtaButton href={APP_LINKS.guestJobStart} variant="secondary" trackingRole="customer">Hizmet Al</CtaButton>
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
            <p className="max-w-xl text-xs text-white/60">
              Kayıt olmadan talep oluşturma yalnızca telefon doğrulaması ister. Fiyat araştırması
              uygulamada Cleanza Rehber üzerinden yapılır; otomatik iş talebi oluşturulmaz.
            </p>
          </div>
        </div>
      </div>

      <p className="mt-8 text-center text-xs text-white/50">
        Resmi site: <a href={SITE_URL}>{SITE_URL}</a>
      </p>
    </PageShell>
  );
}
