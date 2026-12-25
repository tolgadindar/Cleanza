/**
 * Install appointments a product buyer can pick (owner, 2026-12-10).
 *
 * The seller's availability is the existing scheduling data: their calendar
 * (`provider_calendars`), leave/closed blocks (`provider_schedule_blocks`) and
 * jobs already planned (`job_scheduling`), checked with the existing rules of
 * scheduling_system.ts. A seller with no calendar works Monday to Saturday,
 * 09:00-18:00.
 *
 * `productSlotBookings/{seller}_{date}_{slot}` keeps one order per slot: held
 * for 15 minutes while the customer pays, booked once paid. Server only.
 *
 * A busy seller does not stop the sale (owner, 2026-12-13): windows are offered
 * `INSTALL_SLOT_DAYS` ahead, so a full week only moves the buyer to a later day.
 */
import * as admin from 'firebase-admin';
import { HttpsError } from 'firebase-functions/v2/https';
import {
  intervalsOverlap,
  istanbulYmd,
  loadCalendar,
  loadProviderJobs,
  loadScheduleBlocks,
  TERMINAL_JOB_STATUSES,
  validateDailyCapacity,
  validateProviderCalendarAvailability,
} from './scheduling_system';
import { INSTALL_LIMIT_DAYS } from './product_order_core';

const db = () => admin.firestore();
type Json = Record<string, unknown>;

/** The three arrival windows, Istanbul time. */
export const INSTALL_SLOTS = [
  { id: '09-12', start: '09:00', end: '12:00' },
  { id: '12-15', start: '12:00', end: '15:00' },
  { id: '15-18', start: '15:00', end: '18:00' },
] as const;
/** The legal limit for performing a distance sale, see `latestInstallMs`. */
export const INSTALL_SLOT_DAYS = INSTALL_LIMIT_DAYS;
/**
 * The seller's planned jobs and leave blocks are read without a date filter, so
 * the read is kept wide enough for the whole horizon.
 */
const SELLER_SCHEDULE_READ_LIMIT = 500;
/** The seller has 24 hours to accept an order, so nothing sooner is offered. */
export const INSTALL_SLOT_MIN_NOTICE_MS = 24 * 60 * 60 * 1000;
export const INSTALL_SLOT_HOLD_MS = 15 * 60 * 1000;
export const SLOT_BOOKINGS_COLLECTION = 'productSlotBookings';
/** Same travel gap the job scheduler keeps between two jobs. */
const TRAVEL_GAP_MS = 20 * 60 * 1000;
const DEFAULT_CALENDAR = {
  workingDays: [1, 2, 3, 4, 5, 6],
  shiftStart: '09:00',
  shiftEnd: '18:00',
  maxDailyJobs: 4,
};
export const SLOT_TAKEN_MESSAGE = 'Seçtiğiniz montaj saati doldu. Lütfen başka bir saat seçin.';

export interface InstallSlot {
  date: string;
  slotId: string;
  startAt: Date;
  endAt: Date;
  label: string;
}

export interface BusyInterval {
  startAt: Date;
  endAt: Date;
}

/** One day of free windows, as the sales page lists them. */
export interface InstallSlotDay {
  date: string;
  /** "11 Aralık Cuma" */
  label: string;
  slots: { slotId: string; label: string }[];
}

function millis(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  const t = value as { toMillis?: () => number } | null | undefined;
  return t && typeof t.toMillis === 'function' ? t.toMillis() : 0;
}

/** Turkey keeps UTC+3 all year. */
function istanbulTime(date: string, hm: string): Date {
  return new Date(`${date}T${hm}:00+03:00`);
}

export function installSlot(date: string, slotId: string): InstallSlot | null {
  const slot = INSTALL_SLOTS.find((s) => s.id === slotId);
  if (!slot || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const startAt = istanbulTime(date, slot.start);
  if (Number.isNaN(startAt.getTime()) || istanbulYmd(startAt) !== date) return null;
  const day = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    day: 'numeric',
    month: 'long',
    weekday: 'long',
  }).format(startAt);
  return {
    date,
    slotId,
    startAt,
    endAt: istanbulTime(date, slot.end),
    label: `${day}, ${slot.start}–${slot.end}`,
  };
}

/** The window a time chosen by the seller falls into, if any. */
export function installSlotContaining(at: Date): InstallSlot | null {
  const date = istanbulYmd(at);
  for (const slot of INSTALL_SLOTS) {
    const candidate = installSlot(date, slot.id)!;
    if (at >= candidate.startAt && at < candidate.endAt) return candidate;
  }
  return null;
}

export function isSlotBookingActive(booking: Json, nowMs: number): boolean {
  return booking.state === 'booked' || millis(booking.holdExpiresAt) > nowMs;
}

/** Pure: which windows of the next `INSTALL_SLOT_DAYS` days the seller can still take. */
export function freeInstallSlots(params: {
  nowMs: number;
  calendar: Json;
  blocks: Json[];
  busy: BusyInterval[];
  /** Active bookings of other orders. */
  booked: { date: string; slotId: string }[];
}): InstallSlot[] {
  // A lunch break does not close a three-hour arrival window.
  const calendar: Json = { ...DEFAULT_CALENDAR, ...params.calendar, breaks: [] };
  const now = new Date(params.nowMs);
  const free: InstallSlot[] = [];
  for (let offset = 0; offset <= INSTALL_SLOT_DAYS; offset++) {
    const date = istanbulYmd(new Date(params.nowMs + offset * 24 * 60 * 60 * 1000));
    const bookedThatDay = params.booked.filter((b) => b.date === date);
    const jobsThatDay = params.busy.filter((b) => istanbulYmd(b.startAt) === date).length;
    if (validateDailyCapacity(bookedThatDay.length + jobsThatDay, Number(calendar.maxDailyJobs ?? 4))) continue;
    for (const { id } of INSTALL_SLOTS) {
      const slot = installSlot(date, id)!;
      if (slot.startAt.getTime() < params.nowMs + INSTALL_SLOT_MIN_NOTICE_MS) continue;
      if (bookedThatDay.some((b) => b.slotId === id)) continue;
      if (validateProviderCalendarAvailability(slot.startAt, slot.endAt, calendar, params.blocks, now)) continue;
      const clashes = params.busy.some((b) =>
        intervalsOverlap(
          new Date(slot.startAt.getTime() - TRAVEL_GAP_MS),
          new Date(slot.endAt.getTime() + TRAVEL_GAP_MS),
          b.startAt,
          b.endAt,
        ),
      );
      if (!clashes) free.push(slot);
    }
  }
  return free;
}

/** The same windows grouped by day, in order: a long horizon stays a short answer. */
export function installSlotDays(slots: InstallSlot[]): InstallSlotDay[] {
  const days: InstallSlotDay[] = [];
  for (const slot of slots) {
    const [dayLabel, timeLabel] = slot.label.split(', ');
    let day = days[days.length - 1];
    if (!day || day.date !== slot.date) {
      day = { date: slot.date, label: dayLabel, slots: [] };
      days.push(day);
    }
    day.slots.push({ slotId: slot.slotId, label: timeLabel });
  }
  return days;
}

/** Another order's live claim. A buyer's own unpaid hold never blocks their retry. */
function blocks(booking: Json, jobId: string, customerId: string, nowMs: number): boolean {
  if (String(booking.jobId) === jobId) return false;
  if (customerId && booking.state === 'held' && booking.customerId === customerId) return false;
  return isSlotBookingActive(booking, nowMs);
}

function bookingRef(sellerId: string, slot: { date: string; slotId: string }) {
  return db().collection(SLOT_BOOKINGS_COLLECTION).doc(`${sellerId}_${slot.date}_${slot.slotId}`);
}

/** Windows the seller can take now; this order's own booking does not count. */
export async function listSellerInstallSlots(
  sellerId: string,
  nowMs: number,
  jobId = '',
  customerId = '',
): Promise<InstallSlot[]> {
  // Booking ids start with the seller and the date, so the days on offer are
  // read as one id range: old bookings never crowd out the ones that matter.
  const firstDay = istanbulYmd(new Date(nowMs));
  const lastDay = istanbulYmd(new Date(nowMs + INSTALL_SLOT_DAYS * 24 * 60 * 60 * 1000));
  const bookingId = admin.firestore.FieldPath.documentId();
  const [calendar, scheduleBlocks, jobs, bookings] = await Promise.all([
    loadCalendar(sellerId),
    loadScheduleBlocks(sellerId, undefined, SELLER_SCHEDULE_READ_LIMIT),
    loadProviderJobs(sellerId, undefined, SELLER_SCHEDULE_READ_LIMIT),
    db().collection(SLOT_BOOKINGS_COLLECTION)
      .where(bookingId, '>=', `${sellerId}_${firstDay}`)
      .where(bookingId, '<=', `${sellerId}_${lastDay}_\uf8ff`)
      .get(),
  ]);
  const busy: BusyInterval[] = [];
  for (const row of jobs) {
    if (String(row.jobId ?? '') === jobId || TERMINAL_JOB_STATUSES.has(String(row.scheduleStatus ?? ''))) continue;
    const startAt = millis(row.blockedStartAt) || millis(row.expectedStartAt);
    const endAt = millis(row.blockedEndAt) || millis(row.expectedEndAt);
    if (startAt && endAt) busy.push({ startAt: new Date(startAt), endAt: new Date(endAt) });
  }
  const booked = bookings.docs
    .map((d) => d.data() as Json)
    .filter((b) => String(b.sellerId) === sellerId && blocks(b, jobId, customerId, nowMs))
    .map((b) => ({ date: String(b.date), slotId: String(b.slotId) }));
  return freeInstallSlots({ nowMs, calendar, blocks: scheduleBlocks, busy, booked });
}

/** Writes the booking unless another order holds it. Returns false if it does. */
async function claim(
  sellerId: string,
  jobId: string,
  slot: { date: string; slotId: string },
  fields: Json,
  nowMs: number,
): Promise<boolean> {
  const ref = bookingRef(sellerId, slot);
  return db().runTransaction(async (tx) => {
    const current = ((await tx.get(ref)).data() ?? null) as Json | null;
    if (current && blocks(current, jobId, String(fields.customerId ?? ''), nowMs)) return false;
    tx.set(ref, { sellerId, jobId, date: slot.date, slotId: slot.slotId, ...fields, updatedAt: new Date(nowMs) });
    return true;
  });
}

/**
 * Checks the window again and holds it for the payment. Called when the order
 * is created and again when the payment page is opened.
 */
export async function holdInstallSlot(params: {
  sellerId: string;
  jobId: string;
  customerId: string;
  slot: { date: string; slotId: string };
  nowMs?: number;
}): Promise<InstallSlot> {
  const nowMs = params.nowMs ?? Date.now();
  const free = await listSellerInstallSlots(params.sellerId, nowMs, params.jobId, params.customerId);
  const slot = free.find((s) => s.date === params.slot.date && s.slotId === params.slot.slotId);
  if (!slot) throw new HttpsError('failed-precondition', SLOT_TAKEN_MESSAGE);
  const held = await claim(
    params.sellerId,
    params.jobId,
    slot,
    { state: 'held', customerId: params.customerId, holdExpiresAt: new Date(nowMs + INSTALL_SLOT_HOLD_MS) },
    nowMs,
  );
  if (!held) throw new HttpsError('failed-precondition', SLOT_TAKEN_MESSAGE);
  return slot;
}

/** Paid, or accepted by the seller. False: another order has the window. */
export async function bookInstallSlot(
  sellerId: string,
  jobId: string,
  slot: { date: string; slotId: string },
  nowMs = Date.now(),
): Promise<boolean> {
  return claim(sellerId, jobId, slot, { state: 'booked' }, nowMs);
}

/** Frees the window, only if this order is the one holding it. */
export async function releaseInstallSlot(
  sellerId: string,
  jobId: string,
  slot: { date: string; slotId: string },
): Promise<void> {
  const ref = bookingRef(sellerId, slot);
  await db().runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data();
    if (current && String(current.jobId) === jobId) tx.delete(ref);
  });
}

/** `productOrder.requestedSlot` as stored on the order job. */
export function requestedSlotOf(job: Json): { date: string; slotId: string; label: string } | null {
  const raw = (job.productOrder as Json | undefined)?.requestedSlot as Json | null | undefined;
  if (!raw) return null;
  const slot = installSlot(String(raw.date ?? ''), String(raw.slotId ?? ''));
  return slot ? { date: slot.date, slotId: slot.slotId, label: slot.label } : null;
}
