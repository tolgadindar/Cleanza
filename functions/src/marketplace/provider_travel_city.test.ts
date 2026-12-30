import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

type Doc = Record<string, unknown>;
const DELETE = Symbol('delete');
let user: Doc | undefined;
let writes: Doc[] = [];
/* eslint-disable @typescript-eslint/no-var-requires */
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFirestore = () => ({
  collection: () => ({
    doc: () => ({
      get: async () => ({ data: () => user }),
      update: async (data: Doc) => void writes.push(data),
    }),
  }),
});
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => 'now', delete: () => DELETE });
require('../security/abuse_rate_limit').assertUserRateLimit = async () => undefined;
const { provinceAt, setProviderTravelCityHandler } =
  require('./provider_travel_city') as typeof import('./provider_travel_city');
/* eslint-enable @typescript-eslint/no-var-requires */

const ankara = { latitude: 39.9208, longitude: 32.8541, accuracy: 40, mocked: false };
const call = (data: Doc, uid: string | null = 'usta1') =>
  setProviderTravelCityHandler({ auth: uid ? { uid } : undefined, data } as never);

beforeEach(() => {
  user = { providerStatus: 'approved' };
  writes = [];
});

test('the province comes from the position', () => {
  assert.equal(provinceAt(39.9208, 32.8541), 'Ankara');
  assert.equal(provinceAt(38.4189, 27.1287), 'İzmir');
  assert.equal(provinceAt(41.0082, 28.9784), 'İstanbul');
  assert.equal(provinceAt(38.6191, 27.4289), null, 'Manisa');
  assert.equal(provinceAt(0, 0), null);
});

test('saves the province and the server time, never the position or a named province', async () => {
  assert.deepEqual(await call({ ...ankara, travelCity: 'İstanbul', city: 'İstanbul' }), { travelCity: 'Ankara' });
  assert.deepEqual(writes, [{ travelCity: 'Ankara', travelCityAt: 'now' }]);
});

test('refuses without a usable position', async () => {
  for (const [change, reason] of [
    [{ mocked: true }, /sahte konum/],
    [{ mocked: undefined }, /sahte konum/],
    [{ accuracy: 25_000 }, /net değil/],
    [{ accuracy: undefined }, /alınamadı/],
    [{ accuracy: NaN }, /alınamadı/],
    [{ latitude: '39.9' }, /alınamadı/],
    [{ longitude: 400 }, /alınamadı/],
    [{ latitude: 38.6191, longitude: 27.4289 }, /henüz/],
  ] as [Doc, RegExp][]) {
    await assert.rejects(call({ ...ankara, ...change }), reason);
  }
  await assert.rejects(call({ travelCity: 'Ankara' }), /alınamadı/);
  assert.deepEqual(writes, []);
});

test('only an approved usta may open one; closing needs no position', async () => {
  await assert.rejects(call(ankara, null), /Giriş gerekli/);
  for (const doc of [undefined, {}, { providerStatus: 'pending_review' }, { providerStatus: 'suspended', isProviderApproved: true }]) {
    user = doc;
    await assert.rejects(call(ankara), /onaylı usta/);
  }
  assert.deepEqual(writes, []);
  assert.deepEqual(await call({ close: true }), { travelCity: null });
  assert.deepEqual(writes, [{ travelCity: DELETE, travelCityAt: DELETE }]);
});
