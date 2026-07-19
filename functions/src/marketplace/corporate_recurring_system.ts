/**
 * Corporate recurring maintenance + request helpers (Phase 08).
 * Plan shell only — occurrence generation blocked until Phase 09.
 */
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import {
  assertLegalRequirements,
  LegalProtectedAction,
} from '../legal/legal_acceptance_assert';
import {
  membershipCanApprove,
  membershipCanCreate,
  ORG_ROLES,
  resolveOrgMembership,
  stableHexId,
} from './organization_membership';

const db = () => adminFirestore();

const PLANS = 'maintenancePlans';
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
  const testRunId = String(org.testRunId ?? '').trim();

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
    // Phase 08 shell only — no occurrence scheduler.
    schedulerEnabled: false,
    phaseBoundary: 'phase_08_plan_shell',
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
 * Phase 08 boundary: occurrence generation is deferred to Phase 09.
 */
export const generateMaintenanceOccurrence = onCall(async () => {
  throw new HttpsError(
    'failed-precondition',
    'Periyodik ziyaret üretimi Phase 09 kapsamındadır. Phase 08 yalnızca bakım planı kabuğunu oluşturur.',
  );
});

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

// Keep helpers referenced for TypeScript unused-check stability on schedule math.
void addMonthsClamped;
void monthStep;
