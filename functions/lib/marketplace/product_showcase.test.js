"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = require("node:assert");
const node_test_1 = require("node:test");
const product_showcase_1 = require("./product_showcase");
const product_order_core_1 = require("./product_order_core");
const LISTING = {
    status: 'active',
    title: 'Kristal avize',
    images: ['https://ornek.test/avize.jpg'],
    providerId: 'usta1',
    productType: 'avize',
    inStock: true,
};
const totals = (listing = LISTING, fees = { Bornova: 300, Konak: 450 }) => (0, product_showcase_1.installedDistrictTotals)({
    listingId: 'ilan1',
    listing,
    productPrice: 1000,
    extraInstallFee: 50,
    fees,
    openDistricts: new Set(['Bornova', 'Konak', 'Buca']),
});
function entry(id, over = {}) {
    return {
        id,
        sellerId: 'usta1',
        productType: 'avize',
        used: false,
        title: id,
        image: 'https://ornek.test/a.jpg',
        salesCount: 0,
        ratingSum: 0,
        ratingCount: 0,
        featured: false,
        featuredRank: 100,
        approvedAtMs: 0,
        city: 'İzmir',
        totals: { Bornova: 1500 },
        ...over,
    };
}
const ids = (list, request = {}) => (0, product_showcase_1.showcaseCards)(list, request).items.map((c) => c.id);
(0, node_test_1.describe)('shop window: the price on a card', () => {
    (0, node_test_1.it)('is the order quote itself, for every district the seller serves and checkout accepts', () => {
        const quote = (zoneFee) => (0, product_order_core_1.computeProductOrderQuote)({
            lines: [{
                    listingId: 'ilan1', title: 'Kristal avize', productType: 'avize', condition: 'new', warrantyMonths: null,
                    imageUrl: '', quantity: 1, productPrice: 1000, extraInstallFee: 50,
                }],
            zoneFee,
        }).pricing.customerTotal;
        node_assert_1.strict.deepEqual(totals(), [
            { name: 'Bornova', total: quote(300) },
            { name: 'Konak', total: quote(450) },
        ]);
    });
    (0, node_test_1.it)('leaves out a district with no fee, a closed district and a product with no price', () => {
        node_assert_1.strict.deepEqual(totals(LISTING, { Bornova: 0, Karşıyaka: 400 }), []);
        node_assert_1.strict.deepEqual((0, product_showcase_1.installedDistrictTotals)({
            listingId: 'ilan1', listing: LISTING, productPrice: NaN, extraInstallFee: 0,
            fees: { Bornova: 300 }, openDistricts: new Set(['Bornova']),
        }), []);
    });
    (0, node_test_1.it)('shows the chosen district total, or the lowest one when the seller does not install there', () => {
        const list = [entry('a', { totals: { Bornova: 1500, Konak: 1700 } })];
        const card = (district) => (0, product_showcase_1.showcaseCards)(list, { district }).items[0];
        node_assert_1.strict.deepEqual([card('Konak').price, card('Konak').priceKind], [1700, 'district']);
        node_assert_1.strict.deepEqual([card('Buca').price, card('Buca').priceKind], [1500, 'from']);
        node_assert_1.strict.deepEqual([card('').price, card('').priceKind], [1500, 'from']);
    });
    (0, node_test_1.it)('with no district says the whole range, cheapest to dearest, from the same totals (19 Dec)', () => {
        const list = [entry('a', { totals: { Bornova: 1500, Konak: 1700, Urla: 1600 } }), entry('b', { totals: { Bornova: 900 } })];
        const card = (district, id = 'a') => (0, product_showcase_1.showcaseCards)(list, { district }).items.find((c) => c.id === id);
        node_assert_1.strict.deepEqual([card('').price, card('').priceMax], [1500, 1700]);
        // Not installed in the chosen district: still the range.
        node_assert_1.strict.deepEqual([card('Buca').price, card('Buca').priceMax], [1500, 1700]);
        // One price everywhere: both ends are the same, so the page writes a single price.
        node_assert_1.strict.deepEqual([card('', 'b').price, card('', 'b').priceMax], [900, 900]);
        // A chosen, served district has one exact price and no range.
        node_assert_1.strict.equal('priceMax' in card('Konak'), false);
        node_assert_1.strict.deepEqual((0, product_showcase_1.totalsRange)([1700, 1500, 1600]), { min: 1500, max: 1700 });
    });
});
(0, node_test_1.describe)('shop window: what is listed', () => {
    (0, node_test_1.it)('lists a live product that has a photo, stock and a price somewhere', () => {
        const e = (0, product_showcase_1.showcaseEntry)('ilan1', LISTING, totals());
        node_assert_1.strict.equal(e?.id, 'ilan1');
        node_assert_1.strict.equal(e?.image, 'https://ornek.test/avize.jpg');
        node_assert_1.strict.deepEqual(Object.keys(e?.totals ?? {}), ['Bornova', 'Konak']);
    });
    (0, node_test_1.it)('never lists test data, a product that is not live, sold out, without a photo or without a price', () => {
        for (const listing of [
            { ...LISTING, isTestData: true },
            { ...LISTING, status: 'pending_review' },
            { ...LISTING, status: 'paused' },
            { ...LISTING, inStock: false },
            { ...LISTING, images: [] },
        ]) {
            node_assert_1.strict.equal((0, product_showcase_1.showcaseEntry)('ilan1', listing, totals(listing)), null, JSON.stringify(listing));
        }
        node_assert_1.strict.equal((0, product_showcase_1.showcaseEntry)('ilan1', LISTING, []), null);
    });
    (0, node_test_1.it)('a card carries nothing about the seller or what the seller earns', () => {
        const card = (0, product_showcase_1.showcaseCards)([entry('a', { featured: true })], {}).items[0];
        node_assert_1.strict.deepEqual(Object.keys(card).sort(), ['badge', 'id', 'image', 'price', 'priceKind', 'priceMax', 'title', 'used']);
    });
    (0, node_test_1.it)('leaves out the product on screen and pages through the rest', () => {
        const list = Array.from({ length: 30 }, (_, i) => entry(`p${String(i).padStart(2, '0')}`));
        node_assert_1.strict.equal(ids(list, { aroundId: 'p03' }).includes('p03'), false);
        const first = (0, product_showcase_1.showcaseCards)(list, { limit: 12 });
        const second = (0, product_showcase_1.showcaseCards)(list, { limit: 12, offset: 12 });
        node_assert_1.strict.equal(first.total, 30);
        node_assert_1.strict.equal(first.items.length, 12);
        node_assert_1.strict.equal(second.items.some((c) => first.items.some((f) => f.id === c.id)), false);
        node_assert_1.strict.equal((0, product_showcase_1.showcaseCards)(list, { limit: 9999 }).items.length, Math.min(30, product_showcase_1.SHOWCASE_MAX_CARDS));
        node_assert_1.strict.deepEqual((0, product_showcase_1.showcaseCards)([], {}), { items: [], total: 0 });
    });
});
(0, node_test_1.describe)('shop window: badges', () => {
    (0, node_test_1.it)('claims nothing before the numbers are there', () => {
        node_assert_1.strict.equal((0, product_showcase_1.showcaseBadge)(entry('a')), null);
        node_assert_1.strict.equal((0, product_showcase_1.showcaseBadge)(entry('a', { salesCount: 4 })), null);
        node_assert_1.strict.equal((0, product_showcase_1.showcaseBadge)(entry('a', { ratingCount: 2, ratingSum: 10 })), null);
        node_assert_1.strict.equal((0, product_showcase_1.showcaseBadge)(entry('a', { ratingCount: 3, ratingSum: 13 })), null, 'average 4.33');
    });
    (0, node_test_1.it)('uses the thresholds kept in one place', () => {
        node_assert_1.strict.deepEqual(product_showcase_1.SHOWCASE_BADGE_RULES, { bestSellerMinSales: 5, topRatedMinReviews: 3, topRatedMinAverage: 4.5 });
        node_assert_1.strict.equal((0, product_showcase_1.showcaseBadge)(entry('a', { salesCount: 5 })), 'best_seller');
        node_assert_1.strict.equal((0, product_showcase_1.showcaseBadge)(entry('a', { ratingCount: 3, ratingSum: 13.5 })), 'top_rated');
        node_assert_1.strict.equal((0, product_showcase_1.showcaseBadge)(entry('a', { ratingCount: 4, ratingSum: 20 })), 'top_rated');
    });
    (0, node_test_1.it)('a hand-picked product says only "featured", until it earns a badge of its own', () => {
        node_assert_1.strict.equal((0, product_showcase_1.showcaseBadge)(entry('a', { featured: true })), 'featured');
        node_assert_1.strict.equal((0, product_showcase_1.showcaseBadge)(entry('a', { featured: true, salesCount: 7 })), 'best_seller');
    });
});
(0, node_test_1.describe)('shop window: the order of the cards', () => {
    (0, node_test_1.it)('puts hand-picked products first, by their rank, while there is little sales data', () => {
        const list = [
            entry('satan', { salesCount: 3 }),
            entry('ikinci', { featured: true, featuredRank: 2 }),
            entry('birinci', { featured: true, featuredRank: 1 }),
            entry('sirasiz', { featured: true }),
        ];
        node_assert_1.strict.deepEqual(ids(list), ['birinci', 'ikinci', 'sirasiz', 'satan']);
    });
    (0, node_test_1.it)('then by sales and by how well it is rated', () => {
        const list = [
            entry('yeni'),
            entry('cok_satan', { salesCount: 9 }),
            entry('az_satan', { salesCount: 2 }),
            entry('begenilen', { ratingCount: 6, ratingSum: 30 }),
            entry('begenilmeyen', { ratingCount: 6, ratingSum: 9 }),
        ];
        node_assert_1.strict.deepEqual(ids(list), ['cok_satan', 'az_satan', 'begenilen', 'yeni', 'begenilmeyen']);
    });
    (0, node_test_1.it)('one five-star review does not beat a product with many good ones', () => {
        const list = [entry('tek', { ratingCount: 1, ratingSum: 5 }), entry('cok', { ratingCount: 20, ratingSum: 94 })];
        node_assert_1.strict.deepEqual(ids(list), ['cok', 'tek']);
    });
    (0, node_test_1.it)('products that install in the chosen district come before those that do not', () => {
        const list = [
            entry('uzak', { salesCount: 20, featured: true, totals: { Konak: 1400 } }),
            entry('yakin', { totals: { Bornova: 1500 } }),
        ];
        node_assert_1.strict.deepEqual(ids(list, { district: 'Bornova' }), ['yakin', 'uzak']);
        node_assert_1.strict.deepEqual(ids(list, {}), ['uzak', 'yakin']);
    });
    (0, node_test_1.it)('the same kind of product and the same seller rank a little higher next to a product', () => {
        const list = [
            entry('ekran', { productType: 'avize', sellerId: 'usta1' }),
            entry('baska', { productType: 'perde', sellerId: 'usta2', approvedAtMs: 9 }),
            entry('ayni_satici', { productType: 'perde', sellerId: 'usta1' }),
            entry('ayni_tur', { productType: 'avize', sellerId: 'usta2' }),
            entry('ikisi', { productType: 'avize', sellerId: 'usta1' }),
        ];
        node_assert_1.strict.deepEqual(ids(list, { aroundId: 'ekran' }), ['ikisi', 'ayni_tur', 'ayni_satici', 'baska']);
        // It is a small push: real sales still decide.
        list.push(entry('satan', { productType: 'perde', sellerId: 'usta3', salesCount: 4 }));
        node_assert_1.strict.equal(ids(list, { aroundId: 'ekran' })[0], 'satan');
    });
    (0, node_test_1.it)('is the same order every time', () => {
        const list = [entry('b'), entry('a'), entry('c', { approvedAtMs: 5 })];
        node_assert_1.strict.deepEqual(ids(list), ['c', 'a', 'b']);
        node_assert_1.strict.deepEqual(ids([...list].reverse()), ['c', 'a', 'b']);
    });
});
