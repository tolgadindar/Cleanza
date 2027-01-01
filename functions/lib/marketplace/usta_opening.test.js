"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.usta = usta;
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const https_1 = require("firebase-functions/v2/https");
const fixed_price_places_1 = require("./fixed_price_places");
const usta_opening_1 = require("./usta_opening");
/** Priced for the chosen districts and categories unless `priced` says otherwise. */
function usta(over = {}) {
    const user = {
        uid: 'u1',
        providerStatus: 'approved',
        isProviderApproved: true,
        serviceCity: 'İstanbul',
        serviceDistricts: ['Kadıköy'],
        serviceAreas: ['İstanbul/Kadıköy'],
        categoryIds: ['elektrik'],
        financeComplete: true,
        ...over,
    };
    const priced = { city: user.serviceCity, districts: user.serviceDistricts, serviceIds: user.categoryIds };
    return { priced, ...user };
}
const at = (district, categoryId = 'elektrik', city = 'İstanbul') => ({ city, district, categoryId });
(0, node_test_1.describe)('the districts an usta priced', () => {
    (0, node_test_1.it)('an usta without a price opens nothing', () => {
        const cell = (0, usta_opening_1.coverageOf)([usta({ priced: null })], at('Kadıköy'));
        strict_1.default.deepEqual([cell.priced, cell.ready, cell.open], [0, 0, false]);
    });
    (0, node_test_1.it)('the priced district counts, not the chosen one', () => {
        const priced = { city: 'İstanbul', districts: ['Fatih'], serviceIds: ['elektrik'] };
        strict_1.default.equal((0, usta_opening_1.coverageOf)([usta({ priced })], at('Kadıköy')).open, false);
        strict_1.default.equal((0, usta_opening_1.coverageOf)([usta({ priced })], at('Fatih')).open, true);
    });
    (0, node_test_1.it)('a price for one service does not open another the usta also offers', () => {
        const u = usta({ categoryIds: ['elektrik', 'montaj'], priced: { city: 'İstanbul', districts: ['Kadıköy'], serviceIds: ['montaj'] } });
        strict_1.default.equal((0, usta_opening_1.coverageOf)([u], at('Kadıköy')).open, false);
        strict_1.default.equal((0, usta_opening_1.coverageOf)([u], at('Kadıköy', 'montaj')).open, true);
    });
    (0, node_test_1.it)('one usta opens the priced district only, not the province', () => {
        strict_1.default.equal((0, usta_opening_1.coverageOf)([usta()], at('Kadıköy')).open, true);
        strict_1.default.equal((0, usta_opening_1.coverageOf)([usta()], at('Fatih')).open, false);
        strict_1.default.equal((0, usta_opening_1.coverageOf)([usta()], at('Kadıköy', 'temizlik')).open, false);
    });
    (0, node_test_1.it)('the home district does not count next to chosen ones', () => {
        strict_1.default.deepEqual([...(0, usta_opening_1.chosenDistricts)(usta({ district: 'Şile' }))], ['İstanbul|Kadıköy']);
    });
    (0, node_test_1.it)('a province without a district opens nothing', () => {
        const u = usta({ serviceDistricts: [], serviceAreas: [] });
        strict_1.default.equal((0, usta_opening_1.chosenDistricts)(u).size, 0);
    });
    (0, node_test_1.it)('old district names and missing Turkish letters are read as today', () => {
        const priced = (0, usta_opening_1.openedByPrices)({ ...usta(), userType: 'provider' }, { city: 'ankara', prices: { avize_takma: 500 }, fees: { Kazan: 0 } }, {}, 0);
        strict_1.default.deepEqual(priced, { city: 'Ankara', districts: ['Kahramankazan'], serviceIds: ['elektrik'] });
        const u = usta({ priced });
        strict_1.default.equal((0, usta_opening_1.coverageOf)([u], at('Kahramankazan', 'electric', 'ankara')).open, true);
    });
    (0, node_test_1.it)('the same district name in another province stays closed', () => {
        const u = usta({ serviceCity: 'İzmir', serviceDistricts: ['Kemalpaşa'], serviceAreas: [] });
        strict_1.default.equal((0, usta_opening_1.coverageOf)([u], at('Kemalpaşa', 'elektrik', 'Artvin')).open, false);
    });
});
(0, node_test_1.describe)('who counts as an usta', () => {
    (0, node_test_1.it)('never a test account', () => {
        strict_1.default.equal((0, usta_opening_1.coverageOf)([usta({ isTestAccount: true })], at('Kadıköy')).open, false);
    });
    (0, node_test_1.it)('not one who cannot bid: no IBAN, suspended, switched off', () => {
        const cell = (0, usta_opening_1.coverageOf)([usta({ financeComplete: false })], at('Kadıköy'));
        strict_1.default.deepEqual([cell.priced, cell.ready, cell.open], [1, 0, false]);
        strict_1.default.equal((0, usta_opening_1.coverageOf)([usta({ providerStatus: 'suspended' })], at('Kadıköy')).open, false);
        strict_1.default.equal((0, usta_opening_1.coverageOf)([usta({ isActive: false })], at('Kadıköy')).open, false);
    });
    (0, node_test_1.it)('work that needs a site visit also needs someone who does visits there', () => {
        const worker = usta({ categoryIds: ['tadilat'] });
        const visitor = usta({ uid: 'u2', categoryIds: [], isDiscoveryProvider: true });
        strict_1.default.equal((0, usta_opening_1.coverageOf)([worker], at('Kadıköy', 'tadilat')).open, false);
        strict_1.default.equal((0, usta_opening_1.coverageOf)([visitor], at('Kadıköy', 'tadilat')).open, false);
        strict_1.default.equal((0, usta_opening_1.coverageOf)([worker, visitor], at('Kadıköy', 'tadilat')).open, true);
        strict_1.default.equal((0, usta_opening_1.coverageOf)([usta()], { ...at('Kadıköy'), needsSiteVisit: true }).open, false);
    });
    (0, node_test_1.it)('licensed work never opens by itself', () => {
        strict_1.default.equal((0, usta_opening_1.coverageOf)([usta({ categoryIds: ['pest_control'] })], at('Kadıköy', 'pest_control')).open, false);
    });
});
(0, node_test_1.describe)('the price list behind it', () => {
    const user = { ...usta(), userType: 'provider' };
    const list = { city: 'İstanbul', prices: { avize_takma: 500 }, fees: { Kadıköy: 100 } };
    const at60 = { confirmedAt: { toMillis: () => 0 } };
    const day = 24 * 60 * 60 * 1000;
    (0, node_test_1.it)('needs an approved usta, a job price and a district', () => {
        strict_1.default.deepEqual((0, usta_opening_1.openedByPrices)(user, list, {}, 0)?.districts, ['Kadıköy']);
        strict_1.default.equal((0, usta_opening_1.openedByPrices)(user, undefined, {}, 0), null);
        strict_1.default.equal((0, usta_opening_1.openedByPrices)(user, { ...list, prices: {} }, {}, 0), null);
        strict_1.default.equal((0, usta_opening_1.openedByPrices)(user, { ...list, fees: {} }, {}, 0), null);
        strict_1.default.equal((0, usta_opening_1.openedByPrices)({ ...user, providerStatus: 'pending', isProviderApproved: false }, list, {}, 0), null);
        strict_1.default.equal((0, usta_opening_1.openedByPrices)({ ...user, isActive: false }, list, {}, 0), null);
    });
    (0, node_test_1.it)('closes again when nobody confirmed it for 60 days', () => {
        strict_1.default.notEqual((0, usta_opening_1.openedByPrices)(user, { ...list, ...at60 }, {}, 59 * day), null);
        strict_1.default.equal((0, usta_opening_1.openedByPrices)(user, { ...list, ...at60 }, {}, 61 * day), null);
    });
    (0, node_test_1.it)('leaves out a place staff closed', () => {
        strict_1.default.deepEqual((0, usta_opening_1.openedByPrices)(user, list, { closedPlaces: ['İstanbul|Kadıköy'] }, 0)?.districts, []);
        strict_1.default.deepEqual((0, fixed_price_places_1.withoutClosedPlaces)({ closedPlaces: ['İstanbul|Fatih'] }, 'İstanbul', ['Fatih', 'Kadıköy']), ['Kadıköy']);
        strict_1.default.deepEqual((0, fixed_price_places_1.withoutClosedPlaces)({ closedPlaces: ['İstanbul'] }, 'İstanbul', ['Kadıköy']), []);
    });
});
(0, node_test_1.describe)('the gate', () => {
    const load = (enabled) => async () => ({ enabled, ustas: enabled ? [usta()] : [] });
    (0, node_test_1.it)('is off until the switch is on, and a category closed by hand stays closed', async () => {
        strict_1.default.equal(await (0, usta_opening_1.openedByUsta)(at('Kadıköy'), load(false)), false);
        strict_1.default.equal(await (0, usta_opening_1.openedByUsta)(at('Kadıköy'), load(true)), true);
        strict_1.default.equal(await (0, usta_opening_1.openedByUsta)({ ...at('Kadıköy'), categoryOverrides: { elektrik: false } }, load(true)), false);
    });
    (0, node_test_1.it)('a failed read closes', async () => {
        const broken = async () => { throw new Error('offline'); };
        strict_1.default.equal(await (0, usta_opening_1.openedByUsta)(at('Kadıköy'), broken), false);
    });
    const refuse = (overrides = {}) => async () => {
        throw new https_1.HttpsError('failed-precondition', 'kapalı', { categoryOverrides: overrides });
    };
    const opened = (query) => (0, usta_opening_1.openedByUsta)(query, load(true));
    const place = { ...at('Kadıköy'), action: 'normal_job', environment: 'live' };
    (0, node_test_1.it)('lets an ordinary live request through where an usta is', async () => {
        const result = await (0, usta_opening_1.assertServiceRequestAllowed)(place, { assertMarket: refuse(), opened });
        strict_1.default.equal(result.openedByUsta, true);
    });
    (0, node_test_1.it)('keeps everything else closed', async () => {
        const closed = [
            { ...place, district: 'Fatih' },
            { ...place, action: 'emergency_job' },
            { ...place, environment: 'sandbox' },
        ];
        for (const params of closed) {
            await strict_1.default.rejects((0, usta_opening_1.assertServiceRequestAllowed)(params, { assertMarket: refuse(), opened }), /kapalı/);
        }
        await strict_1.default.rejects((0, usta_opening_1.assertServiceRequestAllowed)(place, { assertMarket: refuse({ elektrik: false }), opened }), /kapalı/);
    });
    (0, node_test_1.it)('changes nothing where staff opened the district', async () => {
        const result = await (0, usta_opening_1.assertServiceRequestAllowed)(place, {
            assertMarket: async () => ({ categoryOverrides: { elektrik: true } }),
            opened,
        });
        strict_1.default.deepEqual(result, { categoryOverrides: { elektrik: true }, openedByUsta: false });
    });
});
