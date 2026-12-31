"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const provider_match_helpers_1 = require("./provider_match_helpers");
(0, node_test_1.default)('isActiveProvider: an approved provider that never set isActive stays active (regression: live provider-not-approved false rejection)', () => {
    // Reproduces the exact production diagnostic: providerStatus='approved',
    // status='approved', isActive=undefined (field never set). The old code
    // (`parseTruthy(provider.isActive) === false`) treated "missing" the same
    // as "explicitly false" and rejected every provider that predates this
    // field — blocking all real offer submissions.
    const result = (0, provider_match_helpers_1.isActiveProvider)({
        uid: 'p1',
        providerStatus: 'approved',
        status: 'approved',
        isProviderApproved: true,
    });
    strict_1.default.equal(result, true);
});
(0, node_test_1.default)('isActiveProvider: explicit isActive=false still deactivates', () => {
    const result = (0, provider_match_helpers_1.isActiveProvider)({
        uid: 'p1',
        providerStatus: 'approved',
        isProviderApproved: true,
        isActive: false,
    });
    strict_1.default.equal(result, false);
});
(0, node_test_1.default)('isActiveProvider: status=suspended still deactivates regardless of isActive', () => {
    const result = (0, provider_match_helpers_1.isActiveProvider)({
        uid: 'p1',
        providerStatus: 'approved',
        isProviderApproved: true,
        status: 'suspended',
        isActive: true,
    });
    strict_1.default.equal(result, false);
});
(0, node_test_1.default)('isActiveProvider: explicit isActive=true stays active', () => {
    const result = (0, provider_match_helpers_1.isActiveProvider)({
        uid: 'p1',
        providerStatus: 'approved',
        isProviderApproved: true,
        isActive: true,
    });
    strict_1.default.equal(result, true);
});
(0, node_test_1.default)('isEligibleNormalProvider: full live-production shape (approved, documents/interview confirmed, isActive unset) is eligible', () => {
    const result = (0, provider_match_helpers_1.isEligibleNormalProvider)({
        uid: 'p1',
        providerStatus: 'approved',
        isProviderApproved: true,
        interviewCompleted: true,
        documentsApproved: true,
    });
    strict_1.default.equal(result, true);
});
(0, node_test_1.default)('providerCoversLocation: city-wide coverage — a provider registered for one district covers a job in a different district of the same city (early-stage low usta density)', () => {
    const result = (0, provider_match_helpers_1.providerCoversLocation)({ uid: 'p1', serviceCity: 'İzmir', serviceDistricts: ['Bornova'] }, { city: 'İzmir', district: 'Konak', neighborhood: 'Kahramanlar' });
    strict_1.default.equal(result, true);
});
(0, node_test_1.default)('providerCoversLocation: an İstanbul/Fatih usta does not cover the Fatih neighborhood of İzmir', () => {
    const usta = { uid: 'p1', serviceCity: 'İstanbul', serviceDistricts: ['Fatih'], serviceAreas: ['İstanbul/Fatih'] };
    strict_1.default.equal((0, provider_match_helpers_1.providerCoversLocation)(usta, { city: 'İzmir', district: 'Gaziemir', neighborhood: 'Fatih' }), false);
    strict_1.default.equal((0, provider_match_helpers_1.providerCoversLocation)(usta, { city: 'İstanbul', district: 'Kadıköy', neighborhood: 'Moda' }), true);
});
(0, node_test_1.default)('providerCoversLocation: areas without a province still match by their label', () => {
    const usta = { uid: 'p1', serviceAreas: ['Alsancak'] };
    strict_1.default.equal((0, provider_match_helpers_1.providerCoversLocation)(usta, { city: 'İzmir', district: 'Konak', neighborhood: 'Alsancak' }), true);
});
(0, node_test_1.default)('providerCoversLocation: still rejects a job in a different city', () => {
    const result = (0, provider_match_helpers_1.providerCoversLocation)({ uid: 'p1', serviceCity: 'İzmir', serviceDistricts: ['Konak'] }, { city: 'Ankara', district: 'Çankaya', neighborhood: '' });
    strict_1.default.equal(result, false);
});
(0, node_test_1.default)('providerHasAnyCategory: matches display names and ids through canonical keys (CRM Toplu Mesaj category filter)', () => {
    strict_1.default.equal((0, provider_match_helpers_1.providerHasAnyCategory)({ uid: 'a', primaryCategory: 'Su Arıtma' }, ['su_aritma']), true);
    strict_1.default.equal((0, provider_match_helpers_1.providerHasAnyCategory)({ uid: 'b', primaryCategory: 'Kombi ve Klima' }, ['klima']), true);
    strict_1.default.equal((0, provider_match_helpers_1.providerHasAnyCategory)({ uid: 'c', serviceCategories: ['Boya/Badana', 'Elektrik'] }, ['elektrik']), true);
    strict_1.default.equal((0, provider_match_helpers_1.providerHasAnyCategory)({ uid: 'd', serviceIds: ['su_tesisati'] }, ['beyaz_esya', 'su_tesisati']), true);
});
(0, node_test_1.default)('providerHasAnyCategory: exact only — no substring spill-over, empty filter matches nobody', () => {
    strict_1.default.equal((0, provider_match_helpers_1.providerHasAnyCategory)({ uid: 'e', primaryCategory: 'Su Tesisatı' }, ['su_aritma']), false);
    strict_1.default.equal((0, provider_match_helpers_1.providerHasAnyCategory)({ uid: 'f', primaryCategory: 'Tadilat' }, ['banyo_tadilati']), false);
    strict_1.default.equal((0, provider_match_helpers_1.providerHasAnyCategory)({ uid: 'g', primaryCategory: 'Boya/Badana' }, ['elektrik']), false);
    strict_1.default.equal((0, provider_match_helpers_1.providerHasAnyCategory)({ uid: 'h' }, ['elektrik']), false);
    strict_1.default.equal((0, provider_match_helpers_1.providerHasAnyCategory)({ uid: 'i', primaryCategory: 'Elektrik' }, []), false);
});
(0, node_test_1.default)('travel province: opens one province for 7 days and nothing else', () => {
    const now = 1800000000000;
    const day = 86400000;
    const usta = (at, travelCity = 'Ankara') => ({
        uid: 'p1',
        serviceCity: 'İzmir',
        travelCity,
        travelCityAt: { toMillis: () => at },
    });
    const ankara = { city: 'Ankara', district: 'Çankaya' };
    strict_1.default.equal((0, provider_match_helpers_1.providerMayWorkAt)({ uid: 'p1', serviceCity: 'İzmir' }, ankara, now), false);
    strict_1.default.equal((0, provider_match_helpers_1.providerMayWorkAt)(usta(now - day), ankara, now), true);
    strict_1.default.equal((0, provider_match_helpers_1.providerMayWorkAt)(usta(now - day), { city: 'İzmir', district: 'Konak' }, now), true);
    strict_1.default.equal((0, provider_match_helpers_1.providerMayWorkAt)(usta(now - day), { city: 'İstanbul', district: 'Kadıköy' }, now), false);
    // Over, written ahead of time, or not a province.
    strict_1.default.equal((0, provider_match_helpers_1.activeTravelCity)(usta(now - 7 * day), now), null);
    strict_1.default.equal((0, provider_match_helpers_1.activeTravelCity)(usta(now + day), now), null);
    strict_1.default.equal((0, provider_match_helpers_1.activeTravelCity)(usta(now, 'Her yer'), now), null);
    strict_1.default.equal((0, provider_match_helpers_1.activeTravelCity)({ uid: 'p1', travelCity: 'Ankara' }, now), null);
    // Customers of Ankara do not get a service because an usta is visiting.
    strict_1.default.equal((0, provider_match_helpers_1.providerCoversLocation)(usta(now - day), ankara), false);
});
(0, node_test_1.default)('districts of the same name in two provinces never match each other', () => {
    const usta = (city, district) => ({
        uid: 'p1', serviceCity: city, serviceDistricts: [district], district, serviceAreas: [`${city}/${district}`],
    });
    for (const [home, other, district] of [
        ['Kastamonu', 'Rize', 'Merkez'],
        ['Artvin', 'İzmir', 'Kemalpaşa'],
        ['Zonguldak', 'Konya', 'Ereğli'],
        ['Van', 'Balıkesir', 'Edremit'],
    ]) {
        strict_1.default.equal((0, provider_match_helpers_1.providerCoversLocation)(usta(home, district), { city: home, district }), true);
        strict_1.default.equal((0, provider_match_helpers_1.providerCoversLocation)(usta(home, district), { city: other, district }), false);
    }
});
