import { strict as assert } from 'node:assert';
import { beforeEach, describe, it } from 'node:test';

import { keptJobIds, livePrices } from './fixed_price_core';
import { FIXED_PRICE_JOBS, FIXED_PRICE_SERVICES, LARGE_JOBS, MEDIUM_JOBS } from './fixed_price_jobs';
import { ORDERABLE_JOBS } from './fixed_price_order_core';
import { MEDIUM_JOB_AMOUNT, nextTierSteps, tierStanding, TierRecord } from './usta_tier_core';

type Json = Record<string, unknown>;
const at = (ms: number) => ({ toMillis: () => ms });
const job = (n: number, extra: Json = {}) => ({
  id: `is${n}`, status: 'completed', acceptedProviderId: 'u', customerId: `m${n}`, isPaid: true,
  paymentStage: 'released', agreedPrice: 500, completedAt: at(n), ...extra,
});
const medium = (n: number, extra: Json = {}) => job(n, { agreedPrice: MEDIUM_JOB_AMOUNT, ...extra });
const record = (over: Partial<TierRecord> = {}): TierRecord => ({
  jobs: [job(1), job(2), job(3)], reviews: [{ rating: 5 }], disputes: [], trustEvents: [], orders: {}, ...over,
});
const topJobs = () => [job(1), job(2), job(3), ...[4, 5, 6, 7, 8].map((n) => medium(n))];
const tierOf = (over: Partial<TierRecord>, isTest = false) => tierStanding('u', record(over), isTest).tier;
const upheld = { jobId: 'is1', status: 'resolved', faultOutcome: 'provider_fault', resolutionCode: 'warning_issued' };

describe('usta tier rules', () => {
  it('gives the badge after three paid jobs of three customers and a rating of 4.5', () => {
    assert.equal(tierOf({}), 'rozetli');
    assert.equal(tierOf({ jobs: [job(1), job(2)] }), 'usta');
    assert.equal(tierOf({ reviews: [] }), 'usta', 'no rating yet');
    assert.equal(tierOf({ reviews: [{ rating: 4 }, { rating: 5 }] }), 'rozetli');
    assert.equal(tierOf({ reviews: [{ rating: 4 }, { rating: 4 }, { rating: 5 }] }), 'usta');
  });

  it('counts only real, paid, untroubled work for somebody else', () => {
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
    ]) assert.equal(tierOf({ jobs: [job(1), job(2), job(3, change)] }), 'usta', JSON.stringify(change));
    assert.equal(tierOf({ disputes: [upheld] }), 'usta');
    for (const change of [{ status: 'reopened' }, { faultOutcome: 'customer_fault' }, { resolutionCode: 'claim_rejected' }]) {
      assert.equal(tierOf({ disputes: [{ ...upheld, ...change }] }), 'rozetli', JSON.stringify(change));
    }
  });

  it('makes a Cleanza Ustası after five medium jobs on top of the badge, 4.7 and no upheld complaint', () => {
    assert.equal(tierOf({ jobs: topJobs() }), 'cleanza_ustasi');
    assert.equal(tierOf({ jobs: topJobs().slice(0, 7) }), 'rozetli');
    assert.equal(tierOf({ jobs: [1, 2, 3, 4, 5].map((n) => medium(n)) }), 'rozetli', 'the first three earned the badge');
    assert.equal(tierOf({ jobs: topJobs(), reviews: [{ rating: 5 }, { rating: 4 }] }), 'rozetli');
    assert.equal(tierOf({ jobs: topJobs(), disputes: [{ ...upheld, jobId: 'eski' }] }), 'rozetli');
    const event = { eventType: 'complaint_upheld', eventKey: 'x' };
    assert.equal(tierOf({ jobs: topJobs(), trustEvents: [event] }), 'rozetli');
    // The copy of a dispute decision does not outlive a won appeal.
    assert.equal(tierOf({ jobs: topJobs(), trustEvents: [{ ...event, eventKey: 'dispute_decision:1' }] }), 'cleanza_ustasi');
  });

  it('reads the size of a job from the order, never from the price of a product', () => {
    const last = (extra: Json, orders = {}) => tierOf({ jobs: [...topJobs().slice(0, 7), medium(8, extra)], orders });
    assert.equal(last({ jobKind: 'product_install' }), 'rozetli');
    assert.equal(last({}, { is8: { items: [{ jobId: 'avize_takma' }] } }), 'rozetli');
    assert.equal(last({ agreedPrice: 100 }, { is8: { items: [{ jobId: 'dusakabin' }] } }), 'cleanza_ustasi');
  });

  it('tells the usta what is missing, and never rounds a rating up to the limit', () => {
    const reviews = [...Array(51).fill({ rating: 4 }), ...Array(49).fill({ rating: 5 })];
    const next = nextTierSteps(tierStanding('u', record({ reviews })));
    assert.deepEqual(next, {
      label: 'Rozetli Usta',
      steps: [
        { text: '3 farklı müşterinin işini sorunsuz bitirin (3/3)', done: true },
        { text: 'Müşteri puanınız en az 4,5 olsun (şimdi 4,4)', done: false },
      ],
    });
    assert.equal(nextTierSteps(tierStanding('u', record()))?.label, 'Cleanza Ustası');
    assert.equal(nextTierSteps(tierStanding('u', record({ jobs: topJobs() }))), null);
  });
});

describe('job scopes', () => {
  it('names existing jobs once, leaves every service simple jobs and every orderable job simple', () => {
    const named = [...MEDIUM_JOBS, ...LARGE_JOBS];
    assert.equal(new Set(named).size, named.length);
    for (const id of named) assert.ok(FIXED_PRICE_JOBS.some((j) => j.id === id), id);
    for (const serviceId of Object.keys(FIXED_PRICE_SERVICES)) {
      assert.ok(FIXED_PRICE_JOBS.some((j) => j.serviceId === serviceId && j.scope === 'basit'), serviceId);
    }
    for (const id of Object.keys(ORDERABLE_JOBS)) assert.ok(!named.includes(id), id);
  });

  it('sells a price only while the tier allows it; prices from before tiers stay', () => {
    const prices = { boya_rotus: 1, boya_1_1_iscilik: 2, boya_3_1_iscilik: 3 };
    const saved = { prices, keptJobIds: [] };
    const ids = (user: Json, doc: Json) => Object.keys(livePrices(user, doc));
    assert.deepEqual(ids({}, saved), ['boya_rotus']);
    assert.deepEqual(ids({ ustaTier: 'uydurma' }, saved), ['boya_rotus']);
    assert.deepEqual(ids({ ustaTier: 'rozetli' }, saved), ['boya_rotus', 'boya_1_1_iscilik']);
    assert.deepEqual(ids({ ustaTier: 'cleanza_ustasi' }, saved), Object.keys(prices));
    assert.deepEqual(ids({}, { prices }), Object.keys(prices));
    assert.deepEqual(keptJobIds({ prices }), ['boya_1_1_iscilik', 'boya_3_1_iscilik']);
  });
});

// ---- the writer, on an in-memory Firestore ----
const store = new Map<string, Json>();
const rows = (name: string) => [...store.entries()].filter(([path]) => path.startsWith(`${name}/`));
/* eslint-disable @typescript-eslint/no-var-requires */
const adminSdk = require('../test_accounts/admin_sdk');
adminSdk.adminFieldValue = () => ({ serverTimestamp: () => 'now' });
adminSdk.adminFirestore = () => ({
  collection: (name: string) => ({
    doc: (id: string) => ({
      get: async () => ({ exists: store.has(`${name}/${id}`), data: () => store.get(`${name}/${id}`) }),
      set: async (data: Json) => void store.set(`${name}/${id}`, { ...store.get(`${name}/${id}`), ...data }),
    }),
    where: (field: string, _op: string, value: unknown) => ({
      get: async () => ({
        docs: rows(name).filter(([, data]) => data[field] === value).map(([path, data]) => ({ id: path.split('/')[1], data: () => data })),
      }),
    }),
  }),
});
const told: string[] = [];
require('../notifications/push_provider').sendPushToUser = async (_uid: string, title: string) => void told.push(title);
require('../notifications/notification_engine').createNotificationForUser = async (
  _uid: string, _event: string, _copy: Json, options: { notificationId: string },
) => void store.set(`notifications/${options.notificationId}`, {});
const { refreshUstaTier } = require('./usta_tier') as typeof import('./usta_tier');
/* eslint-enable @typescript-eslint/no-var-requires */

describe('refreshUstaTier', () => {
  beforeEach(() => {
    store.clear();
    told.length = 0;
    store.set('users/u', { userType: 'provider' });
    for (const n of [1, 2, 3]) store.set(`jobs/is${n}`, job(n));
    store.set('reviews/is1', { providerId: 'u', rating: 5 });
  });

  it('writes the badge, tells the usta once and takes it back after a refund', async () => {
    await refreshUstaTier('u');
    assert.equal(store.get('users/u')?.ustaTier, 'rozetli');
    store.set('jobs/is3', job(3, { paymentStage: 'refunded' }));
    await refreshUstaTier('u');
    assert.equal(store.get('users/u')?.ustaTier, 'usta');
    store.set('jobs/is3', job(3));
    await refreshUstaTier('u');
    assert.equal(store.get('users/u')?.ustaTier, 'rozetli');
    assert.deepEqual(told, ['Artık Rozetli Ustasınız']);
  });

  it('leaves customers and unchanged ustas alone', async () => {
    store.set('users/u', { userType: 'customer' });
    assert.equal(await refreshUstaTier('u'), null);
    store.set('users/yeni', { userType: 'provider' });
    assert.equal((await refreshUstaTier('yeni'))?.tier, 'usta');
    assert.deepEqual(store.get('users/yeni'), { userType: 'provider' });
  });
});
