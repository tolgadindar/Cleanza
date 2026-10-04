import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  customerIdentityProjection,
  emergencyCapacityExclusionReason,
  emergencyInvitationEligibilityFailure,
  isProviderAtFullCapacity,
  matchesEnvironmentScope,
  matchesProviderMapFilters,
  matchesRequestedTestRun,
  normalizeTurkishSearch,
  providerMapProjection,
  rankEmergencyCandidates,
  resolveProviderCapacity,
} from './admin_operations';

test('customer names remain exact while Turkish search is normalized', () => {
  const row = customerIdentityProjection('u', { firstName: 'İlknur', lastName: 'Işık', isTestData: true });
  assert.equal(row.firstName, 'İlknur');
  assert.equal(row.lastName, 'Işık');
  assert.equal(row.fullName, 'İlknur Işık');
  assert.equal(normalizeTurkishSearch('  İLKNUR   IŞIK '), 'ilknur isik');
});

test('missing surname is warned and never fabricated', () => {
  const row = customerIdentityProjection('u', { firstName: 'Ayşe', displayName: 'Ayşe', isTestData: true });
  assert.equal(row.lastName, '');
  assert.deepEqual(row.warnings, ['last_name_missing', 'unstructured_display_name_only']);
});

test('provider map projection excludes home address and raw location', () => {
  const row = providerMapProjection('p', { providerStatus: 'approved', documentsApproved: true, address: 'secret', location: { lat: 1, lng: 2 }, serviceAreaCentroid: { lat: 38.4, lng: 27.1 } });
  assert.equal('address' in row, false);
  assert.equal('location' in row, false);
  assert.equal(row.centroidLat, 38.4);
});

test('neighborhood and category filters are exact and normalized', () => {
  const row = providerMapProjection('p', { providerStatus: 'approved', documentsApproved: true, serviceCity: 'İzmir', serviceDistricts: ['Konak'], serviceNeighborhoods: ['Akıncı'], primaryCategory: 'Elektrik' });
  assert.equal(matchesProviderMapFilters(row, { city: 'izmir', district: 'konak', neighborhood: 'akinci', category: 'elektrik' }), true);
});

test('provider map projection falls back to an approximate İzmir district centroid when no real centroid is on file', () => {
  const row = providerMapProjection('p', {
    providerStatus: 'approved',
    documentsApproved: true,
    serviceCity: 'İzmir',
    serviceDistricts: ['Konak'],
  });
  assert.equal(row.centroidLat, 38.42);
  assert.equal(row.centroidLng, 27.13);
});

test('provider map projection never fabricates a centroid outside the İzmir pilot market', () => {
  const row = providerMapProjection('p', {
    providerStatus: 'approved',
    documentsApproved: true,
    serviceCity: 'Ankara',
    serviceDistricts: ['Çankaya'],
  });
  assert.equal(row.centroidLat, null);
  assert.equal(row.centroidLng, null);
});

test('a real serviceAreaCentroid always takes priority over the district fallback', () => {
  const row = providerMapProjection('p', {
    providerStatus: 'approved',
    documentsApproved: true,
    serviceCity: 'İzmir',
    serviceDistricts: ['Konak'],
    serviceAreaCentroid: { lat: 38.41, lng: 27.14 },
  });
  assert.equal(row.centroidLat, 38.41);
  assert.equal(row.centroidLng, 27.14);
});

test('capacity eligibility uses activeJobCount against canonical capacity', () => {
  const eligible = providerMapProjection('eligible', {
    providerStatus: 'approved',
    documentsApproved: true,
    availableNow: true,
    maxConcurrentJobs: 2,
    activeJobCount: 1,
    primaryCategory: 'Elektrik',
  });
  const atCapacity = providerMapProjection('full-eq', {
    providerStatus: 'approved',
    documentsApproved: true,
    availableNow: true,
    maxConcurrentJobs: 2,
    activeJobCount: 2,
    primaryCategory: 'Elektrik',
  });
  const overCapacity = providerMapProjection('full-over', {
    providerStatus: 'approved',
    documentsApproved: true,
    availableNow: true,
    maxConcurrentJobs: 2,
    activeJobCount: 3,
    primaryCategory: 'Elektrik',
  });
  assert.equal(isProviderAtFullCapacity(eligible), false);
  assert.equal(isProviderAtFullCapacity(atCapacity), true);
  assert.equal(isProviderAtFullCapacity(overCapacity), true);
  assert.equal(matchesProviderMapFilters(eligible, { availableOnly: true }), true);
  assert.equal(matchesProviderMapFilters(atCapacity, { availableOnly: true }), false);
  assert.equal(matchesProviderMapFilters(overCapacity, { availableOnly: true }), false);
});

test('missing or invalid capacity follows safe eligibility policy', () => {
  assert.equal(resolveProviderCapacity({}), 1);
  assert.equal(resolveProviderCapacity({ maxConcurrentJobs: -3 }), 1);
  assert.equal(resolveProviderCapacity({ maxConcurrentJobs: Number.NaN }), 1);
  const missingCapacity = providerMapProjection('missing', {
    providerStatus: 'approved',
    documentsApproved: true,
    availableNow: true,
    activeJobCount: 0,
  });
  const busyWithoutCapacity = providerMapProjection('busy', {
    providerStatus: 'approved',
    documentsApproved: true,
    availableNow: true,
    activeJobCount: 1,
  });
  assert.equal(isProviderAtFullCapacity(missingCapacity), false);
  assert.equal(isProviderAtFullCapacity(busyWithoutCapacity), true);
});

test('full-capacity emergency providers report FULL_CAPACITY exclusion reason', () => {
  const full = providerMapProjection('full', {
    providerStatus: 'approved',
    documentsApproved: true,
    availableNow: true,
    canReceiveEmergencyJobs: true,
    maxConcurrentJobs: 2,
    activeJobCount: 2,
    primaryCategory: 'Elektrik',
  });
  assert.equal(emergencyCapacityExclusionReason(full, 'Elektrik'), 'FULL_CAPACITY');
});

test('emergency ranking excludes full providers and recalculates primary and backups', () => {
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
  const ranked = rankEmergencyCandidates([
    { ...base, id: 'full', activeJobCount: 2, capacity: 2, capacityRemaining: 0, approximateDistanceKm: 0 },
    { ...base, id: 'primary', approximateDistanceKm: 1 },
    { ...base, id: 'backup1', approximateDistanceKm: 2 },
    { ...base, id: 'backup2', approximateDistanceKm: 3 },
    { ...base, id: 'suspended', providerStatus: 'suspended', approximateDistanceKm: 0 },
    { ...base, id: 'unavailable', availableNow: false, approximateDistanceKm: 0 },
  ], 'elektrik');
  assert.deepEqual(ranked.map((p) => p.id), ['primary', 'backup1', 'backup2']);
});

test('emergency ranking is deterministic and excludes unavailable or suspended', () => {
  const base = { providerStatus: 'approved', documentsValid: true, availableNow: true, emergencyCapable: true, primaryCategory: 'elektrik', serviceCategories: [], rating: 4, capacity: 2, capacityRemaining: 1, activeJobCount: 0, avgResponseMinutes: 15 };
  const ranked = rankEmergencyCandidates([
    { ...base, id: 'b', approximateDistanceKm: 2 },
    { ...base, id: 'a', approximateDistanceKm: 2 },
    { ...base, id: 'suspended', providerStatus: 'suspended', approximateDistanceKm: 0 },
    { ...base, id: 'unavailable', availableNow: false, approximateDistanceKm: 0 },
  ], 'elektrik');
  assert.deepEqual(ranked.map((p) => p.id), ['a', 'b']);
});

test('emergency invitation revalidates capacity server-side', () => {
  const projected = providerMapProjection('full', {
    providerStatus: 'approved',
    documentsApproved: true,
    availableNow: true,
    canReceiveEmergencyJobs: true,
    maxConcurrentJobs: 2,
    activeJobCount: 2,
    primaryCategory: 'Elektrik',
  });
  const job = { status: 'open', category: 'Elektrik' };
  assert.equal(emergencyInvitationEligibilityFailure(projected, job, 'Elektrik', 1), 'FULL_CAPACITY');
  const eligible = providerMapProjection('eligible', {
    providerStatus: 'approved',
    documentsApproved: true,
    availableNow: true,
    canReceiveEmergencyJobs: true,
    maxConcurrentJobs: 2,
    activeJobCount: 0,
    primaryCategory: 'Elektrik',
  });
  assert.equal(emergencyInvitationEligibilityFailure(eligible, job, 'Elektrik', 1), null);
});

test('provider becoming full after ranking cannot receive invitation', () => {
  const rankedSnapshot = providerMapProjection('p', {
    providerStatus: 'approved',
    documentsApproved: true,
    availableNow: true,
    canReceiveEmergencyJobs: true,
    maxConcurrentJobs: 2,
    activeJobCount: 0,
    primaryCategory: 'Elektrik',
  });
  assert.equal(emergencyInvitationEligibilityFailure(rankedSnapshot, { status: 'open', category: 'Elektrik' }, 'Elektrik', 1), null);
  const fullAtInvite = providerMapProjection('p', {
    providerStatus: 'approved',
    documentsApproved: true,
    availableNow: true,
    canReceiveEmergencyJobs: true,
    maxConcurrentJobs: 2,
    activeJobCount: 2,
    primaryCategory: 'Elektrik',
  });
  assert.equal(emergencyInvitationEligibilityFailure(fullAtInvite, { status: 'open', category: 'Elektrik' }, 'Elektrik', 1), 'FULL_CAPACITY');
});

test('trusted emergency and exact-location paths enforce audit and duplicate denial', () => {
  const source = readFileSync('src/admin/admin_operations.ts', 'utf8');
  assert.match(source, /await assertAdminPermission\(request,/);
  assert.match(source, /if \(existing\.exists\).*already-exists/);
  assert.match(source, /action: 'emergency_invitation_sent'/);
  assert.match(source, /action: 'exact_operational_location_access'/);
  assert.match(source, /addressAccessEnabled !== true/);
  assert.match(source, /FULL_CAPACITY/);
});

test('map and search queries are bounded', () => {
  const source = readFileSync('src/admin/admin_operations.ts', 'utf8');
  assert.match(source, /const MAX_QUERY_LIMIT = 100/);
  assert.match(source, /\.limit\(MAX_QUERY_LIMIT\)/);
  assert.match(source, /Math\.min\(Math\.max\(Number\(body\.limit/);
});

test('provider map and emergency candidates exclude other sandbox test runs', () => {
  assert.equal(matchesRequestedTestRun({ testRunId: 'run-a' }, 'run-a'), true);
  assert.equal(matchesRequestedTestRun({ activeSuperTestRunId: 'run-a' }, 'run-a'), true);
  assert.equal(matchesRequestedTestRun({ testRunId: 'run-b' }, 'run-a'), false);
  assert.equal(matchesRequestedTestRun({ isTestData: true }, 'run-a'), false);
});

// Regression: listAdminCustomersHandler used to query
// `.where('isTestData', '==', isTest)` directly against Firestore, which
// excludes documents where the field was never written at all — real
// customer accounts created before isTestData existed silently vanished
// from the "Müşteriler" CRM list. matchesEnvironmentScope treats a
// missing/false isTestData as live, matching the fallback convention used
// everywhere else (customerIdentityProjection, providerMapProjection).
test('matchesEnvironmentScope treats missing isTestData as live, not excluded', () => {
  assert.equal(matchesEnvironmentScope({}, false), true);
  assert.equal(matchesEnvironmentScope({ isTestData: false }, false), true);
  assert.equal(matchesEnvironmentScope({ isTestData: true }, false), false);
  assert.equal(matchesEnvironmentScope({}, true), false);
  assert.equal(matchesEnvironmentScope({ isTestData: true }, true), true);
});
