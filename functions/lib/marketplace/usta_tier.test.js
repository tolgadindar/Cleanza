"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = require("node:assert");
const node_test_1 = require("node:test");
const fixed_price_core_1 = require("./fixed_price_core");
const fixed_price_jobs_1 = require("./fixed_price_jobs");
const fixed_price_order_core_1 = require("./fixed_price_order_core");
const usta_tier_core_1 = require("./usta_tier_core");
const at = (ms) => ({ toMillis: () => ms });
const job = (n, extra = {}) => ({
    id: `is${n}`, status: 'completed', acceptedProviderId: 'u', customerId: `m${n}`, isPaid: true,
    paymentStage: 'released', agreedPrice: 500, completedAt: at(n), ...extra,
});
const medium = (n, extra = {}) => job(n, { agreedPrice: usta_tier_core_1.MEDIUM_JOB_AMOUNT, ...extra });
const record = (over = {}) => ({
    jobs: [job(1), job(2), job(3)], reviews: [{ rating: 5 }], disputes: [], trustEvents: [], orders: {}, ...over,
});
const topJobs = () => [job(1), job(2), job(3), ...[4, 5, 6, 7, 8].map((n) => medium(n))];
const tierOf = (over, isTest = false) => (0, usta_tier_core_1.tierStanding)('u', record(over), isTest).tier;
const upheld = { jobId: 'is1', status: 'resolved', faultOutcome: 'provider_fault', resolutionCode: 'warning_issued' };
(0, node_test_1.describe)('usta tier rules', () => {
    (0, node_test_1.it)('gives the badge after three paid jobs of three customers and a rating of 4.5', () => {
        node_assert_1.strict.equal(tierOf({}), 'rozetli');
        node_assert_1.strict.equal(tierOf({ jobs: [job(1), job(2)] }), 'usta');
        node_assert_1.strict.equal(tierOf({ reviews: [] }), 'usta', 'no rating yet');
        node_assert_1.strict.equal(tierOf({ reviews: [{ rating: 4 }, { rating: 5 }] }), 'rozetli');
        node_assert_1.strict.equal(tierOf({ reviews: [{ rating: 4 }, { rating: 4 }, { rating: 5 }] }), 'usta');
    });
    (0, node_test_1.it)('counts only real, paid, untroubled work for somebody else', () => {
        for (const change of [
            { customerId: 'm2' }, // the same customer again
            { customerId: 'u' },
            { isPaid: false },
            { paymentStage: 'refunded' },
            { paymentStage: 'dispute' },
            { status: 'cancelled' },
            { acceptedProviderId: 'baska', providerId: 'u' },
            { isTestData: true },
            { productOrder: { installation: { mode: 'none' } } },
        ])
            node_assert_1.strict.equal(tierOf({ jobs: [job(1), job(2), job(3, change)] }), 'usta', JSON.stringify(change));
        node_assert_1.strict.equal(tierOf({ disputes: [upheld] }), 'usta');
        for (const change of [{ status: 'reopened' }, { faultOutcome: 'customer_fault' }, { resolutionCode: 'claim_rejected' }]) {
            node_assert_1.strict.equal(tierOf({ disputes: [{ ...upheld, ...change }] }), 'rozetli', JSON.stringify(change));
        }
    });
    (0, node_test_1.it)('makes a Cleanza Ustası after five medium jobs on top of the badge, 4.7 and no upheld complaint', () => {
        node_assert_1.strict.equal(tierOf({ jobs: topJobs() }), 'cleanza_ustasi');
        node_assert_1.strict.equal(tierOf({ jobs: topJobs().slice(0, 7) }), 'rozetli');
        node_assert_1.strict.equal(tierOf({ jobs: [1, 2, 3, 4, 5].map((n) => medium(n)) }), 'rozetli', 'the first three earned the badge');
        node_assert_1.strict.equal(tierOf({ jobs: topJobs(), reviews: [{ rating: 5 }, { rating: 4 }] }), 'rozetli');
        node_assert_1.strict.equal(tierOf({ jobs: topJobs(), disputes: [{ ...upheld, jobId: 'eski' }] }), 'rozetli');
        const event = { eventType: 'complaint_upheld', eventKey: 'x' };
        node_assert_1.strict.equal(tierOf({ jobs: topJobs(), trustEvents: [event] }), 'rozetli');
        // The copy of a dispute decision does not outlive a won appeal.
        node_assert_1.strict.equal(tierOf({ jobs: topJobs(), trustEvents: [{ ...event, eventKey: 'dispute_decision:1' }] }), 'cleanza_ustasi');
    });
    (0, node_test_1.it)('reads the size of a job from the order, never from the price of a product', () => {
        const last = (extra, orders = {}) => tierOf({ jobs: [...topJobs().slice(0, 7), medium(8, extra)], orders });
        node_assert_1.strict.equal(last({ jobKind: 'product_install' }), 'rozetli');
        node_assert_1.strict.equal(last({}, { is8: { items: [{ jobId: 'avize_takma' }] } }), 'rozetli');
        node_assert_1.strict.equal(last({ agreedPrice: 100 }, { is8: { items: [{ jobId: 'dusakabin' }] } }), 'cleanza_ustasi');
    });
    (0, node_test_1.it)('tells the usta what is missing, and never rounds a rating up to the limit', () => {
        const reviews = [...Array(51).fill({ rating: 4 }), ...Array(49).fill({ rating: 5 })];
        const next = (0, usta_tier_core_1.nextTierSteps)((0, usta_tier_core_1.tierStanding)('u', record({ reviews })));
        node_assert_1.strict.deepEqual(next, {
            label: 'Rozetli Usta',
            steps: [
                { text: '3 farklı müşterinin işini sorunsuz bitirin (3/3)', done: true },
                { text: 'Müşteri puanınız en az 4,5 olsun (şimdi 4,4)', done: false },
            ],
        });
        node_assert_1.strict.equal((0, usta_tier_core_1.nextTierSteps)((0, usta_tier_core_1.tierStanding)('u', record()))?.label, 'Cleanza Ustası');
        node_assert_1.strict.equal((0, usta_tier_core_1.nextTierSteps)((0, usta_tier_core_1.tierStanding)('u', record({ jobs: topJobs() }))), null);
    });
});
(0, node_test_1.describe)('job scopes', () => {
    (0, node_test_1.it)('names existing jobs once, leaves every service simple jobs and every orderable job simple', () => {
        const named = [...fixed_price_jobs_1.MEDIUM_JOBS, ...fixed_price_jobs_1.LARGE_JOBS];
        node_assert_1.strict.equal(new Set(named).size, named.length);
        for (const id of named)
            node_assert_1.strict.ok(fixed_price_jobs_1.FIXED_PRICE_JOBS.some((j) => j.id === id), id);
        for (const serviceId of Object.keys(fixed_price_jobs_1.FIXED_PRICE_SERVICES)) {
            node_assert_1.strict.ok(fixed_price_jobs_1.FIXED_PRICE_JOBS.some((j) => j.serviceId === serviceId && j.scope === 'basit'), serviceId);
        }
        for (const id of Object.keys(fixed_price_order_core_1.ORDERABLE_JOBS))
            node_assert_1.strict.ok(!named.includes(id), id);
    });
    (0, node_test_1.it)('sells a price only while the tier allows it; prices from before tiers stay', () => {
        const prices = { boya_rotus: 1, boya_1_1_iscilik: 2, boya_3_1_iscilik: 3 };
        const saved = { prices, keptJobIds: [] };
        const ids = (user, doc) => Object.keys((0, fixed_price_core_1.livePrices)(user, doc));
        node_assert_1.strict.deepEqual(ids({}, saved), ['boya_rotus']);
        node_assert_1.strict.deepEqual(ids({ ustaTier: 'uydurma' }, saved), ['boya_rotus']);
        node_assert_1.strict.deepEqual(ids({ ustaTier: 'rozetli' }, saved), ['boya_rotus', 'boya_1_1_iscilik']);
        node_assert_1.strict.deepEqual(ids({ ustaTier: 'cleanza_ustasi' }, saved), Object.keys(prices));
        node_assert_1.strict.deepEqual(ids({}, { prices }), Object.keys(prices));
        node_assert_1.strict.deepEqual((0, fixed_price_core_1.keptJobIds)({ prices }), ['boya_1_1_iscilik', 'boya_3_1_iscilik']);
    });
});
// ---- the writer, on an in-memory Firestore ----
const store = new Map();
const rows = (name) => [...store.entries()].filter(([path]) => path.startsWith(`${name}/`));
/* eslint-disable @typescript-eslint/no-var-requires */
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => 'now' });
adminSdk.adminFirestore = () => ({
    collection: (name) => ({
        doc: (id) => ({
            get: async () => ({ exists: store.has(`${name}/${id}`), data: () => store.get(`${name}/${id}`) }),
            set: async (data) => void store.set(`${name}/${id}`, { ...store.get(`${name}/${id}`), ...data }),
        }),
        where: (field, _op, value) => ({
            get: async () => ({
                docs: rows(name).filter(([, data]) => data[field] === value).map(([path, data]) => ({ id: path.split('/')[1], data: () => data })),
            }),
        }),
    }),
});
const told = [];
require('../notifications/push_provider').sendPushToUser = async (_uid, title) => void told.push(title);
require('../notifications/notification_engine').createNotificationForUser = async (_uid, _event, _copy, options) => void store.set(`notifications/${options.notificationId}`, {});
const { refreshUstaTier } = require('./usta_tier');
/* eslint-enable @typescript-eslint/no-var-requires */
(0, node_test_1.describe)('refreshUstaTier', () => {
    (0, node_test_1.beforeEach)(() => {
        store.clear();
        told.length = 0;
        store.set('users/u', { userType: 'provider' });
        for (const n of [1, 2, 3])
            store.set(`jobs/is${n}`, job(n));
        store.set('reviews/is1', { providerId: 'u', rating: 5 });
    });
    (0, node_test_1.it)('writes the badge, tells the usta once and takes it back after a refund', async () => {
        await refreshUstaTier('u');
        node_assert_1.strict.equal(store.get('users/u')?.ustaTier, 'rozetli');
        store.set('jobs/is3', job(3, { paymentStage: 'refunded' }));
        await refreshUstaTier('u');
        node_assert_1.strict.equal(store.get('users/u')?.ustaTier, 'usta');
        store.set('jobs/is3', job(3));
        await refreshUstaTier('u');
        node_assert_1.strict.equal(store.get('users/u')?.ustaTier, 'rozetli');
        node_assert_1.strict.deepEqual(told, ['Artık Rozetli Ustasınız']);
    });
    (0, node_test_1.it)('leaves customers and unchanged ustas alone', async () => {
        store.set('users/u', { userType: 'customer' });
        node_assert_1.strict.equal(await refreshUstaTier('u'), null);
        store.set('users/yeni', { userType: 'provider' });
        node_assert_1.strict.equal((await refreshUstaTier('yeni'))?.tier, 'usta');
        node_assert_1.strict.deepEqual(store.get('users/yeni'), { userType: 'provider' });
    });
});
