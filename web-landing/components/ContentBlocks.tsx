import { ReactNode } from "react";

export function Section({
  title,
  children,
  id,
}: {
  title: string;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="backdrop-card rounded-3xl p-6 sm:p-8" aria-labelledby={id ? `${id}-title` : undefined}>
      <h2 id={id ? `${id}-title` : undefined} className="text-2xl font-bold text-white sm:text-3xl">
        {title}
      </h2>
      <div className="mt-4 space-y-4 text-sm leading-relaxed text-white/85 sm:text-base">{children}</div>
    </section>
  );
}

export function PageTitle({ title, lead }: { title: string; lead?: string }) {
  return (
    <header className="mb-8">
      <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">{title}</h1>
      {lead && <p className="mt-3 max-w-3xl text-base text-white/80 sm:text-lg">{lead}</p>}
    </header>
  );
}
