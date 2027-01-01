/*
 * The product shop window shared by /go/urun ("Bunlara da göz atın") and
 * /go/urunler (all products). Which products are listed, their order, price
 * and badge come from getProductSalesPage { view: 'showcase' }; nothing is
 * computed here. No name, phone or address is stored or sent.
 *
 * The pages import it as ./urun-vitrin.js?v=<date>: change that date in both
 * pages whenever this file changes, so a cached copy is never mixed with a new
 * page.
 */

const DISTRICT_KEY = 'cleanza_urun_ilce';
const CARRIED = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'gclid'];
const BADGES = { featured: 'Öne çıkan', best_seller: 'Çok satan', top_rated: 'Çok beğenilen' };
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

const tl = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' });
const whole = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const amount = (value) => (Number.isInteger(value) ? whole : cents).format(value);

/** Local preview only: ?fn=http://localhost:<port> sends the calls to a local server. */
export function functionsOrigin(projectId) {
  const local = LOCAL ? new URLSearchParams(location.search).get('fn') : null;
  if (local && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(local)) return local.replace(/\/$/, '');
  // Next to the database: getProductSalesPage also runs there (functions/src/config/callable_regions.ts).
  return 'https://europe-west1-' + projectId + '.cloudfunctions.net';
}

let configPromise;
function config() {
  configPromise = configPromise || fetch('/__/firebase/init.json')
    .then((r) => { if (!r.ok) throw new Error('config'); return r.json(); })
    .catch((e) => { configPromise = null; throw e; });
  return configPromise;
}

/** A public callable without the Firebase SDK, so the page opens fast. */
export async function publicCall(name, data) {
  const { projectId } = await config();
  const response = await fetch(functionsOrigin(projectId) + '/' + name, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data }),
  });
  const body = await response.json();
  if (!response.ok || body.error) throw new Error('call_failed');
  return body.result;
}

/** The district the visitor chose on any product page: the link first, then this browser. */
export function savedDistrict() {
  const fromLink = new URLSearchParams(location.search).get('ilce');
  if (fromLink) return fromLink;
  try { return localStorage.getItem(DISTRICT_KEY) || ''; } catch (e) { return ''; }
}

export function saveDistrict(name) {
  try {
    if (name) localStorage.setItem(DISTRICT_KEY, name);
    else localStorage.removeItem(DISTRICT_KEY);
  } catch (e) { /* private mode: the link still carries it */ }
}

/** The ad's own parameters travel with the visitor from page to page. */
function carried(extra) {
  const from = new URLSearchParams(location.search);
  const to = new URLSearchParams(extra);
  for (const key of LOCAL ? [...CARRIED, 'fn'] : CARRIED) {
    const value = from.get(key);
    if (value) to.set(key, value);
  }
  return to.toString();
}

export function productUrl(id, district) {
  return '/go/urun?' + carried(district ? { id, ilce: district } : { id });
}

export function shopUrl(district) {
  const query = carried(district ? { ilce: district } : {});
  return '/go/urunler' + (query ? '?' + query : '');
}

/** The cards of one request; an older server that knows no shop window gives none. */
export async function fetchShowcase(call, request) {
  const answer = await call('getProductSalesPage', { view: 'showcase', ...request });
  return answer && answer.view === 'showcase'
    ? answer
    : { district: null, districts: [], total: 0, items: [] };
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/**
 * One product card. `district` is what the visitor chose, '' if nothing yet.
 * `eager` is for the cards on the first screen: their photos load at once.
 */
export function card(item, district, eager = false) {
  ensureStyles();
  const link = el('a', 'pcard');
  link.href = productUrl(item.id, district);
  const frame = el('div', 'pimg');
  const img = el('img');
  // Set before src, or the browser has already queued the photo.
  if (eager) img.fetchPriority = 'high';
  else img.loading = 'lazy';
  img.src = item.image;
  img.alt = item.title;
  frame.appendChild(img);
  if (BADGES[item.badge]) frame.appendChild(el('span', 'pbadge', BADGES[item.badge]));
  const body = el('div', 'pbody');
  body.appendChild(el('div', 'ptitle', item.title));
  const inDistrict = item.priceKind === 'district';
  // No district chosen: the whole range of the product, not only its cheapest
  // district (owner, 19 Dec 2026). A server from before sends no `priceMax`
  // and gets the old "X TL'den".
  const known = !inDistrict && item.priceMax >= item.price;
  const range = known && item.priceMax > item.price;
  if (!inDistrict && !(known && !range)) body.appendChild(el('div', 'pfrom', range ? 'İlçeye göre' : 'En düşük'));
  const price = el('div', 'pprice', inDistrict ? tl.format(item.price)
    : range ? '' : known ? amount(item.price) + ' TL' : amount(item.price) + " TL'den");
  // A long range breaks after the dash, never inside a number.
  if (range) price.append(el('span', '', amount(item.price) + '–'), el('span', '', amount(item.priceMax) + ' TL'));
  body.appendChild(price);
  const notes = [];
  if (item.used) notes.push('2. el');
  notes.push(inDistrict ? 'Ürün + montaj'
    : district ? 'Bu ilçeye montaj yok'
      : range ? 'Ürün + montaj · net fiyat için ilçe seçin'
        : known ? 'Ürün + montaj' : 'Ürün + montaj, ilçeye göre');
  body.appendChild(el('div', 'pnote', notes.join(' · ')));
  link.append(frame, body);
  return link;
}

let styled = false;
function ensureStyles() {
  if (styled) return;
  styled = true;
  const style = document.createElement('style');
  style.textContent = [
    '.vitrin-strip{display:flex;gap:10px;overflow-x:auto;padding:12px 0 4px;-webkit-overflow-scrolling:touch}',
    '.vitrin-strip .pcard{flex:0 0 44%;max-width:210px}',
    '.vitrin-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:14px}',
    '.pcard{display:block;color:#f7f3e8;text-decoration:none;background:rgba(255,255,255,.075);border:1px solid rgba(255,255,255,.14);border-radius:16px;overflow:hidden}',
    '.pimg{position:relative;padding-top:100%;background:rgba(0,0,0,.2)}',
    '.pimg img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;background:#fff}',
    '.pbadge{position:absolute;left:8px;top:8px;background:#f5a20a;color:#243324;font-size:11px;font-weight:800;border-radius:999px;padding:4px 8px}',
    '.pbody{padding:9px 10px 11px}',
    '.ptitle{font-size:14px;line-height:1.3;font-weight:600;height:2.6em;overflow:hidden}',
    '.pprice{font-size:16px;font-weight:850;margin-top:6px}',
    '.pprice span{display:inline-block;white-space:nowrap}',
    '.pfrom{font-size:11px;color:rgba(247,243,232,.7);margin-top:6px}',
    '.pfrom+.pprice{margin-top:0}',
    '.pnote{font-size:11px;color:rgba(247,243,232,.7);margin-top:2px}',
  ].join('');
  document.head.appendChild(style);
}

/**
 * GA4 + Meta Pixel page view, only after the visitor accepts cookies (the same
 * answer as the other /go pages). `banner` is the consent box with its two
 * buttons; `onAnswer` hears 'yes' or 'no' when one of them is pressed.
 */
export function measureAfterConsent(banner, yesButton, noButton, onAnswer = () => {}) {
  const CONSENT_KEY = 'cleanza_halletsin_analytics';
  let measuring = false;
  function start() {
    if (measuring) return;
    measuring = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=G-TX7Y0PRX2K';
    document.head.appendChild(s);
    window.gtag('js', new Date());
    window.gtag('config', 'G-TX7Y0PRX2K', { send_page_view: true });
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', '2168595740419823');
    window.fbq('track', 'PageView');
  }
  function choose(value) {
    try { localStorage.setItem(CONSENT_KEY, value); } catch (e) { /* asked again next time */ }
    banner.hidden = true;
    onAnswer(value);
    if (value === 'yes') start();
  }
  let stored = null;
  try { stored = localStorage.getItem(CONSENT_KEY); } catch (e) { /* treated as not answered */ }
  if (stored === 'yes') start();
  else if (stored !== 'no') banner.hidden = false;
  yesButton.addEventListener('click', () => choose('yes'));
  noButton.addEventListener('click', () => choose('no'));
}
