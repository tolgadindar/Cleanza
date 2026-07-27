import type { Metadata } from "next";
import JsonLd from "@/components/JsonLd";
import { PageTitle } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import { FAQ_ITEMS } from "@/lib/faq";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Sık Sorulan Sorular",
  description: "Fiyat, ödeme, doğrulama, iptal ve destek hakkında SSS.",
  path: "/sss",
});

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ_ITEMS.map((item) => ({
    "@type": "Question",
    name: item.q,
    acceptedAnswer: { "@type": "Answer", text: item.a },
  })),
};

export default function SssPage() {
  return (
    <PageShell breadcrumbs={[{ label: "Ana Sayfa", href: "/" }, { label: "SSS" }]}>
      <JsonLd data={faqJsonLd} />
      <PageTitle title="Sık sorulan sorular" lead="Pilot döneminde en çok sorulan konular." />
      <div className="space-y-4">
        {FAQ_ITEMS.map((item) => (
          <article key={item.q} className="backdrop-card rounded-2xl p-5">
            <h2 className="text-lg font-semibold text-white">{item.q}</h2>
            <p className="mt-2 text-sm text-white/80">{item.a}</p>
          </article>
        ))}
      </div>
    </PageShell>
  );
}
