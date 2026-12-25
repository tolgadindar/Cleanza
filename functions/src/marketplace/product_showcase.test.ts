import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import {
  installedDistrictTotals,
  SHOWCASE_BADGE_RULES,
  SHOWCASE_MAX_CARDS,
  showcaseBadge,
  showcaseCards,
  showcaseEntry,
  ShowcaseEntry,
  totalsRange,
} from './product_showcase';
import { computeProductOrderQuote } from './product_order_core';

const LISTING = {
  status: 'active',
  title: 'Kristal avize',
  images: ['https://ornek.test/avize.jpg'],
  providerId: 'usta1',
  productType: 'avize',
  inStock: true,
};
const totals = (listing: Record<string, unknown> = LISTING, fees: Record<string, unknown> = { Bornova: 300, Konak: 450 }) =>
  installedDistrictTotals({
    listingId: 'ilan1',
    listing,
    productPrice: 1000,
    extraInstallFee: 50,
    fees,
    openDistricts: new Set(['Bornova', 'Konak', 'Buca']),
  });

function entry(id: string, over: Partial<ShowcaseEntry> = {}): ShowcaseEntry {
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
const ids = (list: ShowcaseEntry[], request: Parameters<typeof showcaseCards>[1] = {}) =>
  showcaseCards(list, request).items.map((c) => c.id);

describe('shop window: the price on a card', () => {
  it('is the order quote itself, for every district the seller serves and checkout accepts', () => {
    const quote = (zoneFee: number) =>
      computeProductOrderQuote({
        lines: [{
          listingId: 'ilan1', title: 'Kristal avize', productType: 'avize', condition: 'new', warrantyMonths: null,
          imageUrl: '', quantity: 1, productPrice: 1000, extraInstallFee: 50,
        }],
        zoneFee,
      }).pricing.customerTotal;
    assert.deepEqual(totals(), [
      { name: 'Bornova', total: quote(300) },
      { name: 'Konak', total: quote(450) },
    ]);
  });

  it('leaves out a district with no fee, a closed district and a product with no price', () => {
    assert.deepEqual(totals(LISTING, { Bornova: 0, Karşıyaka: 400 }), []);
    assert.deepEqual(
      installedDistrictTotals({
        listingId: 'ilan1', listing: LISTING, productPrice: NaN, extraInstallFee: 0,
        fees: { Bornova: 300 }, openDistricts: new Set(['Bornova']),
      }),
      [],
    );
  });

  it('shows the chosen district total, or the lowest one when the seller does not install there', () => {
    const list = [entry('a', { totals: { Bornova: 1500, Konak: 1700 } })];
    const card = (district: string) => showcaseCards(list, { district }).items[0];
    assert.deepEqual([card('Konak').price, card('Konak').priceKind], [1700, 'district']);
    assert.deepEqual([card('Buca').price, card('Buca').priceKind], [1500, 'from']);
    assert.deepEqual([card('').price, card('').priceKind], [1500, 'from']);
  });

  it('with no district says the whole range, cheapest to dearest, from the same totals (19 Dec)', () => {
    const list = [entry('a', { totals: { Bornova: 1500, Konak: 1700, Urla: 1600 } }), entry('b', { totals: { Bornova: 900 } })];
    const card = (district: string, id = 'a') => showcaseCards(list, { district }).items.find((c) => c.id === id)!;
    assert.deepEqual([card('').price, card('').priceMax], [1500, 1700]);
    // Not installed in the chosen district: still the range.
    assert.deepEqual([card('Buca').price, card('Buca').priceMax], [1500, 1700]);
    // One price everywhere: both ends are the same, so the page writes a single price.
    assert.deepEqual([card('', 'b').price, card('', 'b').priceMax], [900, 900]);
    // A chosen, served district has one exact price and no range.
    assert.equal('priceMax' in card('Konak'), false);
    assert.deepEqual(totalsRange([1700, 1500, 1600]), { min: 1500, max: 1700 });
  });
});

describe('shop window: what is listed', () => {
  it('lists a live product that has a photo, stock and a price somewhere', () => {
    const e = showcaseEntry('ilan1', LISTING, totals());
    assert.equal(e?.id, 'ilan1');
    assert.equal(e?.image, 'https://ornek.test/avize.jpg');
    assert.deepEqual(Object.keys(e?.totals ?? {}), ['Bornova', 'Konak']);
  });

  it('never lists test data, a product that is not live, sold out, without a photo or without a price', () => {
    for (const listing of [
      { ...LISTING, isTestData: true },
      { ...LISTING, status: 'pending_review' },
      { ...LISTING, status: 'paused' },
      { ...LISTING, inStock: false },
      { ...LISTING, images: [] },
    ]) {
      assert.equal(showcaseEntry('ilan1', listing, totals(listing)), null, JSON.stringify(listing));
    }
    assert.equal(showcaseEntry('ilan1', LISTING, []), null);
  });

  it('a card carries nothing about the seller or what the seller earns', () => {
    const card = showcaseCards([entry('a', { featured: true })], {}).items[0];
    assert.deepEqual(Object.keys(card).sort(), ['badge', 'id', 'image', 'price', 'priceKind', 'priceMax', 'title', 'used']);
  });

  it('leaves out the product on screen and pages through the rest', () => {
    const list = Array.from({ length: 30 }, (_, i) => entry(`p${String(i).padStart(2, '0')}`));
    assert.equal(ids(list, { aroundId: 'p03' }).includes('p03'), false);
    const first = showcaseCards(list, { limit: 12 });
    const second = showcaseCards(list, { limit: 12, offset: 12 });
    assert.equal(first.total, 30);
    assert.equal(first.items.length, 12);
    assert.equal(second.items.some((c) => first.items.some((f) => f.id === c.id)), false);
    assert.equal(showcaseCards(list, { limit: 9999 }).items.length, Math.min(30, SHOWCASE_MAX_CARDS));
    assert.deepEqual(showcaseCards([], {}), { items: [], total: 0 });
  });
});

describe('shop window: badges', () => {
  it('claims nothing before the numbers are there', () => {
    assert.equal(showcaseBadge(entry('a')), null);
    assert.equal(showcaseBadge(entry('a', { salesCount: 4 })), null);
    assert.equal(showcaseBadge(entry('a', { ratingCount: 2, ratingSum: 10 })), null);
    assert.equal(showcaseBadge(entry('a', { ratingCount: 3, ratingSum: 13 })), null, 'average 4.33');
  });

  it('uses the thresholds kept in one place', () => {
    assert.deepEqual(SHOWCASE_BADGE_RULES, { bestSellerMinSales: 5, topRatedMinReviews: 3, topRatedMinAverage: 4.5 });
    assert.equal(showcaseBadge(entry('a', { salesCount: 5 })), 'best_seller');
    assert.equal(showcaseBadge(entry('a', { ratingCount: 3, ratingSum: 13.5 })), 'top_rated');
    assert.equal(showcaseBadge(entry('a', { ratingCount: 4, ratingSum: 20 })), 'top_rated');
  });

  it('a hand-picked product says only "featured", until it earns a badge of its own', () => {
    assert.equal(showcaseBadge(entry('a', { featured: true })), 'featured');
    assert.equal(showcaseBadge(entry('a', { featured: true, salesCount: 7 })), 'best_seller');
  });
});

describe('shop window: the order of the cards', () => {
  it('puts hand-picked products first, by their rank, while there is little sales data', () => {
    const list = [
      entry('satan', { salesCount: 3 }),
      entry('ikinci', { featured: true, featuredRank: 2 }),
      entry('birinci', { featured: true, featuredRank: 1 }),
      entry('sirasiz', { featured: true }),
    ];
    assert.deepEqual(ids(list), ['birinci', 'ikinci', 'sirasiz', 'satan']);
  });

  it('then by sales and by how well it is rated', () => {
    const list = [
      entry('yeni'),
      entry('cok_satan', { salesCount: 9 }),
      entry('az_satan', { salesCount: 2 }),
      entry('begenilen', { ratingCount: 6, ratingSum: 30 }),
      entry('begenilmeyen', { ratingCount: 6, ratingSum: 9 }),
    ];
    assert.deepEqual(ids(list), ['cok_satan', 'az_satan', 'begenilen', 'yeni', 'begenilmeyen']);
  });

  it('one five-star review does not beat a product with many good ones', () => {
    const list = [entry('tek', { ratingCount: 1, ratingSum: 5 }), entry('cok', { ratingCount: 20, ratingSum: 94 })];
    assert.deepEqual(ids(list), ['cok', 'tek']);
  });

  it('products that install in the chosen district come before those that do not', () => {
    const list = [
      entry('uzak', { salesCount: 20, featured: true, totals: { Konak: 1400 } }),
      entry('yakin', { totals: { Bornova: 1500 } }),
    ];
    assert.deepEqual(ids(list, { district: 'Bornova' }), ['yakin', 'uzak']);
    assert.deepEqual(ids(list, {}), ['uzak', 'yakin']);
  });

  it('the same kind of product and the same seller rank a little higher next to a product', () => {
    const list = [
      entry('ekran', { productType: 'avize', sellerId: 'usta1' }),
      entry('baska', { productType: 'perde', sellerId: 'usta2', approvedAtMs: 9 }),
      entry('ayni_satici', { productType: 'perde', sellerId: 'usta1' }),
      entry('ayni_tur', { productType: 'avize', sellerId: 'usta2' }),
      entry('ikisi', { productType: 'avize', sellerId: 'usta1' }),
    ];
    assert.deepEqual(ids(list, { aroundId: 'ekran' }), ['ikisi', 'ayni_tur', 'ayni_satici', 'baska']);
    // It is a small push: real sales still decide.
    list.push(entry('satan', { productType: 'perde', sellerId: 'usta3', salesCount: 4 }));
    assert.equal(ids(list, { aroundId: 'ekran' })[0], 'satan');
  });

  it('is the same order every time', () => {
    const list = [entry('b'), entry('a'), entry('c', { approvedAtMs: 5 })];
    assert.deepEqual(ids(list), ['c', 'a', 'b']);
    assert.deepEqual(ids([...list].reverse()), ['c', 'a', 'b']);
  });
});
