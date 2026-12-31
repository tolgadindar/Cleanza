import assert from 'node:assert/strict';
import test from 'node:test';
import { activeTravelCity, isActiveProvider, isEligibleNormalProvider, providerCoversLocation, providerHasAnyCategory, providerMayWorkAt } from './provider_match_helpers';

test('isActiveProvider: an approved provider that never set isActive stays active (regression: live provider-not-approved false rejection)', () => {
  // Reproduces the exact production diagnostic: providerStatus='approved',
  // status='approved', isActive=undefined (field never set). The old code
  // (`parseTruthy(provider.isActive) === false`) treated "missing" the same
  // as "explicitly false" and rejected every provider that predates this
  // field — blocking all real offer submissions.
  const result = isActiveProvider({
    uid: 'p1',
    providerStatus: 'approved',
    status: 'approved',
    isProviderApproved: true,
  });
  assert.equal(result, true);
});

test('isActiveProvider: explicit isActive=false still deactivates', () => {
  const result = isActiveProvider({
    uid: 'p1',
    providerStatus: 'approved',
    isProviderApproved: true,
    isActive: false,
  });
  assert.equal(result, false);
});

test('isActiveProvider: status=suspended still deactivates regardless of isActive', () => {
  const result = isActiveProvider({
    uid: 'p1',
    providerStatus: 'approved',
    isProviderApproved: true,
    status: 'suspended',
    isActive: true,
  });
  assert.equal(result, false);
});

test('isActiveProvider: explicit isActive=true stays active', () => {
  const result = isActiveProvider({
    uid: 'p1',
    providerStatus: 'approved',
    isProviderApproved: true,
    isActive: true,
  });
  assert.equal(result, true);
});

test('isEligibleNormalProvider: full live-production shape (approved, documents/interview confirmed, isActive unset) is eligible', () => {
  const result = isEligibleNormalProvider({
    uid: 'p1',
    providerStatus: 'approved',
    isProviderApproved: true,
    interviewCompleted: true,
    documentsApproved: true,
  });
  assert.equal(result, true);
});

test('providerCoversLocation: city-wide coverage — a provider registered for one district covers a job in a different district of the same city (early-stage low usta density)', () => {
  const result = providerCoversLocation(
    { uid: 'p1', serviceCity: 'İzmir', serviceDistricts: ['Bornova'] },
    { city: 'İzmir', district: 'Konak', neighborhood: 'Kahramanlar' },
  );
  assert.equal(result, true);
});

test('providerCoversLocation: an İstanbul/Fatih usta does not cover the Fatih neighborhood of İzmir', () => {
  const usta = { uid: 'p1', serviceCity: 'İstanbul', serviceDistricts: ['Fatih'], serviceAreas: ['İstanbul/Fatih'] };
  assert.equal(providerCoversLocation(usta, { city: 'İzmir', district: 'Gaziemir', neighborhood: 'Fatih' }), false);
  assert.equal(providerCoversLocation(usta, { city: 'İstanbul', district: 'Kadıköy', neighborhood: 'Moda' }), true);
});

test('providerCoversLocation: areas without a province still match by their label', () => {
  const usta = { uid: 'p1', serviceAreas: ['Alsancak'] };
  assert.equal(providerCoversLocation(usta, { city: 'İzmir', district: 'Konak', neighborhood: 'Alsancak' }), true);
});

test('providerCoversLocation: still rejects a job in a different city', () => {
  const result = providerCoversLocation(
    { uid: 'p1', serviceCity: 'İzmir', serviceDistricts: ['Konak'] },
    { city: 'Ankara', district: 'Çankaya', neighborhood: '' },
  );
  assert.equal(result, false);
});

test('providerHasAnyCategory: matches display names and ids through canonical keys (CRM Toplu Mesaj category filter)', () => {
  assert.equal(providerHasAnyCategory({ uid: 'a', primaryCategory: 'Su Arıtma' }, ['su_aritma']), true);
  assert.equal(providerHasAnyCategory({ uid: 'b', primaryCategory: 'Kombi ve Klima' }, ['klima']), true);
  assert.equal(providerHasAnyCategory({ uid: 'c', serviceCategories: ['Boya/Badana', 'Elektrik'] }, ['elektrik']), true);
  assert.equal(providerHasAnyCategory({ uid: 'd', serviceIds: ['su_tesisati'] }, ['beyaz_esya', 'su_tesisati']), true);
});

test('providerHasAnyCategory: exact only — no substring spill-over, empty filter matches nobody', () => {
  assert.equal(providerHasAnyCategory({ uid: 'e', primaryCategory: 'Su Tesisatı' }, ['su_aritma']), false);
  assert.equal(providerHasAnyCategory({ uid: 'f', primaryCategory: 'Tadilat' }, ['banyo_tadilati']), false);
  assert.equal(providerHasAnyCategory({ uid: 'g', primaryCategory: 'Boya/Badana' }, ['elektrik']), false);
  assert.equal(providerHasAnyCategory({ uid: 'h' }, ['elektrik']), false);
  assert.equal(providerHasAnyCategory({ uid: 'i', primaryCategory: 'Elektrik' }, []), false);
});

test('travel province: opens one province for 7 days and nothing else', () => {
  const now = 1_800_000_000_000;
  const day = 86_400_000;
  const usta = (at: number, travelCity: unknown = 'Ankara') => ({
    uid: 'p1',
    serviceCity: 'İzmir',
    travelCity,
    travelCityAt: { toMillis: () => at },
  });
  const ankara = { city: 'Ankara', district: 'Çankaya' };
  assert.equal(providerMayWorkAt({ uid: 'p1', serviceCity: 'İzmir' }, ankara, now), false);
  assert.equal(providerMayWorkAt(usta(now - day), ankara, now), true);
  assert.equal(providerMayWorkAt(usta(now - day), { city: 'İzmir', district: 'Konak' }, now), true);
  assert.equal(providerMayWorkAt(usta(now - day), { city: 'İstanbul', district: 'Kadıköy' }, now), false);
  // Over, written ahead of time, or not a province.
  assert.equal(activeTravelCity(usta(now - 7 * day), now), null);
  assert.equal(activeTravelCity(usta(now + day), now), null);
  assert.equal(activeTravelCity(usta(now, 'Her yer'), now), null);
  assert.equal(activeTravelCity({ uid: 'p1', travelCity: 'Ankara' }, now), null);
  // Customers of Ankara do not get a service because an usta is visiting.
  assert.equal(providerCoversLocation(usta(now - day), ankara), false);
});

test('districts of the same name in two provinces never match each other', () => {
  const usta = (city: string, district: string) => ({
    uid: 'p1', serviceCity: city, serviceDistricts: [district], district, serviceAreas: [`${city}/${district}`],
  });
  for (const [home, other, district] of [
    ['Kastamonu', 'Rize', 'Merkez'],
    ['Artvin', 'İzmir', 'Kemalpaşa'],
    ['Zonguldak', 'Konya', 'Ereğli'],
    ['Van', 'Balıkesir', 'Edremit'],
  ]) {
    assert.equal(providerCoversLocation(usta(home, district), { city: home, district }), true);
    assert.equal(providerCoversLocation(usta(home, district), { city: other, district }), false);
  }
});
