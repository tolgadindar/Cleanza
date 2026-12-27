"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SHOWCASE_MAX_CARDS = exports.SHOWCASE_RANKING = exports.SHOWCASE_BADGE_RULES = void 0;
exports.installedDistrictTotals = installedDistrictTotals;
exports.totalsRange = totalsRange;
exports.showcaseEntry = showcaseEntry;
exports.showcaseBadge = showcaseBadge;
exports.showcaseScore = showcaseScore;
exports.showcaseCards = showcaseCards;
const product_installation_1 = require("./product_installation");
const product_order_core_1 = require("./product_order_core");
/**
 * A badge is a claim the buyer trusts, so it needs the numbers behind it.
 * Until then the only badge is the one staff give by hand ("Öne çıkan").
 */
exports.SHOWCASE_BADGE_RULES = {
    /** "Çok satan": completed sales. */
    bestSellerMinSales: 5,
    /** "Çok beğenilen": at least this many reviews, with this average or better. */
    topRatedMinReviews: 3,
    topRatedMinAverage: 4.5,
};
/** How the order of the cards is weighed. */
exports.SHOWCASE_RANKING = {
    salesWeight: 2,
    ratingWeight: 2,
    /** A few reviews count for little: the average is pulled towards this prior. */
    ratingPriorMean: 4,
    ratingPriorCount: 3,
    sameProductType: 1,
    sameSeller: 0.5,
    /** A hand-picked product with no rank sorts after the ranked ones. */
    defaultFeaturedRank: 100,
};
exports.SHOWCASE_MAX_CARDS = 60;
function text(value) {
    return String(value ?? '').trim();
}
function count(value) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : 0;
}
/**
 * What one installed piece costs in each district the seller serves and
 * checkout accepts. The price comes from the order quote itself, so a card,
 * the product page and the payment can never disagree.
 */
function installedDistrictTotals(params) {
    if (!(params.productPrice > 0))
        return [];
    const images = Array.isArray(params.listing.images) ? params.listing.images.map(text).filter(Boolean) : [];
    const totals = [];
    for (const name of params.openDistricts) {
        const zoneFee = Number(params.fees[name] ?? 0);
        if (!(zoneFee > 0))
            continue;
        const quote = (0, product_order_core_1.computeProductOrderQuote)({
            lines: [{
                    listingId: params.listingId,
                    title: text(params.listing.title),
                    productType: (0, product_order_core_1.listingProductType)(params.listing),
                    condition: (0, product_order_core_1.listingCondition)(params.listing),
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
            ...(params.separate ? { installation: (0, product_installation_1.separateInstallation)(quote, params.config) } : {}),
        });
    }
    return totals;
}
/**
 * The cheapest and the dearest district of one product. Both come from the
 * totals above, so the range a page shows is the same money checkout takes.
 */
function totalsRange(totals) {
    return { min: Math.min(...totals), max: Math.max(...totals) };
}
/**
 * The card data of a live listing, or null when it cannot be bought now: test
 * data, sold out, no photo, or no district with a price.
 */
function showcaseEntry(id, listing, totals) {
    const images = Array.isArray(listing.images) ? listing.images.map(text).filter(Boolean) : [];
    if (listing.isTestData === true ||
        text(listing.status) !== 'active' ||
        listing.inStock === false ||
        images.length === 0 ||
        totals.length === 0) {
        return null;
    }
    const rank = Number(listing.featuredRank);
    const approved = listing.approvedAt;
    return {
        id,
        sellerId: text(listing.providerId),
        city: (0, product_order_core_1.productCity)(listing.city),
        productType: (0, product_order_core_1.listingProductType)(listing),
        used: (0, product_order_core_1.listingCondition)(listing) === 'used',
        title: text(listing.title),
        image: images[0],
        salesCount: count(listing.salesCount),
        ratingSum: count(listing.ratingSum),
        ratingCount: count(listing.ratingCount),
        featured: listing.featured === true,
        featuredRank: Number.isFinite(rank) && rank > 0 ? rank : exports.SHOWCASE_RANKING.defaultFeaturedRank,
        approvedAtMs: approved && typeof approved.toMillis === 'function' ? approved.toMillis() : 0,
        totals: Object.fromEntries(totals.map((t) => [t.name, t.total])),
    };
}
/** An earned badge says more than a hand-picked one, so it wins. */
function showcaseBadge(entry) {
    if (entry.salesCount >= exports.SHOWCASE_BADGE_RULES.bestSellerMinSales)
        return 'best_seller';
    if (entry.ratingCount >= exports.SHOWCASE_BADGE_RULES.topRatedMinReviews &&
        entry.ratingSum / entry.ratingCount >= exports.SHOWCASE_BADGE_RULES.topRatedMinAverage) {
        return 'top_rated';
    }
    return entry.featured ? 'featured' : null;
}
/** Sales, then how well it is rated, plus a little for being like the product on screen. */
function showcaseScore(entry, around) {
    const r = exports.SHOWCASE_RANKING;
    const sales = r.salesWeight * Math.log2(1 + entry.salesCount);
    const average = (entry.ratingSum + r.ratingPriorMean * r.ratingPriorCount) / (entry.ratingCount + r.ratingPriorCount);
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
function showcaseCards(entries, request) {
    const district = text(request.district);
    const around = entries.find((e) => e.id === request.aroundId) ?? null;
    const served = (e) => !district || e.totals[district] !== undefined;
    const ranked = entries
        .filter((e) => e.id !== request.aroundId)
        .map((entry) => ({ entry, score: showcaseScore(entry, around) }))
        .sort((a, b) => Number(served(b.entry)) - Number(served(a.entry)) ||
        Number(b.entry.featured) - Number(a.entry.featured) ||
        (a.entry.featured && b.entry.featured ? a.entry.featuredRank - b.entry.featuredRank : 0) ||
        b.score - a.score ||
        b.entry.approvedAtMs - a.entry.approvedAtMs ||
        a.entry.id.localeCompare(b.entry.id));
    const offset = Math.max(0, Math.floor(Number(request.offset) || 0));
    const limit = Math.min(exports.SHOWCASE_MAX_CARDS, Math.max(1, Math.floor(Number(request.limit) || 12)));
    const items = ranked.slice(offset, offset + limit).map(({ entry }) => {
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
