import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HttpsError } from 'firebase-functions/v2/https';

import { withoutClosedPlaces } from './fixed_price_places';
import { assertServiceRequestAllowed, chosenDistricts, coverageOf, openedByPrices, openedByUsta, OpeningUsta } from './usta_opening';

/** Priced for the chosen districts and categories unless `priced` says otherwise. */
export function usta(over: Record<string, unknown> = {}): OpeningUsta {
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
  return { priced, ...user } as unknown as OpeningUsta;
}
const at = (district: string, categoryId = 'elektrik', city = 'İstanbul') => ({ city, district, categoryId });

describe('the districts an usta priced', () => {
  it('an usta without a price opens nothing', () => {
    const cell = coverageOf([usta({ priced: null })], at('Kadıköy'));
    assert.deepEqual([cell.priced, cell.ready, cell.open], [0, 0, false]);
  });

  it('the priced district counts, not the chosen one', () => {
    const priced = { city: 'İstanbul', districts: ['Fatih'], serviceIds: ['elektrik'] };
    assert.equal(coverageOf([usta({ priced })], at('Kadıköy')).open, false);
    assert.equal(coverageOf([usta({ priced })], at('Fatih')).open, true);
  });

  it('a price for one service does not open another the usta also offers', () => {
    const u = usta({ categoryIds: ['elektrik', 'montaj'], priced: { city: 'İstanbul', districts: ['Kadıköy'], serviceIds: ['montaj'] } });
    assert.equal(coverageOf([u], at('Kadıköy')).open, false);
    assert.equal(coverageOf([u], at('Kadıköy', 'montaj')).open, true);
  });

  it('one usta opens the priced district only, not the province', () => {
    assert.equal(coverageOf([usta()], at('Kadıköy')).open, true);
    assert.equal(coverageOf([usta()], at('Fatih')).open, false);
    assert.equal(coverageOf([usta()], at('Kadıköy', 'temizlik')).open, false);
  });

  it('the home district does not count next to chosen ones', () => {
    assert.deepEqual([...chosenDistricts(usta({ district: 'Şile' }))], ['İstanbul|Kadıköy']);
  });

  it('a province without a district opens nothing', () => {
    const u = usta({ serviceDistricts: [], serviceAreas: [] });
    assert.equal(chosenDistricts(u).size, 0);
  });

  it('old district names and missing Turkish letters are read as today', () => {
    const priced = openedByPrices(
      { ...usta(), userType: 'provider' },
      { city: 'ankara', prices: { avize_takma: 500 }, fees: { Kazan: 0 } },
      {},
      0,
    );
    assert.deepEqual(priced, { city: 'Ankara', districts: ['Kahramankazan'], serviceIds: ['elektrik'] });
    const u = usta({ priced });
    assert.equal(coverageOf([u], at('Kahramankazan', 'electric', 'ankara')).open, true);
  });

  it('the same district name in another province stays closed', () => {
    const u = usta({ serviceCity: 'İzmir', serviceDistricts: ['Kemalpaşa'], serviceAreas: [] });
    assert.equal(coverageOf([u], at('Kemalpaşa', 'elektrik', 'Artvin')).open, false);
  });
});

describe('who counts as an usta', () => {
  it('never a test account', () => {
    assert.equal(coverageOf([usta({ isTestAccount: true })], at('Kadıköy')).open, false);
  });

  it('not one who cannot bid: no IBAN, suspended, switched off', () => {
    const cell = coverageOf([usta({ financeComplete: false })], at('Kadıköy'));
    assert.deepEqual([cell.priced, cell.ready, cell.open], [1, 0, false]);
    assert.equal(coverageOf([usta({ providerStatus: 'suspended' })], at('Kadıköy')).open, false);
    assert.equal(coverageOf([usta({ isActive: false })], at('Kadıköy')).open, false);
  });

  it('work that needs a site visit also needs someone who does visits there', () => {
    const worker = usta({ categoryIds: ['tadilat'] });
    const visitor = usta({ uid: 'u2', categoryIds: [], isDiscoveryProvider: true });
    assert.equal(coverageOf([worker], at('Kadıköy', 'tadilat')).open, false);
    assert.equal(coverageOf([visitor], at('Kadıköy', 'tadilat')).open, false);
    assert.equal(coverageOf([worker, visitor], at('Kadıköy', 'tadilat')).open, true);
    assert.equal(coverageOf([usta()], { ...at('Kadıköy'), needsSiteVisit: true }).open, false);
  });

  it('licensed work never opens by itself', () => {
    assert.equal(coverageOf([usta({ categoryIds: ['pest_control'] })], at('Kadıköy', 'pest_control')).open, false);
  });
});

describe('the price list behind it', () => {
  const user = { ...usta(), userType: 'provider' };
  const list = { city: 'İstanbul', prices: { avize_takma: 500 }, fees: { Kadıköy: 100 } };
  const at60 = { confirmedAt: { toMillis: () => 0 } };
  const day = 24 * 60 * 60 * 1000;

  it('needs an approved usta, a job price and a district', () => {
    assert.deepEqual(openedByPrices(user, list, {}, 0)?.districts, ['Kadıköy']);
    assert.equal(openedByPrices(user, undefined, {}, 0), null);
    assert.equal(openedByPrices(user, { ...list, prices: {} }, {}, 0), null);
    assert.equal(openedByPrices(user, { ...list, fees: {} }, {}, 0), null);
    assert.equal(openedByPrices({ ...user, providerStatus: 'pending', isProviderApproved: false }, list, {}, 0), null);
    assert.equal(openedByPrices({ ...user, isActive: false }, list, {}, 0), null);
  });

  it('closes again when nobody confirmed it for 60 days', () => {
    assert.notEqual(openedByPrices(user, { ...list, ...at60 }, {}, 59 * day), null);
    assert.equal(openedByPrices(user, { ...list, ...at60 }, {}, 61 * day), null);
  });

  it('leaves out a place staff closed', () => {
    assert.deepEqual(openedByPrices(user, list, { closedPlaces: ['İstanbul|Kadıköy'] }, 0)?.districts, []);
    assert.deepEqual(withoutClosedPlaces({ closedPlaces: ['İstanbul|Fatih'] }, 'İstanbul', ['Fatih', 'Kadıköy']), ['Kadıköy']);
    assert.deepEqual(withoutClosedPlaces({ closedPlaces: ['İstanbul'] }, 'İstanbul', ['Kadıköy']), []);
  });
});

describe('the gate', () => {
  const load = (enabled: boolean) => async () => ({ enabled, ustas: enabled ? [usta()] : [] });

  it('is off until the switch is on, and a category closed by hand stays closed', async () => {
    assert.equal(await openedByUsta(at('Kadıköy'), load(false)), false);
    assert.equal(await openedByUsta(at('Kadıköy'), load(true)), true);
    assert.equal(await openedByUsta({ ...at('Kadıköy'), categoryOverrides: { elektrik: false } }, load(true)), false);
  });

  it('a failed read closes', async () => {
    const broken = async () => { throw new Error('offline'); };
    assert.equal(await openedByUsta(at('Kadıköy'), broken), false);
  });

  const refuse = (overrides = {}) => async () => {
    throw new HttpsError('failed-precondition', 'kapalı', { categoryOverrides: overrides });
  };
  const opened = (query: Parameters<typeof openedByUsta>[0]) => openedByUsta(query, load(true));
  const place = { ...at('Kadıköy'), action: 'normal_job' as const, environment: 'live' as const };

  it('lets an ordinary live request through where an usta is', async () => {
    const result = await assertServiceRequestAllowed(place, { assertMarket: refuse(), opened });
    assert.equal(result.openedByUsta, true);
  });

  it('keeps everything else closed', async () => {
    const closed = [
      { ...place, district: 'Fatih' },
      { ...place, action: 'emergency_job' as const },
      { ...place, environment: 'sandbox' as const },
    ];
    for (const params of closed) {
      await assert.rejects(assertServiceRequestAllowed(params, { assertMarket: refuse(), opened }), /kapalı/);
    }
    await assert.rejects(
      assertServiceRequestAllowed(place, { assertMarket: refuse({ elektrik: false }), opened }),
      /kapalı/,
    );
  });

  it('changes nothing where staff opened the district', async () => {
    const result = await assertServiceRequestAllowed(place, {
      assertMarket: async () => ({ categoryOverrides: { elektrik: true } }),
      opened,
    });
    assert.deepEqual(result, { categoryOverrides: { elektrik: true }, openedByUsta: false });
  });
});
