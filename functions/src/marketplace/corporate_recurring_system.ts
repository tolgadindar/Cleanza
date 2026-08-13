/**
 * Corporate recurring maintenance + request helpers.
 * Phase 08: plan shell. Phase 09: idempotent occurrence generation.
 */
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import {
  assertLegalRequirements,
  LegalProtectedAction,
} from '../legal/legal_acceptance_assert';
import {
  defaultSlaPolicy,
  membershipCanApprove,
  membershipCanCreate,
  ORG_ROLES,
  resolveOrgMembership,
  stableHexId,
} from './organization_membership';

const db = () => adminFirestore();

const PLANS = 'maintenancePlans';
const OCCURRENCES = 'maintenanceOccurrences';
const REPORTS = 'corporateServiceReports';

type IntervalKey =
  | 'monthly'
  | 'every_three_months'
  | 'every_six_months'
  | 'yearly'
  | 'custom';

function assertAuth(request: CallableRequest): string {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli');
  return uid;
}

async function assertOrgMember(
  uid: string,
  organizationId: string,
  options?: {
    preferredRoles?: string[];
    actorKey?: string;
    actingRole?: string;
  },
) {
  return resolveOrgMembership(uid, organizationId, options);
}

/**
 * P0: a member scoped to specific branches/locations (permissions.allowedLocationIds)
 * must not create or approve requests for a different location. An empty/absent
 * list means unrestricted (org-wide role, e.g. owner/admin) — preserves existing
 * behavior for orgs that never set up branch-scoped roles.
 */
export function assertLocationAllowed(
  membership: Record<string, unknown>,
  serviceLocationId: string,
): void {
  const perms = (membership.permissions || {}) as Record<string, unknown>;
  const allowed = Array.isArray(perms.allowedLocationIds)
    ? (perms.allowedLocationIds as unknown[]).map(String)
    : [];
  if (allowed.length > 0 && !allowed.includes(serviceLocationId)) {
    throw new HttpsError(
      'permission-denied',
      'Bu hizmet konumu için yetkiniz yok',
    );
  }
}

/**
 * P0: monthly/location/category cumulative budget enforcement. perRequestLimit
 * alone only caught a single oversized request — an org could still approve an
 * unlimited NUMBER of requests each under that cap. Sums existing reserved/
 * consumed corporateBudgetReservations for the current calendar month (UTC).
 */
export async function assertCumulativeBudget(params: {
  organizationId: string;
  serviceLocationId: string;
  categoryId: string;
  amount: number;
  budgetPolicy: Record<string, unknown>;
  /** Exclude this reservation from the existing-spend sum — used when
   * re-validating a reservation against its own final (post-offer) amount
   * instead of the estimate it was originally reserved with. */
  excludeReservationId?: string;
}): Promise<void> {
  const { organizationId, serviceLocationId, categoryId, amount, budgetPolicy, excludeReservationId } = params;
  if (amount <= 0) return;

  const monthlyLimit =
    typeof budgetPolicy.monthlyLimit === 'number' ? budgetPolicy.monthlyLimit : null;
  const locationBudgets = (budgetPolicy.locationBudgets || {}) as Record<string, unknown>;
  const categoryBudgets = (budgetPolicy.categoryBudgets || {}) as Record<string, unknown>;
  const locationLimit =
    typeof locationBudgets[serviceLocationId] === 'number'
      ? (locationBudgets[serviceLocationId] as number)
      : null;
  const categoryLimit =
    typeof categoryBudgets[categoryId] === 'number'
      ? (categoryBudgets[categoryId] as number)
      : null;

  if (monthlyLimit == null && locationLimit == null && categoryLimit == null) return;

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const snap = await db()
    .collection('corporateBudgetReservations')
    .where('organizationId', '==', organizationId)
    .where('status', 'in', ['reserved', 'consumed'])
    .where('createdAt', '>=', monthStart)
    .get();

  let monthlyTotal = 0;
  let locationTotal = 0;
  let categoryTotal = 0;
  for (const doc of snap.docs) {
    if (excludeReservationId && doc.id === excludeReservationId) continue;
    const r = doc.data() as Record<string, unknown>;
    const rAmount = typeof r.amount === 'number' ? r.amount : 0;
    monthlyTotal += rAmount;
    if (String(r.serviceLocationId ?? '') === serviceLocationId) locationTotal += rAmount;
    if (String(r.categoryId ?? '') === categoryId) categoryTotal += rAmount;
  }

  if (monthlyLimit != null && monthlyTotal + amount > monthlyLimit) {
    throw new HttpsError(
      'failed-precondition',
      'Bütçe aşımı: aylık kurumsal bütçe limiti dolmuş',
      { code: 'MONTHLY_BUDGET_EXCEEDED' },
    );
  }
  if (locationLimit != null && locationTotal + amount > locationLimit) {
    throw new HttpsError(
      'failed-precondition',
      'Bütçe aşımı: bu lokasyon için bütçe limiti dolmuş',
      { code: 'LOCATION_BUDGET_EXCEEDED' },
    );
  }
  if (categoryLimit != null && categoryTotal + amount > categoryLimit) {
    throw new HttpsError(
      'failed-precondition',
      'Bütçe aşımı: bu kategori için bütçe limiti dolmuş',
      { code: 'CATEGORY_BUDGET_EXCEEDED' },
    );
  }
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function addMonthsClamped(
  localYmd: { y: number; m: number; d: number },
  months: number,
) {
  const total = localYmd.y * 12 + (localYmd.m - 1) + months;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  const max = daysInMonth(y, m);
  const d = localYmd.d > max ? max : localYmd.d;
  return { y, m, d };
}

function localParts(utcMs: number, offsetMinutes: number) {
  const local = new Date(utcMs + offsetMinutes * 60_000);
  return {
    y: local.getUTCFullYear(),
    m: local.getUTCMonth() + 1,
    d: local.getUTCDate(),
  };
}

function toUtcFromLocal(
  p: { y: number; m: number; d: number },
  offsetMinutes: number,
  anchorMinutes: number,
): number {
  const localMs = Date.UTC(p.y, p.m - 1, p.d) + anchorMinutes * 60_000;
  return localMs - offsetMinutes * 60_000;
}

function monthStep(interval: IntervalKey): number {
  switch (interval) {
    case 'every_three_months':
      return 3;
    case 'every_six_months':
      return 6;
    case 'yearly':
      return 12;
    case 'monthly':
      return 1;
    default:
      return 0;
  }
}

export const createMaintenancePlan = onCall(async (request) => {
  const uid = assertAuth(request);
  const organizationId = String(request.data?.organizationId ?? '').trim();
  if (!organizationId) {
    throw new HttpsError('invalid-argument', 'organizationId gerekli');
  }
  await assertOrgMember(uid, organizationId, {
    preferredRoles: [ORG_ROLES.admin, ORG_ROLES.owner, ORG_ROLES.requester],
  });

  const planTypeId = String(
    request.data?.planTypeId ?? 'home_maintenance',
  ).trim();
  const kind = String(request.data?.kind ?? 'preventive_maintenance').trim();
  const interval = String(
    request.data?.interval ?? 'monthly',
  ).trim() as IntervalKey;
  const customIntervalDays =
    typeof request.data?.customIntervalDays === 'number'
      ? request.data.customIntervalDays
      : undefined;
  const serviceLocationIds = Array.isArray(request.data?.serviceLocationIds)
    ? (request.data.serviceLocationIds as unknown[])
        .map((e) => String(e).trim())
        .filter(Boolean)
    : [];
  if (serviceLocationIds.length === 0) {
    throw new HttpsError(
      'invalid-argument',
      'En az bir serviceLocationId gerekli',
    );
  }
  const coveredCategoryIds = Array.isArray(request.data?.coveredCategoryIds)
    ? (request.data.coveredCategoryIds as unknown[])
        .map((e) => String(e).trim())
        .filter(Boolean)
    : ['elektrik', 'tesisat', 'temizlik'];
  const responsibleUserIds = Array.isArray(request.data?.responsibleUserIds)
    ? (request.data.responsibleUserIds as unknown[])
        .map((e) => String(e).trim())
        .filter(Boolean)
    : [uid];
  const offsetMinutes =
    typeof request.data?.timeZoneOffsetMinutes === 'number'
      ? request.data.timeZoneOffsetMinutes
      : 180;
  const anchorMinutes =
    typeof request.data?.anchorLocalMinutes === 'number'
      ? request.data.anchorLocalMinutes
      : 9 * 60;

  const orgSnap = await db()
    .collection('organizations')
    .doc(organizationId)
    .get();
  if (!orgSnap.exists) throw new HttpsError('not-found', 'Kurum bulunamadı');
  const org = orgSnap.data() || {};
  const isTestData = org.isTestData === true;
  const userSnap = await db().collection('users').doc(uid).get();
  const user = (userSnap.data() || {}) as Record<string, unknown>;
  const activeRun = String(
    user.activeSuperTestRunId ?? user.activeTestRunId ?? '',
  ).trim();
  const clientRun = String(request.data?.testRunId ?? '').trim();
  // Prefer active Super Test run so plan/occurrence match payment isolation.
  const testRunId = isTestData
    ? clientRun || activeRun || String(org.testRunId ?? '').trim()
    : String(org.testRunId ?? '').trim();
  if (isTestData && testRunId && String(org.testRunId ?? '').trim() !== testRunId) {
    await db()
      .collection('organizations')
      .doc(organizationId)
      .set(
        {
          testRunId,
          updatedAt: adminFieldValue().serverTimestamp(),
        },
        { merge: true },
      );
  }

  const clientPlanId = String(request.data?.planId ?? '').trim();
  const planRef = clientPlanId
    ? db().collection(PLANS).doc(clientPlanId)
    : db().collection(PLANS).doc();
  if (clientPlanId) {
    const existingPlan = await planRef.get();
    if (existingPlan.exists) {
      const existing = existingPlan.data() as Record<string, unknown>;
      if (String(existing.organizationId ?? '') === organizationId) {
        return {
          ok: true,
          planId: planRef.id,
          nextOccurrenceUtc: String(existing.nextOccurrenceUtc ?? ''),
          idempotent: true,
        };
      }
      throw new HttpsError(
        'already-exists',
        'Bu plan kimliği başka bir kayıt için kullanılıyor.',
      );
    }
  }

  await assertLegalRequirements({
    uid,
    actionKey: LegalProtectedAction.corporateRecurringPlan,
    isTestData,
    testRunId,
    scope: {
      organizationId,
      planId: planRef.id,
    },
  });

  const now = Date.now();
  const firstOcc = toUtcFromLocal(
    localParts(now, offsetMinutes),
    offsetMinutes,
    anchorMinutes,
  );

  const doc = {
    planId: planRef.id,
    organizationId,
    serviceLocationIds,
    planTypeId,
    kind,
    schedule: {
      interval,
      customIntervalDays: customIntervalDays ?? null,
      timeZoneOffsetMinutes: offsetMinutes,
      anchorLocalMinutes: anchorMinutes,
    },
    status: 'active',
    coveredCategoryIds,
    responsibleUserIds,
    nextOccurrenceUtc: new Date(firstOcc).toISOString(),
    nextOccurrenceDate: new Date(firstOcc).toISOString(),
    planStartUtc: new Date(now).toISOString(),
    approvalPolicy: request.data?.approvalPolicy ?? null,
    budgetPolicy: request.data?.budgetPolicy ?? null,
    providerEligibilityNotes: Array.isArray(
      request.data?.providerEligibilityNotes,
    )
      ? request.data.providerEligibilityNotes
      : [],
    preferredProviderId: request.data?.preferredProviderId
      ? String(request.data.preferredProviderId)
      : null,
    preferredTeamId: request.data?.preferredTeamId
      ? String(request.data.preferredTeamId)
      : null,
    branchId: request.data?.branchId ? String(request.data.branchId) : null,
    displayName: request.data?.displayName
      ? String(request.data.displayName)
      : planTypeId,
    categoryId: String(request.data?.categoryId ?? 'periodic_maintenance'),
    // Phase 09: occurrence generation enabled.
    schedulerEnabled: true,
    phaseBoundary: 'phase_09_occurrences',
    planVersion: `v1_${planRef.id}`,
    maintenanceDomain:
      kind === 'authorized_periodic_inspection'
        ? 'authorized_official_control'
        : 'preventive_periodic_maintenance',
    autoAssignProvider: false,
    isTestData,
    testRunId: isTestData ? testRunId : null,
    createdBy: uid,
    createdAt: adminFieldValue().serverTimestamp(),
    updatedAt: adminFieldValue().serverTimestamp(),
  };

  await planRef.set(doc);
  return {
    ok: true,
    planId: planRef.id,
    nextOccurrenceUtc: doc.nextOccurrenceUtc,
  };
});

export const setMaintenancePlanStatus = onCall(async (request) => {
  const uid = assertAuth(request);
  const planId = String(request.data?.planId ?? '').trim();
  const status = String(request.data?.status ?? '').trim();
  if (!planId || !['active', 'paused', 'cancelled'].includes(status)) {
    throw new HttpsError('invalid-argument', 'planId ve geçerli status gerekli');
  }
  const planRef = db().collection(PLANS).doc(planId);
  const snap = await planRef.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Plan bulunamadı');
  const plan = snap.data() || {};
  await assertOrgMember(uid, String(plan.organizationId ?? ''), {
    preferredRoles: [ORG_ROLES.admin, ORG_ROLES.owner],
  });
  await planRef.update({
    status,
    updatedAt: adminFieldValue().serverTimestamp(),
    updatedBy: uid,
  });
  return { ok: true, planId, status };
});

/**
 * Phase 09 — idempotent occurrence generation.
 * Deterministic id: `{planId}_{yyyy-MM-dd}` (plan local timezone).
 */
export const generateMaintenanceOccurrence = onCall(
  { region: 'us-central1', invoker: 'public' },
  async (request) => {
  const uid = assertAuth(request);
  const planId = String(request.data?.planId ?? '').trim();
  if (!planId) throw new HttpsError('invalid-argument', 'planId gerekli');

  const force = request.data?.force === true;
  const nowMs =
    typeof request.data?.nowUtcMs === 'number'
      ? request.data.nowUtcMs
      : Date.now();
  const clientPlanVersion = String(request.data?.planVersion ?? '').trim();
  const requestedLocalDateKey = String(
    request.data?.localDateKey ?? request.data?.occurrenceLocalDateKey ?? '',
  ).trim();
  const requestedOccurrenceId = String(
    request.data?.occurrenceId ?? '',
  ).trim();

  const planRef = db().collection(PLANS).doc(planId);
  const lockRef = db().collection('maintenancePlanLocks').doc(planId);

  return db().runTransaction(async (tx) => {
    const planSnap = await tx.get(planRef);
    if (!planSnap.exists) throw new HttpsError('not-found', 'Plan bulunamadı');
    const plan = planSnap.data() as Record<string, unknown>;
    const organizationId = String(plan.organizationId ?? '');
    if (!organizationId) {
      throw new HttpsError('failed-precondition', 'Plan kurum ilişkisi eksik');
    }

    await resolveOrgMembership(uid, organizationId, {
      preferredRoles: [
        ORG_ROLES.admin,
        ORG_ROLES.owner,
        ORG_ROLES.requester,
      ],
    });

    const status = String(plan.status ?? 'active');
    if (status === 'cancelled') {
      return { ok: false, reason: 'plan_cancelled' as const };
    }
    if (status === 'paused') {
      return { ok: false, reason: 'plan_paused' as const };
    }
    if (status !== 'active') {
      return { ok: false, reason: 'plan_not_active' as const };
    }

    const planVersion = String(plan.planVersion ?? `v1_${planId}`);
    if (clientPlanVersion && clientPlanVersion !== planVersion) {
      throw new HttpsError(
        'failed-precondition',
        'Plan sürümü güncel değil. Ziyaret oluşturulamadı.',
        { code: 'STALE_PLAN_VERSION' },
      );
    }

    const endUtc = plan.endDateUtc
      ? Date.parse(String(plan.endDateUtc))
      : NaN;
    if (Number.isFinite(endUtc) && nowMs > endUtc) {
      return { ok: false, reason: 'plan_ended' as const };
    }

    const lockSnap = await tx.get(lockRef);
    if (lockSnap.exists) {
      const lock = lockSnap.data() || {};
      const expires = Number(lock.expiresAtMs ?? 0);
      const holder = String(lock.holderUid ?? '');
      if (expires > nowMs && holder && holder !== uid) {
        return { ok: false, reason: 'concurrent_scheduler_lock' as const };
      }
    }

    const schedule = (plan.schedule || {}) as Record<string, unknown>;
    const offsetMinutes = Number(schedule.timeZoneOffsetMinutes ?? 180);
    const anchorMinutes = Number(schedule.anchorLocalMinutes ?? 9 * 60);
    const interval = String(schedule.interval ?? 'monthly') as IntervalKey;
    const customIntervalDays =
      typeof schedule.customIntervalDays === 'number'
        ? schedule.customIntervalDays
        : undefined;

    const nextMs = Date.parse(
      String(plan.nextOccurrenceUtc ?? plan.nextOccurrenceDate ?? ''),
    );
    if (!Number.isFinite(nextMs)) {
      throw new HttpsError(
        'failed-precondition',
        'nextOccurrenceUtc geçersiz',
      );
    }

    // Idempotent retry of a known slot: check that occurrence first.
    if (requestedOccurrenceId || requestedLocalDateKey) {
      const retryId =
        requestedOccurrenceId ||
        `${planId}_${requestedLocalDateKey}`;
      const retryRef = db().collection(OCCURRENCES).doc(retryId);
      const retrySnap = await tx.get(retryRef);
      if (retrySnap.exists) {
        const existing = retrySnap.data() || {};
        return {
          ok: true,
          alreadyExisted: true,
          occurrenceId: retryId,
          reason: 'duplicate_occurrence' as const,
          projectId: String(existing.projectId ?? ''),
          jobId: String(existing.jobId ?? ''),
          workPackageIds: (existing.workPackageIds as string[]) ?? [],
          messageTr: 'Bu ziyaret daha önce oluşturulmuş.',
        };
      }
    }

    if (!force && !isOccurrenceDue(nowMs, nextMs, offsetMinutes)) {
      return {
        ok: false,
        reason: 'not_due' as const,
        nextOccurrenceUtc: new Date(nextMs).toISOString(),
      };
    }

    const localKey = occurrenceLocalDateKey(nextMs, offsetMinutes);
    const occurrenceId = `${planId}_${localKey}`;
    const occRef = db().collection(OCCURRENCES).doc(occurrenceId);
    const existingOcc = await tx.get(occRef);
    if (existingOcc.exists) {
      const existing = existingOcc.data() || {};
      return {
        ok: true,
        alreadyExisted: true,
        occurrenceId,
        reason: 'duplicate_occurrence' as const,
        projectId: String(existing.projectId ?? ''),
        jobId: String(existing.jobId ?? ''),
        workPackageIds: (existing.workPackageIds as string[]) ?? [],
        messageTr: 'Bu ziyaret daha önce oluşturulmuş.',
      };
    }

    tx.set(lockRef, {
      holderUid: uid,
      acquiredAtMs: nowMs,
      expiresAtMs: nowMs + 30_000,
    });

    const covered = Array.isArray(plan.coveredCategoryIds)
      ? (plan.coveredCategoryIds as unknown[]).map((e) => String(e))
      : ['elektrik', 'temizlik'];
    const locationIds = Array.isArray(plan.serviceLocationIds)
      ? (plan.serviceLocationIds as unknown[]).map((e) => String(e))
      : [];
    const serviceLocationId = locationIds[0] ?? null;
    const projectId = `plan:${planId}:occ:${localKey}`;
    const kind = String(plan.kind ?? 'preventive_maintenance');
    const maintenanceDomain =
      kind === 'authorized_periodic_inspection'
        ? 'authorized_official_control'
        : 'preventive_periodic_maintenance';
    const workPackages = covered.map((categoryId) => {
      const workPackageId = `${occurrenceId}__${categoryId}`;
      const requiredCapability =
        kind === 'authorized_periodic_inspection'
          ? 'authorized_periodic_control_specialist'
          : categoryId === 'pest_control' || categoryId === 'ilaclama'
            ? 'licensed_pest_control'
            : null;
      return {
        workPackageId,
        categoryId,
        displayNameTr: packageLabelTr(categoryId),
        requiredCapability,
        autoAssignProvider: false,
        status: 'open',
      };
    });
    const workPackageIds = workPackages.map((w) => w.workPackageId);

    const isTestData = plan.isTestData === true;
    const testRunId = String(plan.testRunId ?? '').trim() || null;

    const jobRef = db().collection('jobs').doc();
    tx.set(jobRef, {
      jobId: jobRef.id,
      customerId: uid,
      requesterType: 'organization',
      requesterId: uid,
      organizationId,
      serviceLocationId,
      title: `Periyodik bakım ${localKey}`,
      description: `Plan ${planId} occurrence ${localKey}`,
      category: String(plan.categoryId ?? 'periodic_maintenance'),
      serviceId: String(plan.categoryId ?? 'periodic_maintenance'),
      requestType: 'recurring_plan',
      fulfillmentModel: 'recurring_plan',
      kind,
      maintenanceDomain,
      status: 'waiting_offers',
      isProjectParent: true,
      projectId,
      maintenancePlanId: planId,
      maintenanceOccurrenceId: occurrenceId,
      planVersion,
      workPackageSnapshot: workPackages,
      autoAssignProvider: false,
      fullAddressHidden: true,
      addressLocked: true,
      addressHiddenUntilPayment: true,
      createdAt: adminFieldValue().serverTimestamp(),
      updatedAt: adminFieldValue().serverTimestamp(),
      isTestData,
      testRunId,
    });

    tx.set(occRef, {
      occurrenceId,
      planId,
      organizationId,
      localDateKey: localKey,
      scheduledUtc: new Date(nextMs).toISOString(),
      status: 'generated',
      workPackageIds,
      workPackages,
      projectId,
      jobId: jobRef.id,
      serviceLocationId,
      planVersion,
      kind,
      maintenanceDomain,
      idempotencyKey: occurrenceId,
      categoryId: plan.categoryId ?? 'periodic_maintenance',
      autoAssignedProvider: false,
      isTestData,
      testRunId,
      createdAt: adminFieldValue().serverTimestamp(),
      createdBy: uid,
    });

    const nextAfter = computeNextOccurrenceMs({
      interval,
      customIntervalDays,
      offsetMinutes,
      anchorMinutes,
      fromMs: nextMs,
      lastOccurrenceMs: nextMs,
      planStartMs: Date.parse(String(plan.planStartUtc ?? '')) || nextMs,
    });

    tx.update(planRef, {
      lastOccurrenceUtc: new Date(nextMs).toISOString(),
      lastOccurrenceId: occurrenceId,
      nextOccurrenceUtc: new Date(nextAfter).toISOString(),
      nextOccurrenceDate: new Date(nextAfter).toISOString(),
      phaseBoundary: 'phase_09_occurrences',
      schedulerEnabled: true,
      updatedAt: adminFieldValue().serverTimestamp(),
    });

    tx.delete(lockRef);

    return {
      ok: true,
      alreadyExisted: false,
      occurrenceId,
      projectId,
      jobId: jobRef.id,
      workPackageIds,
      nextOccurrenceUtc: new Date(nextAfter).toISOString(),
    };
  });
});

function occurrenceLocalDateKey(utcMs: number, offsetMinutes: number): string {
  const p = localParts(utcMs, offsetMinutes);
  return `${String(p.y).padStart(4, '0')}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}

function isOccurrenceDue(
  nowMs: number,
  nextMs: number,
  offsetMinutes: number,
): boolean {
  return (
    occurrenceLocalDateKey(nowMs, offsetMinutes) >=
    occurrenceLocalDateKey(nextMs, offsetMinutes)
  );
}

function computeNextOccurrenceMs(input: {
  interval: IntervalKey;
  customIntervalDays?: number;
  offsetMinutes: number;
  anchorMinutes: number;
  fromMs: number;
  lastOccurrenceMs: number | null;
  planStartMs: number;
}): number {
  const baseMs = input.lastOccurrenceMs ?? input.planStartMs;
  let candidate = localParts(baseMs, input.offsetMinutes);

  if (input.interval === 'custom') {
    const days = input.customIntervalDays ?? 0;
    if (days <= 0) {
      throw new HttpsError('invalid-argument', 'customIntervalDays gerekli');
    }
    const baseLocalMs =
      Date.UTC(candidate.y, candidate.m - 1, candidate.d) + days * 86_400_000;
    const d = new Date(baseLocalMs);
    candidate = {
      y: d.getUTCFullYear(),
      m: d.getUTCMonth() + 1,
      d: d.getUTCDate(),
    };
  } else {
    candidate = addMonthsClamped(candidate, monthStep(input.interval));
  }

  const fromLocal = localParts(input.fromMs, input.offsetMinutes);
  for (let guard = 0; guard < 120; guard += 1) {
    const candMs = toUtcFromLocal(
      candidate,
      input.offsetMinutes,
      input.anchorMinutes,
    );
    const candKey = `${candidate.y}-${candidate.m}-${candidate.d}`;
    const fromKey = `${fromLocal.y}-${fromLocal.m}-${fromLocal.d}`;
    if (candMs > input.fromMs && candKey !== fromKey) {
      return candMs;
    }
    if (input.interval === 'custom') {
      const days = input.customIntervalDays ?? 1;
      const next =
        Date.UTC(candidate.y, candidate.m - 1, candidate.d) + days * 86_400_000;
      const d = new Date(next);
      candidate = {
        y: d.getUTCFullYear(),
        m: d.getUTCMonth() + 1,
        d: d.getUTCDate(),
      };
    } else {
      candidate = addMonthsClamped(candidate, monthStep(input.interval));
    }
  }
  throw new HttpsError('internal', 'Sonraki ziyaret tarihi hesaplanamadı');
}

function packageLabelTr(categoryId: string): string {
  const map: Record<string, string> = {
    elektrik: 'Elektrik bakımı',
    tesisat: 'Tesisat bakımı',
    klima: 'HVAC bakımı',
    temizlik: 'Temizlik paketi',
    peyzaj: 'Peyzaj bakımı',
    pest_control: 'Haşere kontrolü',
    ilaclama: 'Haşere kontrolü',
  };
  return map[categoryId] ?? categoryId;
}

export const createCorporateRequest = onCall(async (request) => {
  const uid = assertAuth(request);
  const organizationId = String(request.data?.organizationId ?? '').trim();
  const serviceLocationId = String(
    request.data?.serviceLocationId ?? '',
  ).trim();
  const requestType = String(
    request.data?.requestType ?? 'direct_service',
  ).trim();
  const categoryId = String(request.data?.categoryId ?? '').trim();
  const title = String(request.data?.title ?? '').trim() || 'Kurumsal talep';
  const description = String(request.data?.description ?? '').trim();
  const amount =
    typeof request.data?.estimatedAmount === 'number'
      ? request.data.estimatedAmount
      : null;
  const actorKey = String(request.data?.actorKey ?? '').trim();
  const actingRole = String(
    request.data?.actingRole ?? ORG_ROLES.requester,
  ).trim();
  const clientJobId = String(request.data?.jobId ?? '').trim();
  const clientIdem =
    String(request.data?.idempotencyKey ?? '').trim() ||
    String(request.data?.clientRequestId ?? '').trim();

  if (!organizationId || !serviceLocationId || !categoryId) {
    throw new HttpsError(
      'invalid-argument',
      'organizationId, serviceLocationId ve categoryId gerekli',
    );
  }
  const allowed = [
    'direct_service',
    'remote_pre_discovery',
    'onsite_discovery',
    'project',
    'recurring_plan',
  ];
  if (!allowed.includes(requestType)) {
    throw new HttpsError('invalid-argument', 'Geçersiz requestType');
  }

  const membership = await assertOrgMember(uid, organizationId, {
    preferredRoles: [ORG_ROLES.requester, ORG_ROLES.owner, ORG_ROLES.admin],
    actorKey: actorKey || undefined,
    actingRole,
  });
  if (!membershipCanCreate(membership)) {
    throw new HttpsError('permission-denied', 'Talep oluşturma yetkiniz yok');
  }

  const orgSnap = await db()
    .collection('organizations')
    .doc(organizationId)
    .get();
  if (!orgSnap.exists) throw new HttpsError('not-found', 'Kurum bulunamadı');
  const org = (orgSnap.data() || {}) as Record<string, unknown>;
  const locationSnap = await db()
    .collection('organizationServiceLocations')
    .doc(serviceLocationId)
    .get();
  if (
    !locationSnap.exists ||
    String(locationSnap.data()?.organizationId ?? '') !== organizationId
  ) {
    throw new HttpsError(
      'permission-denied',
      'Hizmet konumu bu kuruma ait değil',
    );
  }
  const location = (locationSnap.data() || {}) as Record<string, unknown>;
  const branchId = String(location.branchId ?? '').trim() || null;
  const buildingId =
    String(location.buildingId ?? location.facilityId ?? '').trim() || null;
  assertLocationAllowed(membership, serviceLocationId);

  const isTestData = org.isTestData === true;
  let testRunId = String(org.testRunId ?? '').trim();
  if (isTestData) {
    const userSnap = await db().collection('users').doc(uid).get();
    const activeRun = String(
      (userSnap.data() || {}).activeSuperTestRunId ?? '',
    ).trim();
    if (activeRun) testRunId = activeRun;
  }

  const approvalPolicy = {
    ...((org.approvalPolicy as Record<string, unknown>) || {}),
    approvalRequired: true,
  } as Record<string, unknown>;
  const budgetPolicy = {
    ...((org.budgetPolicy as Record<string, unknown>) ||
      (org.budgetLimit as Record<string, unknown>) ||
      {}),
  } as Record<string, unknown>;
  const slaPolicy = {
    ...defaultSlaPolicy(),
    ...((org.slaPolicy as Record<string, unknown>) || {}),
  } as Record<string, unknown>;
  const leadResponseMinutes =
    typeof slaPolicy.leadResponseMinutes === 'number' ? slaPolicy.leadResponseMinutes : 30;
  const leadResponseDeadlineAt = Timestamp.fromMillis(
    Date.now() + leadResponseMinutes * 60_000,
  );

  const perRequestLimit =
    typeof budgetPolicy.perRequestLimit === 'number'
      ? budgetPolicy.perRequestLimit
      : null;
  if (amount != null && perRequestLimit != null && amount > perRequestLimit) {
    throw new HttpsError(
      'failed-precondition',
      'Talep tutarı kurumsal talep bütçe limitini aşıyor',
    );
  }

  const idempotencyKey =
    clientIdem ||
    stableHexId('pai', [
      uid,
      organizationId,
      serviceLocationId,
      categoryId,
      title,
      String(amount ?? ''),
      requestType,
    ]);
  const jobId =
    clientJobId || stableHexId('job', [uid, organizationId, idempotencyKey]);

  await assertLegalRequirements({
    uid,
    actionKey: LegalProtectedAction.corporateRequestCreate,
    isTestData,
    testRunId,
    scope: {
      organizationId,
      // jobId omitted: minted in this call; one-time acceptances must not be
      // rejected by projectId/jobId mismatch from prior legal generate.
    },
  });

  const approvalStatus = 'pending';
  const status = 'approval_required';

  const jobRef = db().collection('jobs').doc(jobId);
  const existing = await jobRef.get();
  if (existing.exists) {
    const data = existing.data() || {};
    if (String(data.organizationId ?? '') !== organizationId) {
      throw new HttpsError(
        'already-exists',
        'Bu işlem kimliği başka bir talepte kullanılmış',
      );
    }
    return {
      ok: true,
      jobId: jobRef.id,
      approvalStatus: String(data.approvalStatus ?? 'pending'),
      requestType: String(data.requestType ?? requestType),
      status: String(data.status ?? status),
      duplicate: true,
    };
  }

  const province = String(location.province ?? location.city ?? '').trim();
  const district = String(location.district ?? '').trim();
  const neighborhood = String(location.neighborhood ?? '').trim();
  const fullAddress = String(
    location.fullAddress ?? location.addressLine ?? '',
  ).trim();
  const addressNote = String(location.addressNote ?? '').trim();

  await jobRef.set({
    jobId: jobRef.id,
    customerId: uid,
    requesterType: 'organization',
    requesterId: uid,
    organizationId,
    serviceLocationId,
    branchId,
    buildingId,
    facilityId: buildingId,
    title,
    description,
    category: categoryId,
    serviceId: categoryId,
    requestType,
    fulfillmentModel: requestType,
    status,
    approvalStatus,
    estimatedAmount: amount,
    isProjectParent:
      requestType === 'project' || requestType === 'recurring_plan',
    autoAssignProvider: false,
    city: province,
    province,
    district,
    neighborhood,
    locationSummary: [province, district, neighborhood]
      .filter(Boolean)
      .join(' / '),
    fullAddress,
    addressNote,
    addressLine: fullAddress,
    fullAddressHidden: true,
    addressLocked: true,
    addressHiddenUntilPayment: true,
    isTestData,
    testRunId: isTestData ? testRunId : null,
    idempotencyKey,
    approvalPolicy,
    budgetPolicy,
    slaPolicy,
    leadResponseDeadlineAt,
    slaBreached: false,
    budgetReservationStatus: 'none',
    budgetBlocked: false,
    createdAt: adminFieldValue().serverTimestamp(),
    updatedAt: adminFieldValue().serverTimestamp(),
    createdByRole: String(membership.role ?? ORG_ROLES.requester),
    actorKey:
      actorKey ||
      String(membership.actorKey ?? 'supertest:corporate_requester'),
  });

  return {
    ok: true,
    jobId: jobRef.id,
    approvalStatus,
    requestType,
    status,
    duplicate: false,
  };
});

export const approveCorporateRequest = onCall(async (request) => {
  const uid = assertAuth(request);
  const jobId = String(request.data?.jobId ?? '').trim();
  const decision = String(request.data?.decision ?? 'approve').trim();
  const actorKey = String(request.data?.actorKey ?? '').trim();
  const actingRole = String(
    request.data?.actingRole ?? ORG_ROLES.approver,
  ).trim();
  const clientApprovalId = String(request.data?.approvalId ?? '').trim();
  const requestedOrganizationId = String(
    request.data?.organizationId ?? '',
  ).trim();
  const requestedLocationId = String(
    request.data?.serviceLocationId ?? '',
  ).trim();

  if (!jobId) {
    throw new HttpsError('invalid-argument', 'jobId gerekli');
  }

  const jobRef = db().collection('jobs').doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'Talep bulunamadı');
  const job = (jobSnap.data() || {}) as Record<string, unknown>;
  const organizationId = String(job.organizationId ?? '');
  if (!organizationId) {
    throw new HttpsError('failed-precondition', 'Kurumsal talep değil');
  }
  if (requestedOrganizationId && organizationId !== requestedOrganizationId) {
    throw new HttpsError('permission-denied', 'Kurum bağlamı eşleşmiyor');
  }
  const serviceLocationId = String(job.serviceLocationId ?? '').trim();
  if (requestedLocationId && requestedLocationId !== serviceLocationId) {
    throw new HttpsError('permission-denied', 'Hizmet konumu eşleşmiyor');
  }

  const membership = await assertOrgMember(uid, organizationId, {
    preferredRoles: [ORG_ROLES.approver, ORG_ROLES.owner, ORG_ROLES.admin],
    actorKey: actorKey || undefined,
    actingRole,
  });
  if (!membershipCanApprove(membership)) {
    throw new HttpsError('permission-denied', 'Onay yetkiniz yok');
  }
  assertLocationAllowed(membership, serviceLocationId);

  const approvalPolicy = (job.approvalPolicy || {}) as Record<string, unknown>;
  const selfApprovalAllowed =
    approvalPolicy.requesterSelfApprovalAllowed === true;
  if (
    !selfApprovalAllowed &&
    (actorKey === 'supertest:corporate_requester' ||
      actingRole === ORG_ROLES.requester ||
      String(membership.role ?? '') === ORG_ROLES.requester)
  ) {
    throw new HttpsError(
      'permission-denied',
      'Görev ayrılığı: talep eden aktörü onaylayamaz',
    );
  }

  const approvalId =
    clientApprovalId || stableHexId('apr', [jobId, organizationId, 'approve']);

  await assertLegalRequirements({
    uid,
    actionKey: LegalProtectedAction.corporateApprove,
    isTestData: job.isTestData === true,
    testRunId: String(job.testRunId ?? '').trim(),
    scope: {
      organizationId,
      serviceLocationId,
      jobId,
      approvalId,
    },
  });

  const currentApproval = String(job.approvalStatus ?? '').trim();
  if (currentApproval === 'approved' && decision !== 'reject') {
    return {
      ok: true,
      approvalStatus: 'approved',
      approvalId: String(job.approvalId ?? approvalId),
      duplicate: true,
    };
  }
  if (currentApproval === 'rejected') {
    throw new HttpsError(
      'failed-precondition',
      'Bu talep daha önce reddedilmiş',
    );
  }

  if (decision === 'reject') {
    const batch = db().batch();
    batch.update(jobRef, {
      approvalStatus: 'rejected',
      status: 'cancelled',
      approvedBy: uid,
      approvalId,
      updatedAt: adminFieldValue().serverTimestamp(),
    });
    batch.set(db().collection('corporateApprovals').doc(approvalId), {
      approvalId,
      jobId,
      organizationId,
      serviceLocationId,
      decision: 'reject',
      decidedBy: uid,
      decidedByRole: String(membership.role ?? ''),
      actorKey: actorKey || String(membership.actorKey ?? ''),
      isTestData: job.isTestData === true,
      testRunId: job.testRunId ?? null,
      immutable: true,
      createdAt: adminFieldValue().serverTimestamp(),
    });
    await batch.commit();
    return { ok: true, approvalStatus: 'rejected', approvalId };
  }

  const amount =
    typeof job.estimatedAmount === 'number' ? job.estimatedAmount : 0;
  const budgetPolicy = (job.budgetPolicy || {}) as Record<string, unknown>;
  const perRequestLimit =
    typeof budgetPolicy.perRequestLimit === 'number'
      ? budgetPolicy.perRequestLimit
      : null;
  if (perRequestLimit != null && amount > perRequestLimit) {
    await jobRef.update({
      budgetBlocked: true,
      budgetBlockReason: 'per_request_limit',
      updatedAt: adminFieldValue().serverTimestamp(),
    });
    throw new HttpsError(
      'failed-precondition',
      'Bütçe aşımı: talep onaylanamaz',
    );
  }
  try {
    await assertCumulativeBudget({
      organizationId,
      serviceLocationId,
      categoryId: String(job.category ?? job.serviceId ?? ''),
      amount,
      budgetPolicy,
    });
  } catch (error) {
    await jobRef.update({
      budgetBlocked: true,
      budgetBlockReason:
        error instanceof HttpsError
          ? String((error.details as { code?: string })?.code ?? 'cumulative_limit')
          : 'cumulative_limit',
      updatedAt: adminFieldValue().serverTimestamp(),
    });
    throw error;
  }

  const reservationId = `bres_${jobId}`;
  const reservationRef = db()
    .collection('corporateBudgetReservations')
    .doc(reservationId);
  const existingRes = await reservationRef.get();
  if (
    existingRes.exists &&
    String(existingRes.data()?.status) === 'consumed'
  ) {
    return {
      ok: true,
      approvalStatus: 'approved',
      approvalId: String(job.approvalId ?? approvalId),
      duplicate: true,
    };
  }

  const batch = db().batch();
  batch.set(
    reservationRef,
    {
      reservationId,
      organizationId,
      jobId,
      serviceLocationId,
      categoryId: String(job.category ?? job.serviceId ?? ''),
      amount,
      currency: String(budgetPolicy.currency ?? 'TRY'),
      status: 'reserved',
      isTestData: job.isTestData === true,
      testRunId: job.testRunId ?? null,
      createdAt: adminFieldValue().serverTimestamp(),
      updatedAt: adminFieldValue().serverTimestamp(),
    },
    { merge: true },
  );
  batch.set(db().collection('corporateApprovals').doc(approvalId), {
    approvalId,
    jobId,
    organizationId,
    serviceLocationId,
    decision: 'approve',
    decidedBy: uid,
    decidedByRole: String(membership.role ?? ''),
    actorKey: actorKey || String(membership.actorKey ?? ''),
    amount,
    isTestData: job.isTestData === true,
    testRunId: job.testRunId ?? null,
    immutable: true,
    createdAt: adminFieldValue().serverTimestamp(),
  });
  batch.update(jobRef, {
    approvalStatus: 'approved',
    status: 'waiting_offers',
    corporateStatus: 'offerable',
    marketplaceStatus: 'waiting_offers',
    approvedBy: uid,
    approvalId,
    approvedAt: adminFieldValue().serverTimestamp(),
    budgetReservationStatus: 'reserved',
    budgetReservationId: reservationId,
    budgetBlocked: false,
    offerableAt: adminFieldValue().serverTimestamp(),
    updatedAt: adminFieldValue().serverTimestamp(),
  });
  await batch.commit();
  return {
    ok: true,
    approvalStatus: 'approved',
    approvalId,
    duplicate: false,
  };
});

export const recordCorporateServiceReport = onCall(async (request) => {
  const uid = assertAuth(request);
  const organizationId = String(request.data?.organizationId ?? '').trim();
  if (!organizationId) {
    throw new HttpsError('invalid-argument', 'organizationId gerekli');
  }
  await assertOrgMember(uid, organizationId);

  const ref = db().collection(REPORTS).doc();
  const payload = {
    recordId: ref.id,
    organizationId,
    kind: String(request.data?.kind ?? 'maintenance'),
    categoryId: String(request.data?.categoryId ?? ''),
    completedAt: String(
      request.data?.completedAt ?? new Date().toISOString(),
    ),
    serviceLocationId: request.data?.serviceLocationId
      ? String(request.data.serviceLocationId)
      : null,
    providerId: request.data?.providerId
      ? String(request.data.providerId)
      : null,
    teamId: request.data?.teamId ? String(request.data.teamId) : null,
    occurrenceId: request.data?.occurrenceId
      ? String(request.data.occurrenceId)
      : null,
    evidenceUrls: Array.isArray(request.data?.evidenceUrls)
      ? request.data.evidenceUrls
      : [],
    nextScheduledUtc: request.data?.nextScheduledUtc
      ? String(request.data.nextScheduledUtc)
      : null,
    createdBy: uid,
    createdAt: FieldValue.serverTimestamp(),
  };
  await ref.set(payload);
  return { ok: true, recordId: ref.id };
});
