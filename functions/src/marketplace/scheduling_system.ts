import { createHash, randomUUID } from 'crypto';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { assertEnvironmentIsolation } from '../admin/admin_control_center';
import {
  isProviderAtFullCapacity,
  providerMapProjection,
  rankEmergencyCandidates,
  resolveProviderCapacity,
} from '../admin/admin_operations';
import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';
import { adminFirestore } from '../test_accounts/admin_sdk';

type Json = Record<string, unknown>;
type Environment = 'sandbox' | 'live';

const db = () => adminFirestore();
const TZ = 'Europe/Istanbul';
const MAX_QUERY = 50;
const DEFAULT_SERVICE_MINUTES = 90;
const DEFAULT_PREP_MINUTES = 15;
const DEFAULT_TRAVEL_MINUTES = 30;
const DEFAULT_CLEANUP_MINUTES = 10;
const MIN_TRAVEL_GAP_MINUTES = 20;

const ACTIVE_JOB_STATUSES = new Set([
  'payment_pending', 'payment_received', 'paid_held', 'assigned', 'in_progress',
  'traveling', 'arrived', 'started', 'offer_accepted', 'odemeAlindi',
]);

export const TERMINAL_JOB_STATUSES = new Set(['completed', 'cancelled', 'closed', 'rejected']);

const PRIVATE_DENY = new Set([
  'iban', 'taxNumber', 'identityNumber', 'homeAddress', 'subMerchantKey',
  'fullAddress', 'addressLine', 'exactAddress',
]);

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function boundedLimit(value: unknown): number {
  const n = Number(value ?? 25);
  if (!Number.isFinite(n) || n < 1) return 25;
  return Math.min(MAX_QUERY, Math.floor(n));
}

function correlationId(): string {
  return `sch_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (value instanceof Timestamp) return value.toDate();
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function requestEnvironment(request: CallableRequest, ctxEnvironment?: Environment): Environment {
  const fromRequest = text(request.data?.environment);
  if (fromRequest === 'live' || fromRequest === 'sandbox') return fromRequest;
  const testRunId = text(request.data?.testRunId);
  if (testRunId) return 'sandbox';
  return ctxEnvironment === 'live' ? 'live' : 'sandbox';
}

function assertSchedulingIsolation(data: Json, environment: Environment, testRunId?: string): void {
  assertEnvironmentIsolation(
    { ...data, environment: data.environment ?? (data.isTestData ? 'sandbox' : 'live') },
    environment,
    testRunId,
  );
}

export function intervalsOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function parseHmToMinutes(hm: string): number {
  const [h, m] = hm.split(':').map((v) => Number(v));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 9 * 60;
  return h * 60 + m;
}

export function isWorkingDay(date: Date, workingDays: number[]): boolean {
  return workingDays.includes(istanbulDayOfWeek(date));
}

export function istanbulDayOfWeek(date: Date): number {
  const label = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(date);
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return map[label] ?? date.getDay();
}

export function istanbulYmd(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function istanbulMinutesOfDay(date: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return hour * 60 + minute;
}

function isDenyBlockType(blockType: string): boolean {
  return ['unavailable', 'leave', 'closed', 'manual', 'override_close', 'blocked'].includes(blockType);
}

function isOpenOverrideBlockType(blockType: string): boolean {
  return blockType === 'override_open' || blockType === 'availability_override_open' || blockType === 'open';
}

function isScheduleBlockActive(block: Json, now: Date): boolean {
  if (text(block.status) === 'cancelled') return false;
  const endAt = toDate(block.endAt);
  if (endAt && endAt.getTime() < now.getTime()) return false;
  const startAt = toDate(block.startAt);
  if (startAt && startAt.getTime() > now.getTime() + 365 * 24 * 3600_000) return false;
  return true;
}

function blockSpecificityScore(block: Json): number {
  const startAt = toDate(block.startAt);
  const endAt = toDate(block.endAt);
  let score = 0;
  const blockType = text(block.blockType);
  if (isOpenOverrideBlockType(blockType) || isDenyBlockType(blockType)) score += 1000;
  if (blockType === 'availability_override' || blockType === 'override') score += 900;
  if (startAt && endAt) {
    const hours = (endAt.getTime() - startAt.getTime()) / 3600_000;
    score += Math.max(0, 500 - Math.floor(hours));
  }
  return score;
}

export function validateCalendarShiftBounds(
  windowStart: Date,
  windowEnd: Date,
  calendar: Json,
): string | null {
  const workingDays = Array.isArray(calendar.workingDays)
    ? (calendar.workingDays as number[])
    : [1, 2, 3, 4, 5, 6];
  const shiftStart = parseHmToMinutes(text(calendar.shiftStart) || '09:00');
  const shiftEnd = parseHmToMinutes(text(calendar.shiftEnd) || '19:00');
  const startYmd = istanbulYmd(windowStart);
  const endYmd = istanbulYmd(windowEnd);
  if (startYmd !== endYmd) {
    return 'Seçilen saat ustanın çalışma saatleri dışında.';
  }
  if (!isWorkingDay(windowStart, workingDays)) {
    return 'Seçilen saat ustanın çalışma saatleri dışında.';
  }
  const startMin = istanbulMinutesOfDay(windowStart);
  const endMin = istanbulMinutesOfDay(windowEnd);
  if (startMin < shiftStart || endMin > shiftEnd) {
    return 'Seçilen saat ustanın çalışma saatleri dışında.';
  }
  return null;
}

export function validateCalendarBreakOverlap(
  windowStart: Date,
  windowEnd: Date,
  calendar: Json,
): string | null {
  const breaks = Array.isArray(calendar.breaks) ? (calendar.breaks as Json[]) : [];
  for (const row of breaks) {
    const breakStart = parseHmToMinutes(text(row.start) || '12:30');
    const breakEnd = parseHmToMinutes(text(row.end) || '13:30');
    const dayStart = new Date(windowStart);
    dayStart.setHours(0, 0, 0, 0);
    const breakStartDate = new Date(dayStart.getTime() + breakStart * 60_000);
    const breakEndDate = new Date(dayStart.getTime() + breakEnd * 60_000);
    // Compare using Istanbul wall-clock minutes on the same calendar day.
    const winStartMin = istanbulMinutesOfDay(windowStart);
    const winEndMin = istanbulMinutesOfDay(windowEnd);
    if (winStartMin < breakEnd && winEndMin > breakStart) {
      return 'Usta bu saat aralığında müsait değil.';
    }
  }
  return null;
}

export function validateScheduleBlocks(
  windowStart: Date,
  windowEnd: Date,
  blocks: Json[],
  now = new Date(),
): string | null {
  const active = blocks
    .filter((block) => isScheduleBlockActive(block, now))
    .filter((block) => {
      const startAt = toDate(block.startAt);
      const endAt = toDate(block.endAt);
      if (!startAt || !endAt) return false;
      return intervalsOverlap(windowStart, windowEnd, startAt, endAt);
    })
    .sort((a, b) => blockSpecificityScore(b) - blockSpecificityScore(a));

  if (!active.length) return null;

  const winner = active[0];
  const blockType = text(winner.blockType);
  const overrideKind = text(winner.overrideKind);
  if (isOpenOverrideBlockType(blockType) || overrideKind === 'open') return null;
  if (blockType === 'leave' || blockType === 'approved_leave') {
    return 'Ustanın bu saat için izin veya kapalı zaman kaydı bulunuyor.';
  }
  if (isDenyBlockType(blockType) || blockType === 'break') {
    return blockType === 'break'
      ? 'Usta bu saat aralığında müsait değil.'
      : 'Ustanın bu saat için izin veya kapalı zaman kaydı bulunuyor.';
  }
  return 'Usta bu saat aralığında müsait değil.';
}

export function validateProviderCalendarAvailability(
  windowStart: Date,
  windowEnd: Date,
  calendar: Json,
  blocks: Json[],
  now = new Date(),
): string | null {
  const active = blocks
    .filter((block) => isScheduleBlockActive(block, now))
    .filter((block) => {
      const startAt = toDate(block.startAt);
      const endAt = toDate(block.endAt);
      if (!startAt || !endAt) return false;
      return intervalsOverlap(windowStart, windowEnd, startAt, endAt);
    })
    .sort((a, b) => blockSpecificityScore(b) - blockSpecificityScore(a));

  if (active.length > 0) {
    const winner = active[0];
    const blockType = text(winner.blockType);
    const overrideKind = text(winner.overrideKind);
    if (isOpenOverrideBlockType(blockType) || overrideKind === 'open') return null;
    const denyIssue = validateScheduleBlocks(windowStart, windowEnd, blocks, now);
    if (denyIssue) return denyIssue;
  }

  const shiftIssue = validateCalendarShiftBounds(windowStart, windowEnd, calendar);
  if (shiftIssue) return shiftIssue;
  return validateCalendarBreakOverlap(windowStart, windowEnd, calendar);
}

export function computeJobDurationMinutes(job: Json, offer?: Json): Json {
  const category = text(job.category ?? job.primaryCategory);
  const packageCode = text(job.packageCode ?? job.servicePackage);
  const propertySize = text(job.propertySize ?? job.sizeBand);
  const complexity = text(job.complexity ?? job.jobComplexity);
  const teamSize = Number(job.teamSize ?? offer?.teamSize ?? 1);
  let base = DEFAULT_SERVICE_MINUTES;
  if (/temizlik/i.test(category)) base = 120;
  if (/elektrik/i.test(category)) base = 75;
  if (/tesisat/i.test(category)) base = 90;
  if (propertySize === 'large' || propertySize === 'buyuk') base += 45;
  if (complexity === 'high' || complexity === 'yuksek') base += 30;
  if (teamSize > 1) base = Math.round(base * 0.85);
  const historical = Number(job.historicalDurationMinutes ?? 0);
  if (historical > 30) base = Math.round((base + historical) / 2);
  const prep = Number(job.preparationMinutes ?? DEFAULT_PREP_MINUTES);
  const travel = Number(job.travelBufferMinutes ?? DEFAULT_TRAVEL_MINUTES);
  const cleanup = Number(job.cleanupBufferMinutes ?? DEFAULT_CLEANUP_MINUTES);
  const service = Math.max(30, base);
  return {
    estimatedServiceMinutes: service,
    preparationMinutes: prep,
    travelBufferMinutes: travel,
    cleanupBufferMinutes: cleanup,
    totalBlockedMinutes: prep + travel + service + cleanup,
  };
}

export function buildScheduleWindow(
  startAt: Date,
  duration: Json,
): { expectedStartAt: Date; expectedEndAt: Date; arrivalWindowStartAt: Date; arrivalWindowEndAt: Date } {
  const prep = Number(duration.preparationMinutes ?? DEFAULT_PREP_MINUTES);
  const travel = Number(duration.travelBufferMinutes ?? DEFAULT_TRAVEL_MINUTES);
  const service = Number(duration.estimatedServiceMinutes ?? DEFAULT_SERVICE_MINUTES);
  const cleanup = Number(duration.cleanupBufferMinutes ?? DEFAULT_CLEANUP_MINUTES);
  const expectedStartAt = new Date(startAt.getTime() + (prep + travel) * 60_000);
  const expectedEndAt = new Date(expectedStartAt.getTime() + (service + cleanup) * 60_000);
  const arrivalWindowStartAt = new Date(startAt.getTime() + prep * 60_000);
  const arrivalWindowEndAt = new Date(expectedStartAt.getTime() + 15 * 60_000);
  return { expectedStartAt, expectedEndAt, arrivalWindowStartAt, arrivalWindowEndAt };
}

export function validateConcurrentCapacity(
  activeJobCount: number,
  maxConcurrentJobs: number,
  emergencyReserve = 0,
  isEmergency = false,
): string | null {
  const limit = Math.max(0, maxConcurrentJobs - (isEmergency ? 0 : emergencyReserve));
  if (activeJobCount >= limit) return 'Eşzamanlı kapasite dolu.';
  return null;
}

export function validateDailyCapacity(
  bookedToday: number,
  maxDailyJobs: number,
): string | null {
  if (bookedToday >= maxDailyJobs) return 'Günlük iş limiti dolu.';
  return null;
}

export function validateTravelGapMinutes(
  previousEnd: Date | null,
  nextStart: Date,
  requiredMinutes: number,
): string | null {
  if (!previousEnd) return null;
  const gapMinutes = (nextStart.getTime() - previousEnd.getTime()) / 60_000;
  if (gapMinutes < requiredMinutes) {
    return 'İşler arası yol süresi yetersiz.';
  }
  return null;
}

export function deterministicBackupRankSeed(jobId: string, category: string): string {
  return createHash('sha256').update(`${jobId}:${category}:${TZ}`).digest('hex');
}

export function rankScheduleBackupCandidates(
  providers: Json[],
  requiredCategory: string,
  seed: string,
): Json[] {
  const ranked = rankEmergencyCandidates(providers, requiredCategory);
  if (!ranked.length) return [];
  const hash = createHash('sha256').update(seed).digest('hex');
  const stable = [...ranked].sort((a, b) => {
    const wa = Number(a.activeJobCount ?? 0);
    const wb = Number(b.activeJobCount ?? 0);
    if (wa !== wb) return wa - wb;
    return text(a.id).localeCompare(text(b.id));
  });
  const pivot = parseInt(hash.slice(0, 8), 16) % stable.length;
  const rotated = [...stable.slice(pivot), ...stable.slice(0, pivot)];
  return rotated.map((row, idx) => ({
    ...row,
    backupRank: idx === 0 ? 'primary' : idx === 1 ? 'first_backup' : idx === 2 ? 'second_backup' : `backup_${idx}`,
    displayLabel: idx === 0 ? 'Birincil usta' : idx === 1 ? '1. yedek' : idx === 2 ? '2. yedek' : 'Yedek',
  }));
}

export function sanitizeCustomerScheduleProjection(input: Json): Json {
  const out: Json = {
    appointmentDate: input.expectedStartAt ?? input.scheduledDate ?? null,
    arrivalWindowStart: input.arrivalWindowStartAt ?? null,
    arrivalWindowEnd: input.arrivalWindowEndAt ?? null,
    providerAssigned: Boolean(input.activeProviderId ?? input.primaryProviderId),
    providerStatusLabel: text(input.customerProviderStatusLabel) || 'Atama süreci devam ediyor',
    canReschedule: input.canReschedule === true,
    nextAction: text(input.nextAction) || null,
  };
  return out;
}

function defaultCalendar(providerId: string, environment: Environment, testRunId: string): Json {
  return {
    providerId,
    timezone: TZ,
    workingDays: [1, 2, 3, 4, 5, 6],
    shiftStart: '09:00',
    shiftEnd: '19:00',
    breaks: [{ start: '12:30', end: '13:30' }],
    maxConcurrentJobs: 2,
    maxDailyJobs: 4,
    emergencyReserveCapacity: 1,
    advanceBookingDays: 30,
    minimumNoticeMinutes: 120,
    emergencyAvailable: true,
    environment,
    isTestData: environment === 'sandbox',
    testRunId,
    updatedAt: FieldValue.serverTimestamp(),
  };
}

async function writeScheduleAudit(entry: Json): Promise<string> {
  const ref = db().collection('schedule_audit_events').doc();
  await ref.set({
    ...entry,
    serverTimestamp: FieldValue.serverTimestamp(),
  });
  return ref.id;
}

async function loadProviderUser(providerId: string): Promise<Json> {
  const snap = await db().collection('users').doc(providerId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Usta bulunamadı.');
  return { id: providerId, ...(snap.data() as Json) };
}

export async function loadCalendar(providerId: string): Promise<Json> {
  const snap = await db().collection('provider_calendars').doc(providerId).get();
  if (!snap.exists) return {};
  return snap.data() as Json;
}

export async function loadScheduleBlocks(
  providerId: string,
  testRunId?: string,
  limit = MAX_QUERY,
): Promise<Json[]> {
  let query = db().collection('provider_schedule_blocks')
    .where('providerId', '==', providerId)
    .limit(limit);
  if (testRunId) query = query.where('testRunId', '==', testRunId);
  const snap = await query.get();
  return snap.docs.map((d) => d.data() as Json);
}

async function loadTeamMemberProviderIds(providerId: string, provider: Json): Promise<string[]> {
  const teamId = text(provider.activeTeamId ?? provider.teamId);
  if (!teamId) return [];
  const snap = await db().collection('teams').doc(teamId).collection('members').limit(MAX_QUERY).get();
  return snap.docs
    .map((doc) => text(doc.id))
    .filter((id) => id && id !== providerId);
}

async function writeScheduleDenialAudit(entry: Json): Promise<void> {
  await writeScheduleAudit({
    action: 'scheduling_assignment_denied',
    ...entry,
  });
}

export async function loadProviderJobs(
  providerId: string,
  testRunId?: string,
  limit = MAX_QUERY,
): Promise<Json[]> {
  let query = db().collection('job_scheduling')
    .where('activeProviderId', '==', providerId)
    .limit(limit);
  if (testRunId) query = query.where('testRunId', '==', testRunId);
  const snap = await query.get();
  return snap.docs.map((d) => ({ jobId: d.id, ...(d.data() as Json) }));
}

function providerEligibilityFailure(provider: Json, category: string): string | null {
  const projected = providerMapProjection(text(provider.id), provider);
  if (projected.providerStatus !== 'approved') return 'Usta onaylı değil.';
  if (projected.documentsValid !== true) return 'Usta belgeleri geçerli değil.';
  if (provider.providerStatus === 'suspended') return 'Usta askıda.';
  if (projected.availableNow !== true && provider.emergencyAvailable !== true) return 'Usta müsait değil.';
  if (isProviderAtFullCapacity(projected)) return 'Usta kapasitesi dolu.';
  const categories = [text(projected.primaryCategory), ...((projected.serviceCategories as string[]) ?? [])];
  const norm = (v: string) => v.toLocaleLowerCase('tr-TR');
  if (!categories.some((c) => norm(c) === norm(category))) return 'Kategori uyumsuz.';
  return null;
}

async function providerTrustEligibilityFailure(
  provider: Json,
  params: {
    providerId: string;
    job: Json;
    environment: Environment;
    testRunId?: string;
    isEmergency?: boolean;
  },
): Promise<string | null> {
  const { validateProviderOperationalEligibility } = await import('./provider_eligibility');
  const category = text(params.job.category ?? params.job.primaryCategory);
  const result = await validateProviderOperationalEligibility(provider, {
    providerId: params.providerId,
    category,
    environment: params.environment,
    testRunId: params.testRunId,
    isEmergency: params.isEmergency === true,
    isHighValue: Number(params.job.totalPrice ?? params.job.price ?? 0) >= 5000,
    jobId: text(params.job.id ?? params.job.jobId),
  });
  return result.ok ? null : result.reason;
}

export async function recordSchedulingDenial(entry: Json): Promise<void> {
  await writeScheduleDenialAudit(entry);
}

async function assertSchedulingAssignmentFresh(params: {
  providerId: string;
  job: Json;
  offer?: Json;
  startAt?: Date;
  environment: Environment;
  testRunId?: string;
  isEmergency?: boolean;
  excludeJobId?: string;
  actorId?: string;
  actorRole?: string;
  action?: string;
}): Promise<{ ok: true; schedule: Json }> {
  const validation = await validateSchedulingAssignment(params);
  if (!validation.ok) {
    await writeScheduleDenialAudit({
      actorId: params.actorId ?? null,
      actorRole: params.actorRole ?? null,
      action: params.action ?? 'scheduling_assignment_denied',
      jobId: text(params.job.id ?? params.job.jobId ?? params.excludeJobId),
      providerId: params.providerId,
      reason: validation.reason,
      environment: params.environment,
      testRunId: params.testRunId ?? null,
      correlationId: correlationId(),
    });
    throw new HttpsError('failed-precondition', validation.reason);
  }
  const revalidation = await validateSchedulingAssignment(params);
  if (!revalidation.ok) {
    await writeScheduleDenialAudit({
      actorId: params.actorId ?? null,
      actorRole: params.actorRole ?? null,
      action: params.action ?? 'scheduling_assignment_denied',
      jobId: text(params.job.id ?? params.job.jobId ?? params.excludeJobId),
      providerId: params.providerId,
      reason: revalidation.reason,
      environment: params.environment,
      testRunId: params.testRunId ?? null,
      correlationId: correlationId(),
      metadata: { staleClientBypass: true },
    });
    throw new HttpsError('failed-precondition', revalidation.reason);
  }
  return revalidation;
}

export async function validateSchedulingAssignment(params: {
  providerId: string;
  job: Json;
  offer?: Json;
  startAt?: Date;
  environment: Environment;
  testRunId?: string;
  isEmergency?: boolean;
  excludeJobId?: string;
}): Promise<{ ok: true; schedule: Json } | { ok: false; reason: string }> {
  const provider = await loadProviderUser(params.providerId);
  assertSchedulingIsolation(provider, params.environment, params.testRunId);
  const category = text(params.job.category ?? params.job.primaryCategory);
  const eligibility = providerEligibilityFailure(provider, category);
  if (eligibility) return { ok: false, reason: eligibility };
  const trustEligibility = await providerTrustEligibilityFailure(provider, {
    providerId: params.providerId,
    job: params.job,
    environment: params.environment,
    testRunId: params.testRunId,
    isEmergency: params.isEmergency,
  });
  if (trustEligibility) return { ok: false, reason: trustEligibility };

  const calendar = {
    ...defaultCalendar(params.providerId, params.environment, text(params.testRunId)),
    ...(await loadCalendar(params.providerId)),
  };
  const duration = computeJobDurationMinutes(params.job, params.offer);
  const startAt = params.startAt ?? toDate(params.job.scheduledDate) ?? new Date(Date.now() + 2 * 3600_000);
  const window = buildScheduleWindow(startAt, duration);
  const providerBlocks = await loadScheduleBlocks(params.providerId, params.testRunId);
  const availabilityIssue = validateProviderCalendarAvailability(
    startAt,
    window.expectedEndAt,
    calendar,
    providerBlocks,
  );
  if (availabilityIssue) return { ok: false, reason: availabilityIssue };

  const teamMemberIds = await loadTeamMemberProviderIds(params.providerId, provider);
  for (const memberId of teamMemberIds) {
    const memberCalendar = {
      ...defaultCalendar(memberId, params.environment, text(params.testRunId)),
      ...(await loadCalendar(memberId)),
    };
    const memberBlocks = await loadScheduleBlocks(memberId, params.testRunId);
    const memberIssue = validateProviderCalendarAvailability(
      startAt,
      window.expectedEndAt,
      memberCalendar,
      memberBlocks,
    );
    if (memberIssue) return { ok: false, reason: 'Usta bu saat aralığında müsait değil.' };
  }

  const existing = (await loadProviderJobs(params.providerId, params.testRunId))
    .filter((row) => text(row.jobId) !== text(params.excludeJobId))
    .filter((row) => !TERMINAL_JOB_STATUSES.has(text(row.scheduleStatus)));

  const overlappingExisting = existing.filter((row) => {
    const otherStart = toDate(row.blockedStartAt) ?? toDate(row.expectedStartAt);
    const otherEnd = toDate(row.blockedEndAt) ?? toDate(row.expectedEndAt);
    if (!otherStart || !otherEnd) return false;
    return intervalsOverlap(window.expectedStartAt, window.expectedEndAt, otherStart, otherEnd);
  });

  for (const row of existing) {
    const otherStart = toDate(row.blockedStartAt) ?? toDate(row.expectedStartAt);
    const otherEnd = toDate(row.blockedEndAt) ?? toDate(row.expectedEndAt);
    if (!otherStart || !otherEnd) continue;
    if (otherEnd <= window.expectedStartAt) {
      const gapIssue = validateTravelGapMinutes(otherEnd, window.expectedStartAt, MIN_TRAVEL_GAP_MINUTES);
      if (gapIssue) return { ok: false, reason: gapIssue };
    } else if (window.expectedEndAt <= otherStart) {
      const gapIssue = validateTravelGapMinutes(window.expectedEndAt, otherStart, MIN_TRAVEL_GAP_MINUTES);
      if (gapIssue) return { ok: false, reason: gapIssue };
    }
  }

  if (overlappingExisting.length > 0) {
    const concurrentIssue = validateConcurrentCapacity(
      overlappingExisting.length,
      Number(calendar.maxConcurrentJobs ?? resolveProviderCapacity(provider)),
      Number(calendar.emergencyReserveCapacity ?? 0),
      params.isEmergency === true,
    );
    if (concurrentIssue) return { ok: false, reason: 'Bu saat aralığında başka bir iş var.' };
  }

  const sameDayBooked = existing.filter((row) => {
    const d = toDate(row.expectedStartAt);
    return d && d.toDateString() === window.expectedStartAt.toDateString();
  }).length;
  const dailyIssue = validateDailyCapacity(sameDayBooked, Number(calendar.maxDailyJobs ?? 4));
  if (dailyIssue) return { ok: false, reason: dailyIssue };

  return {
    ok: true,
    schedule: {
      ...duration,
      ...window,
      blockedStartAt: startAt,
      blockedEndAt: window.expectedEndAt,
      timezone: TZ,
    },
  };
}

export async function getProviderCalendarHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const providerId = text(request.data?.providerId) || uid;
  if (providerId !== uid) {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'jobs.read');
  }
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId);
  const provider = await loadProviderUser(providerId);
  assertSchedulingIsolation(provider, environment, testRunId);
  const calendarSnap = await db().collection('provider_calendars').doc(providerId).get();
  const blocksSnap = await db().collection('provider_schedule_blocks')
    .where('providerId', '==', providerId)
    .limit(boundedLimit(request.data?.limit))
    .get();
  return {
    calendar: calendarSnap.exists
      ? calendarSnap.data()
      : defaultCalendar(providerId, environment, testRunId),
    blocks: blocksSnap.docs.map((d) => d.data()),
    timezone: TZ,
  };
}

export async function updateProviderAvailabilityHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  let providerId = text(request.data?.providerId);
  const email = text(request.data?.email).toLowerCase();
  if (!providerId && email) {
    const byEmail = await db().collection('users').where('email', '==', email).limit(1).get();
    if (byEmail.empty) throw new HttpsError('not-found', 'Bu e-postayla kullanıcı bulunamadı.');
    providerId = byEmail.docs[0].id;
  }
  if (!providerId) providerId = uid;
  const reason = text(request.data?.reason);
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId);
  let actorRole = 'provider';
  if (providerId !== uid) {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'jobs.assign');
    if (!reason) throw new HttpsError('invalid-argument', 'Denetim nedeni gerekli.');
    actorRole = ctx.roleTemplate;
  }
  const provider = await loadProviderUser(providerId);
  assertSchedulingIsolation(provider, environment, testRunId);
  const ref = db().collection('provider_calendars').doc(providerId);
  const payload: Json = {
    providerId,
    timezone: TZ,
    workingDays: request.data?.workingDays ?? [1, 2, 3, 4, 5, 6],
    shiftStart: text(request.data?.shiftStart) || '09:00',
    shiftEnd: text(request.data?.shiftEnd) || '19:00',
    breaks: request.data?.breaks ?? [],
    maxConcurrentJobs: Number(request.data?.maxConcurrentJobs ?? 2),
    maxDailyJobs: Number(request.data?.maxDailyJobs ?? 4),
    emergencyReserveCapacity: Number(request.data?.emergencyReserveCapacity ?? 1),
    advanceBookingDays: Number(request.data?.advanceBookingDays ?? 30),
    minimumNoticeMinutes: Number(request.data?.minimumNoticeMinutes ?? 120),
    emergencyAvailable: request.data?.emergencyAvailable !== false,
    environment,
    isTestData: environment === 'sandbox',
    testRunId,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: uid,
  };
  await ref.set(payload, { merge: true });
  if (request.data?.block) {
    const block = request.data.block as Json;
    const blockRef = db().collection('provider_schedule_blocks').doc();
    await blockRef.set({
      blockId: blockRef.id,
      providerId,
      blockType: text(block.blockType) || 'unavailable',
      startAt: block.startAt ?? null,
      endAt: block.endAt ?? null,
      reason: text(block.reason) || reason || null,
      environment,
      testRunId,
      createdAt: FieldValue.serverTimestamp(),
    });
  }
  const corr = correlationId();
  await writeScheduleAudit({
    action: 'provider_availability_updated',
    actorId: uid,
    actorRole,
    providerId,
    reason: reason || null,
    correlationId: corr,
    environment,
    testRunId,
  });
  return { ok: true, providerId };
}

export async function getJobSchedulingOptionsHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const jobId = text(request.data?.jobId);
  if (!jobId) throw new HttpsError('invalid-argument', 'İş kimliği gerekli.');
  const jobSnap = await db().collection('jobs').doc(jobId).get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
  const job = jobSnap.data() as Json;
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId) || text(job.testRunId);
  assertSchedulingIsolation(job, environment, testRunId);
  const duration = computeJobDurationMinutes(job);
  const startAt = toDate(request.data?.preferredStartAt) ?? toDate(job.scheduledDate) ?? new Date(Date.now() + 4 * 3600_000);
  const window = buildScheduleWindow(startAt, duration);
  return {
    duration,
    ...window,
    timezone: TZ,
    canReschedule: !TERMINAL_JOB_STATUSES.has(text(job.status)),
  };
}

export async function assignScheduledProviderHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'jobs.assign');
  const jobId = text(request.data?.jobId);
  const providerId = text(request.data?.providerId);
  const reason = text(request.data?.reason) || 'manual_assignment';
  if (!jobId || !providerId) throw new HttpsError('invalid-argument', 'İş ve usta gerekli.');
  return assignProviderToJob({
    jobId,
    providerId,
    actorId: ctx.staffId,
    actorRole: ctx.roleTemplate,
    reason,
    environment: requestEnvironment(request, ctx.environment),
    testRunId: text(request.data?.testRunId) || ctx.testRunId,
    rankBackups: true,
  });
}

async function assignProviderToJob(params: {
  jobId: string;
  providerId: string;
  actorId: string;
  actorRole: string;
  reason: string;
  environment: Environment;
  testRunId: string;
  rankBackups?: boolean;
  slot?: 'primary' | 'backup_1' | 'backup_2';
}): Promise<Json> {
  const jobRef = db().collection('jobs').doc(params.jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
  const job = jobSnap.data() as Json;
  assertSchedulingIsolation(job, params.environment, params.testRunId);
  if (TERMINAL_JOB_STATUSES.has(text(job.status))) {
    throw new HttpsError('failed-precondition', 'Tamamlanmış iş yeniden atanamaz.');
  }
  const validation = await assertSchedulingAssignmentFresh({
    providerId: params.providerId,
    job: { ...job, id: params.jobId },
    environment: params.environment,
    testRunId: params.testRunId,
    excludeJobId: params.jobId,
    actorId: params.actorId,
    actorRole: params.actorRole,
    action: 'provider_assignment_denied',
  });

  let backup1: string | null = null;
  let backup2: string | null = null;
  if (params.rankBackups) {
    const candidates = await getBackupProviderCandidatesInternal(job, params.environment, params.testRunId);
    const others = candidates.filter((c) => text(c.id) !== params.providerId);
    backup1 = text(others[0]?.id) || null;
    backup2 = text(others[1]?.id) || null;
  }

  const scheduleRef = db().collection('job_scheduling').doc(params.jobId);
  const corr = correlationId();
  const schedulePayload: Json = {
    jobId: params.jobId,
    ...validation.schedule,
    primaryProviderId: params.providerId,
    backupProviderId1: backup1,
    backupProviderId2: backup2,
    activeProviderId: params.providerId,
    activeSlot: params.slot ?? 'primary',
    scheduleStatus: 'assigned',
    environment: params.environment,
    isTestData: params.environment === 'sandbox',
    testRunId: params.testRunId,
    updatedAt: FieldValue.serverTimestamp(),
  };
  await scheduleRef.set(schedulePayload, { merge: true });
  await jobRef.set({
    scheduledDate: validation.schedule.expectedStartAt,
    providerId: params.providerId,
    acceptedProviderId: params.providerId,
    schedulingStatus: 'assigned',
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  await writeScheduleAudit({
    action: 'provider_assigned',
    actorId: params.actorId,
    actorRole: params.actorRole,
    jobId: params.jobId,
    providerId: params.providerId,
    reason: params.reason,
    correlationId: corr,
    environment: params.environment,
    testRunId: params.testRunId,
    metadata: { backup1, backup2 },
  });
  return { ok: true, jobId: params.jobId, providerId: params.providerId, backup1, backup2 };
}

async function getBackupProviderCandidatesInternal(
  job: Json,
  environment: Environment,
  testRunId: string,
): Promise<Json[]> {
  const category = text(job.category ?? job.primaryCategory);
  let query = db().collection('users')
    .where('isProvider', '==', true)
    .where('providerStatus', '==', 'approved')
    .limit(MAX_QUERY);
  if (environment === 'sandbox' && testRunId) {
    query = query.where('isTestData', '==', true).where('testRunId', '==', testRunId);
  }
  const snap = await query.get();
  const projected = snap.docs.map((doc) => providerMapProjection(doc.id, doc.data() as Json));
  const seed = deterministicBackupRankSeed(text(job.id ?? job.jobId), category);
  return rankScheduleBackupCandidates(projected, category, seed);
}

export async function getProviderCapacityHandler(request: CallableRequest) {
  const providerId = text(request.data?.providerId);
  if (!providerId) throw new HttpsError('invalid-argument', 'Usta kimliği gerekli.');
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId);
  const provider = await loadProviderUser(providerId);
  assertSchedulingIsolation(provider, environment, testRunId);
  const calendar = { ...defaultCalendar(providerId, environment, testRunId), ...(await loadCalendar(providerId)) };
  const jobs = await loadProviderJobs(providerId, testRunId);
  const activeJobCount = jobs.filter((j) => !TERMINAL_JOB_STATUSES.has(text(j.scheduleStatus))).length;
  const maxConcurrent = Number(calendar.maxConcurrentJobs ?? resolveProviderCapacity(provider));
  const maxDaily = Number(calendar.maxDailyJobs ?? 4);
  const today = new Date().toDateString();
  const bookedToday = jobs.filter((j) => {
    const d = toDate(j.expectedStartAt);
    return d && d.toDateString() === today;
  }).length;
  return {
    providerId,
    maxConcurrentJobs: maxConcurrent,
    maxDailyJobs: maxDaily,
    activeJobCount,
    bookedToday,
    emergencyReserveCapacity: Number(calendar.emergencyReserveCapacity ?? 0),
    remainingCapacity: Math.max(0, maxConcurrent - activeJobCount),
    remainingDailyCapacity: Math.max(0, maxDaily - bookedToday),
    teamCapacity: Number(provider.teamCapacity ?? maxConcurrent),
    equipmentCapacity: Number(provider.equipmentCapacity ?? maxConcurrent),
  };
}

export async function getBackupProviderCandidatesHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'jobs.read');
  const jobId = text(request.data?.jobId);
  if (!jobId) throw new HttpsError('invalid-argument', 'İş kimliği gerekli.');
  const jobSnap = await db().collection('jobs').doc(jobId).get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
  const job = { id: jobSnap.id, ...(jobSnap.data() as Json) };
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  assertSchedulingIsolation(job, environment, testRunId);
  const candidates = await getBackupProviderCandidatesInternal(job, environment, testRunId);
  return {
    candidates: candidates.slice(0, 3).map((c) => ({
      id: c.id,
      backupRank: c.backupRank,
      displayLabel: c.displayLabel,
      capacityRemaining: c.capacityRemaining,
      rating: c.rating,
      providerTier: c.providerTier,
    })),
  };
}

/**
 * Shared backup-activation core, used by both the staff-only
 * activateBackupProviderHandler and the customer-facing no-show self-service
 * path (reportProviderNoShowHandler) — one workflow, two authorized entry
 * points, per Law 19 (no second parallel implementation).
 */
async function activateBackupProviderCore(params: {
  jobId: string;
  job: Json;
  schedule: Json;
  scheduleRef: FirebaseFirestore.DocumentReference;
  environment: Environment;
  testRunId: string;
  targetSlot: 'backup_1' | 'backup_2';
  actorId: string;
  actorRole: string;
}): Promise<{ ok: true; jobId: string; providerId: string; slot: string }> {
  const { jobId, job, schedule, scheduleRef, environment, testRunId, targetSlot, actorId, actorRole } = params;
  if (['started', 'completed'].includes(text(job.status))) {
    throw new HttpsError('failed-precondition', 'Başlamış veya tamamlanmış işte yedek devreye alınamaz.');
  }
  const providerId = targetSlot === 'backup_2'
    ? text(schedule.backupProviderId2)
    : text(schedule.backupProviderId1);
  if (!providerId) throw new HttpsError('failed-precondition', 'Uygun yedek usta bulunamadı.');
  const validation = await assertSchedulingAssignmentFresh({
    providerId,
    job: { ...job, id: jobId },
    environment,
    testRunId,
    excludeJobId: jobId,
    actorId,
    actorRole,
    action: 'backup_activation_denied',
  });
  const corr = correlationId();
  await scheduleRef.set({
    activeProviderId: providerId,
    activeSlot: targetSlot,
    scheduleStatus: 'assigned',
    ...validation.schedule,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  await db().collection('jobs').doc(jobId).set({
    providerId,
    acceptedProviderId: providerId,
    schedulingStatus: 'backup_activated',
    customerProviderStatusLabel: 'Usta ataması güncellendi',
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  await writeScheduleAudit({
    action: 'backup_provider_activated',
    actorId,
    actorRole,
    jobId,
    providerId,
    slot: targetSlot,
    correlationId: corr,
    environment,
    testRunId,
  });
  return { ok: true, jobId, providerId, slot: targetSlot };
}

export async function activateBackupProviderHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'jobs.assign');
  const jobId = text(request.data?.jobId);
  const slot = text(request.data?.slot) as 'backup_1' | 'backup_2' | '';
  if (!jobId) throw new HttpsError('invalid-argument', 'İş kimliği gerekli.');
  const scheduleRef = db().collection('job_scheduling').doc(jobId);
  const scheduleSnap = await scheduleRef.get();
  if (!scheduleSnap.exists) throw new HttpsError('not-found', 'Planlama kaydı bulunamadı.');
  const schedule = scheduleSnap.data() as Json;
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || text(schedule.testRunId);
  assertSchedulingIsolation(schedule, environment, testRunId);
  const jobSnap = await db().collection('jobs').doc(jobId).get();
  const job = jobSnap.data() as Json;
  const targetSlot = slot || (text(schedule.activeSlot) === 'primary' ? 'backup_1' : 'backup_2');
  return activateBackupProviderCore({
    jobId,
    job,
    schedule,
    scheduleRef,
    environment,
    testRunId,
    targetSlot,
    actorId: ctx.staffId,
    actorRole: ctx.roleTemplate,
  });
}

/**
 * P1: customer self-service for "usta gelmedi" (provider no-show) — until now
 * only staff could see backup candidates (getBackupProviderCandidatesHandler)
 * or activate one (activateBackupProviderHandler); a customer whose provider
 * never arrives had no option but to contact support. Reuses the same
 * candidate ranking + activation core; the refund/cancel escape hatch already
 * exists via cancelCustomerJob's review-request path (provider_on_the_way is
 * already in CUSTOMER_CANCEL_REVIEW).
 */
const NO_SHOW_ELIGIBLE_STATUSES = new Set(['provider_on_the_way', 'provider_arrived']);

export async function reportProviderNoShowHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const jobId = text(request.data?.jobId);
  const activateSlot = text(request.data?.activateSlot) as 'backup_1' | 'backup_2' | '';
  if (!jobId) throw new HttpsError('invalid-argument', 'İş kimliği gerekli.');

  const jobRef = db().collection('jobs').doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
  const job: Json = { id: jobSnap.id, ...(jobSnap.data() as Json) };
  if (text(job.customerId) !== uid) {
    throw new HttpsError('permission-denied', 'Bu işlem için yetkiniz yok.');
  }
  if (!NO_SHOW_ELIGIBLE_STATUSES.has(text(job.status))) {
    throw new HttpsError(
      'failed-precondition',
      'Usta gelmedi bildirimi bu aşamada yapılamaz.',
    );
  }

  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId) || text(job.testRunId);
  assertSchedulingIsolation(job, environment, testRunId);

  // P1: the report itself must be a queryable, provider-visible record — a
  // no-show report used to be entirely one-sided (the provider never learned
  // it happened and had no way to contest it). Logged once per report call,
  // regardless of whether the customer goes on to activate a backup or not.
  const reportedProviderId = text(job.acceptedProviderId || job.providerId);
  if (reportedProviderId) {
    const reportRef = db().collection('providerNoShowReports').doc();
    await reportRef.set({
      reportId: reportRef.id,
      jobId,
      customerId: uid,
      providerId: reportedProviderId,
      status: 'reported',
      jobStatusAtReport: text(job.status),
      isTestData: job.isTestData === true,
      testRunId: testRunId || null,
      createdAt: FieldValue.serverTimestamp(),
    });
  }

  if (!activateSlot) {
    // Step 1: just list candidates so the client can offer a choice.
    const candidates = await getBackupProviderCandidatesInternal(job, environment, testRunId);
    return {
      ok: true,
      jobId,
      candidates: candidates.slice(0, 3).map((c) => ({
        id: c.id,
        backupRank: c.backupRank,
        displayLabel: c.displayLabel,
        capacityRemaining: c.capacityRemaining,
        rating: c.rating,
        providerTier: c.providerTier,
      })),
    };
  }

  // Step 2: customer chose a backup slot — activate it.
  const scheduleRef = db().collection('job_scheduling').doc(jobId);
  const scheduleSnap = await scheduleRef.get();
  if (!scheduleSnap.exists) throw new HttpsError('not-found', 'Planlama kaydı bulunamadı.');
  const schedule = scheduleSnap.data() as Json;
  return activateBackupProviderCore({
    jobId,
    job,
    schedule,
    scheduleRef,
    environment,
    testRunId,
    targetSlot: activateSlot,
    actorId: uid,
    actorRole: 'customer_no_show_report',
  });
}

/**
 * P1: gives the reported provider a way to contest a no-show report against
 * them — previously this was entirely one-sided (see reportProviderNoShowHandler).
 * Does not overturn anything automatically; writes a statement onto the
 * report record for CRM/staff review, matching the queryable-record pattern
 * already used for cancellation events (customer_job_cancellation.ts).
 */
export async function disputeProviderNoShowReportHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const reportId = text(request.data?.reportId);
  const statement = text(request.data?.statement);
  if (!reportId) throw new HttpsError('invalid-argument', 'Rapor kimliği gerekli.');
  if (statement.length < 10) {
    throw new HttpsError('invalid-argument', 'Açıklama en az 10 karakter olmalı.');
  }

  const reportRef = db().collection('providerNoShowReports').doc(reportId);
  const snap = await reportRef.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Rapor bulunamadı.');
  const report = snap.data() as Json;
  if (text(report.providerId) !== uid) {
    throw new HttpsError('permission-denied', 'Bu rapora itiraz edemezsiniz.');
  }
  if (text(report.status) !== 'reported') {
    throw new HttpsError('failed-precondition', 'Bu rapor zaten yanıtlanmış.');
  }

  await reportRef.update({
    status: 'disputed',
    providerStatement: statement,
    disputedAt: FieldValue.serverTimestamp(),
  });
  return { ok: true, reportId };
}

export async function rescheduleJobHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const jobId = text(request.data?.jobId);
  const newStartAt = toDate(request.data?.newStartAt);
  const reason = text(request.data?.reason);
  if (!jobId || !newStartAt || !reason) {
    throw new HttpsError('invalid-argument', 'İş, yeni zaman ve neden gerekli.');
  }
  const jobRef = db().collection('jobs').doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
  const job = jobSnap.data() as Json;
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId) || text(job.testRunId);
  assertSchedulingIsolation(job, environment, testRunId);
  if (TERMINAL_JOB_STATUSES.has(text(job.status))) {
    throw new HttpsError('failed-precondition', 'Tamamlanmış iş yeniden planlanamaz.');
  }
  if (job.disputeLocked === true || job.securityLock === true) {
    throw new HttpsError('failed-precondition', 'Kilitli iş yeniden planlanamaz.');
  }
  const scheduleSnap = await db().collection('job_scheduling').doc(jobId).get();
  const schedule = scheduleSnap.exists ? scheduleSnap.data() as Json : {};
  const providerId = text(schedule.activeProviderId ?? job.acceptedProviderId ?? job.providerId);
  if (!providerId) throw new HttpsError('failed-precondition', 'Atanmış usta bulunamadı.');
  const validation = await assertSchedulingAssignmentFresh({
    providerId,
    job: { ...job, id: jobId },
    startAt: newStartAt,
    environment,
    testRunId,
    excludeJobId: jobId,
    actorId: uid,
    actorRole: 'reschedule',
    action: 'reschedule_denied',
  });
  const corr = correlationId();
  const previousStart = schedule.expectedStartAt ?? job.scheduledDate ?? null;
  await db().collection('job_scheduling').doc(jobId).set({
    ...validation.schedule,
    scheduleStatus: 'rescheduled',
    previousStartAt: previousStart,
    rescheduleReason: reason,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  await jobRef.set({
    scheduledDate: validation.schedule.expectedStartAt,
    schedulingStatus: 'rescheduled',
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  await writeScheduleAudit({
    action: 'job_rescheduled',
    actorId: uid,
    jobId,
    providerId,
    reason,
    previousStartAt: previousStart,
    newStartAt: validation.schedule.expectedStartAt,
    correlationId: corr,
    environment,
    testRunId,
  });
  return { ok: true, jobId, expectedStartAt: validation.schedule.expectedStartAt };
}

export async function getAdminScheduleOverviewHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'jobs.read');
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || ctx.testRunId;
  const view = text(request.data?.view) || 'daily';
  let query = db().collection('job_scheduling').where('environment', '==', environment);
  if (environment === 'sandbox' && testRunId) query = query.where('testRunId', '==', testRunId);
  const snap = await query.limit(boundedLimit(request.data?.limit)).get();
  const rows: Json[] = snap.docs.map((d) => {
    const data = d.data() as Json;
    for (const key of PRIVATE_DENY) delete data[key];
    return { jobId: d.id, ...data };
  });
  const conflicts = rows.filter((r) => text(r.scheduleStatus) === 'conflict').length;
  const unassigned = rows.filter((r) => !text(r.activeProviderId)).length;
  const late = rows.filter((r) => r.isLate === true).length;
  return {
    view,
    rows,
    summary: {
      total: rows.length,
      conflicts,
      unassigned,
      late,
      backupQueue: rows.filter((r) => text(r.scheduleStatus) === 'backup_pending').length,
    },
    capacityAnalytics: {
      averageUtilization: rows.length
        ? Math.round((rows.filter((r) => text(r.activeProviderId)).length / rows.length) * 100)
        : 0,
      backupActivationRate: rows.filter((r) => text(r.activeSlot).startsWith('backup')).length,
    },
  };
}

export async function resolveScheduleConflictHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'jobs.correct');
  const jobId = text(request.data?.jobId);
  const resolution = text(request.data?.resolution);
  const reason = text(request.data?.reason);
  if (!jobId || !resolution || !reason) {
    throw new HttpsError('invalid-argument', 'İş, çözüm ve neden gerekli.');
  }
  const ref = db().collection('job_scheduling').doc(jobId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Planlama kaydı bulunamadı.');
  const data = snap.data() as Json;
  const environment = requestEnvironment(request, ctx.environment);
  const testRunId = text(request.data?.testRunId) || text(data.testRunId);
  assertSchedulingIsolation(data, environment, testRunId);
  await ref.set({
    scheduleStatus: resolution,
    conflictResolvedAt: FieldValue.serverTimestamp(),
    conflictResolutionReason: reason,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  await writeScheduleAudit({
    action: 'schedule_conflict_resolved',
    actorId: ctx.staffId,
    actorRole: ctx.roleTemplate,
    jobId,
    resolution,
    reason,
    correlationId: correlationId(),
    environment,
    testRunId,
  });
  return { ok: true, jobId, resolution };
}

export async function getCustomerAppointmentHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const jobId = text(request.data?.jobId);
  if (!jobId) throw new HttpsError('invalid-argument', 'İş kimliği gerekli.');
  const jobSnap = await db().collection('jobs').doc(jobId).get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
  const job = jobSnap.data() as Json;
  const isCustomer = text(job.customerId) === uid || text(job.userId) === uid;
  if (!isCustomer) {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'jobs.read');
    const jobEnvironment: Environment = job.isTestData === true ? 'sandbox' : 'live';
    const testRunId = text(job.testRunId) || text(request.data?.testRunId) || ctx.testRunId;
    assertSchedulingIsolation(job, jobEnvironment, testRunId || undefined);
  }
  const scheduleSnap = await db().collection('job_scheduling').doc(jobId).get();
  const schedule = scheduleSnap.exists ? scheduleSnap.data() as Json : {};
  return sanitizeCustomerScheduleProjection({
    expectedStartAt: schedule.expectedStartAt ?? job.scheduledDate,
    arrivalWindowStartAt: schedule.arrivalWindowStartAt,
    arrivalWindowEndAt: schedule.arrivalWindowEndAt,
    activeProviderId: schedule.activeProviderId,
    primaryProviderId: schedule.primaryProviderId,
    customerProviderStatusLabel: job.customerProviderStatusLabel,
    canReschedule: !TERMINAL_JOB_STATUSES.has(text(job.status)) && job.disputeLocked !== true,
    nextAction: job.nextCustomerAction,
  });
}

export async function assertOfferSchedulingCapacity(
  providerId: string,
  job: Json,
  offer: Json,
): Promise<{ schedule: Json }> {
  const environment: Environment = job.isTestData === true ? 'sandbox' : 'live';
  const testRunId = text(job.testRunId);
  return assertSchedulingAssignmentFresh({
    providerId,
    job,
    offer,
    environment,
    testRunId,
    excludeJobId: text(job.id ?? job.jobId),
    actorId: providerId,
    actorRole: 'provider',
    action: 'offer_accept_denied',
  });
}

export const getProviderCalendar = onCall(getProviderCalendarHandler);
export const updateProviderAvailability = onCall(updateProviderAvailabilityHandler);
export const getJobSchedulingOptions = onCall(getJobSchedulingOptionsHandler);
export const assignScheduledProvider = onCall(assignScheduledProviderHandler);
export const rescheduleJob = onCall(rescheduleJobHandler);
export const getProviderCapacity = onCall(getProviderCapacityHandler);
export const getBackupProviderCandidates = onCall(getBackupProviderCandidatesHandler);
export const activateBackupProvider = onCall(activateBackupProviderHandler);
export const reportProviderNoShow = onCall(reportProviderNoShowHandler);
export const disputeProviderNoShowReport = onCall(disputeProviderNoShowReportHandler);
export const getAdminScheduleOverview = onCall(getAdminScheduleOverviewHandler);
export const resolveScheduleConflict = onCall(resolveScheduleConflictHandler);
export const getCustomerAppointment = onCall(getCustomerAppointmentHandler);
