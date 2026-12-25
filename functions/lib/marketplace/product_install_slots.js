"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.SLOT_TAKEN_MESSAGE = exports.SLOT_BOOKINGS_COLLECTION = exports.INSTALL_SLOT_HOLD_MS = exports.INSTALL_SLOT_MIN_NOTICE_MS = exports.INSTALL_SLOT_DAYS = exports.INSTALL_SLOTS = void 0;
exports.installSlot = installSlot;
exports.installSlotContaining = installSlotContaining;
exports.isSlotBookingActive = isSlotBookingActive;
exports.freeInstallSlots = freeInstallSlots;
exports.installSlotDays = installSlotDays;
exports.listSellerInstallSlots = listSellerInstallSlots;
exports.holdInstallSlot = holdInstallSlot;
exports.bookInstallSlot = bookInstallSlot;
exports.releaseInstallSlot = releaseInstallSlot;
exports.requestedSlotOf = requestedSlotOf;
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
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const scheduling_system_1 = require("./scheduling_system");
const product_order_core_1 = require("./product_order_core");
const db = () => admin.firestore();
/** The three arrival windows, Istanbul time. */
exports.INSTALL_SLOTS = [
    { id: '09-12', start: '09:00', end: '12:00' },
    { id: '12-15', start: '12:00', end: '15:00' },
    { id: '15-18', start: '15:00', end: '18:00' },
];
/** The legal limit for performing a distance sale, see `latestInstallMs`. */
exports.INSTALL_SLOT_DAYS = product_order_core_1.INSTALL_LIMIT_DAYS;
/**
 * The seller's planned jobs and leave blocks are read without a date filter, so
 * the read is kept wide enough for the whole horizon.
 */
const SELLER_SCHEDULE_READ_LIMIT = 500;
/** The seller has 24 hours to accept an order, so nothing sooner is offered. */
exports.INSTALL_SLOT_MIN_NOTICE_MS = 24 * 60 * 60 * 1000;
exports.INSTALL_SLOT_HOLD_MS = 15 * 60 * 1000;
exports.SLOT_BOOKINGS_COLLECTION = 'productSlotBookings';
/** Same travel gap the job scheduler keeps between two jobs. */
const TRAVEL_GAP_MS = 20 * 60 * 1000;
const DEFAULT_CALENDAR = {
    workingDays: [1, 2, 3, 4, 5, 6],
    shiftStart: '09:00',
    shiftEnd: '18:00',
    maxDailyJobs: 4,
};
exports.SLOT_TAKEN_MESSAGE = 'Seçtiğiniz montaj saati doldu. Lütfen başka bir saat seçin.';
function millis(value) {
    if (value instanceof Date)
        return value.getTime();
    const t = value;
    return t && typeof t.toMillis === 'function' ? t.toMillis() : 0;
}
/** Turkey keeps UTC+3 all year. */
function istanbulTime(date, hm) {
    return new Date(`${date}T${hm}:00+03:00`);
}
function installSlot(date, slotId) {
    const slot = exports.INSTALL_SLOTS.find((s) => s.id === slotId);
    if (!slot || !/^\d{4}-\d{2}-\d{2}$/.test(date))
        return null;
    const startAt = istanbulTime(date, slot.start);
    if (Number.isNaN(startAt.getTime()) || (0, scheduling_system_1.istanbulYmd)(startAt) !== date)
        return null;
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
function installSlotContaining(at) {
    const date = (0, scheduling_system_1.istanbulYmd)(at);
    for (const slot of exports.INSTALL_SLOTS) {
        const candidate = installSlot(date, slot.id);
        if (at >= candidate.startAt && at < candidate.endAt)
            return candidate;
    }
    return null;
}
function isSlotBookingActive(booking, nowMs) {
    return booking.state === 'booked' || millis(booking.holdExpiresAt) > nowMs;
}
/** Pure: which windows of the next `INSTALL_SLOT_DAYS` days the seller can still take. */
function freeInstallSlots(params) {
    // A lunch break does not close a three-hour arrival window.
    const calendar = { ...DEFAULT_CALENDAR, ...params.calendar, breaks: [] };
    const now = new Date(params.nowMs);
    const free = [];
    for (let offset = 0; offset <= exports.INSTALL_SLOT_DAYS; offset++) {
        const date = (0, scheduling_system_1.istanbulYmd)(new Date(params.nowMs + offset * 24 * 60 * 60 * 1000));
        const bookedThatDay = params.booked.filter((b) => b.date === date);
        const jobsThatDay = params.busy.filter((b) => (0, scheduling_system_1.istanbulYmd)(b.startAt) === date).length;
        if ((0, scheduling_system_1.validateDailyCapacity)(bookedThatDay.length + jobsThatDay, Number(calendar.maxDailyJobs ?? 4)))
            continue;
        for (const { id } of exports.INSTALL_SLOTS) {
            const slot = installSlot(date, id);
            if (slot.startAt.getTime() < params.nowMs + exports.INSTALL_SLOT_MIN_NOTICE_MS)
                continue;
            if (bookedThatDay.some((b) => b.slotId === id))
                continue;
            if ((0, scheduling_system_1.validateProviderCalendarAvailability)(slot.startAt, slot.endAt, calendar, params.blocks, now))
                continue;
            const clashes = params.busy.some((b) => (0, scheduling_system_1.intervalsOverlap)(new Date(slot.startAt.getTime() - TRAVEL_GAP_MS), new Date(slot.endAt.getTime() + TRAVEL_GAP_MS), b.startAt, b.endAt));
            if (!clashes)
                free.push(slot);
        }
    }
    return free;
}
/** The same windows grouped by day, in order: a long horizon stays a short answer. */
function installSlotDays(slots) {
    const days = [];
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
function blocks(booking, jobId, customerId, nowMs) {
    if (String(booking.jobId) === jobId)
        return false;
    if (customerId && booking.state === 'held' && booking.customerId === customerId)
        return false;
    return isSlotBookingActive(booking, nowMs);
}
function bookingRef(sellerId, slot) {
    return db().collection(exports.SLOT_BOOKINGS_COLLECTION).doc(`${sellerId}_${slot.date}_${slot.slotId}`);
}
/** Windows the seller can take now; this order's own booking does not count. */
async function listSellerInstallSlots(sellerId, nowMs, jobId = '', customerId = '') {
    // Booking ids start with the seller and the date, so the days on offer are
    // read as one id range: old bookings never crowd out the ones that matter.
    const firstDay = (0, scheduling_system_1.istanbulYmd)(new Date(nowMs));
    const lastDay = (0, scheduling_system_1.istanbulYmd)(new Date(nowMs + exports.INSTALL_SLOT_DAYS * 24 * 60 * 60 * 1000));
    const bookingId = admin.firestore.FieldPath.documentId();
    const [calendar, scheduleBlocks, jobs, bookings] = await Promise.all([
        (0, scheduling_system_1.loadCalendar)(sellerId),
        (0, scheduling_system_1.loadScheduleBlocks)(sellerId, undefined, SELLER_SCHEDULE_READ_LIMIT),
        (0, scheduling_system_1.loadProviderJobs)(sellerId, undefined, SELLER_SCHEDULE_READ_LIMIT),
        db().collection(exports.SLOT_BOOKINGS_COLLECTION)
            .where(bookingId, '>=', `${sellerId}_${firstDay}`)
            .where(bookingId, '<=', `${sellerId}_${lastDay}_\uf8ff`)
            .get(),
    ]);
    const busy = [];
    for (const row of jobs) {
        if (String(row.jobId ?? '') === jobId || scheduling_system_1.TERMINAL_JOB_STATUSES.has(String(row.scheduleStatus ?? '')))
            continue;
        const startAt = millis(row.blockedStartAt) || millis(row.expectedStartAt);
        const endAt = millis(row.blockedEndAt) || millis(row.expectedEndAt);
        if (startAt && endAt)
            busy.push({ startAt: new Date(startAt), endAt: new Date(endAt) });
    }
    const booked = bookings.docs
        .map((d) => d.data())
        .filter((b) => String(b.sellerId) === sellerId && blocks(b, jobId, customerId, nowMs))
        .map((b) => ({ date: String(b.date), slotId: String(b.slotId) }));
    return freeInstallSlots({ nowMs, calendar, blocks: scheduleBlocks, busy, booked });
}
/** Writes the booking unless another order holds it. Returns false if it does. */
async function claim(sellerId, jobId, slot, fields, nowMs) {
    const ref = bookingRef(sellerId, slot);
    return db().runTransaction(async (tx) => {
        const current = ((await tx.get(ref)).data() ?? null);
        if (current && blocks(current, jobId, String(fields.customerId ?? ''), nowMs))
            return false;
        tx.set(ref, { sellerId, jobId, date: slot.date, slotId: slot.slotId, ...fields, updatedAt: new Date(nowMs) });
        return true;
    });
}
/**
 * Checks the window again and holds it for the payment. Called when the order
 * is created and again when the payment page is opened.
 */
async function holdInstallSlot(params) {
    const nowMs = params.nowMs ?? Date.now();
    const free = await listSellerInstallSlots(params.sellerId, nowMs, params.jobId, params.customerId);
    const slot = free.find((s) => s.date === params.slot.date && s.slotId === params.slot.slotId);
    if (!slot)
        throw new https_1.HttpsError('failed-precondition', exports.SLOT_TAKEN_MESSAGE);
    const held = await claim(params.sellerId, params.jobId, slot, { state: 'held', customerId: params.customerId, holdExpiresAt: new Date(nowMs + exports.INSTALL_SLOT_HOLD_MS) }, nowMs);
    if (!held)
        throw new https_1.HttpsError('failed-precondition', exports.SLOT_TAKEN_MESSAGE);
    return slot;
}
/** Paid, or accepted by the seller. False: another order has the window. */
async function bookInstallSlot(sellerId, jobId, slot, nowMs = Date.now()) {
    return claim(sellerId, jobId, slot, { state: 'booked' }, nowMs);
}
/** Frees the window, only if this order is the one holding it. */
async function releaseInstallSlot(sellerId, jobId, slot) {
    const ref = bookingRef(sellerId, slot);
    await db().runTransaction(async (tx) => {
        const current = (await tx.get(ref)).data();
        if (current && String(current.jobId) === jobId)
            tx.delete(ref);
    });
}
/** `productOrder.requestedSlot` as stored on the order job. */
function requestedSlotOf(job) {
    const raw = job.productOrder?.requestedSlot;
    if (!raw)
        return null;
    const slot = installSlot(String(raw.date ?? ''), String(raw.slotId ?? ''));
    return slot ? { date: slot.date, slotId: slot.slotId, label: slot.label } : null;
}
