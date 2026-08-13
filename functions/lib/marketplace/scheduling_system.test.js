"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const scheduling_system_1 = require("./scheduling_system");
(0, node_test_1.describe)('scheduling intervals', () => {
    (0, node_test_1.it)('detects overlap', () => {
        const aStart = new Date('2026-07-26T10:00:00+03:00');
        const aEnd = new Date('2026-07-26T12:00:00+03:00');
        const bStart = new Date('2026-07-26T11:00:00+03:00');
        const bEnd = new Date('2026-07-26T13:00:00+03:00');
        strict_1.default.equal((0, scheduling_system_1.intervalsOverlap)(aStart, aEnd, bStart, bEnd), true);
    });
    (0, node_test_1.it)('allows non-overlapping windows', () => {
        const aStart = new Date('2026-07-26T10:00:00+03:00');
        const aEnd = new Date('2026-07-26T11:00:00+03:00');
        const bStart = new Date('2026-07-26T12:00:00+03:00');
        const bEnd = new Date('2026-07-26T13:00:00+03:00');
        strict_1.default.equal((0, scheduling_system_1.intervalsOverlap)(aStart, aEnd, bStart, bEnd), false);
    });
});
(0, node_test_1.describe)('scheduling capacity', () => {
    (0, node_test_1.it)('enforces concurrent capacity', () => {
        strict_1.default.equal((0, scheduling_system_1.validateConcurrentCapacity)(2, 2, 0, false), 'Eşzamanlı kapasite dolu.');
        strict_1.default.equal((0, scheduling_system_1.validateConcurrentCapacity)(1, 2, 1, false), 'Eşzamanlı kapasite dolu.');
        strict_1.default.equal((0, scheduling_system_1.validateConcurrentCapacity)(1, 2, 0, false), null);
        strict_1.default.equal((0, scheduling_system_1.validateConcurrentCapacity)(0, 1, 0, false), null);
        strict_1.default.equal((0, scheduling_system_1.validateConcurrentCapacity)(1, 1, 0, false), 'Eşzamanlı kapasite dolu.');
    });
    (0, node_test_1.it)('enforces daily capacity', () => {
        strict_1.default.equal((0, scheduling_system_1.validateDailyCapacity)(4, 4), 'Günlük iş limiti dolu.');
        strict_1.default.equal((0, scheduling_system_1.validateDailyCapacity)(2, 4), null);
        strict_1.default.equal((0, scheduling_system_1.validateDailyCapacity)(1, 2), null);
        strict_1.default.equal((0, scheduling_system_1.validateDailyCapacity)(2, 2), 'Günlük iş limiti dolu.');
    });
    (0, node_test_1.it)('enforces travel gap', () => {
        const prevEnd = new Date('2026-07-26T11:00:00+03:00');
        const nextStart = new Date('2026-07-26T11:10:00+03:00');
        strict_1.default.equal((0, scheduling_system_1.validateTravelGapMinutes)(prevEnd, nextStart, 20), 'İşler arası yol süresi yetersiz.');
        const okStart = new Date('2026-07-26T11:30:00+03:00');
        strict_1.default.equal((0, scheduling_system_1.validateTravelGapMinutes)(prevEnd, okStart, 20), null);
    });
});
(0, node_test_1.describe)('scheduling duration model', () => {
    (0, node_test_1.it)('computes duration from category and complexity', () => {
        const out = (0, scheduling_system_1.computeJobDurationMinutes)({
            category: 'Elektrik',
            propertySize: 'large',
            complexity: 'high',
            teamSize: 2,
        });
        strict_1.default.ok(Number(out.estimatedServiceMinutes) >= 75);
        strict_1.default.ok(Number(out.totalBlockedMinutes) > Number(out.estimatedServiceMinutes));
    });
});
(0, node_test_1.describe)('backup ranking', () => {
    (0, node_test_1.it)('is deterministic for same seed', () => {
        const providers = [
            { id: 'p1', providerStatus: 'approved', documentsValid: true, availableNow: true, emergencyCapable: true, primaryCategory: 'Elektrik', serviceCategories: [], rating: 4, capacity: 2, capacityRemaining: 1, activeJobCount: 0, avgResponseMinutes: 10 },
            { id: 'p2', providerStatus: 'approved', documentsValid: true, availableNow: true, emergencyCapable: true, primaryCategory: 'Elektrik', serviceCategories: [], rating: 5, capacity: 2, capacityRemaining: 2, activeJobCount: 0, avgResponseMinutes: 8 },
            { id: 'p3', providerStatus: 'approved', documentsValid: true, availableNow: true, emergencyCapable: true, primaryCategory: 'Elektrik', serviceCategories: [], rating: 3, capacity: 2, capacityRemaining: 1, activeJobCount: 1, avgResponseMinutes: 12 },
        ];
        const first = (0, scheduling_system_1.rankScheduleBackupCandidates)(providers, 'Elektrik', 'job-1:Elektrik');
        const second = (0, scheduling_system_1.rankScheduleBackupCandidates)(providers, 'Elektrik', 'job-1:Elektrik');
        strict_1.default.deepEqual(first.map((p) => p.id), second.map((p) => p.id));
        strict_1.default.equal(first[0].backupRank, 'primary');
        strict_1.default.equal(first[1].backupRank, 'first_backup');
        strict_1.default.equal(first[2].backupRank, 'second_backup');
    });
});
(0, node_test_1.describe)('customer projection', () => {
    (0, node_test_1.it)('hides backup identities and internal scores', () => {
        const out = (0, scheduling_system_1.sanitizeCustomerScheduleProjection)({
            expectedStartAt: '2026-07-26T14:00:00+03:00',
            arrivalWindowStartAt: '2026-07-26T13:45:00+03:00',
            arrivalWindowEndAt: '2026-07-26T14:15:00+03:00',
            activeProviderId: 'provider_a',
            backupProviderId1: 'provider_b',
            capacityScore: 0.91,
            customerProviderStatusLabel: 'Usta atandı',
            canReschedule: true,
            nextAction: 'payment',
        });
        strict_1.default.equal('backupProviderId1' in out, false);
        strict_1.default.equal('capacityScore' in out, false);
        strict_1.default.equal(out.providerAssigned, true);
        strict_1.default.equal(out.canReschedule, true);
    });
});
(0, node_test_1.describe)('schedule block enforcement', () => {
    const calendar = {
        workingDays: [1, 2, 3, 4, 5],
        shiftStart: '09:00',
        shiftEnd: '18:00',
        breaks: [{ start: '12:30', end: '13:30' }],
    };
    (0, node_test_1.it)('denies outside shift boundaries', () => {
        const start = new Date('2026-07-27T06:00:00+03:00');
        const end = new Date('2026-07-27T07:00:00+03:00');
        strict_1.default.match((0, scheduling_system_1.validateCalendarShiftBounds)(start, end, calendar) ?? '', /çalışma saatleri dışında/);
    });
    (0, node_test_1.it)('denies break overlap', () => {
        const start = new Date('2026-07-27T12:45:00+03:00');
        const end = new Date('2026-07-27T13:15:00+03:00');
        strict_1.default.equal((0, scheduling_system_1.validateCalendarBreakOverlap)(start, end, calendar), 'Usta bu saat aralığında müsait değil.');
    });
    // isScheduleBlockActive() filters blocks whose endAt is already in the
    // past relative to `now` (defaults to the real wall-clock time when the
    // caller omits it). These two tests fix fixture dates in 2026-07-27, so
    // they must pin `now` to that same window — otherwise they silently
    // "expire" and start failing on any later run date, which is exactly
    // what happened here (regression confirmed 2026-08-04: not a product
    // bug, a time-bomb test).
    const fixedNow = new Date('2026-07-27T08:00:00+03:00');
    (0, node_test_1.it)('denies approved leave blocks', () => {
        const start = new Date('2026-07-27T10:00:00+03:00');
        const end = new Date('2026-07-27T11:00:00+03:00');
        const blocks = [{
                blockType: 'leave',
                startAt: '2026-07-27T09:30:00+03:00',
                endAt: '2026-07-27T12:00:00+03:00',
            }];
        strict_1.default.match((0, scheduling_system_1.validateScheduleBlocks)(start, end, blocks, fixedNow) ?? '', /izin veya kapalı zaman/);
    });
    (0, node_test_1.it)('allows open override outside shift', () => {
        const start = new Date('2026-07-27T06:30:00+03:00');
        const end = new Date('2026-07-27T07:00:00+03:00');
        const blocks = [{
                blockType: 'override_open',
                startAt: '2026-07-27T06:00:00+03:00',
                endAt: '2026-07-27T08:00:00+03:00',
            }];
        strict_1.default.equal((0, scheduling_system_1.validateProviderCalendarAvailability)(start, end, calendar, blocks, fixedNow), null);
    });
    (0, node_test_1.it)('ignores cancelled and expired blocks', () => {
        const start = new Date('2026-07-27T10:00:00+03:00');
        const end = new Date('2026-07-27T11:00:00+03:00');
        const blocks = [
            {
                blockType: 'unavailable',
                status: 'cancelled',
                startAt: '2026-07-27T09:00:00+03:00',
                endAt: '2026-07-27T12:00:00+03:00',
            },
            {
                blockType: 'leave',
                startAt: '2026-07-27T08:00:00+03:00',
                endAt: '2026-07-26T09:00:00+03:00',
            },
        ];
        strict_1.default.equal((0, scheduling_system_1.validateProviderCalendarAvailability)(start, end, calendar, blocks, new Date('2026-07-27T08:00:00+03:00')), null);
    });
    (0, node_test_1.it)('uses Europe/Istanbul day-of-week consistently', () => {
        const monday = new Date('2026-07-27T10:00:00+03:00');
        strict_1.default.equal((0, scheduling_system_1.istanbulDayOfWeek)(monday), 1);
        strict_1.default.equal((0, scheduling_system_1.istanbulMinutesOfDay)(monday), 10 * 60);
    });
});
(0, node_test_1.describe)('P1: reportProviderNoShow — customer self-service backup/no-show path', () => {
    const root = (0, node_path_1.join)(__dirname, '..', '..');
    const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'scheduling_system.ts'), 'utf8');
    const handlerBody = src.slice(src.indexOf('export async function reportProviderNoShowHandler'));
    (0, node_test_1.it)('only the job owner (customer) can report a no-show', () => {
        strict_1.default.match(handlerBody, /text\(job\.customerId\) !== uid/);
    });
    (0, node_test_1.it)('is only allowed once a provider is already on the way or arrived', () => {
        strict_1.default.match(src, /NO_SHOW_ELIGIBLE_STATUSES = new Set\(\['provider_on_the_way', 'provider_arrived'\]\)/);
        strict_1.default.match(handlerBody, /NO_SHOW_ELIGIBLE_STATUSES\.has\(text\(job\.status\)\)/);
    });
    (0, node_test_1.it)('lists candidates without activating anything when no slot is chosen', () => {
        strict_1.default.match(handlerBody, /if \(!activateSlot\) \{/);
        strict_1.default.match(handlerBody, /getBackupProviderCandidatesInternal\(job, environment, testRunId\)/);
    });
    (0, node_test_1.it)('reuses the same activation core as the staff-only activateBackupProviderHandler (no duplicate workflow)', () => {
        const staffBody = src.slice(src.indexOf('export async function activateBackupProviderHandler'), src.indexOf('export async function reportProviderNoShowHandler'));
        strict_1.default.match(staffBody, /activateBackupProviderCore\(\{/);
        strict_1.default.match(handlerBody, /activateBackupProviderCore\(\{/);
    });
    (0, node_test_1.it)('is registered as a callable in index.ts', () => {
        const indexSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'index.ts'), 'utf8');
        strict_1.default.match(indexSrc, /reportProviderNoShow/);
    });
    (0, node_test_1.it)('logs the report as a queryable, provider-visible record — not just a side effect of activation', () => {
        const body = src.slice(src.indexOf('export async function reportProviderNoShowHandler'), src.indexOf('if (!activateSlot)'));
        strict_1.default.match(body, /collection\('providerNoShowReports'\)/);
        strict_1.default.match(body, /status: 'reported'/);
    });
});
(0, node_test_1.describe)('P1: disputeProviderNoShowReport — the reported provider can contest it', () => {
    const root = (0, node_path_1.join)(__dirname, '..', '..');
    const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'marketplace', 'scheduling_system.ts'), 'utf8');
    const handlerBody = src.slice(src.indexOf('export async function disputeProviderNoShowReportHandler'), src.indexOf('export async function rescheduleJobHandler'));
    (0, node_test_1.it)('only the reported provider can dispute their own report', () => {
        strict_1.default.match(handlerBody, /text\(report\.providerId\) !== uid/);
    });
    (0, node_test_1.it)('requires a real statement, not an empty rubber-stamp dispute', () => {
        strict_1.default.match(handlerBody, /statement\.length < 10/);
    });
    (0, node_test_1.it)('cannot dispute a report that was already responded to', () => {
        strict_1.default.match(handlerBody, /text\(report\.status\) !== 'reported'/);
    });
    (0, node_test_1.it)('marks the report disputed with the provider statement attached, never deletes it', () => {
        strict_1.default.match(handlerBody, /status: 'disputed'/);
        strict_1.default.match(handlerBody, /providerStatement: statement/);
    });
    (0, node_test_1.it)('is registered as a callable in index.ts', () => {
        const indexSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'index.ts'), 'utf8');
        strict_1.default.match(indexSrc, /disputeProviderNoShowReport/);
    });
});
