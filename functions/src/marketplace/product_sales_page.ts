/**
 * The public product pages (static HTML under web/go): everything one product
 * page shows (the listing, the price per district, the free install windows
 * and whether it can be bought right now) and the shop window of products
 * that can be bought now (the "Bunlara da göz atın" strip and /go/urunler).
 * Public, read only, computed on the server. About a seller it exposes the
 * name on the listing and, on a product that can be bought, the details the
 * law requires before payment (`buyerFacingSeller`).
 */
import * as admin from 'firebase-admin';
import { CallableRequest, onCall } from 'firebase-functions/v2/https';
import { PRODUCT_PAGE_CALLABLE_REGIONS } from '../config/callable_regions';

import { assertMarketLocationAllowed } from '../admin/market_location_management';
import { readFinanceConfig } from '../pricing/finance_config';
import { BuyerFacingSeller, buyerFacingSeller, canInvoiceBuyer } from '../payments/provider_finance_private';
import { canonicalProvince } from '../admin/tr_provinces';
import { listingCondition, MAX_ORDER_LINES, PRODUCT_PILOT_CITY, productCity, productDistricts } from './product_order_core';
import { loadOrderQuote, sellerCanSell } from './product_orders';
import {
  INSTALL_CONSENT_TEXT,
  INSTALL_CONSENT_VERSION,
  INSTALL_DEFECT_TEXT,
  INSTALL_PICKUP_TEXT,
  separateInstallation,
  separateInstallationOn,
} from './product_installation';
import { installSlotDays, listSellerInstallSlots } from './product_install_slots';
import {
  installedDistrictTotals,
  showcaseCards,
  showcaseEntry,
  ShowcaseEntry,
  totalsRange,
} from './product_showcase';

const db = () => admin.firestore();
type Json = Record<string, unknown>;

/**
 * The page before 2026-12-13 reads a flat `slots` list. It still gets the
 * windows of the first days, so either deploy order (functions or hosting
 * first) keeps selling.
 */
const LEGACY_SLOT_DAYS = 7;
/** The shop window is the same for every visitor, so it is built once a minute. */
const SHOWCASE_TTL_MS = 60 * 1000;
const SHOWCASE_MAX_LISTINGS = 300;

function text(value: unknown): string {
  return String(value ?? '').trim();
}

/** Where a seller installs and whether money paid to them has somewhere to go. */
async function loadSellerSale(
  sellerId: string,
): Promise<{ fees: Json; canTakeMoney: boolean; identity: BuyerFacingSeller | null }> {
  const [zoneSnap, financeSnap, canSell] = await Promise.all([
    db().collection('providerInstallZones').doc(sellerId).collection('private').doc('seller').get(),
    db().collection('providerFinancePrivate').doc(sellerId).get(),
    sellerCanSell(sellerId),
  ]);
  const finance = (financeSnap.data() ?? {}) as Json;
  return {
    fees: (zoneSnap.data()?.fees ?? {}) as Json,
    canTakeMoney: canSell && canInvoiceBuyer(finance) && text(finance.subMerchantKey) !== '',
    identity: buyerFacingSeller(finance),
  };
}

/**
 * A district sells only if checkout accepts it, so a closed district is said
 * before the buyer fills anything in.
 */
async function openDistricts(city: string, names: string[]): Promise<Set<string>> {
  const open = await Promise.all(
    names.map((name) =>
      assertMarketLocationAllowed({
        city,
        district: name,
        action: 'checkout_init',
        environment: 'live',
      }).then(() => true, () => false),
    ),
  );
  return new Set(names.filter((_, i) => open[i]));
}

function servedDistricts(city: string, fees: Json): string[] {
  return productDistricts(city).filter((name) => Number(fees[name] ?? 0) > 0);
}

// ---------------------------------------------------------------------------
// One product
// ---------------------------------------------------------------------------

async function productPage(listingId: string) {
  if (!/^[A-Za-z0-9_-]{4,128}$/.test(listingId)) return { found: false as const };
  const listingRef = db().collection('productListings').doc(listingId);
  const listing = (await listingRef.get()).data() as Json | undefined;
  // Same visibility as the public read rule: live, non-test listings only.
  if (!listing || listing.isTestData === true || text(listing.status) !== 'active') {
    return { found: false as const };
  }
  // Sold in its seller's province. Whether a district there can be bought is
  // the market-location switch below (staff open a province in the CRM).
  const city = productCity(listing.city);
  const sellerId = text(listing.providerId);
  const [priceSnap, seller, config, separateOn] = await Promise.all([
    listingRef.collection('private').doc('seller').get(),
    loadSellerSale(sellerId),
    readFinanceConfig(),
    separateInstallationOn(),
  ]);
  const images = (Array.isArray(listing.images) ? listing.images : []).map(text).filter(Boolean);
  const quoteInput = {
    listingId,
    listing,
    productPrice: Number(priceSnap.data()?.productPrice ?? NaN),
    extraInstallFee: Number(priceSnap.data()?.extraInstallFee ?? 0),
    fees: seller.fees,
    openDistricts: await openDistricts(city, servedDistricts(city, seller.fees)),
    config,
    // Without installation the buyer collects the product at the seller's address.
    separate: separateOn && !!seller.identity?.address,
  };
  const districts = installedDistrictTotals(quoteInput);

  // The pay button appears only when the money has somewhere to go.
  const sellerReady = seller.canTakeMoney && districts.length > 0;
  const soldOut = listing.inStock === false;
  const slots = sellerReady && !soldOut ? await listSellerInstallSlots(sellerId, Date.now()) : [];
  const unavailableReason = soldOut
    ? 'sold_out'
    : !sellerReady
      ? 'not_ready'
      : slots.length === 0
        ? 'no_slots'
        : null;
  const slotDays = installSlotDays(slots);
  const legacyDays = new Set(slotDays.slice(0, LEGACY_SLOT_DAYS).map((d) => d.date));

  const used = (listing.usedDetails ?? null) as Json | null;
  const range = districts.length ? totalsRange(districts.map((d) => d.total)) : null;
  // One appointment, same new product. Reuse checkout pricing, including its
  // quantity tiers. No additional reads or seller-side prices in the response.
  const batches = !unavailableReason && listingCondition(listing) === 'new'
    ? [2, 3].map(quantity => installedDistrictTotals({ ...quoteInput, quantity }))
    : [];
  return {
    found: true as const,
    city,
    saleReady: unavailableReason === null,
    unavailableReason,
    seller: unavailableReason === null ? seller.identity : null,
    listing: {
      id: listingId,
      sellerId,
      sellerName: text(listing.providerName),
      title: text(listing.title),
      description: text(listing.description),
      dimensions: text(listing.dimensions),
      images,
      condition: listingCondition(listing),
      usedDetails: listingCondition(listing) === 'used' && used
        ? {
            usageMonths: Number(used.usageMonths ?? 0),
            defects: text(used.defects),
            warrantyMonths: Number(used.warrantyMonths ?? 0),
          }
        : null,
    },
    fromPrice: range ? range.min : null,
    // The dearest district: with no district chosen the page shows the whole range.
    toPrice: range ? range.max : null,
    // What the choice "with or without installation" says; absent while it is off.
    ...(quoteInput.separate
      ? {
          installationTexts: {
            consentVersion: INSTALL_CONSENT_VERSION,
            consent: INSTALL_CONSENT_TEXT,
            defect: INSTALL_DEFECT_TEXT,
            pickup: INSTALL_PICKUP_TEXT,
          },
        }
      : {}),
    districts: districts.map(({ installation, ...d }, i) => ({
      ...d,
      quantityTotals: [d.total, ...batches.map(batch => batch[i].total)],
      // Per quantity like quantityTotals; null where only the single price is sold.
      ...(quoteInput.separate
        ? { installations: [installation ?? null, ...batches.map((batch) => batch[i].installation ?? null)] }
        : {}),
    })),
    otherDistricts: productDistricts(city).filter((name) => !districts.some((d) => d.name === name)),
    // Every free day of the horizon, grouped: the page opens later weeks on demand.
    slotDays,
    slots: slots
      .filter((s) => legacyDays.has(s.date))
      .map((s) => ({ date: s.date, slotId: s.slotId, label: s.label })),
  };
}

// ---------------------------------------------------------------------------
// The shop window
// ---------------------------------------------------------------------------

let showcaseCache: { at: number; entries: Promise<ShowcaseEntry[]> } | null = null;

/** Every product that can be bought right now, with its price per district. */
async function loadShowcaseEntries(nowMs: number): Promise<ShowcaseEntry[]> {
  const snap = await db()
    .collection('productListings')
    .where('status', '==', 'active')
    .limit(SHOWCASE_MAX_LISTINGS)
    .get();
  // Same visibility as the public read rule: live, non-test listings only.
  const live = snap.docs.filter((doc) => {
    const listing = doc.data() as Json;
    return listing.isTestData !== true && listing.inStock !== false;
  });
  if (live.length === 0) return [];

  const sellerIds = [...new Set(live.map((doc) => text(doc.data().providerId)).filter(Boolean))];
  const [config, priceSnaps, sales] = await Promise.all([
    readFinanceConfig(),
    db().getAll(...live.map((doc) => doc.ref.collection('private').doc('seller'))),
    Promise.all(sellerIds.map((id) => loadSellerSale(id))),
  ]);
  // A seller with no free install window sells nothing, so their products stay out.
  const sellers = new Map<string, Json>();
  await Promise.all(
    sellerIds.map(async (id, i) => {
      if (!sales[i].canTakeMoney) return;
      if ((await listSellerInstallSlots(id, nowMs)).length > 0) sellers.set(id, sales[i].fees);
    }),
  );
  // Open districts per province: each seller's fees name their own province's districts.
  const feesByCity = new Map<string, Json[]>();
  live.forEach((doc) => {
    const fees = sellers.get(text(doc.data().providerId));
    if (!fees) return;
    const city = productCity(doc.data().city);
    const list = feesByCity.get(city) ?? [];
    if (!list.includes(fees)) list.push(fees);
    feesByCity.set(city, list);
  });
  const openByCity = new Map<string, Set<string>>();
  await Promise.all(
    [...feesByCity].map(async ([city, list]) => {
      const served = productDistricts(city).filter((name) => list.some((fees) => Number(fees[name] ?? 0) > 0));
      openByCity.set(city, await openDistricts(city, served));
    }),
  );

  const entries: ShowcaseEntry[] = [];
  live.forEach((doc, i) => {
    const listing = doc.data() as Json;
    const fees = sellers.get(text(listing.providerId));
    if (!fees) return;
    const entry = showcaseEntry(
      doc.id,
      listing,
      installedDistrictTotals({
        listingId: doc.id,
        listing,
        productPrice: Number(priceSnaps[i].data()?.productPrice ?? NaN),
        extraInstallFee: Number(priceSnaps[i].data()?.extraInstallFee ?? 0),
        fees,
        openDistricts: openByCity.get(productCity(listing.city)) ?? new Set<string>(),
        config,
      }),
    );
    if (entry) entries.push(entry);
  });
  return entries;
}

/** Tests start each case with nothing remembered. */
export function clearShowcaseCache(): void {
  showcaseCache = null;
}

function showcaseEntries(nowMs: number): Promise<ShowcaseEntry[]> {
  if (!showcaseCache || nowMs - showcaseCache.at > SHOWCASE_TTL_MS) {
    const entries = loadShowcaseEntries(nowMs);
    showcaseCache = { at: nowMs, entries };
    // A failed read is not kept for the minute.
    entries.catch(() => {
      if (showcaseCache?.entries === entries) showcaseCache = null;
    });
  }
  return showcaseCache.entries;
}

async function showcase(data: Json) {
  const all = await showcaseEntries(Date.now());
  const aroundId = text(data.listingId);
  // One province at a time: the one asked for, else the one of the product on
  // screen, else İzmir (pages from before 2026-12-21 send none).
  const city =
    canonicalProvince(data.city) ?? all.find((e) => e.id === aroundId)?.city ?? PRODUCT_PILOT_CITY;
  const asked = text(data.district);
  const district = productDistricts(city).includes(asked) ? asked : '';
  const { items, total } = showcaseCards(all.filter((e) => e.city === city), {
    district,
    aroundId: /^[A-Za-z0-9_-]{4,128}$/.test(aroundId) ? aroundId : '',
    limit: Number(data.limit),
    offset: Number(data.offset),
  });
  return {
    view: 'showcase' as const,
    city,
    // Provinces that have something to buy right now, for a province picker.
    cities: [...new Set(all.map((e) => e.city))].sort((a, b) => a.localeCompare(b, 'tr')),
    district: district || null,
    districts: productDistricts(city),
    total,
    items,
  };
}

// Anchor the public picker to a live listing, never to an arbitrary provider ID.
async function basket(data: Json) {
  const unavailable = { view: 'basket', available: false };
  const district = text(data.district);
  const all = await showcaseEntries(Date.now());
  const first = all.find(e => e.id === data.listingId);
  if (!first || first.used || !Object.prototype.hasOwnProperty.call(first.totals, district)) return unavailable;
  const eligible = all.filter(e => !e.used && e.sellerId === first.sellerId &&
    e.city === first.city && e.productType === first.productType && Object.prototype.hasOwnProperty.call(e.totals, district));
  if (data.items === undefined) {
    return { view: 'basket', available: true, limit: MAX_ORDER_LINES,
      models: eligible.filter(e => e !== first).map(e =>
        ({ id: e.id, title: e.title, image: e.image, price: e.totals[district] })) };
  }
  if (!Array.isArray(data.items) || !data.items.length || data.items.length > MAX_ORDER_LINES ||
      data.items[0]?.listingId !== first.id) return unavailable;
  const ids = new Set<string>();
  const items: {listingId:string; quantity:number}[] = [];
  for (const row of data.items) {
    if (!row || ids.has(row.listingId) || !eligible.some(e => e.id === row.listingId) ||
        !Number.isInteger(row.quantity) || row.quantity < 1 || row.quantity > 3) return unavailable;
    ids.add(row.listingId);
    items.push({listingId:row.listingId,quantity:row.quantity});
  }
  try {
    const {quote, city} = await loadOrderQuote({ customerIsTest:false, sellerId:first.sellerId, items, district });
    if (city !== first.city || quote.lines.some(l => l.condition !== 'new' || l.productType !== first.productType)) return unavailable;
    await assertMarketLocationAllowed({city, district, action:'checkout_init', environment:'live'});
    const separate = (await separateInstallationOn()) && !!(await loadSellerSale(first.sellerId)).identity?.address;
    return { view:'basket', available:true, total:quote.pricing.customerTotal,
      ...(separate ? { installation: separateInstallation(quote) } : {}),
      lines:quote.lines.map(({listingId, title, quantity}) => ({listingId, title, quantity})) };
  } catch { return unavailable; }
}

/**
 * `{ listingId }` answers one product page. `{ view: 'showcase', district?,
 * listingId?, limit?, offset? }` answers the shop window; there `listingId` is
 * the product on screen, which is left out and whose kind ranks a little higher.
 */
export async function getProductSalesPageHandler(request: CallableRequest<Json>) {
  const data = (request.data ?? {}) as Json;
  if (text(data.view) === 'showcase') return showcase(data);
  if (text(data.view) === 'basket') return basket(data);
  return productPage(text(data.listingId));
}

// The default 256 MiB ran out when several visitors arrived at once, and the killed instance answered 503.
export const getProductSalesPage = onCall(
  { region: PRODUCT_PAGE_CALLABLE_REGIONS, memory: '512MiB' },
  getProductSalesPageHandler,
);
