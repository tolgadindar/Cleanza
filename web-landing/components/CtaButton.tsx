import Link from "next/link";
import { ReactNode } from "react";

type CtaProps = {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  external?: boolean;
};

const base =
  "inline-flex min-h-11 items-center justify-center rounded-xl px-5 py-3 text-sm font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]";

const variants = {
  primary: `${base} bg-[var(--accent)] text-[#2f3e2e] shadow-lg shadow-black/15 hover:-translate-y-0.5 hover:brightness-110`,
  secondary: `${base} border border-white/25 bg-white/5 text-white hover:bg-white/10`,
  ghost: `${base} text-[var(--accent)] hover:bg-white/5`,
};

export default function CtaButton({
  href,
  children,
  variant = "primary",
  external = true,
}: CtaProps) {
  const className = variants[variant];
  if (external) {
    return (
      <a href={href} className={className} rel="noopener noreferrer">
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}
