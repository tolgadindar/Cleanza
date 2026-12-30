"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const DELETE = Symbol('delete');
let user;
let writes = [];
/* eslint-disable @typescript-eslint/no-var-requires */
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFirestore = () => ({
    collection: () => ({
        doc: () => ({
            get: async () => ({ data: () => user }),
            update: async (data) => void writes.push(data),
        }),
    }),
});
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => 'now', delete: () => DELETE });
require('../security/abuse_rate_limit').assertUserRateLimit = async () => undefined;
const { provinceAt, setProviderTravelCityHandler } = require('./provider_travel_city');
/* eslint-enable @typescript-eslint/no-var-requires */
const ankara = { latitude: 39.9208, longitude: 32.8541, accuracy: 40, mocked: false };
const call = (data, uid = 'usta1') => setProviderTravelCityHandler({ auth: uid ? { uid } : undefined, data });
(0, node_test_1.beforeEach)(() => {
    user = { providerStatus: 'approved' };
    writes = [];
});
(0, node_test_1.test)('the province comes from the position', () => {
    strict_1.default.equal(provinceAt(39.9208, 32.8541), 'Ankara');
    strict_1.default.equal(provinceAt(38.4189, 27.1287), 'İzmir');
    strict_1.default.equal(provinceAt(41.0082, 28.9784), 'İstanbul');
    strict_1.default.equal(provinceAt(38.6191, 27.4289), null, 'Manisa');
    strict_1.default.equal(provinceAt(0, 0), null);
});
(0, node_test_1.test)('saves the province and the server time, never the position or a named province', async () => {
    strict_1.default.deepEqual(await call({ ...ankara, travelCity: 'İstanbul', city: 'İstanbul' }), { travelCity: 'Ankara' });
    strict_1.default.deepEqual(writes, [{ travelCity: 'Ankara', travelCityAt: 'now' }]);
});
(0, node_test_1.test)('refuses without a usable position', async () => {
    for (const [change, reason] of [
        [{ mocked: true }, /sahte konum/],
        [{ mocked: undefined }, /sahte konum/],
        [{ accuracy: 25000 }, /net değil/],
        [{ accuracy: undefined }, /alınamadı/],
        [{ accuracy: NaN }, /alınamadı/],
        [{ latitude: '39.9' }, /alınamadı/],
        [{ longitude: 400 }, /alınamadı/],
        [{ latitude: 38.6191, longitude: 27.4289 }, /henüz/],
    ]) {
        await strict_1.default.rejects(call({ ...ankara, ...change }), reason);
    }
    await strict_1.default.rejects(call({ travelCity: 'Ankara' }), /alınamadı/);
    strict_1.default.deepEqual(writes, []);
});
(0, node_test_1.test)('only an approved usta may open one; closing needs no position', async () => {
    await strict_1.default.rejects(call(ankara, null), /Giriş gerekli/);
    for (const doc of [undefined, {}, { providerStatus: 'pending_review' }, { providerStatus: 'suspended', isProviderApproved: true }]) {
        user = doc;
        await strict_1.default.rejects(call(ankara), /onaylı usta/);
    }
    strict_1.default.deepEqual(writes, []);
    strict_1.default.deepEqual(await call({ close: true }), { travelCity: null });
    strict_1.default.deepEqual(writes, [{ travelCity: DELETE, travelCityAt: DELETE }]);
});
