/**
 * The product shop window (owner, 2026-12-13): the "Bunlara da göz atın" strip
 * under a product page and the all-products page /go/urunler.
 *
 * Pure rules only: what one card says, which badge it may carry and the order
 * of the cards. Reading the listings and the sellers is done by
 * product_sales_page.ts, which also serves the answer.
 */
import { FinanceConfig } from '../pricing/cleanza_pricing';
import { InstallationPrices, separateInstallation } from './product_installation';
import { computeProductOrderQuote, listingCondition, listingProductType, productCity } from './product_order_core';

type Json = Record<string, unknown>;

/**
 * A badge is a claim the buyer trusts, so it needs the numbers behind it.
 * Until then the only badge is the one staff give by hand ("Öne çıkan").
 */
export const SHOWCASE_BADGE_RULES = {
  /** "Çok satan": completed sales. */
  bestSellerMinSales: 5,
  /** "Çok beğenilen": at least this many reviews, with this average or better. */
  topRatedMinReviews: 3,
  topRatedMinAverage: 4.5,
} as const;

export type ShowcaseBadge = 'best_seller' | 'top_rated' | 'featured';

/** How the order of the cards is weighed. */
export const SHOWCASE_RANKING = {
  salesWeight: 2,
  ratingWeight: 2,
  /** A few reviews count for little: the average is pulled towards this prior. */
  ratingPriorMean: 4,
  ratingPriorCount: 3,
  sameProductType: 1,
  sameSeller: 0.5,
  /** A hand-picked product with no rank sorts after the ranked ones. */
  defaultFeaturedRank: 100,
} as const;

export const SHOWCASE_MAX_CARDS = 60;

/** One product that can be bought right now. */
export interface ShowcaseEntry {
  id: string;
  sellerId: string;
  /** The province it is sold in; `totals` name that province's districts. */
  city: string;
  productType: string;
  used: boolean;
  title: string;
  image: string;
  salesCount: number;
  ratingSum: number;
  ratingCount: number;
  featured: boolean;
  featuredRank: number;
  approvedAtMs: number;
  /** District -> what one installed piece costs the buyer there. */
  totals: Record<string, number>;
}

export interface ShowcaseCard {
  id: string;
  title: string;
  image: string;
  /** The total in the chosen district, or the lowest total anywhere. */
  price: number;
  priceKind: 'district' | 'from';
  /**
   * With `from`: the highest total anywhere, so the card can say the whole
   * range ("2.124-4.248 TL") instead of only the cheapest district.
   */
  priceMax?: number;
  badge: ShowcaseBadge | null;
  used: boolean;
}

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function count(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export type DistrictTotal = { name: string; total: number; installation?: InstallationPrices | null };

/**
 * What one installed piece costs in each district the seller serves and
 * checkout accepts. The price comes from the order quote itself, so a card,
 * the product page and the payment can never disagree.
 */
export function installedDistrictTotals(params: {
  listingId: string;
  listing: Json;
  productPrice: number;
  extraInstallFee: number;
  /** District -> the seller's install fee. */
  fees: Json;
  /** Districts where checkout is open. */
  openDistricts: ReadonlySet<string>;
  quantity?: number;
  /** Also split each total into product and installation, where they are sold apart. */
  separate?: boolean;
  config?: FinanceConfig;
}): DistrictTotal[] {
  if (!(params.productPrice > 0)) return [];
  const images = Array.isArray(params.listing.images) ? params.listing.images.map(text).filter(Boolean) : [];
  const totals: DistrictTotal[] = [];
  for (const name of params.openDistricts) {
    const zoneFee = Number(params.fees[name] ?? 0);
    if (!(zoneFee > 0)) continue;
    const quote = computeProductOrderQuote({
      lines: [{
        listingId: params.listingId,
        title: text(params.listing.title),
        productType: listingProductType(params.listing),
        condition: listingCondition(params.listing),
        warrantyMonths: null,
        imageUrl: images[0] ?? '',
        quantity: params.quantity ?? 1,
        productPrice: params.productPrice,
        extraInstallFee: Number(params.extraInstallFee) || 0,
      }],
      zoneFee,
      config: params.config,
    });
    totals.push({
      name,
      total: quote.pricing.customerTotal,
      ...(params.separate ? { installation: separateInstallation(quote, params.config) } : {}),
    });
  }
  return totals;
}

/**
 * The cheapest and the dearest district of one product. Both come from the
 * totals above, so the range a page shows is the same money checkout takes.
 */
export function totalsRange(totals: number[]): { min: number; max: number } {
  return { min: Math.min(...totals), max: Math.max(...totals) };
}

/**
 * The card data of a live listing, or null when it cannot be bought now: test
 * data, sold out, no photo, or no district with a price.
 */
export function showcaseEntry(id: string, listing: Json, totals: { name: string; total: number }[]): ShowcaseEntry | null {
  const images = Array.isArray(listing.images) ? listing.images.map(text).filter(Boolean) : [];
  if (
    listing.isTestData === true ||
    text(listing.status) !== 'active' ||
    listing.inStock === false ||
    images.length === 0 ||
    totals.length === 0
  ) {
    return null;
  }
  const rank = Number(listing.featuredRank);
  const approved = listing.approvedAt as { toMillis?: () => number } | null | undefined;
  return {
    id,
    sellerId: text(listing.providerId),
    city: productCity(listing.city),
    productType: listingProductType(listing),
    used: listingCondition(listing) === 'used',
    title: text(listing.title),
    image: images[0],
    salesCount: count(listing.salesCount),
    ratingSum: count(listing.ratingSum),
    ratingCount: count(listing.ratingCount),
    featured: listing.featured === true,
    featuredRank: Number.isFinite(rank) && rank > 0 ? rank : SHOWCASE_RANKING.defaultFeaturedRank,
    approvedAtMs: approved && typeof approved.toMillis === 'function' ? approved.toMillis() : 0,
    totals: Object.fromEntries(totals.map((t) => [t.name, t.total])),
  };
}

/** An earned badge says more than a hand-picked one, so it wins. */
export function showcaseBadge(entry: Pick<ShowcaseEntry, 'salesCount' | 'ratingSum' | 'ratingCount' | 'featured'>): ShowcaseBadge | null {
  if (entry.salesCount >= SHOWCASE_BADGE_RULES.bestSellerMinSales) return 'best_seller';
  if (
    entry.ratingCount >= SHOWCASE_BADGE_RULES.topRatedMinReviews &&
    entry.ratingSum / entry.ratingCount >= SHOWCASE_BADGE_RULES.topRatedMinAverage
  ) {
    return 'top_rated';
  }
  return entry.featured ? 'featured' : null;
}

/** Sales, then how well it is rated, plus a little for being like the product on screen. */
export function showcaseScore(
  entry: ShowcaseEntry,
  around: Pick<ShowcaseEntry, 'sellerId' | 'productType'> | null,
): number {
  const r = SHOWCASE_RANKING;
  const sales = r.salesWeight * Math.log2(1 + entry.salesCount);
  const average =
    (entry.ratingSum + r.ratingPriorMean * r.ratingPriorCount) / (entry.ratingCount + r.ratingPriorCount);
  const rating = r.ratingWeight * (average - r.ratingPriorMean);
  const near = around
    ? (entry.productType === around.productType ? r.sameProductType : 0) +
      (entry.sellerId === around.sellerId ? r.sameSeller : 0)
    : 0;
  return sales + rating + near;
}

/**
 * The cards for one request. Products that can be installed in the chosen
 * district come first; among them the hand-picked ones lead while there is
 * little sales data, then the score decides.
 */
export function showcaseCards(
  entries: ShowcaseEntry[],
  request: { district?: string; aroundId?: string; limit?: number; offset?: number },
): { items: ShowcaseCard[]; total: number } {
  const district = text(request.district);
  const around = entries.find((e) => e.id === request.aroundId) ?? null;
  const served = (e: ShowcaseEntry) => !district || e.totals[district] !== undefined;
  const ranked = entries
    .filter((e) => e.id !== request.aroundId)
    .map((entry) => ({ entry, score: showcaseScore(entry, around) }))
    .sort(
      (a, b) =>
        Number(served(b.entry)) - Number(served(a.entry)) ||
        Number(b.entry.featured) - Number(a.entry.featured) ||
        (a.entry.featured && b.entry.featured ? a.entry.featuredRank - b.entry.featuredRank : 0) ||
        b.score - a.score ||
        b.entry.approvedAtMs - a.entry.approvedAtMs ||
        a.entry.id.localeCompare(b.entry.id),
    );
  const offset = Math.max(0, Math.floor(Number(request.offset) || 0));
  const limit = Math.min(SHOWCASE_MAX_CARDS, Math.max(1, Math.floor(Number(request.limit) || 12)));
  const items = ranked.slice(offset, offset + limit).map(({ entry }): ShowcaseCard => {
    const inDistrict = district ? entry.totals[district] : undefined;
    const range = totalsRange(Object.values(entry.totals));
    return {
      id: entry.id,
      title: entry.title,
      image: entry.image,
      price: inDistrict ?? range.min,
      priceKind: inDistrict !== undefined ? 'district' : 'from',
      ...(inDistrict === undefined ? { priceMax: range.max } : {}),
      badge: showcaseBadge(entry),
      used: entry.used,
    };
  });
  return { items, total: ranked.length };
}
