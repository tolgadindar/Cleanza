import type { Metadata } from "next";
import Link from "next/link";
import JsonLd from "@/components/JsonLd";
import { PageTitle, Section } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import CtaButton from "@/components/CtaButton";
import { SERVICE_CATEGORIES } from "@/lib/services";
import { buildPageMetadata } from "@/lib/seo";
import { APP_LINKS, canonicalUrl } from "@/lib/site";
import { SERVICE_SEO_PAGES } from "@/lib/service-pages";

export const metadata: Metadata = buildPageMetadata({
  title: "Hizmetler",
  description: "Cleanza üzerinden talep edebileceğiniz hizmet kategorileri.",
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
        {SERVICE_CATEGORIES.map((cat, index) => {
          const detail = SERVICE_SEO_PAGES[index];
          return (
            <article key={cat.id} className="backdrop-card rounded-2xl p-5">
              <h2 className="text-lg font-semibold text-white">
                <Link href={`/hizmetler/${detail.slug}`} className="hover:text-[var(--accent)] hover:underline">
                  {cat.name}
                </Link>
              </h2>
              <p className="mt-2 text-sm text-white/75">{cat.summary}</p>
              <Link href={`/hizmetler/${detail.slug}`} className="mt-3 inline-block text-sm font-semibold text-[var(--accent)] hover:underline">
                Kapsam ve hazırlık bilgileri →
              </Link>
            </article>
          );
        })}
      </div>
      <Section title="Hizmet talebi oluşturma">
        <p>
          Kategori seçimi ve talep detayları uygulama içinde tamamlanır. Hizmeti bizzat ifa eden taraf
          bağımsız ustalardır; Cleanza eşleştirme ve süreç yönetimi sağlar.
        </p>
        <CtaButton href={APP_LINKS.customerLogin}>Uygulamada Hizmet Al</CtaButton>
      </Section>
    </PageShell>
  );
}
