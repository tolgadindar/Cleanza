import { strict as assert } from 'node:assert';
import { beforeEach, describe, it } from 'node:test';
import * as admin from 'firebase-admin';

// In-memory Firestore: just what the slot module reads and writes.
const store = new Map<string, Record<string, unknown>>();
const rows = (collection: string, filters: [string, unknown][] = []) =>
  [...store.entries()]
    .filter(([path]) => path.startsWith(`${collection}/`))
    .filter(([, data]) => filters.every(([field, value]) => data[field] === value))
    .map(([path, data]) => ({ id: path.split('/')[1], data: () => data }));
const DOC_ID = '__name__';
type IdRange = { from?: string; to?: string };
function query(collection: string, filters: [string, unknown][] = [], ids: IdRange = {}): any {
  return {
    where: (field: string, op: string, value: unknown) =>
      field === DOC_ID
        ? query(collection, filters, { ...ids, [op === '>=' ? 'from' : 'to']: String(value) })
        : query(collection, [...filters, [field, value]], ids),
    limit: () => query(collection, filters, ids),
    get: async () => ({
      docs: rows(collection, filters).filter(
        (d) => (ids.from === undefined || d.id >= ids.from) && (ids.to === undefined || d.id <= ids.to),
      ),
    }),
    doc: (id: string) => ref(`${collection}/${id}`),
  };
}
function ref(path: string) {
  return {
    path,
    get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
  };
}
const fakeDb = {
  collection: (name: string) => query(name),
  runTransaction: async (run: (tx: unknown) => unknown) =>
    run({
      get: async (r: { path: string }) => ({ data: () => store.get(r.path) }),
      set: (r: { path: string }, data: Record<string, unknown>) => store.set(r.path, data),
      delete: (r: { path: string }) => store.delete(r.path),
    }),
};
Object.defineProperty(admin, 'firestore', {
  value: Object.assign(() => fakeDb, { FieldPath: { documentId: () => DOC_ID } }),
  configurable: true,
});

// eslint-disable-next-line @typescript-eslint/no-var-requires
require('../test_accounts/admin_sdk').adminFirestore = () => fakeDb;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const slots = require('./product_install_slots') as typeof import('./product_install_slots');

/** Thursday 10 December 2026, 12:00 in Istanbul. */
const NOW = new Date('2026-12-10T12:00:00+03:00').getTime();
const at = (iso: string) => new Date(`${iso}:00+03:00`);
const key = (s: { date: string; slotId: string }) => `${s.date} ${s.slotId}`;
const free = (over: Partial<Parameters<typeof slots.freeInstallSlots>[0]> = {}) =>
  slots.freeInstallSlots({ nowMs: NOW, calendar: {}, blocks: [], busy: [], booked: [], ...over }).map(key);

describe('product install slots: which windows are offered', () => {
  it('starts 24 hours ahead, skips Sunday and stops after 30 days', () => {
    const list = free();
    assert.equal(slots.INSTALL_SLOT_DAYS, 30);
    assert.equal(list[0], '2026-12-11 12-15');
    assert.ok(!list.some((k) => k.startsWith('2026-12-13')), 'Sunday is closed without a calendar');
    assert.equal(list[list.length - 1], '2027-01-09 15-18');
  });

  it('a seller who is full for two weeks still sells: the first free day is later', () => {
    // One job a day is the limit, and the next 14 days each have one.
    const busy = Array.from({ length: 15 }, (_, i) => {
      const day = new Date(NOW + i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      return { startAt: at(`${day}T10:00`), endAt: at(`${day}T11:00`) };
    });
    const list = free({ calendar: { maxDailyJobs: 1 }, busy });
    assert.equal(list[0], '2026-12-25 09-12');
    assert.ok(list.length > 0);
  });

  it('is empty only when the whole horizon is closed', () => {
    const leave = [{ blockType: 'leave', startAt: at('2026-12-01T00:00'), endAt: at('2027-03-01T00:00') }];
    assert.deepEqual(free({ blocks: leave }), []);
  });

  it('groups the windows by day for the sales page', () => {
    const days = slots.installSlotDays(
      slots.freeInstallSlots({ nowMs: NOW, calendar: {}, blocks: [], busy: [], booked: [] }),
    );
    assert.deepEqual(days[0], {
      date: '2026-12-11',
      label: '11 Aralık Cuma',
      slots: [{ slotId: '12-15', label: '12:00–15:00' }, { slotId: '15-18', label: '15:00–18:00' }],
    });
    assert.equal(days[1].date, '2026-12-12');
    assert.equal(days[1].slots.length, 3);
    assert.ok(days.every((d) => d.slots.length > 0));
  });

  it('leaves out booked windows, leave days and planned jobs', () => {
    const list = free({
      booked: [{ date: '2026-12-11', slotId: '12-15' }],
      blocks: [{ blockType: 'leave', startAt: at('2026-12-12T00:00'), endAt: at('2026-12-12T23:59') }],
      busy: [{ startAt: at('2026-12-14T09:30'), endAt: at('2026-12-14T11:00') }],
    });
    assert.ok(!list.includes('2026-12-11 12-15'));
    assert.ok(list.includes('2026-12-11 15-18'));
    assert.ok(!list.some((k) => k.startsWith('2026-12-12')));
    assert.ok(!list.includes('2026-12-14 09-12'));
    assert.ok(list.includes('2026-12-14 12-15'));
  });

  it('follows the seller calendar and daily limit', () => {
    const mondays = free({ calendar: { workingDays: [1] } }).map((k) => k.slice(0, 10));
    assert.deepEqual(mondays.slice(0, 6), [...Array(3).fill('2026-12-14'), ...Array(3).fill('2026-12-21')]);
    assert.ok(mondays.every((day) => new Date(`${day}T12:00:00+03:00`).getUTCDay() === 1), 'Mondays only');
    assert.equal(mondays[mondays.length - 1], '2027-01-04');
    const full = free({ calendar: { maxDailyJobs: 1 }, booked: [{ date: '2026-12-11', slotId: '15-18' }] });
    assert.ok(!full.some((k) => k.startsWith('2026-12-11')));
  });

  it('names a window in Turkish and finds the window of a chosen time', () => {
    assert.equal(slots.installSlot('2026-12-11', '09-12')?.label, '11 Aralık Cuma, 09:00–12:00');
    assert.equal(slots.installSlot('2026-12-11', '03-04'), null);
    assert.equal(slots.installSlot('2026-02-31', '09-12'), null);
    assert.equal(slots.installSlotContaining(at('2026-12-11T13:30'))?.slotId, '12-15');
    assert.equal(slots.installSlotContaining(at('2026-12-11T19:00')), null);
  });
});

describe('product install slots: one order per window', () => {
  beforeEach(() => store.clear());
  const slot = { date: '2026-12-11', slotId: '15-18' };
  const hold = (jobId: string, nowMs = NOW, customerId = `buyer-of-${jobId}`) =>
    slots.holdInstallSlot({ sellerId: 'usta', jobId, customerId, slot, nowMs });

  it('holds for 15 minutes; a second order is refused until it lapses', async () => {
    await hold('order-a');
    await assert.rejects(hold('order-b'), { message: slots.SLOT_TAKEN_MESSAGE });
    await hold('order-a'); // the same order may refresh its own hold
    await hold('order-b', NOW + slots.INSTALL_SLOT_HOLD_MS + 1);
  });

  it('lets the same buyer retry while their unpaid hold is live, but not past a paid one', async () => {
    await hold('order-a', NOW, 'buyer');
    await hold('order-b', NOW, 'buyer');
    await slots.bookInstallSlot('usta', 'order-b', slot, NOW);
    await assert.rejects(hold('order-c', NOW, 'buyer'));
  });

  it('reads only the bookings of this seller and of the days on offer', async () => {
    const booked = (id: string, sellerId: string, date: string) =>
      store.set(`productSlotBookings/${id}`, { sellerId, jobId: 'x', date, slotId: '15-18', state: 'booked' });
    booked('usta_2026-12-11_15-18', 'usta', '2026-12-11');
    booked('usta_2026-11-02_15-18', 'usta', '2026-11-02'); // long past
    booked('usta2_2026-12-12_15-18', 'usta2', '2026-12-12'); // another seller
    const list = (await slots.listSellerInstallSlots('usta', NOW)).map(key);
    assert.ok(!list.includes('2026-12-11 15-18'));
    assert.ok(list.includes('2026-12-12 15-18'));
    assert.ok(list.includes('2026-12-11 12-15'));
  });

  it('keeps a paid window and frees it only for its own order', async () => {
    await hold('order-a');
    assert.equal(await slots.bookInstallSlot('usta', 'order-a', slot, NOW), true);
    await assert.rejects(hold('order-b', NOW + 60 * 60 * 1000));
    assert.equal(await slots.bookInstallSlot('usta', 'order-b', slot, NOW), false);
    await slots.releaseInstallSlot('usta', 'order-b', slot);
    await assert.rejects(hold('order-b'));
    await slots.releaseInstallSlot('usta', 'order-a', slot);
    await hold('order-b');
  });
});
