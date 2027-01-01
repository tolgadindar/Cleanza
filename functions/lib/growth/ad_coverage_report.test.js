"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const ad_coverage_report_1 = require("./ad_coverage_report");
function usta(uid, over = {}) {
    const user = {
        uid,
        providerStatus: 'approved',
        isProviderApproved: true,
        serviceCity: 'Bursa',
        serviceDistricts: ['Nilüfer'],
        categoryIds: ['elektrik'],
        financeComplete: true,
        ...over,
    };
    const priced = { city: user.serviceCity, districts: user.serviceDistricts, serviceIds: user.categoryIds };
    return { priced, ...user };
}
const bursa = (rows) => rows.find((r) => r.city === 'Bursa' && r.categoryId === 'elektrik');
const two = [usta('a'), usta('b', { serviceDistricts: ['Osmangazi'] })];
(0, node_test_1.describe)('where an ad may run', () => {
    (0, node_test_1.it)('needs two different ustas in the province', () => {
        strict_1.default.equal(bursa((0, ad_coverage_report_1.buildAdMap)([usta('a')]))?.why, 'one_usta');
        const row = bursa((0, ad_coverage_report_1.buildAdMap)(two));
        strict_1.default.equal(row?.ads, true);
        strict_1.default.deepEqual(row?.districts, ['Nilüfer', 'Osmangazi']);
    });
    (0, node_test_1.it)('counts neither test accounts nor ustas who cannot bid yet', () => {
        const row = bursa((0, ad_coverage_report_1.buildAdMap)([usta('a'), usta('t', { isTestAccount: true }), usta('c', { financeComplete: false })]));
        strict_1.default.deepEqual([row?.ready, row?.waitingForFinance, row?.ads], [1, 1, false]);
        strict_1.default.equal(bursa((0, ad_coverage_report_1.buildAdMap)([usta('c', { financeComplete: false })]))?.why, 'no_ready_usta');
    });
    (0, node_test_1.it)('an usta without a price is named, and brings no ad', () => {
        const row = bursa((0, ad_coverage_report_1.buildAdMap)([usta('a', { priced: null }), usta('b', { priced: null })]));
        strict_1.default.deepEqual([row?.why, row?.ready, row?.waitingForPrice, row?.ads], ['no_price', 0, 2, false]);
        const mixed = bursa((0, ad_coverage_report_1.buildAdMap)([usta('a'), usta('b', { priced: null })]));
        strict_1.default.deepEqual([mixed?.why, mixed?.waitingForPrice], ['one_usta', 1]);
    });
    (0, node_test_1.it)('says why work with a site visit or a licence is left out', () => {
        const why = (categoryId) => (0, ad_coverage_report_1.buildAdMap)([usta('a', { categoryIds: [categoryId] }), usta('b', { categoryIds: [categoryId] })])[0].why;
        strict_1.default.equal(why('tadilat'), 'no_site_visit');
        strict_1.default.equal(why('pest_control'), 'by_hand');
    });
    (0, node_test_1.it)('stops where most requests stay without an offer', () => {
        const now = Date.parse('2027-01-20T09:00:00Z');
        const job = (daysAgo, over = {}) => ({
            city: 'Bursa',
            categoryId: 'elektrik',
            createdAt: { toMillis: () => now - daysAgo * 86400000 },
            ...over,
        });
        const demand = (0, ad_coverage_report_1.demandOf)([job(3), job(4), job(5, { offerCount: 2 }), job(1), job(6, { isTestData: true })], now);
        strict_1.default.deepEqual(demand, [{ city: 'Bursa', categoryId: 'elektrik', requests: 4, unanswered: 2 }]);
        strict_1.default.equal(bursa((0, ad_coverage_report_1.buildAdMap)(two, demand))?.why, 'unanswered');
    });
    (0, node_test_1.it)('while the switch is off, only provinces opened by hand are listed', () => {
        const rows = (0, ad_coverage_report_1.buildAdMap)(two);
        strict_1.default.equal((0, ad_coverage_report_1.onlyReachable)(rows, false, (city) => city === 'İzmir').length, 0);
        strict_1.default.equal((0, ad_coverage_report_1.onlyReachable)(rows, true, () => false).length, rows.length);
    });
});
(0, node_test_1.describe)('what changed since the last mail', () => {
    const saved = [{ city: 'Bursa', categoryId: 'elektrik', districts: ['Nilüfer', 'Osmangazi'] }];
    (0, node_test_1.it)('an usta who left takes the district, or the whole ad, down', () => {
        const three = [...two, usta('c')];
        strict_1.default.equal((0, ad_coverage_report_1.mustStopSomething)((0, ad_coverage_report_1.compareAdMaps)(saved, (0, ad_coverage_report_1.buildAdMap)(three))), false);
        const lost = (0, ad_coverage_report_1.compareAdMaps)(saved, (0, ad_coverage_report_1.buildAdMap)([usta('a'), usta('c')]));
        strict_1.default.deepEqual(lost.lostDistricts[0].districts, ['Osmangazi']);
        const gone = (0, ad_coverage_report_1.compareAdMaps)(saved, (0, ad_coverage_report_1.buildAdMap)([usta('a')]));
        strict_1.default.equal(gone.stopped.length, 1);
        const mail = (0, ad_coverage_report_1.formatAdMap)({ rows: [], change: gone, applications: {}, openingOn: true, dateLabel: '4.01.2027' });
        strict_1.default.match(mail.subject, /durdurulacak yer var/);
        strict_1.default.match(mail.body, /HEMEN DURDUR\n- Bursa, Elektrik/);
    });
    (0, node_test_1.it)('a new place is offered, never started', () => {
        const change = (0, ad_coverage_report_1.compareAdMaps)([], (0, ad_coverage_report_1.buildAdMap)(two));
        strict_1.default.equal(change.started.length, 1);
        strict_1.default.equal((0, ad_coverage_report_1.mustStopSomething)(change), false);
    });
});
