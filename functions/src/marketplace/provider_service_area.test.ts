import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

type Doc = Record<string, unknown>;
const DELETE = Symbol('delete');
const store = new Map<string, Doc>();
const ref = (path: string) => ({ path, get: async () => ({ id: path.split('/')[1], data: () => store.get(path) }) });
const write = (path: string, data: Doc, merge: boolean) => {
  const next: Doc = merge ? { ...store.get(path) } : {};
  for (const [key, value] of Object.entries(data)) {
    if (value === DELETE) delete next[key];
    else next[key] = value;
  }
  store.set(path, next);
};
const now = { toMillis: () => 1000 };
const alerts: string[] = [];
const notices: { uid: string; title: string; body: string }[] = [];
const audits: Doc[] = [];
let staffMay = true;
/* eslint-disable @typescript-eslint/no-var-requires */
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFirestore = () => ({
  collection: (name: string) => ({
    doc: (id: string) => ref(`${name}/${id}`),
    where: (field: string, _op: string, value: unknown) => ({
      get: async () => ({
        docs: [...store.entries()]
          .filter(([path, data]) => path.startsWith(`${name}/`) && data[field] === value)
          .map(([path, data]) => ({ id: path.split('/')[1], data: () => data })),
      }),
    }),
  }),
  runTransaction: async (work: (tx: unknown) => Promise<unknown>) => {
    // Like the real one: every read before the first write, writes all or nothing.
    const writes: (() => void)[] = [];
    const result = await work({
      get: (r: { get: () => Promise<unknown> }) => {
        assert.equal(writes.length, 0, 'read after write');
        return r.get();
      },
      set: (r: { path: string }, data: Doc) => void writes.push(() => write(r.path, data, false)),
      update: (r: { path: string }, data: Doc) => void writes.push(() => write(r.path, data, true)),
    });
    writes.forEach((run) => run());
    return result;
  },
});
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => now, delete: () => DELETE });
require('../security/abuse_rate_limit').assertUserRateLimit = async () => undefined;
require('../notifications/staff_alert').notifyStaffOfEvent = async (_t: string, body: string) => void alerts.push(body);
require('../notifications/notification_engine').createNotificationForUser = async (
  uid: string,
  _event: string,
  payload: { title: string; body: string },
) => void notices.push({ uid, ...payload });
const staff = require('../admin/staff_permissions');
staff.loadStaffContext = async () => ({ uid: 'ekip1' });
staff.assertStaffPermission = (_ctx: unknown, scope: string) => {
  if (!staffMay || scope !== 'providers.approve') throw new Error('yetki yok');
};
staff.writeStaffAudit = async (row: Doc) => void audits.push(row);
const { providerServiceAreaHandler, reviewProviderServiceAreaHandler } =
  require('./provider_service_area') as typeof import('./provider_service_area');
const { providerMayWorkAt } = require('./provider_match_helpers') as typeof import('./provider_match_helpers');
/* eslint-enable @typescript-eslint/no-var-requires */

const approved: Doc = {
  displayName: 'Ali Usta',
  providerStatus: 'approved',
  isProviderApproved: true,
  rating: 4.8,
  serviceCity: 'İzmir',
  serviceDistricts: ['Konak', 'Buca'],
  serviceAreas: ['İzmir/Konak', 'İzmir/Buca'],
  serviceNeighborhoods: ['Alsancak'],
  approvedDistricts: ['Konak'],
};
const usta = (data: Doc, uid: string | null = 'usta1') =>
  providerServiceAreaHandler({ auth: uid ? { uid } : undefined, data } as never);
const save = (city: string, districts: unknown[]) => usta({ action: 'save', city, districts });
const team = (data: Doc) => reviewProviderServiceAreaHandler({ auth: { uid: 'ekip1' }, data } as never);
const user = () => store.get('users/usta1')!;
const matches = (city: string) => providerMayWorkAt({ uid: 'usta1', ...user() }, { city, district: 'X' });

beforeEach(() => {
  store.clear();
  alerts.length = notices.length = audits.length = 0;
  staffMay = true;
  store.set('users/usta1', { ...approved });
  store.set('providerFixedPrices/usta1', { city: 'İzmir', prices: { sifon: 500 }, fees: { Konak: 100 }, districts: ['Konak'] });
});

test('other districts of the same province are saved at once and touch nothing else', async () => {
  assert.deepEqual(await save('İzmir', ['Bornova', 'Konak', 'Konak']), { status: 'saved', request: null });
  const { approvedDistricts: _, ...rest } = approved;
  assert.deepEqual(user(), {
    ...rest,
    serviceDistricts: ['Bornova', 'Konak'],
    serviceAreas: ['İzmir/Bornova', 'İzmir/Konak'],
    updatedAt: now,
  });
  assert.deepEqual(store.get('providerFixedPrices/usta1')!.fees, { Konak: 100 });
  assert.deepEqual([alerts, audits], [[], []]);
});

test('the second copy in providers follows, and is never created', async () => {
  await save('İzmir', ['Urla']);
  assert.equal(store.has('providers/usta1'), false);
  store.set('providers/usta1', { canBid: true, serviceCity: 'İzmir', serviceDistricts: ['Konak'], districts: ['Konak'], serviceNeighborhoods: ['Alsancak'] });
  await save('İzmir', ['Buca', 'Konak']);
  const copy = () => store.get('providers/usta1')!;
  assert.deepEqual([copy().serviceDistricts, copy().canBid, 'districts' in copy()], [['Buca', 'Konak'], true, false]);
  await team({ action: 'set', providerId: 'usta1', city: 'Ankara', districts: ['Mamak'], reason: 'Usta telefonda istedi' });
  assert.deepEqual([copy().serviceCity, copy().serviceAreas, copy().serviceNeighborhoods], ['Ankara', ['Ankara/Mamak'], []]);
});

test('refuses districts of another province, none, or more than five', async () => {
  await assert.rejects(save('İzmir', ['Çankaya']), /böyle bir ilçe yok: Çankaya/);
  await assert.rejects(save('Ankara', ['Kadıköy']), /Ankara ilinde/);
  await assert.rejects(save('İstanbul', ['Keçiören']), /İstanbul ilinde/);
  await assert.rejects(save('Atlantis', ['Konak']), /ilini seçin/);
  await assert.rejects(save('İzmir', []), /En az 1/);
  await assert.rejects(save('İzmir', ['Konak', 'Buca', 'Bornova', 'Urla', 'Foça', 'Tire']), /En fazla 5/);
  assert.deepEqual(user(), approved);
});

test('another province changes nothing until the team approves', async () => {
  const asked = await save('İstanbul', ['Kadıköy', 'Şişli']);
  assert.deepEqual(asked, {
    status: 'requested',
    request: { city: 'İstanbul', districts: ['Kadıköy', 'Şişli'], requestedAtMs: 1000 },
  });
  assert.deepEqual(user(), approved);
  assert.equal(matches('İstanbul'), false);
  assert.match(alerts[0], /Ali Usta: İzmir yerine İstanbul \(Kadıköy, Şişli\)/);
  // The same request again, or other districts of it, does not alert the team again.
  await save('İstanbul', ['Şişli', 'Kadıköy']);
  await save('İstanbul', ['Kadıköy']);
  assert.equal(alerts.length, 1);
  // New districts at home leave it open.
  assert.equal(((await save('İzmir', ['Urla'])) as { request: Doc }).request.city, 'İstanbul');

  const list = (await team({ action: 'list' })) as { requests: Doc[] };
  assert.deepEqual(list.requests.map((r) => [r.providerId, r.currentCity, r.city]), [['usta1', 'İzmir', 'İstanbul']]);
  await assert.rejects(
    team({ action: 'approve', providerId: 'usta1', city: 'İstanbul', districts: ['Kadıköy', 'Şişli'] }),
    /Talep bu arada değişti/,
  );
  await team({ action: 'approve', providerId: 'usta1', city: 'İstanbul', districts: ['Kadıköy'] });
  assert.deepEqual(
    [user().serviceCity, user().serviceDistricts, user().serviceAreas, user().serviceNeighborhoods],
    ['İstanbul', ['Kadıköy'], ['İstanbul/Kadıköy'], []],
  );
  assert.deepEqual([user().providerStatus, user().rating], ['approved', 4.8]);
  assert.deepEqual([matches('İstanbul'), matches('İzmir'), matches('Ankara')], [true, false, false]);
  // Job prices stay, the fees of the old province go; both are kept on the audit row.
  const { city, prices, fees, districts } = store.get('providerFixedPrices/usta1')!;
  assert.deepEqual([city, prices, fees, districts], ['İstanbul', { sifon: 500 }, {}, []]);
  assert.deepEqual((audits[0].before as Doc).fixedPriceFees, { Konak: 100 });
  assert.equal((audits[0].before as Doc).serviceCity, 'İzmir');
  assert.match(notices[0].title, /artık İstanbul/);
  assert.deepEqual(await usta({ action: 'get' }), { request: null });
  await assert.rejects(team({ action: 'approve', providerId: 'usta1', city: 'İstanbul', districts: ['Kadıköy'] }), /Talep bu arada/);
});

test('the team refuses with a reason; the usta can withdraw', async () => {
  await save('Ankara', ['Kazan']);
  assert.deepEqual(((await usta({ action: 'get' })) as { request: Doc }).request.districts, ['Kahramankazan']);
  await assert.rejects(team({ action: 'reject', providerId: 'usta1' }), /nedeni yazın/);
  await team({ action: 'reject', providerId: 'usta1', reason: 'Size telefonla ulaşamadık.' });
  assert.match(notices[0].body, /Size telefonla ulaşamadık/);
  assert.deepEqual(user(), approved);
  await save('Ankara', ['Çankaya']);
  await usta({ action: 'cancel' });
  assert.deepEqual(((await team({ action: 'list' })) as { requests: Doc[] }).requests, []);
  await assert.rejects(team({ action: 'reject', providerId: 'usta1', reason: 'Geç kaldı' }), /Talep bu arada/);
});

test('the team sets an area directly, with a reason', async () => {
  store.set('users/usta1', { ...approved, travelCity: 'Ankara', travelCityAt: now });
  await assert.rejects(team({ action: 'set', providerId: 'usta1', city: 'Ankara', districts: ['Mamak'] }), /Nedeni yazın/);
  await team({ action: 'set', providerId: 'usta1', city: 'Ankara', districts: ['Mamak'], reason: 'Usta telefonda istedi' });
  assert.deepEqual([user().serviceCity, user().serviceAreas, 'travelCity' in user()], ['Ankara', ['Ankara/Mamak'], false]);
  assert.equal(audits[0].eventType, 'provider_service_area_set');
});

test('closed to anyone without approval, sign-in or permission', async () => {
  await assert.rejects(usta({ action: 'get' }, null), /Giriş gerekli/);
  for (const doc of [undefined, {}, { providerStatus: 'pending_review' }, { ...approved, providerStatus: 'suspended' },
    { ...approved, providerStatus: 'rejected' }, { ...approved, providerStatus: 'closed' }]) {
    if (doc) store.set('users/usta1', doc);
    else store.delete('users/usta1');
    await assert.rejects(save('İzmir', ['Konak']), /onaylı usta/);
    await assert.rejects(team({ action: 'set', providerId: 'usta1', city: 'İzmir', districts: ['Konak'], reason: 'deneme' }), /onaylı değil/);
  }
  await assert.rejects(usta({ action: 'approve' }), /Bilinmeyen/);
  staffMay = false;
  await assert.rejects(team({ action: 'list' }), /yetki yok/);
});

test('requests of test accounts alert nobody and stay off the list', async () => {
  store.set('users/usta1', { ...approved, isTestAccount: true });
  await save('Ankara', ['Mamak']);
  assert.deepEqual([alerts, ((await team({ action: 'list' })) as { requests: Doc[] }).requests], [[], []]);
});

test('all 81 provinces, 973 districts; older names are read as today\'s', () => {
  const { TR_PROVINCES_DISTRICTS, RENAMED_DISTRICTS, canonicalDistrict } = require('../admin/tr_provinces');
  const provinces = Object.entries(TR_PROVINCES_DISTRICTS as Record<string, string[]>);
  assert.equal(provinces.length, 81);
  assert.equal(provinces.flatMap(([, districts]) => districts).length, 973);
  for (const [city, districts] of provinces) {
    for (const district of districts) assert.equal(canonicalDistrict(city, district), district);
  }
  for (const [city, names] of Object.entries(RENAMED_DISTRICTS as Record<string, Record<string, string>>)) {
    for (const [old, today] of Object.entries(names)) {
      assert.ok(TR_PROVINCES_DISTRICTS[city].includes(today));
      assert.equal(canonicalDistrict(city, old), today);
    }
  }
  assert.equal(canonicalDistrict('Kastamonu', 'Kastamonu'), 'Merkez');
  assert.equal(canonicalDistrict('Şanlıurfa', 'Akcakale'), 'Akçakale');
  assert.equal(canonicalDistrict('Van', 'Van'), null);
  assert.equal(canonicalDistrict('İzmir', 'Merkez'), null);
});
