import type { Metadata } from "next";
import { ReactNode } from "react";
import { PageTitle } from "@/components/ContentBlocks";
import PageShell from "@/components/PageShell";
import { buildPageMetadata, type PageSeo } from "@/lib/seo";
import { EMAIL_INFO, EMAIL_SUPPORT, LEGAL_ENTITY_PLACEHOLDER } from "@/lib/site";

type LegalPageContentProps = {
  title: string;
  description: string;
  breadcrumbLabel: string;
  children: ReactNode;
};

export function legalPageMetadata(props: PageSeo): Metadata {
  return buildPageMetadata(props);
}

export function LegalPage({ title, description, breadcrumbLabel, children }: LegalPageContentProps) {
  return (
    <PageShell breadcrumbs={[{ label: "Ana Sayfa", href: "/" }, { label: breadcrumbLabel }]}>
      <PageTitle title={title} lead={description} />
      <div className="prose-legal space-y-8">{children}</div>
      <footer className="mt-10 rounded-2xl border border-white/10 bg-white/5 p-6 text-sm text-white/70">
        <p>
          <strong>Veri sorumlusu / ticari ünvan:</strong> {LEGAL_ENTITY_PLACEHOLDER}
        </p>
        <p className="mt-2">
          İletişim:{" "}
          <a href={`mailto:${EMAIL_INFO}`} className="text-[var(--accent)] hover:underline">
            {EMAIL_INFO}
          </a>
          {" · "}
          <a href={`mailto:${EMAIL_SUPPORT}`} className="text-[var(--accent)] hover:underline">
            {EMAIL_SUPPORT}
          </a>
        </p>
      </footer>
    </PageShell>
  );
}
