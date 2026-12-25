/*
 * Cookie-free step counter of /go/urunler and /go/urun (owner, 16 Dec 2026: see
 * where buyers stop without making cookies compulsory). Sends anonymous step
 * names only: no cookie, no id, no name, phone or address. The server keeps daily
 * totals per step, coarse source and app (functions/src/growth/
 * landing_funnel_steps.ts, which also lists the steps it accepts). A district
 * step also says which of the 30 İzmir districts was chosen, as a total per
 * district; the server drops any other value. The same
 * request as the counter inside halletsin.html. Change ?v=<date> in both pages
 * whenever this file changes.
 */
const query = new URLSearchParams(location.search);

const ENDPOINT = (() => {
  if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    return 'https://us-central1-cleanza-d4662.cloudfunctions.net/logLandingFunnelStep';
  }
  // Local preview never counts in production; ?fn=http://localhost:<port> receives the steps.
  const local = query.get('fn');
  return local && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(local)
    ? local.replace(/\/$/, '') + '/logLandingFunnelStep'
    : null;
})();

const source = (() => {
  const s = (query.get('utm_source') || '').toLowerCase();
  if (/^(meta|facebook|fb|instagram|ig)$/.test(s) || (!s && query.get('fbclid'))) return 'meta';
  if (s === 'google' || (!s && query.get('gclid'))) return 'google';
  return s ? 'diger' : 'yok';
})();

const app = (() => {
  const ua = navigator.userAgent || '';
  if (/Instagram/i.test(ua)) return 'instagram';
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return 'facebook';
  return 'tarayici';
})();

/**
 * Did the visitor look at all? `onScroll` runs once after a real scroll, `onStay`
 * once the page has been on screen for 10 seconds (time in the background does
 * not count). Tells an accidental tap from someone who looked and left.
 */
export function watchVisit(onScroll, onStay) {
  const scrolled = () => {
    if (window.scrollY < 150) return;
    window.removeEventListener('scroll', scrolled);
    onScroll();
  };
  window.addEventListener('scroll', scrolled, { passive: true });
  let seconds = 0;
  const clock = setInterval(() => {
    if (document.visibilityState !== 'visible' || (seconds += 1) < 10) return;
    clearInterval(clock);
    onStay();
  }, 1000);
}

/**
 * How far down did the visitor get? `onHalf` runs once when the bottom of the
 * screen passes half of the page, `onMost` once at 90%. Only after a real
 * scroll, so a page that fits the screen counts nothing.
 */
export function watchDepth(onHalf, onMost) {
  let half = false;
  const scrolled = () => {
    if (window.scrollY < 150) return;
    const seen = (window.scrollY + window.innerHeight) / Math.max(document.documentElement.scrollHeight, 1);
    if (!half && seen >= 0.5) { half = true; onHalf(); }
    if (seen < 0.9) return;
    window.removeEventListener('scroll', scrolled);
    onMost();
  };
  window.addEventListener('scroll', scrolled, { passive: true });
}

/**
 * `const step = stepCounter('urun'); step('acildi');` Each step goes at most
 * once per page load. `step('ilce_secildi', { d: 'Konak' })` also says the district.
 */
export function stepCounter(funnel) {
  const sent = new Set();
  return (name, extra) => {
    if (!ENDPOINT || sent.has(name)) return;
    sent.add(name);
    try {
      const payload = JSON.stringify({ f: funnel, s: name, src: source, app, ...(extra && extra.d ? { d: extra.d } : {}) });
      const queued = navigator.sendBeacon
        && navigator.sendBeacon(ENDPOINT, new Blob([payload], { type: 'text/plain' }));
      if (!queued) {
        fetch(ENDPOINT, {
          method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: payload,
        }).catch(() => {});
      }
    } catch (e) { /* counting never stops a sale */ }
  };
}
