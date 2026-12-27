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
exports.getProductSalesPage = void 0;
exports.clearShowcaseCache = clearShowcaseCache;
exports.getProductSalesPageHandler = getProductSalesPageHandler;
/**
 * The public product pages (static HTML under web/go): everything one product
 * page shows (the listing, the price per district, the free install windows
 * and whether it can be bought right now) and the shop window of products
 * that can be bought now (the "Bunlara da göz atın" strip and /go/urunler).
 * Public, read only, computed on the server. About a seller it exposes the
 * name on the listing and, on a product that can be bought, the details the
 * law requires before payment (`buyerFacingSeller`).
 */
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const callable_regions_1 = require("../config/callable_regions");
const market_location_management_1 = require("../admin/market_location_management");
const finance_config_1 = require("../pricing/finance_config");
const provider_finance_private_1 = require("../payments/provider_finance_private");
const tr_provinces_1 = require("../admin/tr_provinces");
const product_order_core_1 = require("./product_order_core");
const product_orders_1 = require("./product_orders");
const product_installation_1 = require("./product_installation");
const product_install_slots_1 = require("./product_install_slots");
const product_showcase_1 = require("./product_showcase");
const db = () => admin.firestore();
/**
 * The page before 2026-12-13 reads a flat `slots` list. It still gets the
 * windows of the first days, so either deploy order (functions or hosting
 * first) keeps selling.
 */
const LEGACY_SLOT_DAYS = 7;
/** The shop window is the same for every visitor, so it is built once a minute. */
const SHOWCASE_TTL_MS = 60 * 1000;
const SHOWCASE_MAX_LISTINGS = 300;
function text(value) {
    return String(value ?? '').trim();
}
/** Where a seller installs and whether money paid to them has somewhere to go. */
async function loadSellerSale(sellerId) {
    const [zoneSnap, financeSnap, canSell] = await Promise.all([
        db().collection('providerInstallZones').doc(sellerId).collection('private').doc('seller').get(),
        db().collection('providerFinancePrivate').doc(sellerId).get(),
        (0, product_orders_1.sellerCanSell)(sellerId),
    ]);
    const finance = (financeSnap.data() ?? {});
    return {
        fees: (zoneSnap.data()?.fees ?? {}),
        canTakeMoney: canSell && (0, provider_finance_private_1.canInvoiceBuyer)(finance) && text(finance.subMerchantKey) !== '',
        identity: (0, provider_finance_private_1.buyerFacingSeller)(finance),
    };
}
/**
 * A district sells only if checkout accepts it, so a closed district is said
 * before the buyer fills anything in.
 */
async function openDistricts(city, names) {
    const open = await Promise.all(names.map((name) => (0, market_location_management_1.assertMarketLocationAllowed)({
        city,
        district: name,
        action: 'checkout_init',
        environment: 'live',
    }).then(() => true, () => false)));
    return new Set(names.filter((_, i) => open[i]));
}
function servedDistricts(city, fees) {
    return (0, product_order_core_1.productDistricts)(city).filter((name) => Number(fees[name] ?? 0) > 0);
}
// ---------------------------------------------------------------------------
// One product
// ---------------------------------------------------------------------------
async function productPage(listingId) {
    if (!/^[A-Za-z0-9_-]{4,128}$/.test(listingId))
        return { found: false };
    const listingRef = db().collection('productListings').doc(listingId);
    const listing = (await listingRef.get()).data();
    // Same visibility as the public read rule: live, non-test listings only.
    if (!listing || listing.isTestData === true || text(listing.status) !== 'active') {
        return { found: false };
    }
    // Sold in its seller's province. Whether a district there can be bought is
    // the market-location switch below (staff open a province in the CRM).
    const city = (0, product_order_core_1.productCity)(listing.city);
    const sellerId = text(listing.providerId);
    const [priceSnap, seller, config, separateOn] = await Promise.all([
        listingRef.collection('private').doc('seller').get(),
        loadSellerSale(sellerId),
        (0, finance_config_1.readFinanceConfig)(),
        (0, product_installation_1.separateInstallationOn)(),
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
    const districts = (0, product_showcase_1.installedDistrictTotals)(quoteInput);
    // The pay button appears only when the money has somewhere to go.
    const sellerReady = seller.canTakeMoney && districts.length > 0;
    const soldOut = listing.inStock === false;
    const slots = sellerReady && !soldOut ? await (0, product_install_slots_1.listSellerInstallSlots)(sellerId, Date.now()) : [];
    const unavailableReason = soldOut
        ? 'sold_out'
        : !sellerReady
            ? 'not_ready'
            : slots.length === 0
                ? 'no_slots'
                : null;
    const slotDays = (0, product_install_slots_1.installSlotDays)(slots);
    const legacyDays = new Set(slotDays.slice(0, LEGACY_SLOT_DAYS).map((d) => d.date));
    const used = (listing.usedDetails ?? null);
    const range = districts.length ? (0, product_showcase_1.totalsRange)(districts.map((d) => d.total)) : null;
    // One appointment, same new product. Reuse checkout pricing, including its
    // quantity tiers. No additional reads or seller-side prices in the response.
    const batches = !unavailableReason && (0, product_order_core_1.listingCondition)(listing) === 'new'
        ? [2, 3].map(quantity => (0, product_showcase_1.installedDistrictTotals)({ ...quoteInput, quantity }))
        : [];
    return {
        found: true,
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
            condition: (0, product_order_core_1.listingCondition)(listing),
            usedDetails: (0, product_order_core_1.listingCondition)(listing) === 'used' && used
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
                    consentVersion: product_installation_1.INSTALL_CONSENT_VERSION,
                    consent: product_installation_1.INSTALL_CONSENT_TEXT,
                    defect: product_installation_1.INSTALL_DEFECT_TEXT,
                    pickup: product_installation_1.INSTALL_PICKUP_TEXT,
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
        otherDistricts: (0, product_order_core_1.productDistricts)(city).filter((name) => !districts.some((d) => d.name === name)),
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
let showcaseCache = null;
/** Every product that can be bought right now, with its price per district. */
async function loadShowcaseEntries(nowMs) {
    const snap = await db()
        .collection('productListings')
        .where('status', '==', 'active')
        .limit(SHOWCASE_MAX_LISTINGS)
        .get();
    // Same visibility as the public read rule: live, non-test listings only.
    const live = snap.docs.filter((doc) => {
        const listing = doc.data();
        return listing.isTestData !== true && listing.inStock !== false;
    });
    if (live.length === 0)
        return [];
    const sellerIds = [...new Set(live.map((doc) => text(doc.data().providerId)).filter(Boolean))];
    const [config, priceSnaps, sales] = await Promise.all([
        (0, finance_config_1.readFinanceConfig)(),
        db().getAll(...live.map((doc) => doc.ref.collection('private').doc('seller'))),
        Promise.all(sellerIds.map((id) => loadSellerSale(id))),
    ]);
    // A seller with no free install window sells nothing, so their products stay out.
    const sellers = new Map();
    await Promise.all(sellerIds.map(async (id, i) => {
        if (!sales[i].canTakeMoney)
            return;
        if ((await (0, product_install_slots_1.listSellerInstallSlots)(id, nowMs)).length > 0)
            sellers.set(id, sales[i].fees);
    }));
    // Open districts per province: each seller's fees name their own province's districts.
    const feesByCity = new Map();
    live.forEach((doc) => {
        const fees = sellers.get(text(doc.data().providerId));
        if (!fees)
            return;
        const city = (0, product_order_core_1.productCity)(doc.data().city);
        const list = feesByCity.get(city) ?? [];
        if (!list.includes(fees))
            list.push(fees);
        feesByCity.set(city, list);
    });
    const openByCity = new Map();
    await Promise.all([...feesByCity].map(async ([city, list]) => {
        const served = (0, product_order_core_1.productDistricts)(city).filter((name) => list.some((fees) => Number(fees[name] ?? 0) > 0));
        openByCity.set(city, await openDistricts(city, served));
    }));
    const entries = [];
    live.forEach((doc, i) => {
        const listing = doc.data();
        const fees = sellers.get(text(listing.providerId));
        if (!fees)
            return;
        const entry = (0, product_showcase_1.showcaseEntry)(doc.id, listing, (0, product_showcase_1.installedDistrictTotals)({
            listingId: doc.id,
            listing,
            productPrice: Number(priceSnaps[i].data()?.productPrice ?? NaN),
            extraInstallFee: Number(priceSnaps[i].data()?.extraInstallFee ?? 0),
            fees,
            openDistricts: openByCity.get((0, product_order_core_1.productCity)(listing.city)) ?? new Set(),
            config,
        }));
        if (entry)
            entries.push(entry);
    });
    return entries;
}
/** Tests start each case with nothing remembered. */
function clearShowcaseCache() {
    showcaseCache = null;
}
function showcaseEntries(nowMs) {
    if (!showcaseCache || nowMs - showcaseCache.at > SHOWCASE_TTL_MS) {
        const entries = loadShowcaseEntries(nowMs);
        showcaseCache = { at: nowMs, entries };
        // A failed read is not kept for the minute.
        entries.catch(() => {
            if (showcaseCache?.entries === entries)
                showcaseCache = null;
        });
    }
    return showcaseCache.entries;
}
async function showcase(data) {
    const all = await showcaseEntries(Date.now());
    const aroundId = text(data.listingId);
    // One province at a time: the one asked for, else the one of the product on
    // screen, else İzmir (pages from before 2026-12-21 send none).
    const city = (0, tr_provinces_1.canonicalProvince)(data.city) ?? all.find((e) => e.id === aroundId)?.city ?? product_order_core_1.PRODUCT_PILOT_CITY;
    const asked = text(data.district);
    const district = (0, product_order_core_1.productDistricts)(city).includes(asked) ? asked : '';
    const { items, total } = (0, product_showcase_1.showcaseCards)(all.filter((e) => e.city === city), {
        district,
        aroundId: /^[A-Za-z0-9_-]{4,128}$/.test(aroundId) ? aroundId : '',
        limit: Number(data.limit),
        offset: Number(data.offset),
    });
    return {
        view: 'showcase',
        city,
        // Provinces that have something to buy right now, for a province picker.
        cities: [...new Set(all.map((e) => e.city))].sort((a, b) => a.localeCompare(b, 'tr')),
        district: district || null,
        districts: (0, product_order_core_1.productDistricts)(city),
        total,
        items,
    };
}
// Anchor the public picker to a live listing, never to an arbitrary provider ID.
async function basket(data) {
    const unavailable = { view: 'basket', available: false };
    const district = text(data.district);
    const all = await showcaseEntries(Date.now());
    const first = all.find(e => e.id === data.listingId);
    if (!first || first.used || !Object.prototype.hasOwnProperty.call(first.totals, district))
        return unavailable;
    const eligible = all.filter(e => !e.used && e.sellerId === first.sellerId &&
        e.city === first.city && e.productType === first.productType && Object.prototype.hasOwnProperty.call(e.totals, district));
    if (data.items === undefined) {
        return { view: 'basket', available: true, limit: product_order_core_1.MAX_ORDER_LINES,
            models: eligible.filter(e => e !== first).map(e => ({ id: e.id, title: e.title, image: e.image, price: e.totals[district] })) };
    }
    if (!Array.isArray(data.items) || !data.items.length || data.items.length > product_order_core_1.MAX_ORDER_LINES ||
        data.items[0]?.listingId !== first.id)
        return unavailable;
    const ids = new Set();
    const items = [];
    for (const row of data.items) {
        if (!row || ids.has(row.listingId) || !eligible.some(e => e.id === row.listingId) ||
            !Number.isInteger(row.quantity) || row.quantity < 1 || row.quantity > 3)
            return unavailable;
        ids.add(row.listingId);
        items.push({ listingId: row.listingId, quantity: row.quantity });
    }
    try {
        const { quote, city } = await (0, product_orders_1.loadOrderQuote)({ customerIsTest: false, sellerId: first.sellerId, items, district });
        if (city !== first.city || quote.lines.some(l => l.condition !== 'new' || l.productType !== first.productType))
            return unavailable;
        await (0, market_location_management_1.assertMarketLocationAllowed)({ city, district, action: 'checkout_init', environment: 'live' });
        const separate = (await (0, product_installation_1.separateInstallationOn)()) && !!(await loadSellerSale(first.sellerId)).identity?.address;
        return { view: 'basket', available: true, total: quote.pricing.customerTotal,
            ...(separate ? { installation: (0, product_installation_1.separateInstallation)(quote) } : {}),
            lines: quote.lines.map(({ listingId, title, quantity }) => ({ listingId, title, quantity })) };
    }
    catch {
        return unavailable;
    }
}
/**
 * `{ listingId }` answers one product page. `{ view: 'showcase', district?,
 * listingId?, limit?, offset? }` answers the shop window; there `listingId` is
 * the product on screen, which is left out and whose kind ranks a little higher.
 */
async function getProductSalesPageHandler(request) {
    const data = (request.data ?? {});
    if (text(data.view) === 'showcase')
        return showcase(data);
    if (text(data.view) === 'basket')
        return basket(data);
    return productPage(text(data.listingId));
}
// The default 256 MiB ran out when several visitors arrived at once, and the killed instance answered 503.
exports.getProductSalesPage = (0, https_1.onCall)({ region: callable_regions_1.PRODUCT_PAGE_CALLABLE_REGIONS, memory: '512MiB' }, getProductSalesPageHandler);
