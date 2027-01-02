"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = require("node:assert");
const node_test_1 = require("node:test");
const fixed_price_core_1 = require("./fixed_price_core");
const fixed_price_jobs_1 = require("./fixed_price_jobs");
const store = new Map();
class Increment {
    constructor(by) {
        this.by = by;
    }
}
/** set({ merge: true }) with counters, as Firestore does. */
const merged = (before, data) => {
    const out = { ...before };
    for (const [key, value] of Object.entries(data)) {
        if (value instanceof Increment)
            out[key] = Number(out[key] ?? 0) + value.by;
        else if (value && Object.getPrototypeOf(value) === Object.prototype && !('toMillis' in value)) {
            out[key] = merged((out[key] ?? {}), value);
        }
        else
            out[key] = value;
    }
    return out;
};
const ref = (path) => ({
    path,
    get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
    set: async (data) => void store.set(path, merged(store.get(path) ?? {}, data)),
});
const docsOf = (name) => [...store.entries()]
    .filter(([path]) => path.startsWith(`${name}/`))
    .map(([path, data]) => ({ id: path.slice(name.length + 1), data: () => data }));
const fakeDb = {
    collection: (name) => ({
        doc: (id) => ref(`${name}/${id}`),
        get: async () => ({ docs: docsOf(name) }),
        orderBy: (field) => ({
            limit: (count) => ({
                get: async () => ({
                    docs: docsOf(name).sort((a, b) => Number(b.data()[field]) - Number(a.data()[field])).slice(0, count),
                }),
            }),
        }),
        where: (field, op, value) => ({
            get: async () => ({
                docs: docsOf(name).filter(({ data }) => {
                    const stored = data()[field];
                    return op === 'array-contains' ? Array.isArray(stored) && stored.includes(value) : stored === value;
                }),
            }),
        }),
        add: async (data) => void store.set(`${name}/${store.size}`, data),
    }),
    runTransaction: async (work) => work({
        get: (r) => r.get(),
        set: (r, data) => void store.set(r.path, data),
    }),
};
const alerts = [];
const at = (ms) => ({ toMillis: () => ms });
/* eslint-disable @typescript-eslint/no-var-requires */
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFirestore = () => fakeDb;
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => at(Date.now()), increment: (by) => new Increment(by) });
require('../pricing/finance_config').readFinanceConfig = async () => undefined;
require('../security/abuse_rate_limit').assertUserRateLimit = async () => undefined;
require('../notifications/staff_alert').notifyStaffOfEvent = async (_t, body) => void alerts.push(body);
let staffMay = true;
const staff = require('../admin/staff_permissions');
staff.loadStaffContext = async () => ({});
staff.assertStaffPermission = (_ctx, scope) => {
    if (!staffMay || scope !== 'providers.read')
        throw new Error('yetki yok');
};
const { fixedPriceReminderHandler, getFixedPriceComparisonHandler, getMyFixedPricesHandler, getPublicProviderProfileHandler, listProviderFixedPricesHandler, markFixedPriceContactHandler, setMyFixedPricesHandler, suggestFixedPriceJobHandler, } = require('./fixed_price_catalog');
/* eslint-enable @typescript-eslint/no-var-requires */
const plumber = {
    userType: 'provider',
    providerStatus: 'approved',
    city: 'İzmir',
    serviceCategories: ['su_tesisati'],
    firstName: 'Mehmet',
    lastName: 'Kaya',
    phoneNumber: '05550000000',
    phoneNumberE164: '+905550000000',
    email: 'gizli@ornek.test',
    address: 'Gizli Sokak 1',
    photoUrl: 'https://ornek.test/1.jpg',
    rating: 4.6,
    reviewCount: 12,
};
const call = (uid, data = {}) => ({ auth: uid ? { uid } : undefined, data });
const save = (extra = {}, uid = 'usta1') => setMyFixedPricesHandler(call(uid, {
    city: 'İzmir',
    prices: { klozet_kapagi: 400 },
    fees: { Bornova: 250, Buca: 0 },
    acceptedTermsVersion: fixed_price_core_1.FIXED_PRICE_TERMS_VERSION,
    ...extra,
}));
(0, node_test_1.beforeEach)(() => {
    store.clear();
    alerts.length = 0;
    store.set('users/usta1', { ...plumber });
});
(0, node_test_1.describe)('fixed price rules', () => {
    (0, node_test_1.it)('lists each job once, in a known service, with a scope and a sane check range', () => {
        node_assert_1.strict.equal(new Set(fixed_price_jobs_1.FIXED_PRICE_JOBS.map((j) => j.id)).size, fixed_price_jobs_1.FIXED_PRICE_JOBS.length);
        for (const job of fixed_price_jobs_1.FIXED_PRICE_JOBS) {
            node_assert_1.strict.ok(fixed_price_jobs_1.FIXED_PRICE_SERVICES[job.serviceId], job.id);
            node_assert_1.strict.ok(job.includes && job.excludes && job.askBelow < job.askAbove, job.id);
        }
        // Ustas' saved prices are keyed by these ids (live since 2026-12-27).
        for (const id of ['klozet_kapagi', 'batarya', 'sifon', 'klozet_ic_takim', 'basit_gider_acma', 'avize_takma',
            'priz_anahtar', 'spot_degisimi', 'boya_oda_iscilik', 'boya_oda_malzemeli', 'boya_1_1_iscilik', 'boya_1_1_malzemeli',
            'boya_2_1_iscilik', 'boya_2_1_malzemeli', 'boya_3_1_iscilik', 'boya_3_1_malzemeli', 'tv_askisi', 'kornis',
            'stor_perde', 'raf', 'gardirop_kurulum', 'klima_bakim', 'kapi_acma_gunduz', 'barel_degisimi']) {
            node_assert_1.strict.ok(fixed_price_jobs_1.FIXED_PRICE_JOBS.some((job) => job.id === id), id);
        }
    });
    (0, node_test_1.it)('gives the totals of the approved plan; the service fee is added once', () => {
        const prices = { klozet_kapagi: 400, sifon: 600 };
        const total = (jobIds, district) => (0, fixed_price_core_1.fixedPriceCustomerTotal)({ prices, fees: { Bornova: 250, Buca: 0 }, jobIds, district });
        node_assert_1.strict.equal(total(['klozet_kapagi'], 'Bornova'), 767);
        node_assert_1.strict.equal(total(['klozet_kapagi', 'sifon'], 'Bornova'), 1475);
        node_assert_1.strict.equal(total(['klozet_kapagi'], 'Buca'), 472);
        node_assert_1.strict.equal(total(['klozet_kapagi'], 'Konak'), null, 'not served');
        node_assert_1.strict.equal(total(['batarya'], 'Bornova'), null, 'no price');
        node_assert_1.strict.equal(total([], 'Bornova'), null);
    });
    (0, node_test_1.it)("opens only the jobs of the usta's own services", () => {
        node_assert_1.strict.deepEqual([...new Set((0, fixed_price_core_1.fixedPriceJobsFor)(plumber).map((j) => j.serviceId))], ['su_tesisati']);
        node_assert_1.strict.deepEqual((0, fixed_price_core_1.fixedPriceJobsFor)({ ...plumber, providerStatus: 'suspended' }), []);
        node_assert_1.strict.deepEqual((0, fixed_price_core_1.fixedPriceJobsFor)({ ...plumber, userType: 'customer' }), []);
        for (const serviceId of Object.keys(fixed_price_jobs_1.FIXED_PRICE_SERVICES)) {
            node_assert_1.strict.ok((0, fixed_price_core_1.fixedPriceJobsFor)({ ...plumber, serviceCategories: [serviceId] }).length > 0, serviceId);
        }
        // The names an usta picks in the app (JobIntakeConfig.mainCategoryLabels).
        const picked = ['Temizlik', 'Su Tesisatı', 'Elektrik', 'Boya/Badana', 'Montaj', 'Tadilat', 'Beyaz Eşya',
            'Kombi ve Klima', 'Peyzaj', 'Kapı/Pencere', 'Periyodik Bakım', 'Çilingir', 'Su Arıtma'];
        const reached = picked.map((name) => {
            const services = new Set((0, fixed_price_core_1.fixedPriceJobsFor)({ ...plumber, serviceCategories: [name] }).map((j) => j.serviceId));
            node_assert_1.strict.equal(services.size, 1, name);
            return [...services][0];
        });
        node_assert_1.strict.deepEqual(reached.sort(), Object.keys(fixed_price_jobs_1.FIXED_PRICE_SERVICES).sort());
    });
    (0, node_test_1.it)('refuses amounts that are not whole lira in range', () => {
        const jobs = (0, fixed_price_core_1.fixedPriceJobsFor)(plumber);
        for (const bad of [0, -5, 10.5, '400', null, true, NaN, Infinity, 500001]) {
            node_assert_1.strict.throws(() => (0, fixed_price_core_1.normalizeFixedPrices)({ sifon: bad }, jobs), String(bad));
        }
        node_assert_1.strict.throws(() => (0, fixed_price_core_1.normalizeFixedPrices)({ avize_takma: 400 }, jobs), /hizmet alanlarınızda yok/);
        node_assert_1.strict.throws(() => (0, fixed_price_core_1.normalizeFixedPrices)([], jobs));
        node_assert_1.strict.deepEqual((0, fixed_price_core_1.normalizeServiceFees)({ Buca: 0 }, 'İzmir'), { Buca: 0 });
        for (const bad of [-1, '', null, 5001])
            node_assert_1.strict.throws(() => (0, fixed_price_core_1.normalizeServiceFees)({ Buca: bad }, 'İzmir'));
        node_assert_1.strict.throws(() => (0, fixed_price_core_1.normalizeServiceFees)({ Kadıköy: 100 }, 'İzmir'), /Bilinmeyen ilçe/);
    });
    (0, node_test_1.it)('opens a district for a category only with a price there', () => {
        const now = Date.now();
        const saved = { city: 'İzmir', prices: { klozet_kapagi: 400 }, fees: { Bornova: 250 }, confirmedAtMs: now };
        node_assert_1.strict.deepEqual((0, fixed_price_core_1.pricedCoverage)(plumber, saved, now), { city: 'İzmir', districts: ['Bornova'], serviceIds: ['su_tesisati'] });
        for (const [user, change] of [
            [plumber, { prices: {} }],
            [plumber, { fees: {} }],
            [plumber, { city: '' }],
            [plumber, { confirmedAtMs: now - 61 * 24 * 3600000 }],
            // A price for a service the usta left.
            [{ ...plumber, serviceCategories: ['elektrik'] }, {}],
            [{ ...plumber, isActive: false }, {}],
            [{ ...plumber, providerStatus: 'pending_review' }, {}],
        ])
            node_assert_1.strict.equal((0, fixed_price_core_1.pricedCoverage)(user, { ...saved, ...change }, now), null, JSON.stringify(change));
    });
    (0, node_test_1.it)('asks about an unusual price once, never about an unchanged one', () => {
        node_assert_1.strict.deepEqual((0, fixed_price_core_1.pricesToConfirm)({ sifon: 40 }, {}, []), ['sifon']);
        node_assert_1.strict.deepEqual((0, fixed_price_core_1.pricesToConfirm)({ sifon: 40 }, {}, ['sifon']), []);
        node_assert_1.strict.deepEqual((0, fixed_price_core_1.pricesToConfirm)({ sifon: 40 }, { sifon: 40 }, []), []);
        node_assert_1.strict.deepEqual((0, fixed_price_core_1.pricesToConfirm)({ sifon: 400 }, {}, []), []);
    });
    (0, node_test_1.it)('shortens the name and never shows a phone or e-mail as one', () => {
        node_assert_1.strict.equal((0, fixed_price_core_1.publicProviderName)(plumber), 'Mehmet K.');
        node_assert_1.strict.equal((0, fixed_price_core_1.publicProviderName)({ displayName: 'ışıl ince' }), 'Işıl İ.');
        node_assert_1.strict.equal((0, fixed_price_core_1.publicProviderName)({ displayName: '05550000000' }), 'Usta');
        node_assert_1.strict.equal((0, fixed_price_core_1.publicProviderName)({ displayName: 'gizli@ornek.test' }), 'Usta');
    });
    (0, node_test_1.it)('publishes customer totals only: no phone, surname, address or usta amount', () => {
        const profile = (0, fixed_price_core_1.publicProviderProfile)('usta1', plumber, {
            city: 'İzmir', prices: { klozet_kapagi: 400 }, fees: { Bornova: 250 },
        });
        const json = JSON.stringify(profile);
        for (const secret of ['0555', '+90', 'gizli', 'Gizli', 'Kaya', '400', '250'])
            node_assert_1.strict.ok(!json.includes(secret), secret);
        node_assert_1.strict.deepEqual(profile.totals, { Bornova: { klozet_kapagi: 767 } });
        node_assert_1.strict.equal((0, fixed_price_core_1.publicProviderProfile)('u', { ...plumber, reviewCount: 0 }, { city: '', prices: {}, fees: {} }).rating, null);
    });
});
(0, node_test_1.describe)('fixed price callables', () => {
    (0, node_test_1.it)('saves, reads back, and a left-out job or district is gone', async () => {
        node_assert_1.strict.deepEqual(await save(), { ok: true, jobCount: 1, districtCount: 2 });
        const mine = await getMyFixedPricesHandler(call('usta1'));
        node_assert_1.strict.deepEqual([mine.prices, mine.fees, mine.terms.accepted], [{ klozet_kapagi: 400 }, { Bornova: 250, Buca: 0 }, true]);
        await save({ prices: { sifon: 500 }, fees: {}, acceptedTermsVersion: undefined });
        const later = await getMyFixedPricesHandler(call('usta1'));
        node_assert_1.strict.deepEqual([later.prices, later.fees], [{ sifon: 500 }, {}]);
    });
    (0, node_test_1.it)('opens medium jobs with the badge; a medium price from before tiers stays', async () => {
        const termosifon = { prices: { klozet_kapagi: 400, termosifon: 900 } };
        await node_assert_1.strict.rejects(save(termosifon), /Elektrikli termosifon montajı: .*Rozetli Usta kademesinde açılır/);
        const first = await getMyFixedPricesHandler(call('usta1'));
        const shown = (mine) => mine.services.flatMap((s) => s.jobs).some((j) => j.id === 'termosifon');
        node_assert_1.strict.equal(shown(first), false);
        node_assert_1.strict.equal(first.tier.label, 'Usta');
        node_assert_1.strict.ok(first.tier.locked[0].jobs.includes('Elektrikli termosifon montajı'));
        // Saved before tiers existed: no keptJobIds on the record. Dropping the price gives the right up.
        store.set('providerFixedPrices/usta1', { city: 'İzmir', prices: { termosifon: 800 }, fees: {}, termsVersion: fixed_price_core_1.FIXED_PRICE_TERMS_VERSION });
        node_assert_1.strict.equal(shown(await getMyFixedPricesHandler(call('usta1'))), true);
        node_assert_1.strict.equal((await save(termosifon)).ok, true);
        await save();
        await node_assert_1.strict.rejects(save(termosifon), /kademesinde açılır/);
    });
    (0, node_test_1.it)('takes medium prices off sale when the badge is lost', async () => {
        store.set('system_settings/fixedPrices', { customerOpen: true });
        store.set('users/usta1', { ...plumber, ustaTier: 'rozetli' });
        await save({ prices: { klozet_kapagi: 400, termosifon: 900 } });
        const look = () => getPublicProviderProfileHandler(call(null, { providerId: 'usta1' }));
        const open = await look();
        node_assert_1.strict.deepEqual([open.tier, Object.keys(open.totals.Bornova).sort()], ['rozetli', ['klozet_kapagi', 'termosifon']]);
        store.set('users/usta1', { ...plumber });
        node_assert_1.strict.deepEqual(Object.keys((await look()).totals.Bornova), ['klozet_kapagi']);
    });
    (0, node_test_1.it)('keeps service fees in the province the usta works in', async () => {
        await node_assert_1.strict.rejects(save({ city: 'Ankara', fees: { Çankaya: 100 } }), /hizmet verdiğiniz il \(İzmir\)/);
        await save();
        // Moved to Ankara: the fees of İzmir are not shown as fees of Ankara, the prices stay.
        store.set('users/usta1', { ...plumber, serviceCity: 'Ankara' });
        const mine = await getMyFixedPricesHandler(call('usta1'));
        node_assert_1.strict.deepEqual([mine.city, mine.prices, mine.fees], ['Ankara', { klozet_kapagi: 400 }, {}]);
        // An app from before the renaming still sends "Kazan".
        await save({ city: 'Ankara', fees: { Kazan: 100 } });
        node_assert_1.strict.deepEqual((await getMyFixedPricesHandler(call('usta1'))).fees, { Kahramankazan: 100 });
        store.set('providerFixedPrices/usta1', { city: 'Ankara', prices: {}, fees: { Kazan: 50 } });
        node_assert_1.strict.deepEqual((await getMyFixedPricesHandler(call('usta1'))).fees, { Kahramankazan: 50 });
    });
    (0, node_test_1.it)('writes nothing without the terms, the approval or the confirmation', async () => {
        await node_assert_1.strict.rejects(save({ acceptedTermsVersion: undefined }), /kurallarını onaylayın/);
        store.set('users/usta2', { ...plumber, providerStatus: 'pending_review' });
        await node_assert_1.strict.rejects(save({}, 'usta2'), /onaylı usta hesabı/);
        await node_assert_1.strict.rejects(setMyFixedPricesHandler(call(null)), /Giriş gerekli/);
        await node_assert_1.strict.rejects(save({ city: 'Atlantis' }), /İl seçin/);
        node_assert_1.strict.deepEqual(await save({ prices: { sifon: 40 } }), { ok: false, confirmJobIds: ['sifon'] });
        node_assert_1.strict.ok(![...store.keys()].some((key) => key.startsWith('providerFixedPrices/')));
        node_assert_1.strict.equal((await save({ prices: { sifon: 40 }, confirmedJobIds: ['sifon'] })).ok, true);
    });
    (0, node_test_1.it)('keeps the page closed to others until the switch is on', async () => {
        await save();
        const look = (uid) => getPublicProviderProfileHandler(call(uid, { providerId: 'usta1' }));
        node_assert_1.strict.equal((await look('usta1')).name, 'Mehmet K.');
        await node_assert_1.strict.rejects(look('musteri'), /bulunamadı/);
        await node_assert_1.strict.rejects(look(null), /bulunamadı/);
        store.set('system_settings/fixedPrices', { customerOpen: true });
        node_assert_1.strict.equal((await look(null)).totals.Bornova.klozet_kapagi, 767);
        // Another usta never sees these prices, whatever their province or test marker.
        for (const other of [plumber, { ...plumber, city: 'Ankara' }, { isProvider: true }, { ...plumber, isTestAccount: true }]) {
            store.set('users/usta2', other);
            await node_assert_1.strict.rejects(look('usta2'), /bulunamadı/);
            node_assert_1.strict.deepEqual(await getFixedPriceComparisonHandler(call('usta2', {})), { open: false });
        }
        store.set('users/usta1', { ...plumber, providerStatus: 'suspended' });
        await node_assert_1.strict.rejects(look('musteri'), /bulunamadı/);
        store.set('users/usta1', { ...plumber, isTestAccount: true });
        await node_assert_1.strict.rejects(look('musteri'), /bulunamadı/);
    });
    (0, node_test_1.it)('compares one job across the ustas of a district, once customers may look', async () => {
        const compare = (data = {}) => getFixedPriceComparisonHandler(call(null, data));
        const search = { jobId: 'klozet_kapagi', city: 'İzmir', district: 'Bornova' };
        await save();
        node_assert_1.strict.deepEqual(await compare(search), { open: false });
        store.set('system_settings/fixedPrices', { customerOpen: true });
        const catalog = (await compare());
        node_assert_1.strict.equal(catalog.services.flatMap((s) => s.jobs).length, fixed_price_jobs_1.FIXED_PRICE_JOBS.length);
        const usta = (id, user, prices, fees, extra = {}) => {
            store.set(`users/${id}`, { ...plumber, ...user });
            store.set(`providerFixedPrices/${id}`, { city: 'İzmir', prices, fees, jobIds: Object.keys(prices), ...extra });
        };
        usta('ucuz', { firstName: 'Ali' }, { klozet_kapagi: 300 }, { Bornova: 0 });
        usta('baskaIlce', {}, { klozet_kapagi: 100 }, { Konak: 0 });
        usta('baskaIl', { city: 'Manisa' }, { klozet_kapagi: 100 }, { Bornova: 0 }, { city: 'Manisa' });
        usta('test', { isTestAccount: true }, { klozet_kapagi: 100 }, { Bornova: 0 });
        usta('testKaydi', {}, { klozet_kapagi: 100 }, { Bornova: 0 }, { isTestData: true });
        usta('kapali', { providerStatus: 'suspended' }, { klozet_kapagi: 100 }, { Bornova: 0 });
        usta('hizmetiBirakti', { serviceCategories: ['elektrik'] }, { klozet_kapagi: 100 }, { Bornova: 0 });
        const found = (await compare(search));
        node_assert_1.strict.deepEqual(found.offers.map((o) => [o.providerId, o.name]), [['ucuz', 'Ali K.'], ['usta1', 'Mehmet K.']]);
        node_assert_1.strict.equal(found.offers[1].total, 767);
        node_assert_1.strict.deepEqual(found.otherDistricts, []);
        // Only the customer total leaves the server, never what the usta is paid or their contact details.
        node_assert_1.strict.deepEqual(Object.keys(found.offers[0]).sort(), ['canOrder', 'name', 'photoUrl', 'providerId', 'tier', 'total']);
        const none = (await compare({ ...search, district: 'Çeşme' }));
        node_assert_1.strict.deepEqual(none.offers, []);
        node_assert_1.strict.ok(none.otherDistricts.includes('Konak') && none.otherDistricts.includes('Bornova'));
        await node_assert_1.strict.rejects(compare({ ...search, jobId: 'yok' }), /iş seçin/);
        await node_assert_1.strict.rejects(compare({ ...search, district: 'Kadıköy' }), /ilçe seçin/);
    });
    (0, node_test_1.it)('lists every usta with a price in the district before a job is chosen', async () => {
        const look = async (district, uid = null) => (await getFixedPriceComparisonHandler(call(uid, { city: 'İzmir', district })));
        await save();
        node_assert_1.strict.deepEqual(await look('Bornova'), { open: false });
        store.set('system_settings/fixedPrices', { customerOpen: true });
        const other = (id, user, doc = {}) => {
            store.set(`users/${id}`, { ...plumber, ...user });
            store.set(`providerFixedPrices/${id}`, { city: 'İzmir', prices: { sifon: 500, batarya: 600 }, fees: { Bornova: 0 }, ...doc });
        };
        other('iki', { firstName: 'Ali' });
        // None of these may show: no price, no district, paused, suspended, old prices, test.
        store.set('users/fiyatsiz', plumber);
        other('ilcesiz', {}, { fees: {} });
        other('fiyatiYok', {}, { prices: {} });
        other('pasif', { isActive: false });
        other('askida', { status: 'suspended' });
        other('eski', {}, { confirmedAt: at(Date.now() - 61 * 24 * 3600000) });
        other('test', { isTestAccount: true }, { isTestData: true });
        const found = await look('Bornova');
        node_assert_1.strict.deepEqual(found.ustas.map((u) => u.providerId), ['iki', 'usta1']);
        node_assert_1.strict.deepEqual(found.ustas[1], {
            providerId: 'usta1', name: 'Mehmet K.', photoUrl: 'https://ornek.test/1.jpg', tier: 'usta',
            services: ['Su Tesisatı'], jobs: [{ title: 'Klozet kapağı değişimi', total: 767 }],
        });
        for (const secret of ['0555', 'gizli', 'Gizli', 'Kaya'])
            node_assert_1.strict.ok(!JSON.stringify(found).includes(secret), secret);
        const none = await look('Çeşme');
        node_assert_1.strict.deepEqual([none.ustas, none.otherDistricts], [[], ['Buca', 'Bornova']]);
        node_assert_1.strict.deepEqual(await look('Bornova', 'usta1'), { open: false }, 'no usta sees the others');
        await node_assert_1.strict.rejects(look('Kadıköy'), /ilçe seçin/);
        // The same ustas stay out of the one-job comparison and have no price page.
        const offers = (await getFixedPriceComparisonHandler(call(null, { jobId: 'klozet_kapagi', city: 'İzmir', district: 'Bornova' }))).offers;
        node_assert_1.strict.equal(offers.length, 1);
        store.set('users/usta1', { ...plumber, isActive: false });
        await node_assert_1.strict.rejects(getPublicProviderProfileHandler(call(null, { providerId: 'usta1' })), /bulunamadı/);
        node_assert_1.strict.equal((await getPublicProviderProfileHandler(call('usta1', { providerId: 'usta1' }))).customerOpen, true);
    });
    (0, node_test_1.it)('points to the nearest districts first', async () => {
        store.set('system_settings/fixedPrices', { customerOpen: true });
        await save({ fees: { Aliağa: 0, Bornova: 0, Çeşme: 0, Konak: 0 } });
        const near = async (city, district) => (await getFixedPriceComparisonHandler(call(null, { jobId: 'klozet_kapagi', city, district }))).otherDistricts;
        node_assert_1.strict.deepEqual(await near('İzmir', 'Karşıyaka'), ['Konak', 'Bornova', 'Aliağa', 'Çeşme']);
        // No borders for this province: alphabetical.
        store.set('users/usta1', { ...plumber, city: 'Artvin' });
        await save({ city: 'Artvin', fees: { Yusufeli: 0, Hopa: 0 } });
        node_assert_1.strict.deepEqual(await near('Artvin', 'Merkez'), ['Hopa', 'Yusufeli']);
    });
    (0, node_test_1.it)('counts how often a price was shown, tells the usta, and gives the team a call list', async () => {
        store.set('system_settings/fixedPrices', { customerOpen: true });
        await save();
        const look = (district, uid = null) => getFixedPriceComparisonHandler(call(uid, { jobId: 'klozet_kapagi', city: 'İzmir', district }));
        for (let i = 0; i < 20; i++)
            await look('Bornova');
        store.set('users/testci', { isTestAccount: true });
        await look('Çeşme', 'testci');
        await look('Çeşme');
        const old = new Date(Date.now() - 31 * 24 * 3600000).toISOString().slice(0, 10);
        const stats = () => store.get('providerFixedPriceStats/usta1');
        store.set('providerFixedPriceStats/usta1', { days: { ...stats().days, [old]: 99 } });
        const activity = async () => (await getMyFixedPricesHandler(call('usta1'))).activity;
        node_assert_1.strict.deepEqual(await activity(), { days: 30, seen: 20, orders: 0, review: true });
        store.set('users/bos', { ...plumber, firstName: 'Can' });
        store.set('users/istemiyor', { ...plumber, firstName: 'Ece', outreachOptOut: true });
        store.set('users/eski', { ...plumber, firstName: 'Ziya' });
        await save({}, 'eski');
        store.set('providerFixedPrices/eski', { ...store.get('providerFixedPrices/eski'), confirmedAt: at(Date.now() - 61 * 24 * 3600000) });
        const list = async () => {
            const { ustas, gaps } = await listProviderFixedPricesHandler(call('ekip'));
            return { reasons: Object.fromEntries(ustas.map((u) => [u.providerId, u.callReason])), gaps };
        };
        node_assert_1.strict.deepEqual(await list(), {
            reasons: { usta1: 'seen_no_order', bos: 'none', istemiyor: null, eski: 'stale' },
            gaps: [{ title: 'Klozet kapağı değişimi', city: 'İzmir', district: 'Çeşme', count: 1 }],
        });
        await markFixedPriceContactHandler(call('ekip', { providerId: 'usta1' }));
        node_assert_1.strict.equal((await list()).reasons.usta1, null);
        node_assert_1.strict.equal(Object.keys(stats().days).length, 2, 'the counts stay');
        store.set('providerFixedPriceStats/usta1', { ...stats(), contactedAt: at(Date.now() - 8 * 24 * 3600000) });
        node_assert_1.strict.equal((await list()).reasons.usta1, 'seen_no_order');
        store.set('fixedPriceOrders/a', { providerId: 'usta1', createdAt: at(Date.now()) });
        node_assert_1.strict.equal((await list()).reasons.usta1, null);
        node_assert_1.strict.deepEqual(await activity(), { days: 30, seen: 20, orders: 1, review: false });
        await node_assert_1.strict.rejects(markFixedPriceContactHandler(call('ekip', { providerId: 'musteri' })), /Usta bilgisi/);
        staffMay = false;
        await node_assert_1.strict.rejects(markFixedPriceContactHandler(call('usta1', { providerId: 'usta1' })), /yetki yok/);
        staffMay = true;
    });
    (0, node_test_1.it)('asks to confirm an old list before customers stop seeing it', async () => {
        await save();
        const aged = (days) => store.set('providerFixedPrices/usta1', {
            ...store.get('providerFixedPrices/usta1'), confirmedAt: at(Date.now() - days * 24 * 3600000),
        });
        const card = () => fixedPriceReminderHandler(call('usta1'));
        aged(49);
        node_assert_1.strict.deepEqual(await card(), { show: false });
        aged(51);
        node_assert_1.strict.equal((await card()).step, 'confirm');
        aged(61);
        store.set('system_settings/fixedPrices', { customerOpen: true });
        const found = await getFixedPriceComparisonHandler(call(null, { jobId: 'klozet_kapagi', city: 'İzmir', district: 'Bornova' }));
        node_assert_1.strict.deepEqual(found.offers, []);
        await save();
        node_assert_1.strict.deepEqual(await card(), { show: false });
    });
    (0, node_test_1.it)('asks for the missing step, and is quiet for 24 hours after it is closed', async () => {
        const card = (event, uid = 'usta1') => fixedPriceReminderHandler(call(uid, { event }));
        node_assert_1.strict.deepEqual(await card(), { show: true, step: 'start', jobCount: 0, feeCount: 0 });
        await save({ prices: { klozet_kapagi: 400, sifon: 500 }, fees: {} });
        node_assert_1.strict.deepEqual(await card(), { show: true, step: 'fees', jobCount: 2, feeCount: 0 });
        await save({ prices: {}, fees: { Buca: 0 } });
        node_assert_1.strict.deepEqual(await card(), { show: true, step: 'jobs', jobCount: 0, feeCount: 1 });
        await card('dismissed');
        const paused = await card();
        node_assert_1.strict.equal(paused.show, false);
        node_assert_1.strict.ok(paused.againInMs > 23.9 * 3600000 && paused.againInMs <= 24 * 3600000);
        const saved = store.get('fixedPriceReminders/usta1');
        store.set('fixedPriceReminders/usta1', { ...saved, dismissedAt: at(Date.now() - 24 * 3600000 - 1) });
        node_assert_1.strict.equal((await card()).show, true);
        await save();
        node_assert_1.strict.deepEqual(await card(), { show: false });
        await node_assert_1.strict.rejects(card(undefined, null), /Giriş gerekli/);
        await node_assert_1.strict.rejects(card('silindi'), /Bilinmeyen/);
        // Not for customers, unapproved ustas or a service without jobs; nothing is recorded for them.
        store.set('users/bekleyen', { ...plumber, providerStatus: 'pending_review' });
        store.set('users/ilaclama', { ...plumber, serviceCategories: ['pest_control'] });
        for (const uid of ['musteri', 'bekleyen', 'ilaclama']) {
            node_assert_1.strict.deepEqual(await card('shown', uid), { show: false });
            node_assert_1.strict.ok(!store.has(`fixedPriceReminders/${uid}`));
        }
    });
    (0, node_test_1.it)('counts who saw the card, who tapped it and who finished after it', async () => {
        const card = (uid, event) => fixedPriceReminderHandler(call(uid, { event }));
        const counts = async () => Object.fromEntries((await listProviderFixedPricesHandler(call('ekip'))).ustas.map((u) => [u.providerId, Object.values(u.reminder)]));
        for (const id of ['gordu', 'basti', 'tamamladi', 'onceden'])
            store.set(`users/${id}`, plumber);
        store.set('users/test', { ...plumber, isTestAccount: true });
        // Finished before the card existed, then edited: not the card's result.
        store.set('providerFixedPrices/onceden', { city: 'İzmir', prices: { sifon: 500 }, fees: { Buca: 0 }, confirmedAt: at(1) });
        store.set('fixedPriceReminders/onceden', { shownAt: at(2) });
        await save({}, 'onceden');
        for (const id of ['gordu', 'basti', 'tamamladi', 'test'])
            await card(id, 'shown');
        const firstSeen = store.get('fixedPriceReminders/gordu').shownAt;
        await card('gordu', 'shown');
        node_assert_1.strict.equal(store.get('fixedPriceReminders/gordu').shownAt, firstSeen);
        await card('basti', 'opened');
        await card('tamamladi', 'opened');
        await save({}, 'tamamladi');
        node_assert_1.strict.deepEqual(await counts(), {
            usta1: [false, false, false],
            gordu: [true, false, false],
            basti: [true, true, false],
            tamamladi: [true, true, true],
            onceden: [true, false, false],
        });
    });
    (0, node_test_1.it)('passes a job suggestion to the team, but not one of a test account', async () => {
        await suggestFixedPriceJobHandler(call('usta1', { suggestion: '  Duş   teknesi montajı ' }));
        node_assert_1.strict.deepEqual(alerts, ['Duş teknesi montajı']);
        await node_assert_1.strict.rejects(suggestFixedPriceJobHandler(call('usta1', { suggestion: 'x' })));
        store.set('users/usta1', { ...plumber, isTestAccount: true });
        await suggestFixedPriceJobHandler(call('usta1', { suggestion: 'Deneme önerisi' }));
        node_assert_1.strict.equal(alerts.length, 1);
    });
    (0, node_test_1.it)('lists for staff who entered prices and who did not', async () => {
        await save();
        store.set('users/eksik', { ...plumber, userType: 'x', isProvider: true, firstName: 'Ali', city: 'Manisa' });
        store.set('providerFixedPrices/eksik', { prices: { sifon: 500, avize_takma: 300 }, fees: {} });
        store.set('users/bos', { ...plumber, firstName: 'Can', city: '' });
        store.set('users/eskiHizmet', { ...plumber, firstName: 'Deniz' });
        store.set('providerFixedPrices/eskiHizmet', { city: 'İzmir', prices: { avize_takma: 300 }, fees: {} });
        store.set('users/test', { ...plumber, isTestAccount: true });
        store.set('users/bekleyen', { ...plumber, providerStatus: 'pending_review' });
        store.set('users/musteri', { firstName: 'Müşteri' });
        const { ustas } = await listProviderFixedPricesHandler(call('ekip'));
        node_assert_1.strict.deepEqual(ustas.map((u) => [u.name, u.city, u.status, u.prices.length, u.fees.length]), [
            ['Ali Kaya', 'Manisa', 'partial', 1, 0],
            ['Can Kaya', '', 'none', 0, 0],
            ['Deniz Kaya', 'İzmir', 'none', 0, 0],
            ['Mehmet Kaya', 'İzmir', 'ready', 1, 2],
        ]);
        node_assert_1.strict.ok(!JSON.stringify(ustas).includes('0555'));
        staffMay = false;
        await node_assert_1.strict.rejects(listProviderFixedPricesHandler(call('usta1')), /yetki yok/);
        staffMay = true;
    });
});
