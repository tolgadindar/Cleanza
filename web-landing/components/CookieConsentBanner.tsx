"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const STORAGE_KEY = "cleanza_cookie_consent";
type ConsentState = { analytics: boolean };

function readConsent(): ConsentState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return typeof parsed?.analytics === "boolean" ? parsed : null;
  } catch {
    return null;
  }
}

function writeConsent(state: ConsentState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage blocked (private mode, cleared site data) — the banner just
    // won't remember the choice across reloads; not worth surfacing.
  }
}

export default function CookieConsentBanner() {
  // Starts hidden to match the static-exported server HTML; flips after
  // mount once we know there's no stored decision for this browser yet.
  const [visible, setVisible] = useState(false);
  const [managing, setManaging] = useState(false);
  const [analyticsChecked, setAnalyticsChecked] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydration-safe consent check, see comment above
    setVisible(readConsent() === null);
  }, []);

  if (!visible) return null;

  function decide(analytics: boolean) {
    writeConsent({ analytics });
    setVisible(false);
  }

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-sm rounded-2xl border border-white/15 bg-[#25332a] p-5 shadow-2xl shadow-black/40 sm:left-6 sm:right-auto sm:bottom-6">
      <h2 className="font-bold text-white">Çerez tercihleri</h2>
      <p className="mt-2 text-sm text-white/75">
        Site işlevleri için zorunlu çerezler kullanılır. İsteğe bağlı çerezleri kabul edebilir,
        reddedebilir veya ayrıntılı seçim yapabilirsiniz.{" "}
        <Link href="/gizlilik#cerezler" className="text-[var(--accent)] hover:underline">
          Çerez politikası
        </Link>
      </p>

      {managing && (
        <div className="mt-3 space-y-2 rounded-xl bg-white/5 p-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-white/80">Zorunlu çerezler</span>
            <span className="text-xs text-white/50">Her zaman açık</span>
          </div>
          <label className="flex items-center justify-between text-sm">
            <span className="text-white/80">Analitik çerezler</span>
            <input
              type="checkbox"
              checked={analyticsChecked}
              onChange={(event) => setAnalyticsChecked(event.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
          </label>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => decide(false)}
          className="rounded-xl border border-white/20 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/5"
        >
          Reddet
        </button>
        {managing ? (
          <button
            type="button"
            onClick={() => decide(analyticsChecked)}
            className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[#2f3e2e] transition hover:brightness-110"
          >
            Kaydet
          </button>
        ) : (
          <button
            type="button"
            onClick={() => decide(true)}
            className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[#2f3e2e] transition hover:brightness-110"
          >
            Kabul et
          </button>
        )}
      </div>
      {!managing && (
        <button
          type="button"
          onClick={() => setManaging(true)}
          className="mt-2 text-xs font-semibold text-[var(--accent)] hover:underline"
        >
          Tercihleri yönet
        </button>
      )}
    </div>
  );
}
