"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = require("node:assert");
const node_test_1 = require("node:test");
const admin = __importStar(require("firebase-admin"));
// In-memory Firestore: just what the public product pages read.
const store = new Map();
function ref(path) {
    return {
        path,
        id: path.split('/').pop(),
        collection: (name) => ({ doc: (id) => ref(`${path}/${name}/${id}`) }),
        get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
    };
}
let listingReads = 0;
const fakeDb = {
    collection: (name) => ({
        doc: (id) => ref(`${name}/${id}`),
        where: (field, _op, value) => ({
            limit: () => ({
                get: async () => {
                    listingReads += 1;
                    return {
                        docs: [...store.entries()]
                            .filter(([path, data]) => path.split('/').length === 2 && path.startsWith(`${name}/`) && data[field] === value)
                            .map(([path, data]) => ({ id: path.split('/')[1], ref: ref(path), data: () => data })),
                    };
                },
            }),
        }),
    }),
    getAll: async (...refs) => refs.map((r) => ({ exists: store.has(r.path), data: () => store.get(r.path) })),
};
Object.defineProperty(admin, 'firestore', { value: () => fakeDb, configurable: true });
// What the page asks other modules: answered here, so only the page is under test.
/* eslint-disable @typescript-eslint/no-var-requires */
const closedDistricts = new Set();
require('../test_accounts/admin_sdk').adminFirestore = () => fakeDb;
const closedCities = new Set();
require('../admin/market_location_management').assertMarketLocationAllowed = async (p) => {
    if (closedDistricts.has(p.district) || closedCities.has(p.city))
        throw new Error('closed');
};
require('../pricing/finance_config').readFinanceConfig = async () => undefined;
const blockedSellers = new Set();
require('./product_orders').sellerCanSell = async (id) => !blockedSellers.has(id);
const slotModule = require('./product_install_slots');
const fullSellers = new Set();
const SLOTS = slotModule.freeInstallSlots({
    nowMs: new Date('2026-12-10T12:00:00+03:00').getTime(), calendar: {}, blocks: [], busy: [], booked: [],
});
slotModule.listSellerInstallSlots = async (id) => (fullSellers.has(id) ? [] : SLOTS);
const page = require('./product_sales_page');
/* eslint-enable @typescript-eslint/no-var-requires */
const call = (data) => page.getProductSalesPageHandler({ data });
function seller(id, fees, finance = {}) {
    store.set(`providerInstallZones/${id}/private/seller`, { fees });
    store.set(`providerFinancePrivate/${id}`, {
        subMerchantKey: 'anahtar', legalStatus: 'PRIVATE_COMPANY', reviewStatus: 'approved_for_invoice',
        registeredTitle: 'Deneme Ticaret', taxOffice: 'Bornova', taxNumber: '1234567890', iban: 'TR0000',
        verifiedAddress: 'Gizli Sokak 1', email: 'gizli@ornek.test', phoneNumber: '05550000000', ...finance,
    });
}
function listing(id, over = {}, productPrice = 1000) {
    store.set(`productListings/${id}`, {
        status: 'active', city: 'İzmir', title: `Ürün ${id}`, images: [`https://ornek.test/${id}.jpg`],
        providerId: 'usta1', providerName: 'Deneme Usta', productType: 'avize', inStock: true, ...over,
    });
    store.set(`productListings/${id}/private/seller`, { productPrice, extraInstallFee: 0 });
}
(0, node_test_1.describe)('public product pages', () => {
    (0, node_test_1.beforeEach)(() => {
        store.clear();
        closedDistricts.clear();
        closedCities.clear();
        blockedSellers.clear();
        fullSellers.clear();
        listingReads = 0;
        page.clearShowcaseCache();
        seller('usta1', { Bornova: 300, Konak: 450 });
    });
    (0, node_test_1.describe)('one product', () => {
        (0, node_test_1.it)('combines only live models of the same seller; rechecks stock even after caching', async () => {
            seller('usta2', { Bornova: 400 });
            listing('ilan1');
            listing('ilan2', {}, 1500);
            listing('ilan3', { providerId: 'usta2' });
            listing('ilan4', { condition: 'used' });
            listing('ilan5', { isTestData: true });
            const req = { view: 'basket', listingId: 'ilan1', district: 'Bornova' };
            node_assert_1.strict.deepEqual((await call(req)).models.map((m) => m.id), ['ilan2']);
            const items = [{ listingId: 'ilan1', quantity: 1 }, { listingId: 'ilan2', quantity: 2 }];
            const result = await call({ ...req, items });
            node_assert_1.strict.equal(result.total, require('../pricing/cleanza_pricing').calculateCleanzaPricing(4900, undefined, { itemCount: 3 }).customerTotal);
            node_assert_1.strict.deepEqual(Object.keys(result.lines[0]).sort(), ['listingId', 'quantity', 'title']);
            for (const listingId of ['ilan1', 'ilan3', 'ilan4', 'ilan5']) {
                node_assert_1.strict.equal((await call({ ...req, items: [items[0], { listingId, quantity: 1 }] })).available, false);
            }
            closedDistricts.add('Bornova');
            node_assert_1.strict.equal((await call({ ...req, items })).available, false);
            closedDistricts.clear();
            listing('ilan2', { inStock: false });
            node_assert_1.strict.equal((await call({ ...req, items })).available, false);
        });
        (0, node_test_1.it)('splits product and installation only when sold apart, per quantity and in the basket', async () => {
            listing('ilan1');
            listing('ilan2', {}, 1500);
            listing('klima1', { productType: 'klima' });
            const off = await call({ listingId: 'ilan1' });
            node_assert_1.strict.equal('installationTexts' in off, false);
            node_assert_1.strict.equal('installations' in off.districts[0], false);
            store.set('system_settings/productInstallation', { separateSale: true });
            const answer = await call({ listingId: 'ilan1' });
            node_assert_1.strict.match(answer.installationTexts.consent, /\{montaj\}.*\{iade\}/);
            const bornova = answer.districts.find((d) => d.name === 'Bornova');
            node_assert_1.strict.equal('installation' in bornova, false);
            node_assert_1.strict.deepEqual(bornova.installations[0], {
                productTotal: 1180, installTotal: 354, installFee: 300, refundAfterInstall: 1234,
            });
            bornova.installations.forEach((p, i) => node_assert_1.strict.equal(Math.round((p.productTotal + p.installTotal) * 100), Math.round(bornova.quantityTotals[i] * 100)));
            const basket = await call({ view: 'basket', listingId: 'ilan1', district: 'Bornova',
                items: [{ listingId: 'ilan1', quantity: 1 }, { listingId: 'ilan2', quantity: 1 }] });
            node_assert_1.strict.equal(basket.installation.installFee, 600);
            // Certified work is not sold without its installation: one price.
            const klima = await call({ listingId: 'klima1' });
            node_assert_1.strict.deepEqual(klima.districts[0].installations, [null, null, null]);
        });
        (0, node_test_1.it)('quotes two and three new items only, using the checkout pricing tiers', async () => {
            listing('ilan1');
            const answer = await call({ listingId: 'ilan1' });
            const { calculateCleanzaPricing } = require('../pricing/cleanza_pricing');
            const district = answer.districts.find((d) => d.name === 'Bornova');
            node_assert_1.strict.deepEqual(district.quantityTotals, [1, 2, 3].map(itemCount => calculateCleanzaPricing(1300 * itemCount, undefined, { itemCount }).customerTotal));
            listing('ilan2', { condition: 'used' });
            node_assert_1.strict.equal((await call({ listingId: 'ilan2' })).districts[0].quantityTotals.length, 1);
        });
        (0, node_test_1.it)('shows the legal seller details before payment, never a T.C. kimlik numarasi', async () => {
            listing('ilan1');
            node_assert_1.strict.deepEqual((await call({ listingId: 'ilan1' })).seller, {
                title: 'Deneme Ticaret', taxNumber: '1234567890', address: 'Gizli Sokak 1', phone: '05550000000',
            });
            // A sole proprietor who typed the T.C. number as the tax number.
            seller('usta1', { Bornova: 300 }, {
                taxNumber: '10000000146', identityNumber: '10000000146', registeredTitle: 'Deneme Ticaret 10000000146',
            });
            const answer = await call({ listingId: 'ilan1' });
            node_assert_1.strict.equal(answer.seller.taxNumber, null);
            node_assert_1.strict.equal(answer.seller.title, 'Deneme Ticaret');
            const sent = JSON.stringify(answer);
            for (const secret of ['10000000146', 'TR0000', 'anahtar', 'gizli@'])
                node_assert_1.strict.equal(sent.includes(secret), false, secret);
        });
        (0, node_test_1.it)('says nothing about the seller of a product that cannot be bought', async () => {
            listing('ilan1');
            fullSellers.add('usta1');
            node_assert_1.strict.equal((await call({ listingId: 'ilan1' })).seller, null);
        });
        (0, node_test_1.it)('offers every free day of the horizon, and the first days to a page from before it', async () => {
            listing('ilan1');
            const answer = await call({ listingId: 'ilan1' });
            node_assert_1.strict.equal(answer.saleReady, true);
            node_assert_1.strict.equal(answer.slotDays[0].date, '2026-12-11');
            node_assert_1.strict.ok(answer.slotDays.length > 20 && answer.slotDays.at(-1).date <= '2027-01-09', 'the whole 30 days, no further');
            const flatDays = new Set(answer.slots.map((s) => s.date));
            node_assert_1.strict.equal(flatDays.size, 7);
            node_assert_1.strict.deepEqual(answer.slots[0], { date: '2026-12-11', slotId: '12-15', label: '11 Aralık Cuma, 12:00–15:00' });
        });
        (0, node_test_1.it)('stops the sale for a full calendar only when no day of the horizon is free', async () => {
            listing('ilan1');
            fullSellers.add('usta1');
            const answer = await call({ listingId: 'ilan1' });
            node_assert_1.strict.equal(answer.saleReady, false);
            node_assert_1.strict.equal(answer.unavailableReason, 'no_slots');
            node_assert_1.strict.deepEqual(answer.slotDays, []);
        });
        (0, node_test_1.it)('does not show test data or a product that is not live', async () => {
            listing('test1', { isTestData: true });
            listing('bekleyen', { status: 'pending_review' });
            node_assert_1.strict.deepEqual(await call({ listingId: 'test1' }), { found: false });
            node_assert_1.strict.deepEqual(await call({ listingId: 'bekleyen' }), { found: false });
        });
    });
    (0, node_test_1.describe)('another province', () => {
        (0, node_test_1.beforeEach)(() => {
            seller('ankarali', { Çankaya: 400, Keçiören: 500 });
            listing('ank1', { city: 'Ankara', providerId: 'ankarali' });
            listing('izm1');
        });
        (0, node_test_1.it)('a product is sold in its own province, with that province\'s districts', async () => {
            const answer = await call({ listingId: 'ank1' });
            node_assert_1.strict.equal(answer.found, true);
            node_assert_1.strict.equal(answer.city, 'Ankara');
            node_assert_1.strict.equal(answer.saleReady, true);
            node_assert_1.strict.deepEqual(answer.districts.map((d) => d.name).sort(), ['Keçiören', 'Çankaya']);
            node_assert_1.strict.ok(answer.otherDistricts.includes('Mamak'));
            node_assert_1.strict.ok(!answer.otherDistricts.includes('Bornova'));
            node_assert_1.strict.equal((await call({ listingId: 'izm1' })).city, 'İzmir');
        });
        (0, node_test_1.it)('it cannot be bought while the province is closed in market locations', async () => {
            closedCities.add('Ankara');
            const answer = await call({ listingId: 'ank1' });
            node_assert_1.strict.equal(answer.found, true);
            node_assert_1.strict.equal(answer.saleReady, false);
            node_assert_1.strict.equal(answer.unavailableReason, 'not_ready');
            node_assert_1.strict.deepEqual(answer.districts, []);
            const window = await call({ view: 'showcase', city: 'Ankara' });
            node_assert_1.strict.deepEqual(window.items, []);
        });
        (0, node_test_1.it)('the shop window shows one province at a time, İzmir unless asked', async () => {
            const izmir = await call({ view: 'showcase' });
            node_assert_1.strict.equal(izmir.city, 'İzmir');
            node_assert_1.strict.deepEqual(izmir.items.map((c) => c.id), ['izm1']);
            node_assert_1.strict.deepEqual(izmir.cities, ['Ankara', 'İzmir']);
            const ankara = await call({ view: 'showcase', city: 'ankara', district: 'Çankaya' });
            node_assert_1.strict.equal(ankara.city, 'Ankara');
            node_assert_1.strict.equal(ankara.district, 'Çankaya');
            node_assert_1.strict.deepEqual(ankara.items.map((c) => c.id), ['ank1']);
            node_assert_1.strict.ok(ankara.districts.includes('Mamak'));
            // "Bunlara da göz atın" under an Ankara product stays in Ankara.
            listing('ank2', { city: 'Ankara', providerId: 'ankarali' });
            page.clearShowcaseCache();
            const around = await call({ view: 'showcase', listingId: 'ank1' });
            node_assert_1.strict.equal(around.city, 'Ankara');
            node_assert_1.strict.deepEqual(around.items.map((c) => c.id), ['ank2']);
        });
    });
    (0, node_test_1.describe)('shop window', () => {
        (0, node_test_1.it)('is empty, with the district list, while nothing is on sale', async () => {
            const answer = await call({ view: 'showcase' });
            node_assert_1.strict.equal(answer.view, 'showcase');
            node_assert_1.strict.deepEqual(answer.items, []);
            node_assert_1.strict.equal(answer.total, 0);
            node_assert_1.strict.ok(answer.districts.includes('Bornova'));
        });
        (0, node_test_1.it)('lists only products that can be bought right now', async () => {
            seller('odeme_yok', { Bornova: 300 }, { subMerchantKey: '' });
            seller('dolu', { Bornova: 300 });
            seller('engelli', { Bornova: 300 });
            seller('bolgesiz', {});
            fullSellers.add('dolu');
            blockedSellers.add('engelli');
            listing('satilir');
            listing('test', { isTestData: true });
            listing('bekleyen', { status: 'pending_review' });
            listing('tukendi', { inStock: false });
            listing('baska_sehir', { city: 'Ankara' });
            listing('fotosuz', { images: [] });
            listing('fiyatsiz', {}, NaN);
            listing('odemesiz', { providerId: 'odeme_yok' });
            listing('takvimi_dolu', { providerId: 'dolu' });
            listing('satamaz', { providerId: 'engelli' });
            listing('bolgesi_yok', { providerId: 'bolgesiz' });
            const answer = await call({ view: 'showcase' });
            node_assert_1.strict.deepEqual(answer.items.map((c) => c.id), ['satilir']);
            node_assert_1.strict.equal(answer.total, 1);
        });
        (0, node_test_1.it)('prices a card for the chosen district, or from the lowest when the seller does not install there', async () => {
            listing('ilan1');
            const one = await call({ listingId: 'ilan1' });
            const bornova = one.districts.find((d) => d.name === 'Bornova').total;
            const konak = one.districts.find((d) => d.name === 'Konak').total;
            const inKonak = (await call({ view: 'showcase', district: 'Konak' })).items[0];
            node_assert_1.strict.deepEqual([inKonak.price, inKonak.priceKind], [konak, 'district']);
            const inBuca = (await call({ view: 'showcase', district: 'Buca' })).items[0];
            node_assert_1.strict.deepEqual([inBuca.price, inBuca.priceKind], [bornova, 'from']);
            // A district name that does not exist is ignored, not echoed back.
            const unknown = await call({ view: 'showcase', district: '<script>' });
            node_assert_1.strict.equal(unknown.district, null);
            node_assert_1.strict.equal(unknown.items[0].priceKind, 'from');
            // With no district the product page and the card say the same range (19 Dec).
            node_assert_1.strict.ok(konak !== bornova);
            node_assert_1.strict.deepEqual([one.fromPrice, one.toPrice], [Math.min(bornova, konak), Math.max(bornova, konak)]);
            node_assert_1.strict.equal(unknown.items[0].priceMax, one.toPrice);
            node_assert_1.strict.equal(inBuca.priceMax, one.toPrice);
            node_assert_1.strict.equal('priceMax' in inKonak, false);
        });
        (0, node_test_1.it)('does not price a district where checkout is closed', async () => {
            listing('ilan1');
            closedDistricts.add('Konak');
            const card = (await call({ view: 'showcase', district: 'Konak' })).items[0];
            node_assert_1.strict.equal(card.priceKind, 'from');
        });
        (0, node_test_1.it)('leaves out the product on screen and says nothing about the seller', async () => {
            listing('ilan1');
            listing('ilan2', { featured: true });
            const answer = await call({ view: 'showcase', listingId: 'ilan1' });
            node_assert_1.strict.deepEqual(answer.items.map((c) => c.id), ['ilan2']);
            node_assert_1.strict.equal(answer.items[0].badge, 'featured');
            const sent = JSON.stringify(answer);
            for (const secret of [
                'usta1', 'Deneme Usta', 'anahtar', 'TR0000', '1234567890', 'Gizli Sokak', 'gizli@', '0555', 'productPrice', 'fees',
            ]) {
                node_assert_1.strict.equal(sent.includes(secret), false, secret);
            }
        });
        (0, node_test_1.it)('is built once for many visitors', async () => {
            listing('ilan1');
            await Promise.all([call({ view: 'showcase' }), call({ view: 'showcase', district: 'Konak' })]);
            await call({ view: 'showcase', limit: 3 });
            node_assert_1.strict.equal(listingReads, 1);
        });
    });
    (0, node_test_1.it)('runs with 512 MiB in every region it is deployed to', () => {
        const endpoint = page.getProductSalesPage.__endpoint;
        node_assert_1.strict.equal(endpoint.availableMemoryMb, 512);
        node_assert_1.strict.equal(endpoint.region?.length, 2);
    });
});
