import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HttpsError } from 'firebase-functions/v2/https';

import { assertServiceRequestAllowed, chosenDistricts, coverageOf, openedByUsta, OpeningUsta } from './usta_opening';

export function usta(over: Record<string, unknown> = {}): OpeningUsta {
  return {
    uid: 'u1',
    providerStatus: 'approved',
    isProviderApproved: true,
    serviceCity: 'İstanbul',
    serviceDistricts: ['Kadıköy'],
    serviceAreas: ['İstanbul/Kadıköy'],
    categoryIds: ['elektrik'],
    financeComplete: true,
    ...over,
  } as OpeningUsta;
}
const at = (district: string, categoryId = 'elektrik', city = 'İstanbul') => ({ city, district, categoryId });

describe('the districts an usta chose', () => {
  it('one usta opens the chosen district only, not the province', () => {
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
    const u = usta({ serviceCity: 'Ankara', serviceDistricts: ['Kazan'], serviceAreas: [] });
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
    assert.deepEqual([cell.approved, cell.ready, cell.open], [1, 0, false]);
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
