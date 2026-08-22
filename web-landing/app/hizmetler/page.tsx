import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import JsonLd from "@/components/JsonLd";
import { PageTitle, Section } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import CtaButton from "@/components/CtaButton";
import { SERVICE_CATEGORIES } from "@/lib/services";
import { buildPageMetadata } from "@/lib/seo";
import { APP_LINKS, canonicalUrl } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "İzmir Usta ve Hizmet Kategorileri",
  description: "İzmir'de elektrik, tadilat, tesisat, temizlik ve diğer Cleanza hizmet kategorilerini inceleyin; güncel uygunluğu adresinizle kontrol edin.",
  path: "/hizmetler",
});

const serviceJsonLd = {
  "@context": "https://schema.org",
  "@type": "ItemList",
  itemListElement: SERVICE_CATEGORIES.map((cat, i) => ({
    "@type": "ListItem",
    position: i + 1,
    item: {
      "@type": "Service",
      name: cat.name,
      description: cat.summary,
      provider: { "@type": "Organization", name: "Cleanza", url: canonicalUrl("/") },
      areaServed: "İzmir, Türkiye",
    },
  })),
};

export default function HizmetlerPage() {
  return (
    <PageShell breadcrumbs={[{ label: "Ana Sayfa", href: "/" }, { label: "Hizmetler" }]}>
      <JsonLd data={serviceJsonLd} />
      <PageTitle
        title="Hizmet kategorileri"
        lead="Aşağıdaki kategoriler Cleanza uygulamasında talep oluşturabileceğiniz hizmet alanlarıdır. Uygunluk konum ve pilot kapsama göre değişebilir."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SERVICE_CATEGORIES.map((cat) => {
          return (
            <article key={cat.id} className="backdrop-card group overflow-hidden rounded-2xl">
              <div className="relative aspect-[10/7] overflow-hidden bg-[var(--card)]">
                <Image
                  src={cat.image}
                  alt={`${cat.name} hizmeti`}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  className="object-cover transition duration-300 group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-5">
                <h2 className="text-lg font-semibold text-white">
                  {cat.slug ? (
                    <Link href={`/hizmetler/${cat.slug}`} className="hover:text-[var(--accent)] hover:underline">
                      {cat.name}
                    </Link>
                  ) : cat.name}
                </h2>
                <p className="mt-2 text-sm text-white/75">{cat.summary}</p>
                {cat.slug ? (
                  <Link href={`/hizmetler/${cat.slug}`} className="mt-3 inline-block text-sm font-semibold text-[var(--accent)] hover:underline">
                    Kapsam ve hazırlık bilgileri →
                  </Link>
                ) : (
                  <p className="mt-3 text-sm font-semibold text-[var(--accent)]">Kademeli pilot kapsamı · Uygunluk uygulamada kontrol edilir</p>
                )}
              </div>
            </article>
          );
        })}
      </div>
      <p className="mt-4 text-sm text-white/70">
        Kategori listesi platform kapsamını gösterir; her kategori veya bölgenin aynı anda talebe açık olduğu anlamına gelmez.
      </p>
      <Section title="Hizmet talebi oluşturma">
        <p>
          Kategori seçimi ve talep detayları uygulama içinde tamamlanır. Hizmeti bizzat ifa eden taraf
          bağımsız ustalardır; Cleanza eşleştirme ve süreç yönetimi sağlar.
        </p>
        <CtaButton href={APP_LINKS.customerLogin} trackingRole="customer">Uygulamada Hizmet Al</CtaButton>
      </Section>
    </PageShell>
  );
}
