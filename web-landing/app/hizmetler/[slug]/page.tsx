import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Breadcrumbs from "@/components/Breadcrumbs";
import CtaButton from "@/components/CtaButton";
import JsonLd from "@/components/JsonLd";
import { PageTitle, Section } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import { buildPageMetadata } from "@/lib/seo";
import { findServiceSeoPage, SERVICE_SEO_PAGES } from "@/lib/service-pages";
import { APP_LINKS, canonicalUrl } from "@/lib/site";

type PageProps = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return SERVICE_SEO_PAGES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const service = findServiceSeoPage(slug);
  if (!service) return {};
  return buildPageMetadata({
    title: service.metaTitle.replace(" | Cleanza", ""),
    description: service.metaDescription,
    path: `/hizmetler/${service.slug}`,
  });
}

export default async function ServiceDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const service = findServiceSeoPage(slug);
  if (!service) notFound();

  const url = canonicalUrl(`/hizmetler/${service.slug}`);
  const serviceJsonLd = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: service.name,
    description: service.metaDescription,
    url,
    provider: {
      "@type": "Organization",
      name: "Cleanza",
      url: canonicalUrl("/"),
    },
    areaServed: {
      "@type": "City",
      name: "İzmir",
    },
    serviceType: service.shortName,
  };
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Ana Sayfa", item: canonicalUrl("/") },
      { "@type": "ListItem", position: 2, name: "Hizmetler", item: canonicalUrl("/hizmetler") },
      { "@type": "ListItem", position: 3, name: service.shortName, item: url },
    ],
  };

  return (
    <PageShell>
      <JsonLd data={serviceJsonLd} />
      <JsonLd data={breadcrumbJsonLd} />
      <Breadcrumbs
        items={[
          { label: "Ana Sayfa", href: "/" },
          { label: "Hizmetler", href: "/hizmetler" },
          { label: service.shortName },
        ]}
      />
      <PageTitle title={service.name} lead={service.intro} />

      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="Hangi işler için talep oluşturabilirsiniz?" id="kapsam">
          <ul className="list-disc space-y-2 pl-5">
            {service.commonJobs.map((job) => <li key={job}>{job}</li>)}
          </ul>
        </Section>
        <Section title="Talep öncesi hazırlık" id="hazirlik">
          <ul className="list-disc space-y-2 pl-5">
            {service.preparation.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </Section>
      </div>

      <div className="mt-8">
        <Section title="Cleanza üzerinden süreç nasıl ilerler?" id="surec">
          <ol className="list-decimal space-y-2 pl-5">
            <li>İhtiyacınızı, konumu ve işin kapsamını açıklayın.</li>
            <li>Uygun hizmet sağlayıcılardan gelen teklifleri karşılaştırın.</li>
            <li>Mesajlaşma ve iş adımlarını platform üzerinden takip edin.</li>
            <li>İş tamamlandığında kanıt ve onay adımlarını sonuçlandırın.</li>
          </ol>
          <p className="text-sm text-white/70">
            Cleanza bağımsız hizmet sağlayıcılarla müşterileri buluşturan teknoloji platformudur.
            Hizmet uygunluğu konuma, kapsama ve sağlayıcı müsaitliğine göre değişebilir.
          </p>
          <CtaButton href={APP_LINKS.customerLogin} trackingRole="customer">{service.shortName} Talebi Oluştur</CtaButton>
        </Section>
      </div>
    </PageShell>
  );
}
