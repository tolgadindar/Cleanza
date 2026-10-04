import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Breadcrumbs from "@/components/Breadcrumbs";
import CtaButton from "@/components/CtaButton";
import JsonLd from "@/components/JsonLd";
import { PageTitle, Section } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import { findPilotSeoPage, PILOT_SEO_PAGES } from "@/lib/pilot-seo-pages";
import { buildPageMetadata } from "@/lib/seo";
import { APP_LINKS, canonicalUrl } from "@/lib/site";

type PageProps = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return PILOT_SEO_PAGES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const page = findPilotSeoPage((await params).slug);
  if (!page) return {};
  return buildPageMetadata({ title: page.title, description: page.description, path: `/izmir/${page.slug}` });
}

export default async function PilotLocationPage({ params }: PageProps) {
  const page = findPilotSeoPage((await params).slug);
  if (!page) notFound();
  const url = canonicalUrl(`/izmir/${page.slug}`);
  const serviceJsonLd = {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${url}#service`,
    name: page.title,
    description: page.description,
    url,
    provider: { "@id": `${canonicalUrl("/")}/#organization` },
    areaServed: { "@type": "AdministrativeArea", name: "Konak, İzmir" },
    serviceType: page.shortName,
  };
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Ana Sayfa", item: canonicalUrl("/") },
      { "@type": "ListItem", position: 2, name: "İzmir", item: canonicalUrl("/hizmet-bolgeleri") },
      { "@type": "ListItem", position: 3, name: page.shortName, item: url },
    ],
  };

  return (
    <PageShell>
      <JsonLd data={[serviceJsonLd, breadcrumbJsonLd]} />
      <Breadcrumbs items={[{ label: "Ana Sayfa", href: "/" }, { label: "Hizmet Bölgeleri", href: "/hizmet-bolgeleri" }, { label: page.shortName }]} />
      <PageTitle title={page.title} lead={page.intro} />
      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="Hangi işler değerlendiriliyor?" id="kapsam">
          <ul className="list-disc space-y-2 pl-5">{page.jobs.map((job) => <li key={job}>{job}</li>)}</ul>
        </Section>
        <Section title="Kontrollü pilot nasıl işler?" id="pilot-sureci">
          <ol className="list-decimal space-y-2 pl-5">
            <li>Adresinizi ve iş kapsamını girin.</li>
            <li>Güncel kategori–ilçe kapasitesi doğrulansın.</li>
            <li>Uygun ustalardan gelen teklifleri karşılaştırın.</li>
            <li>Mesajlaşma ve iş adımlarını platformda takip edin.</li>
          </ol>
          <p className="text-sm text-white/70">Talep kabulü veya teklif garantisi verilmez; uygunluk anlık onaylı usta kapasitesine bağlıdır.</p>
        </Section>
      </div>
      <div className="mt-8">
        <Section title="Konak'ta talebinizi oluşturun" id="basla">
          <p>İhtiyacınızı açıkça anlatın; adres ve kapsam doğrulamasından sonra uygunluk durumunu görün.</p>
          <CtaButton href={APP_LINKS.customerLogin} trackingRole="customer">{page.shortName} Talebi Oluştur</CtaButton>
        </Section>
      </div>
    </PageShell>
  );
}
