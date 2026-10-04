"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_test_1 = __importDefault(require("node:test"));
const admin_operations_1 = require("./admin_operations");
(0, node_test_1.default)('customer names remain exact while Turkish search is normalized', () => {
    const row = (0, admin_operations_1.customerIdentityProjection)('u', { firstName: 'İlknur', lastName: 'Işık', isTestData: true });
    strict_1.default.equal(row.firstName, 'İlknur');
    strict_1.default.equal(row.lastName, 'Işık');
    strict_1.default.equal(row.fullName, 'İlknur Işık');
    strict_1.default.equal((0, admin_operations_1.normalizeTurkishSearch)('  İLKNUR   IŞIK '), 'ilknur isik');
});
(0, node_test_1.default)('missing surname is warned and never fabricated', () => {
    const row = (0, admin_operations_1.customerIdentityProjection)('u', { firstName: 'Ayşe', displayName: 'Ayşe', isTestData: true });
    strict_1.default.equal(row.lastName, '');
    strict_1.default.deepEqual(row.warnings, ['last_name_missing', 'unstructured_display_name_only']);
});
(0, node_test_1.default)('provider map projection excludes home address and raw location', () => {
    const row = (0, admin_operations_1.providerMapProjection)('p', { providerStatus: 'approved', documentsApproved: true, address: 'secret', location: { lat: 1, lng: 2 }, serviceAreaCentroid: { lat: 38.4, lng: 27.1 } });
    strict_1.default.equal('address' in row, false);
    strict_1.default.equal('location' in row, false);
    strict_1.default.equal(row.centroidLat, 38.4);
});
(0, node_test_1.default)('neighborhood and category filters are exact and normalized', () => {
    const row = (0, admin_operations_1.providerMapProjection)('p', { providerStatus: 'approved', documentsApproved: true, serviceCity: 'İzmir', serviceDistricts: ['Konak'], serviceNeighborhoods: ['Akıncı'], primaryCategory: 'Elektrik' });
    strict_1.default.equal((0, admin_operations_1.matchesProviderMapFilters)(row, { city: 'izmir', district: 'konak', neighborhood: 'akinci', category: 'elektrik' }), true);
});
(0, node_test_1.default)('provider map projection falls back to an approximate İzmir district centroid when no real centroid is on file', () => {
    const row = (0, admin_operations_1.providerMapProjection)('p', {
        providerStatus: 'approved',
        documentsApproved: true,
        serviceCity: 'İzmir',
        serviceDistricts: ['Konak'],
    });
    strict_1.default.equal(row.centroidLat, 38.42);
    strict_1.default.equal(row.centroidLng, 27.13);
});
(0, node_test_1.default)('provider map projection never fabricates a centroid outside the İzmir pilot market', () => {
    const row = (0, admin_operations_1.providerMapProjection)('p', {
        providerStatus: 'approved',
        documentsApproved: true,
        serviceCity: 'Ankara',
        serviceDistricts: ['Çankaya'],
    });
    strict_1.default.equal(row.centroidLat, null);
    strict_1.default.equal(row.centroidLng, null);
});
(0, node_test_1.default)('a real serviceAreaCentroid always takes priority over the district fallback', () => {
    const row = (0, admin_operations_1.providerMapProjection)('p', {
        providerStatus: 'approved',
        documentsApproved: true,
        serviceCity: 'İzmir',
        serviceDistricts: ['Konak'],
        serviceAreaCentroid: { lat: 38.41, lng: 27.14 },
    });
    strict_1.default.equal(row.centroidLat, 38.41);
    strict_1.default.equal(row.centroidLng, 27.14);
});
(0, node_test_1.default)('capacity eligibility uses activeJobCount against canonical capacity', () => {
    const eligible = (0, admin_operations_1.providerMapProjection)('eligible', {
        providerStatus: 'approved',
        documentsApproved: true,
        availableNow: true,
        maxConcurrentJobs: 2,
        activeJobCount: 1,
        primaryCategory: 'Elektrik',
    });
    const atCapacity = (0, admin_operations_1.providerMapProjection)('full-eq', {
        providerStatus: 'approved',
        documentsApproved: true,
        availableNow: true,
        maxConcurrentJobs: 2,
        activeJobCount: 2,
        primaryCategory: 'Elektrik',
    });
    const overCapacity = (0, admin_operations_1.providerMapProjection)('full-over', {
        providerStatus: 'approved',
        documentsApproved: true,
        availableNow: true,
        maxConcurrentJobs: 2,
        activeJobCount: 3,
        primaryCategory: 'Elektrik',
    });
    strict_1.default.equal((0, admin_operations_1.isProviderAtFullCapacity)(eligible), false);
    strict_1.default.equal((0, admin_operations_1.isProviderAtFullCapacity)(atCapacity), true);
    strict_1.default.equal((0, admin_operations_1.isProviderAtFullCapacity)(overCapacity), true);
    strict_1.default.equal((0, admin_operations_1.matchesProviderMapFilters)(eligible, { availableOnly: true }), true);
    strict_1.default.equal((0, admin_operations_1.matchesProviderMapFilters)(atCapacity, { availableOnly: true }), false);
    strict_1.default.equal((0, admin_operations_1.matchesProviderMapFilters)(overCapacity, { availableOnly: true }), false);
});
(0, node_test_1.default)('missing or invalid capacity follows safe eligibility policy', () => {
    strict_1.default.equal((0, admin_operations_1.resolveProviderCapacity)({}), 1);
    strict_1.default.equal((0, admin_operations_1.resolveProviderCapacity)({ maxConcurrentJobs: -3 }), 1);
    strict_1.default.equal((0, admin_operations_1.resolveProviderCapacity)({ maxConcurrentJobs: Number.NaN }), 1);
    const missingCapacity = (0, admin_operations_1.providerMapProjection)('missing', {
        providerStatus: 'approved',
        documentsApproved: true,
        availableNow: true,
        activeJobCount: 0,
    });
    const busyWithoutCapacity = (0, admin_operations_1.providerMapProjection)('busy', {
        providerStatus: 'approved',
        documentsApproved: true,
        availableNow: true,
        activeJobCount: 1,
    });
    strict_1.default.equal((0, admin_operations_1.isProviderAtFullCapacity)(missingCapacity), false);
    strict_1.default.equal((0, admin_operations_1.isProviderAtFullCapacity)(busyWithoutCapacity), true);
});
(0, node_test_1.default)('full-capacity emergency providers report FULL_CAPACITY exclusion reason', () => {
    const full = (0, admin_operations_1.providerMapProjection)('full', {
        providerStatus: 'approved',
        documentsApproved: true,
        availableNow: true,
        canReceiveEmergencyJobs: true,
        maxConcurrentJobs: 2,
        activeJobCount: 2,
        primaryCategory: 'Elektrik',
    });
    strict_1.default.equal((0, admin_operations_1.emergencyCapacityExclusionReason)(full, 'Elektrik'), 'FULL_CAPACITY');
});
(0, node_test_1.default)('emergency ranking excludes full providers and recalculates primary and backups', () => {
    const base = {
        providerStatus: 'approved',
        documentsValid: true,
        availableNow: true,
        emergencyCapable: true,
        primaryCategory: 'elektrik',
        serviceCategories: [],
        rating: 4,
        capacity: 2,
        capacityRemaining: 1,
        activeJobCount: 0,
        avgResponseMinutes: 15,
    };
    const ranked = (0, admin_operations_1.rankEmergencyCandidates)([
        { ...base, id: 'full', activeJobCount: 2, capacity: 2, capacityRemaining: 0, approximateDistanceKm: 0 },
        { ...base, id: 'primary', approximateDistanceKm: 1 },
        { ...base, id: 'backup1', approximateDistanceKm: 2 },
        { ...base, id: 'backup2', approximateDistanceKm: 3 },
        { ...base, id: 'suspended', providerStatus: 'suspended', approximateDistanceKm: 0 },
        { ...base, id: 'unavailable', availableNow: false, approximateDistanceKm: 0 },
    ], 'elektrik');
    strict_1.default.deepEqual(ranked.map((p) => p.id), ['primary', 'backup1', 'backup2']);
});
(0, node_test_1.default)('emergency ranking is deterministic and excludes unavailable or suspended', () => {
    const base = { providerStatus: 'approved', documentsValid: true, availableNow: true, emergencyCapable: true, primaryCategory: 'elektrik', serviceCategories: [], rating: 4, capacity: 2, capacityRemaining: 1, activeJobCount: 0, avgResponseMinutes: 15 };
    const ranked = (0, admin_operations_1.rankEmergencyCandidates)([
        { ...base, id: 'b', approximateDistanceKm: 2 },
        { ...base, id: 'a', approximateDistanceKm: 2 },
        { ...base, id: 'suspended', providerStatus: 'suspended', approximateDistanceKm: 0 },
        { ...base, id: 'unavailable', availableNow: false, approximateDistanceKm: 0 },
    ], 'elektrik');
    strict_1.default.deepEqual(ranked.map((p) => p.id), ['a', 'b']);
});
(0, node_test_1.default)('emergency invitation revalidates capacity server-side', () => {
    const projected = (0, admin_operations_1.providerMapProjection)('full', {
        providerStatus: 'approved',
        documentsApproved: true,
        availableNow: true,
        canReceiveEmergencyJobs: true,
        maxConcurrentJobs: 2,
        activeJobCount: 2,
        primaryCategory: 'Elektrik',
    });
    const job = { status: 'open', category: 'Elektrik' };
    strict_1.default.equal((0, admin_operations_1.emergencyInvitationEligibilityFailure)(projected, job, 'Elektrik', 1), 'FULL_CAPACITY');
    const eligible = (0, admin_operations_1.providerMapProjection)('eligible', {
        providerStatus: 'approved',
        documentsApproved: true,
        availableNow: true,
        canReceiveEmergencyJobs: true,
        maxConcurrentJobs: 2,
        activeJobCount: 0,
        primaryCategory: 'Elektrik',
    });
    strict_1.default.equal((0, admin_operations_1.emergencyInvitationEligibilityFailure)(eligible, job, 'Elektrik', 1), null);
});
(0, node_test_1.default)('provider becoming full after ranking cannot receive invitation', () => {
    const rankedSnapshot = (0, admin_operations_1.providerMapProjection)('p', {
        providerStatus: 'approved',
        documentsApproved: true,
        availableNow: true,
        canReceiveEmergencyJobs: true,
        maxConcurrentJobs: 2,
        activeJobCount: 0,
        primaryCategory: 'Elektrik',
    });
    strict_1.default.equal((0, admin_operations_1.emergencyInvitationEligibilityFailure)(rankedSnapshot, { status: 'open', category: 'Elektrik' }, 'Elektrik', 1), null);
    const fullAtInvite = (0, admin_operations_1.providerMapProjection)('p', {
        providerStatus: 'approved',
        documentsApproved: true,
        availableNow: true,
        canReceiveEmergencyJobs: true,
        maxConcurrentJobs: 2,
        activeJobCount: 2,
        primaryCategory: 'Elektrik',
    });
    strict_1.default.equal((0, admin_operations_1.emergencyInvitationEligibilityFailure)(fullAtInvite, { status: 'open', category: 'Elektrik' }, 'Elektrik', 1), 'FULL_CAPACITY');
});
(0, node_test_1.default)('trusted emergency and exact-location paths enforce audit and duplicate denial', () => {
    const source = (0, node_fs_1.readFileSync)('src/admin/admin_operations.ts', 'utf8');
    strict_1.default.match(source, /await assertAdminPermission\(request,/);
    strict_1.default.match(source, /if \(existing\.exists\).*already-exists/);
    strict_1.default.match(source, /action: 'emergency_invitation_sent'/);
    strict_1.default.match(source, /action: 'exact_operational_location_access'/);
    strict_1.default.match(source, /addressAccessEnabled !== true/);
    strict_1.default.match(source, /FULL_CAPACITY/);
});
(0, node_test_1.default)('map and search queries are bounded', () => {
    const source = (0, node_fs_1.readFileSync)('src/admin/admin_operations.ts', 'utf8');
    strict_1.default.match(source, /const MAX_QUERY_LIMIT = 100/);
    strict_1.default.match(source, /\.limit\(MAX_QUERY_LIMIT\)/);
    strict_1.default.match(source, /Math\.min\(Math\.max\(Number\(body\.limit/);
});
(0, node_test_1.default)('provider map and emergency candidates exclude other sandbox test runs', () => {
    strict_1.default.equal((0, admin_operations_1.matchesRequestedTestRun)({ testRunId: 'run-a' }, 'run-a'), true);
    strict_1.default.equal((0, admin_operations_1.matchesRequestedTestRun)({ activeSuperTestRunId: 'run-a' }, 'run-a'), true);
    strict_1.default.equal((0, admin_operations_1.matchesRequestedTestRun)({ testRunId: 'run-b' }, 'run-a'), false);
    strict_1.default.equal((0, admin_operations_1.matchesRequestedTestRun)({ isTestData: true }, 'run-a'), false);
});
// Regression: listAdminCustomersHandler used to query
// `.where('isTestData', '==', isTest)` directly against Firestore, which
// excludes documents where the field was never written at all — real
// customer accounts created before isTestData existed silently vanished
// from the "Müşteriler" CRM list. matchesEnvironmentScope treats a
// missing/false isTestData as live, matching the fallback convention used
// everywhere else (customerIdentityProjection, providerMapProjection).
(0, node_test_1.default)('matchesEnvironmentScope treats missing isTestData as live, not excluded', () => {
    strict_1.default.equal((0, admin_operations_1.matchesEnvironmentScope)({}, false), true);
    strict_1.default.equal((0, admin_operations_1.matchesEnvironmentScope)({ isTestData: false }, false), true);
    strict_1.default.equal((0, admin_operations_1.matchesEnvironmentScope)({ isTestData: true }, false), false);
    strict_1.default.equal((0, admin_operations_1.matchesEnvironmentScope)({}, true), false);
    strict_1.default.equal((0, admin_operations_1.matchesEnvironmentScope)({ isTestData: true }, true), true);
});
