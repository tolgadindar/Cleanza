"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  avizeLink,
  fetchAvizeShowcase,
  formatPrice,
  HOME_SHOWCASE_LIMIT,
  type AvizeShowcase,
} from "@/lib/avize";

const noChanges = () => () => {};

/**
 * The first thing on the home page: big avize cards with live prices. The
 * build-time list renders at once (and is what search engines read); the
 * visitor's browser then refreshes it from the live shop window, so a sold-out
 * or re-priced product never lingers until the next deploy.
 */
export default function AvizeVitrini({ initial }: { initial: AvizeShowcase | null }) {
  const [showcase, setShowcase] = useState<AvizeShowcase | null>(initial);
  // The ad's parameters on this visit; "" in the pre-rendered page.
  const search = useSyncExternalStore(noChanges, () => window.location.search, () => "");

  useEffect(() => {
    const controller = new AbortController();
    fetchAvizeShowcase(HOME_SHOWCASE_LIMIT, { signal: controller.signal }).then((fresh) => {
      if (fresh && fresh.items.length > 0) setShowcase(fresh);
    });
    return () => controller.abort();
  }, []);

  const items = showcase?.items ?? [];
  const shopHref = avizeLink("/go/urunler", {}, search);
  const shopLabel =
    showcase && showcase.total > 0 ? `Tüm avizeleri gör (${showcase.total}) →` : "Tüm avizeleri gör →";

  return (
    <section
      aria-labelledby="avize-baslik"
      className="relative -mt-4 mb-12 overflow-hidden rounded-3xl border border-[var(--accent)]/40 bg-gradient-to-br from-[#1f2a1f] via-[#2f3e2e] to-[#3a2c12] p-5 sm:mt-0 sm:p-10"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[var(--accent)]/25 blur-3xl"
      />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--accent)] sm:text-sm">
            İzmir · Avize ve aydınlatma
          </p>
          <h1
            id="avize-baslik"
            className="mt-2 text-[2rem] font-extrabold leading-[1.05] text-white sm:text-6xl"
          >
            Avizeni seç,
            <br />
            <span className="text-[var(--accent)]">biz getirip takalım.</span>
          </h1>
          <p className="mt-3 text-base text-white/85 sm:mt-4 sm:text-xl">
            Ürün ve montaj toplam fiyatını gör. Sipariş ver, ödemeni online yap; usta gelip taksın.
          </p>
        </div>
        <a
          href={shopHref}
          className="hidden shrink-0 sm:inline-flex items-center justify-center rounded-2xl bg-[var(--accent)] px-7 py-4 text-lg font-extrabold text-[#1f2a1f] shadow-lg shadow-black/30 transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          {shopLabel}
        </a>
      </div>

      {items.length > 0 ? (
        <ul className="relative -mx-5 mt-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-3 sm:mx-0 sm:mt-8 sm:gap-4 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
          {items.map((item, index) => (
            <li key={item.id} className="w-[78%] shrink-0 snap-start sm:w-auto">
              <a
                href={avizeLink("/go/urun", { id: item.id }, search)}
                className="group block h-full overflow-hidden rounded-2xl border border-white/15 bg-white/[0.07] transition hover:-translate-y-1 hover:border-[var(--accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
              >
                <div className="relative aspect-square bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element -- static export, remote product photos */}
                  <img
                    src={item.image}
                    alt={item.title}
                    loading={index < 2 ? "eager" : "lazy"}
                    className="absolute inset-0 h-full w-full object-contain p-2 transition duration-300 group-hover:scale-105"
                  />
                  {item.used && (
                    <span className="absolute left-3 top-3 rounded-full bg-[var(--accent)] px-3 py-1 text-xs font-extrabold text-[#1f2a1f]">
                      2. el
                    </span>
                  )}
                </div>
                <div className="p-4">
                  <p className="line-clamp-2 min-h-[2.75rem] text-base font-semibold leading-snug text-white">
                    {item.title}
                  </p>
                  {item.priceKind === "from" && <p className="mt-2 text-xs text-white/65">En düşük</p>}
                  <p className={`${item.priceKind === "from" ? "" : "mt-2 "}text-2xl font-extrabold text-white`}>
                    {formatPrice(item.price)}
                    {item.priceKind === "from" ? "'den" : ""}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[var(--accent)]">Ürün + montaj</p>
                </div>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      {items.length > 0 ? (
        <a
          href={shopHref}
          className="relative mt-4 flex items-center justify-center rounded-2xl bg-[var(--accent)] px-6 py-4 text-lg font-extrabold text-[#1f2a1f] shadow-lg shadow-black/30 sm:hidden"
        >
          {shopLabel}
        </a>
      ) : (
        <p className="relative mt-8 text-white/80">
          Avize vitrinini görmek için{" "}
          <a href={shopHref} className="font-semibold text-[var(--accent)] underline">
            buraya dokun
          </a>
          .
        </p>
      )}
    </section>
  );
}
