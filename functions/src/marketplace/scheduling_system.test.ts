import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  computeJobDurationMinutes,
  intervalsOverlap,
  istanbulDayOfWeek,
  istanbulMinutesOfDay,
  rankScheduleBackupCandidates,
  sanitizeCustomerScheduleProjection,
  validateCalendarBreakOverlap,
  validateCalendarShiftBounds,
  validateConcurrentCapacity,
  validateDailyCapacity,
  validateProviderCalendarAvailability,
  validateScheduleBlocks,
  validateTravelGapMinutes,
} from './scheduling_system';
describe('scheduling intervals', () => {
  it('detects overlap', () => {
    const aStart = new Date('2026-07-26T10:00:00+03:00');
    const aEnd = new Date('2026-07-26T12:00:00+03:00');
    const bStart = new Date('2026-07-26T11:00:00+03:00');
    const bEnd = new Date('2026-07-26T13:00:00+03:00');
    assert.equal(intervalsOverlap(aStart, aEnd, bStart, bEnd), true);
  });

  it('allows non-overlapping windows', () => {
    const aStart = new Date('2026-07-26T10:00:00+03:00');
    const aEnd = new Date('2026-07-26T11:00:00+03:00');
    const bStart = new Date('2026-07-26T12:00:00+03:00');
    const bEnd = new Date('2026-07-26T13:00:00+03:00');
    assert.equal(intervalsOverlap(aStart, aEnd, bStart, bEnd), false);
  });
});

describe('scheduling capacity', () => {
  it('enforces concurrent capacity', () => {
    assert.equal(validateConcurrentCapacity(2, 2, 0, false), 'Eşzamanlı kapasite dolu.');
    assert.equal(validateConcurrentCapacity(1, 2, 1, false), 'Eşzamanlı kapasite dolu.');
    assert.equal(validateConcurrentCapacity(1, 2, 0, false), null);
    assert.equal(validateConcurrentCapacity(0, 1, 0, false), null);
    assert.equal(validateConcurrentCapacity(1, 1, 0, false), 'Eşzamanlı kapasite dolu.');
  });

  it('enforces daily capacity', () => {
    assert.equal(validateDailyCapacity(4, 4), 'Günlük iş limiti dolu.');
    assert.equal(validateDailyCapacity(2, 4), null);
    assert.equal(validateDailyCapacity(1, 2), null);
    assert.equal(validateDailyCapacity(2, 2), 'Günlük iş limiti dolu.');
  });

  it('enforces travel gap', () => {
    const prevEnd = new Date('2026-07-26T11:00:00+03:00');
    const nextStart = new Date('2026-07-26T11:10:00+03:00');
    assert.equal(validateTravelGapMinutes(prevEnd, nextStart, 20), 'İşler arası yol süresi yetersiz.');
    const okStart = new Date('2026-07-26T11:30:00+03:00');
    assert.equal(validateTravelGapMinutes(prevEnd, okStart, 20), null);
  });
});

describe('scheduling duration model', () => {
  it('computes duration from category and complexity', () => {
    const out = computeJobDurationMinutes({
      category: 'Elektrik',
      propertySize: 'large',
      complexity: 'high',
      teamSize: 2,
    });
    assert.ok(Number(out.estimatedServiceMinutes) >= 75);
    assert.ok(Number(out.totalBlockedMinutes) > Number(out.estimatedServiceMinutes));
  });
});

describe('backup ranking', () => {
  it('is deterministic for same seed', () => {
    const providers = [
      { id: 'p1', providerStatus: 'approved', documentsValid: true, availableNow: true, emergencyCapable: true, primaryCategory: 'Elektrik', serviceCategories: [], rating: 4, capacity: 2, capacityRemaining: 1, activeJobCount: 0, avgResponseMinutes: 10 },
      { id: 'p2', providerStatus: 'approved', documentsValid: true, availableNow: true, emergencyCapable: true, primaryCategory: 'Elektrik', serviceCategories: [], rating: 5, capacity: 2, capacityRemaining: 2, activeJobCount: 0, avgResponseMinutes: 8 },
      { id: 'p3', providerStatus: 'approved', documentsValid: true, availableNow: true, emergencyCapable: true, primaryCategory: 'Elektrik', serviceCategories: [], rating: 3, capacity: 2, capacityRemaining: 1, activeJobCount: 1, avgResponseMinutes: 12 },
    ];
    const first = rankScheduleBackupCandidates(providers, 'Elektrik', 'job-1:Elektrik');
    const second = rankScheduleBackupCandidates(providers, 'Elektrik', 'job-1:Elektrik');
    assert.deepEqual(first.map((p) => p.id), second.map((p) => p.id));
    assert.equal(first[0].backupRank, 'primary');
    assert.equal(first[1].backupRank, 'first_backup');
    assert.equal(first[2].backupRank, 'second_backup');
  });
});

describe('customer projection', () => {
  it('hides backup identities and internal scores', () => {
    const out = sanitizeCustomerScheduleProjection({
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
    assert.equal('backupProviderId1' in out, false);
    assert.equal('capacityScore' in out, false);
    assert.equal(out.providerAssigned, true);
    assert.equal(out.canReschedule, true);
  });
});

describe('schedule block enforcement', () => {
  const calendar = {
    workingDays: [1, 2, 3, 4, 5],
    shiftStart: '09:00',
    shiftEnd: '18:00',
    breaks: [{ start: '12:30', end: '13:30' }],
  };

  it('denies outside shift boundaries', () => {
    const start = new Date('2026-07-27T06:00:00+03:00');
    const end = new Date('2026-07-27T07:00:00+03:00');
    assert.match(
      validateCalendarShiftBounds(start, end, calendar) ?? '',
      /çalışma saatleri dışında/,
    );
  });

  it('denies break overlap', () => {
    const start = new Date('2026-07-27T12:45:00+03:00');
    const end = new Date('2026-07-27T13:15:00+03:00');
    assert.equal(validateCalendarBreakOverlap(start, end, calendar), 'Usta bu saat aralığında müsait değil.');
  });

  // isScheduleBlockActive() filters blocks whose endAt is already in the
  // past relative to `now` (defaults to the real wall-clock time when the
  // caller omits it). These two tests fix fixture dates in 2026-07-27, so
  // they must pin `now` to that same window — otherwise they silently
  // "expire" and start failing on any later run date, which is exactly
  // what happened here (regression confirmed 2026-08-04: not a product
  // bug, a time-bomb test).
  const fixedNow = new Date('2026-07-27T08:00:00+03:00');

  it('denies approved leave blocks', () => {
    const start = new Date('2026-07-27T10:00:00+03:00');
    const end = new Date('2026-07-27T11:00:00+03:00');
    const blocks = [{
      blockType: 'leave',
      startAt: '2026-07-27T09:30:00+03:00',
      endAt: '2026-07-27T12:00:00+03:00',
    }];
    assert.match(
      validateScheduleBlocks(start, end, blocks, fixedNow) ?? '',
      /izin veya kapalı zaman/,
    );
  });

  it('allows open override outside shift', () => {
    const start = new Date('2026-07-27T06:30:00+03:00');
    const end = new Date('2026-07-27T07:00:00+03:00');
    const blocks = [{
      blockType: 'override_open',
      startAt: '2026-07-27T06:00:00+03:00',
      endAt: '2026-07-27T08:00:00+03:00',
    }];
    assert.equal(
      validateProviderCalendarAvailability(start, end, calendar, blocks, fixedNow),
      null,
    );
  });

  it('ignores cancelled and expired blocks', () => {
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
    assert.equal(
      validateProviderCalendarAvailability(start, end, calendar, blocks, new Date('2026-07-27T08:00:00+03:00')),
      null,
    );
  });

  it('uses Europe/Istanbul day-of-week consistently', () => {
    const monday = new Date('2026-07-27T10:00:00+03:00');
    assert.equal(istanbulDayOfWeek(monday), 1);
    assert.equal(istanbulMinutesOfDay(monday), 10 * 60);
  });
});

describe('P1: reportProviderNoShow — customer self-service backup/no-show path', () => {
  const root = join(__dirname, '..', '..');
  const src = readFileSync(join(root, 'src', 'marketplace', 'scheduling_system.ts'), 'utf8');
  const handlerBody = src.slice(
    src.indexOf('export async function reportProviderNoShowHandler'),
  );

  it('only the job owner (customer) can report a no-show', () => {
    assert.match(handlerBody, /text\(job\.customerId\) !== uid/);
  });

  it('is only allowed once a provider is already on the way or arrived', () => {
    assert.match(
      src,
      /NO_SHOW_ELIGIBLE_STATUSES = new Set\(\['provider_on_the_way', 'provider_arrived'\]\)/,
    );
    assert.match(handlerBody, /NO_SHOW_ELIGIBLE_STATUSES\.has\(text\(job\.status\)\)/);
  });

  it('lists candidates without activating anything when no slot is chosen', () => {
    assert.match(handlerBody, /if \(!activateSlot\) \{/);
    assert.match(handlerBody, /getBackupProviderCandidatesInternal\(job, environment, testRunId\)/);
  });

  it('reuses the same activation core as the staff-only activateBackupProviderHandler (no duplicate workflow)', () => {
    const staffBody = src.slice(
      src.indexOf('export async function activateBackupProviderHandler'),
      src.indexOf('export async function reportProviderNoShowHandler'),
    );
    assert.match(staffBody, /activateBackupProviderCore\(\{/);
    assert.match(handlerBody, /activateBackupProviderCore\(\{/);
  });

  it('is registered as a callable in index.ts', () => {
    const indexSrc = readFileSync(join(root, 'src', 'index.ts'), 'utf8');
    assert.match(indexSrc, /reportProviderNoShow/);
  });

  it('logs the report as a queryable, provider-visible record — not just a side effect of activation', () => {
    const body = src.slice(
      src.indexOf('export async function reportProviderNoShowHandler'),
      src.indexOf('if (!activateSlot)'),
    );
    assert.match(body, /collection\('providerNoShowReports'\)/);
    assert.match(body, /status: 'reported'/);
  });
});

describe('P1: disputeProviderNoShowReport — the reported provider can contest it', () => {
  const root = join(__dirname, '..', '..');
  const src = readFileSync(join(root, 'src', 'marketplace', 'scheduling_system.ts'), 'utf8');
  const handlerBody = src.slice(
    src.indexOf('export async function disputeProviderNoShowReportHandler'),
    src.indexOf('export async function rescheduleJobHandler'),
  );

  it('only the reported provider can dispute their own report', () => {
    assert.match(handlerBody, /text\(report\.providerId\) !== uid/);
  });

  it('requires a real statement, not an empty rubber-stamp dispute', () => {
    assert.match(handlerBody, /statement\.length < 10/);
  });

  it('cannot dispute a report that was already responded to', () => {
    assert.match(handlerBody, /text\(report\.status\) !== 'reported'/);
  });

  it('marks the report disputed with the provider statement attached, never deletes it', () => {
    assert.match(handlerBody, /status: 'disputed'/);
    assert.match(handlerBody, /providerStatement: statement/);
  });

  it('is registered as a callable in index.ts', () => {
    const indexSrc = readFileSync(join(root, 'src', 'index.ts'), 'utf8');
    assert.match(indexSrc, /disputeProviderNoShowReport/);
  });
});