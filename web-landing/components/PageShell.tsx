import { ReactNode } from "react";
import Breadcrumbs from "./Breadcrumbs";
import SiteFooter from "./SiteFooter";
import SiteHeader from "./SiteHeader";
import SkipLink from "./SkipLink";

type Crumb = { label: string; href?: string };

export default function PageShell({
  children,
  breadcrumbs,
}: {
  children: ReactNode;
  breadcrumbs?: Crumb[];
}) {
  return (
    <>
      <SkipLink />
      <SiteHeader />
      <main id="main-content" className="mx-auto max-w-[90rem] px-6 py-10">
        {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
