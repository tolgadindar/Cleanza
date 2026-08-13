"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

const NAV = [
  { href: "/hizmetler", label: "Hizmetler" },
  { href: "/nasil-calisir", label: "Nasıl Çalışır" },
  { href: "/fiyat-arastir", label: "Fiyat Araştır" },
  { href: "/ustalar-icin", label: "Ustalar İçin" },
  { href: "/guvenlik", label: "Güvenlik" },
  { href: "/iletisim", label: "İletişim" },
];

export default function SiteHeader() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#2f3e2e]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
        <Link href="/" className="flex items-center gap-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]">
          <Image src="/cleanza-logo.png" alt="Cleanza logosu" width={56} height={56} priority />
          <span>
            <span className="block text-lg font-bold leading-none text-white">Cleanza</span>
            <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">Hizmet Platformu</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-5 lg:flex" aria-label="Ana menü">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-sm text-white/80 transition hover:text-white focus-visible:underline"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <button
          type="button"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-white/15 px-3 text-sm font-semibold text-white lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Kapat" : "Menü"}
        </button>
      </div>

      {open && (
        <nav id="mobile-nav" className="border-t border-white/10 px-6 py-4 lg:hidden" aria-label="Mobil menü">
          <ul className="flex flex-col gap-3">
            {NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="block min-h-11 py-2 text-white/90 hover:text-white focus-visible:underline"
                  onClick={() => setOpen(false)}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}
