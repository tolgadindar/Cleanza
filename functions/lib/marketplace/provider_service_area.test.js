"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const DELETE = Symbol('delete');
const store = new Map();
const ref = (path) => ({ path, get: async () => ({ id: path.split('/')[1], data: () => store.get(path) }) });
const write = (path, data, merge) => {
    const next = merge ? { ...store.get(path) } : {};
    for (const [key, value] of Object.entries(data)) {
        if (value === DELETE)
            delete next[key];
        else
            next[key] = value;
    }
    store.set(path, next);
};
const now = { toMillis: () => 1000 };
const alerts = [];
const notices = [];
const audits = [];
let staffMay = true;
/* eslint-disable @typescript-eslint/no-var-requires */
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFirestore = () => ({
    collection: (name) => ({
        doc: (id) => ref(`${name}/${id}`),
        where: (field, _op, value) => ({
            get: async () => ({
                docs: [...store.entries()]
                    .filter(([path, data]) => path.startsWith(`${name}/`) && data[field] === value)
                    .map(([path, data]) => ({ id: path.split('/')[1], data: () => data })),
            }),
        }),
    }),
    runTransaction: async (work) => {
        // Like the real one: every read before the first write, writes all or nothing.
        const writes = [];
        const result = await work({
            get: (r) => {
                strict_1.default.equal(writes.length, 0, 'read after write');
                return r.get();
            },
            set: (r, data) => void writes.push(() => write(r.path, data, false)),
            update: (r, data) => void writes.push(() => write(r.path, data, true)),
        });
        writes.forEach((run) => run());
        return result;
    },
});
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => now, delete: () => DELETE });
require('../security/abuse_rate_limit').assertUserRateLimit = async () => undefined;
require('../notifications/staff_alert').notifyStaffOfEvent = async (_t, body) => void alerts.push(body);
require('../notifications/notification_engine').createNotificationForUser = async (uid, _event, payload) => void notices.push({ uid, ...payload });
const staff = require('../admin/staff_permissions');
staff.loadStaffContext = async () => ({ uid: 'ekip1' });
staff.assertStaffPermission = (_ctx, scope) => {
    if (!staffMay || scope !== 'providers.approve')
        throw new Error('yetki yok');
};
staff.writeStaffAudit = async (row) => void audits.push(row);
const { providerServiceAreaHandler, reviewProviderServiceAreaHandler } = require('./provider_service_area');
const { providerMayWorkAt } = require('./provider_match_helpers');
/* eslint-enable @typescript-eslint/no-var-requires */
const approved = {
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
const usta = (data, uid = 'usta1') => providerServiceAreaHandler({ auth: uid ? { uid } : undefined, data });
const save = (city, districts) => usta({ action: 'save', city, districts });
const team = (data) => reviewProviderServiceAreaHandler({ auth: { uid: 'ekip1' }, data });
const user = () => store.get('users/usta1');
const matches = (city) => providerMayWorkAt({ uid: 'usta1', ...user() }, { city, district: 'X' });
(0, node_test_1.beforeEach)(() => {
    store.clear();
    alerts.length = notices.length = audits.length = 0;
    staffMay = true;
    store.set('users/usta1', { ...approved });
    store.set('providerFixedPrices/usta1', { city: 'İzmir', prices: { sifon: 500 }, fees: { Konak: 100 }, districts: ['Konak'] });
});
(0, node_test_1.test)('other districts of the same province are saved at once and touch nothing else', async () => {
    strict_1.default.deepEqual(await save('İzmir', ['Bornova', 'Konak', 'Konak']), { status: 'saved', request: null });
    const { approvedDistricts: _, ...rest } = approved;
    strict_1.default.deepEqual(user(), {
        ...rest,
        serviceDistricts: ['Bornova', 'Konak'],
        serviceAreas: ['İzmir/Bornova', 'İzmir/Konak'],
        updatedAt: now,
    });
    strict_1.default.deepEqual(store.get('providerFixedPrices/usta1').fees, { Konak: 100 });
    strict_1.default.deepEqual([alerts, audits], [[], []]);
});
(0, node_test_1.test)('the second copy in providers follows, and is never created', async () => {
    await save('İzmir', ['Urla']);
    strict_1.default.equal(store.has('providers/usta1'), false);
    store.set('providers/usta1', { canBid: true, serviceCity: 'İzmir', serviceDistricts: ['Konak'], districts: ['Konak'], serviceNeighborhoods: ['Alsancak'] });
    await save('İzmir', ['Buca', 'Konak']);
    const copy = () => store.get('providers/usta1');
    strict_1.default.deepEqual([copy().serviceDistricts, copy().canBid, 'districts' in copy()], [['Buca', 'Konak'], true, false]);
    await team({ action: 'set', providerId: 'usta1', city: 'Ankara', districts: ['Mamak'], reason: 'Usta telefonda istedi' });
    strict_1.default.deepEqual([copy().serviceCity, copy().serviceAreas, copy().serviceNeighborhoods], ['Ankara', ['Ankara/Mamak'], []]);
});
(0, node_test_1.test)('refuses districts of another province, none, or more than five', async () => {
    await strict_1.default.rejects(save('İzmir', ['Çankaya']), /böyle bir ilçe yok: Çankaya/);
    await strict_1.default.rejects(save('Ankara', ['Kadıköy']), /Ankara ilinde/);
    await strict_1.default.rejects(save('İstanbul', ['Keçiören']), /İstanbul ilinde/);
    await strict_1.default.rejects(save('Atlantis', ['Konak']), /ilini seçin/);
    await strict_1.default.rejects(save('İzmir', []), /En az 1/);
    await strict_1.default.rejects(save('İzmir', ['Konak', 'Buca', 'Bornova', 'Urla', 'Foça', 'Tire']), /En fazla 5/);
    strict_1.default.deepEqual(user(), approved);
});
(0, node_test_1.test)('another province changes nothing until the team approves', async () => {
    const asked = await save('İstanbul', ['Kadıköy', 'Şişli']);
    strict_1.default.deepEqual(asked, {
        status: 'requested',
        request: { city: 'İstanbul', districts: ['Kadıköy', 'Şişli'], requestedAtMs: 1000 },
    });
    strict_1.default.deepEqual(user(), approved);
    strict_1.default.equal(matches('İstanbul'), false);
    strict_1.default.match(alerts[0], /Ali Usta: İzmir yerine İstanbul \(Kadıköy, Şişli\)/);
    // The same request again, or other districts of it, does not alert the team again.
    await save('İstanbul', ['Şişli', 'Kadıköy']);
    await save('İstanbul', ['Kadıköy']);
    strict_1.default.equal(alerts.length, 1);
    // New districts at home leave it open.
    strict_1.default.equal((await save('İzmir', ['Urla'])).request.city, 'İstanbul');
    const list = (await team({ action: 'list' }));
    strict_1.default.deepEqual(list.requests.map((r) => [r.providerId, r.currentCity, r.city]), [['usta1', 'İzmir', 'İstanbul']]);
    await strict_1.default.rejects(team({ action: 'approve', providerId: 'usta1', city: 'İstanbul', districts: ['Kadıköy', 'Şişli'] }), /Talep bu arada değişti/);
    await team({ action: 'approve', providerId: 'usta1', city: 'İstanbul', districts: ['Kadıköy'] });
    strict_1.default.deepEqual([user().serviceCity, user().serviceDistricts, user().serviceAreas, user().serviceNeighborhoods], ['İstanbul', ['Kadıköy'], ['İstanbul/Kadıköy'], []]);
    strict_1.default.deepEqual([user().providerStatus, user().rating], ['approved', 4.8]);
    strict_1.default.deepEqual([matches('İstanbul'), matches('İzmir'), matches('Ankara')], [true, false, false]);
    // Job prices stay, the fees of the old province go; both are kept on the audit row.
    const { city, prices, fees, districts } = store.get('providerFixedPrices/usta1');
    strict_1.default.deepEqual([city, prices, fees, districts], ['İstanbul', { sifon: 500 }, {}, []]);
    strict_1.default.deepEqual(audits[0].before.fixedPriceFees, { Konak: 100 });
    strict_1.default.equal(audits[0].before.serviceCity, 'İzmir');
    strict_1.default.match(notices[0].title, /artık İstanbul/);
    strict_1.default.deepEqual(await usta({ action: 'get' }), { request: null });
    await strict_1.default.rejects(team({ action: 'approve', providerId: 'usta1', city: 'İstanbul', districts: ['Kadıköy'] }), /Talep bu arada/);
});
(0, node_test_1.test)('the team refuses with a reason; the usta can withdraw', async () => {
    await save('Ankara', ['Kazan']);
    strict_1.default.deepEqual((await usta({ action: 'get' })).request.districts, ['Kahramankazan']);
    await strict_1.default.rejects(team({ action: 'reject', providerId: 'usta1' }), /nedeni yazın/);
    await team({ action: 'reject', providerId: 'usta1', reason: 'Size telefonla ulaşamadık.' });
    strict_1.default.match(notices[0].body, /Size telefonla ulaşamadık/);
    strict_1.default.deepEqual(user(), approved);
    await save('Ankara', ['Çankaya']);
    await usta({ action: 'cancel' });
    strict_1.default.deepEqual((await team({ action: 'list' })).requests, []);
    await strict_1.default.rejects(team({ action: 'reject', providerId: 'usta1', reason: 'Geç kaldı' }), /Talep bu arada/);
});
(0, node_test_1.test)('the team sets an area directly, with a reason', async () => {
    store.set('users/usta1', { ...approved, travelCity: 'Ankara', travelCityAt: now });
    await strict_1.default.rejects(team({ action: 'set', providerId: 'usta1', city: 'Ankara', districts: ['Mamak'] }), /Nedeni yazın/);
    await team({ action: 'set', providerId: 'usta1', city: 'Ankara', districts: ['Mamak'], reason: 'Usta telefonda istedi' });
    strict_1.default.deepEqual([user().serviceCity, user().serviceAreas, 'travelCity' in user()], ['Ankara', ['Ankara/Mamak'], false]);
    strict_1.default.equal(audits[0].eventType, 'provider_service_area_set');
});
(0, node_test_1.test)('closed to anyone without approval, sign-in or permission', async () => {
    await strict_1.default.rejects(usta({ action: 'get' }, null), /Giriş gerekli/);
    for (const doc of [undefined, {}, { providerStatus: 'pending_review' }, { ...approved, providerStatus: 'suspended' },
        { ...approved, providerStatus: 'rejected' }, { ...approved, providerStatus: 'closed' }]) {
        if (doc)
            store.set('users/usta1', doc);
        else
            store.delete('users/usta1');
        await strict_1.default.rejects(save('İzmir', ['Konak']), /onaylı usta/);
        await strict_1.default.rejects(team({ action: 'set', providerId: 'usta1', city: 'İzmir', districts: ['Konak'], reason: 'deneme' }), /onaylı değil/);
    }
    await strict_1.default.rejects(usta({ action: 'approve' }), /Bilinmeyen/);
    staffMay = false;
    await strict_1.default.rejects(team({ action: 'list' }), /yetki yok/);
});
(0, node_test_1.test)('requests of test accounts alert nobody and stay off the list', async () => {
    store.set('users/usta1', { ...approved, isTestAccount: true });
    await save('Ankara', ['Mamak']);
    strict_1.default.deepEqual([alerts, (await team({ action: 'list' })).requests], [[], []]);
});
(0, node_test_1.test)('all 81 provinces, 973 districts; older names are read as today\'s', () => {
    const { TR_PROVINCES_DISTRICTS, RENAMED_DISTRICTS, canonicalDistrict } = require('../admin/tr_provinces');
    const provinces = Object.entries(TR_PROVINCES_DISTRICTS);
    strict_1.default.equal(provinces.length, 81);
    strict_1.default.equal(provinces.flatMap(([, districts]) => districts).length, 973);
    for (const [city, districts] of provinces) {
        for (const district of districts)
            strict_1.default.equal(canonicalDistrict(city, district), district);
    }
    for (const [city, names] of Object.entries(RENAMED_DISTRICTS)) {
        for (const [old, today] of Object.entries(names)) {
            strict_1.default.ok(TR_PROVINCES_DISTRICTS[city].includes(today));
            strict_1.default.equal(canonicalDistrict(city, old), today);
        }
    }
    strict_1.default.equal(canonicalDistrict('Kastamonu', 'Kastamonu'), 'Merkez');
    strict_1.default.equal(canonicalDistrict('Şanlıurfa', 'Akcakale'), 'Akçakale');
    strict_1.default.equal(canonicalDistrict('Van', 'Van'), null);
    strict_1.default.equal(canonicalDistrict('İzmir', 'Merkez'), null);
});
