import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { OpeningUsta } from '../marketplace/usta_opening';
import { buildAdMap, compareAdMaps, demandOf, formatAdMap, mustStopSomething, onlyReachable } from './ad_coverage_report';

function usta(uid: string, over: Record<string, unknown> = {}): OpeningUsta {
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
  return { priced, ...user } as unknown as OpeningUsta;
}
const bursa = (rows: ReturnType<typeof buildAdMap>) => rows.find((r) => r.city === 'Bursa' && r.categoryId === 'elektrik');
const two = [usta('a'), usta('b', { serviceDistricts: ['Osmangazi'] })];

describe('where an ad may run', () => {
  it('needs two different ustas in the province', () => {
    assert.equal(bursa(buildAdMap([usta('a')]))?.why, 'one_usta');
    const row = bursa(buildAdMap(two));
    assert.equal(row?.ads, true);
    assert.deepEqual(row?.districts, ['Nilüfer', 'Osmangazi']);
  });

  it('counts neither test accounts nor ustas who cannot bid yet', () => {
    const row = bursa(buildAdMap([usta('a'), usta('t', { isTestAccount: true }), usta('c', { financeComplete: false })]));
    assert.deepEqual([row?.ready, row?.waitingForFinance, row?.ads], [1, 1, false]);
    assert.equal(bursa(buildAdMap([usta('c', { financeComplete: false })]))?.why, 'no_ready_usta');
  });

  it('an usta without a price is named, and brings no ad', () => {
    const row = bursa(buildAdMap([usta('a', { priced: null }), usta('b', { priced: null })]));
    assert.deepEqual([row?.why, row?.ready, row?.waitingForPrice, row?.ads], ['no_price', 0, 2, false]);
    const mixed = bursa(buildAdMap([usta('a'), usta('b', { priced: null })]));
    assert.deepEqual([mixed?.why, mixed?.waitingForPrice], ['one_usta', 1]);
  });

  it('says why work with a site visit or a licence is left out', () => {
    const why = (categoryId: string) =>
      buildAdMap([usta('a', { categoryIds: [categoryId] }), usta('b', { categoryIds: [categoryId] })])[0].why;
    assert.equal(why('tadilat'), 'no_site_visit');
    assert.equal(why('pest_control'), 'by_hand');
  });

  it('stops where most requests stay without an offer', () => {
    const now = Date.parse('2027-01-20T09:00:00Z');
    const job = (daysAgo: number, over = {}) => ({
      city: 'Bursa',
      categoryId: 'elektrik',
      createdAt: { toMillis: () => now - daysAgo * 86_400_000 },
      ...over,
    });
    const demand = demandOf([job(3), job(4), job(5, { offerCount: 2 }), job(1), job(6, { isTestData: true })], now);
    assert.deepEqual(demand, [{ city: 'Bursa', categoryId: 'elektrik', requests: 4, unanswered: 2 }]);
    assert.equal(bursa(buildAdMap(two, demand))?.why, 'unanswered');
  });

  it('while the switch is off, only provinces opened by hand are listed', () => {
    const rows = buildAdMap(two);
    assert.equal(onlyReachable(rows, false, (city) => city === 'İzmir').length, 0);
    assert.equal(onlyReachable(rows, true, () => false).length, rows.length);
  });
});

describe('what changed since the last mail', () => {
  const saved = [{ city: 'Bursa', categoryId: 'elektrik', districts: ['Nilüfer', 'Osmangazi'] }];

  it('an usta who left takes the district, or the whole ad, down', () => {
    const three = [...two, usta('c')];
    assert.equal(mustStopSomething(compareAdMaps(saved, buildAdMap(three))), false);
    const lost = compareAdMaps(saved, buildAdMap([usta('a'), usta('c')]));
    assert.deepEqual(lost.lostDistricts[0].districts, ['Osmangazi']);
    const gone = compareAdMaps(saved, buildAdMap([usta('a')]));
    assert.equal(gone.stopped.length, 1);
    const mail = formatAdMap({ rows: [], change: gone, applications: {}, openingOn: true, dateLabel: '4.01.2027' });
    assert.match(mail.subject, /durdurulacak yer var/);
    assert.match(mail.body, /HEMEN DURDUR\n- Bursa, Elektrik/);
  });

  it('a new place is offered, never started', () => {
    const change = compareAdMaps([], buildAdMap(two));
    assert.equal(change.started.length, 1);
    assert.equal(mustStopSomething(change), false);
  });
});
