/**
 * Corporate organization foundation — create org + first site tree.
 * Writes are Admin SDK only; clients read via Firestore rules.
 */
import { createHash } from 'node:crypto';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

import {
  adminFieldValue,
  adminFirestore,
} from '../test_accounts/admin_sdk';
import {
  assertLegalRequirements,
  LegalProtectedAction,
} from '../legal/legal_acceptance_assert';
import {
  actorKeyForRole,
  defaultApprovalPolicy,
  defaultBudgetPolicy,
  mintHexId,
  ORG_ROLES,
  permissionsForRole,
} from './organization_membership';
import { assertMarketLocationAllowed } from '../admin/market_location_management';

const db = () => adminFirestore();

const ORG_TYPES = new Set([
  'company',
  'facility',
  'public_institution',
  'other',
]);

function parseTruthy(value: unknown): boolean {
  return value === true || value === 'true' || value === 1 || value === '1';
}

async function assertAuthed(request: CallableRequest): Promise<string> {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli');
  return uid;
}

async function loadUser(uid: string): Promise<Record<string, unknown>> {
  const snap = await db().collection('users').doc(uid).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Kullanıcı bulunamadı');
  return (snap.data() || {}) as Record<string, unknown>;
}

function ownerPermissions() {
  return permissionsForRole(ORG_ROLES.owner);
}

function defaultBudgetLimit() {
  return defaultBudgetPolicy();
}

function defaultApprovalRules() {
  return [
    {
      ruleId: 'mvp_always_approve',
      requiresApprover: true,
      minAmount: 0,
      allowedApproverRoles: [
        ORG_ROLES.approver,
        ORG_ROLES.admin,
        ORG_ROLES.owner,
      ],
    },
  ];
}

export const createOrganization = onCall(async (request) => {
  const uid = await assertAuthed(request);
  const user = await loadUser(uid);
  await assertLegalRequirements({
    uid,
    actionKey: LegalProtectedAction.corporateOnboard,
    isTestData:
      parseTruthy(user.isTestAccount) && parseTruthy(user.isSuperTestAccount),
    scope: {},
  });
  const idempotencyKey =
    String(request.data?.idempotencyKey ?? '').trim() || mintHexId('pai');
  if (!/^pai_[a-f0-9]{32}$/.test(idempotencyKey)) {
    throw new HttpsError(
      'failed-precondition',
      'İşlem kimliği doğrulanamadı.',
    );
  }

  const organizationType = String(request.data?.organizationType ?? 'company')
    .trim();
  if (!ORG_TYPES.has(organizationType)) {
    throw new HttpsError('invalid-argument', 'Geçersiz kurum tipi');
  }

  const displayName = String(request.data?.displayName ?? '').trim();
  const legalName = String(request.data?.legalName ?? '').trim() || displayName;
  const taxNumber = String(request.data?.taxNumber ?? '').trim() || null;
  const taxOffice = String(request.data?.taxOffice ?? '').trim() || null;
  const invoiceEmail = String(request.data?.invoiceEmail ?? '').trim() || null;
  const invoiceAddress =
    String(request.data?.invoiceAddress ?? '').trim() || null;

  const branchName = String(request.data?.branchName ?? '').trim();
  const branchCity = String(request.data?.branchCity ?? '').trim() || null;
  const branchDistrict =
    String(request.data?.branchDistrict ?? '').trim() || null;
  const branchAddressLine =
    String(request.data?.branchAddressLine ?? '').trim() || null;

  const buildingName = String(request.data?.buildingName ?? '').trim() || null;
  const blockCode = String(request.data?.blockCode ?? '').trim() || null;

  const serviceLocationName = String(
    request.data?.serviceLocationName ?? '',
  ).trim();
  const serviceLocationFloor =
    String(request.data?.serviceLocationFloor ?? '').trim() || null;
  const serviceLocationUnit =
    String(request.data?.serviceLocationUnit ?? '').trim() || null;

  if (!displayName || !branchName || !serviceLocationName) {
    throw new HttpsError(
      'invalid-argument',
      'Kurum adı, şube/tesis ve hizmet konumu zorunlu',
    );
  }

  const ownerName =
    String(
      user.publicDisplayName ??
        user.displayName ??
        user.legalFullName ??
        '',
    ).trim() || 'Yetkili Kullanıcı';

  const isTest =
    parseTruthy(user.isTestAccount) && parseTruthy(user.isSuperTestAccount);
  const testRunId = String(user.activeSuperTestRunId ?? '').trim() || null;

  const serviceCity = String(request.data?.serviceCity ?? branchCity ?? '').trim();
  const serviceDistrict = String(request.data?.serviceDistrict ?? branchDistrict ?? '').trim();
  if (serviceCity && serviceDistrict) {
    try {
      await assertMarketLocationAllowed({
        city: serviceCity,
        district: serviceDistrict,
        action: 'corporate_onboarding',
        environment: isTest ? 'sandbox' : 'live',
        testRunId: isTest ? testRunId ?? undefined : undefined,
      });
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : 'Kurumsal hizmetler bu bölgede henüz aktif değil.';
      throw new HttpsError('failed-precondition', message);
    }
  }

  const stableId = (prefix: string, suffix: string) => {
    const hash = createHash('sha256')
      .update(`${uid}|${idempotencyKey}|${suffix}`, 'utf8')
      .digest('hex')
      .slice(0, 32);
    return `${prefix}_${hash}`;
  };
  const orgRef = db()
    .collection('organizations')
    .doc(stableId('org', 'organization'));
  const memberRef = db()
    .collection('organizationMembers')
    .doc(`${uid}_${orgRef.id}`);
  const branchRef = db()
    .collection('organizationBranches')
    .doc(stableId('branch', 'branch'));
  const buildingRef = buildingName
    ? db()
        .collection('organizationBuildings')
        .doc(stableId('building', 'building'))
    : null;
  const locationRef = db()
    .collection('organizationServiceLocations')
    .doc(stableId('location', 'location'));
  const now = adminFieldValue().serverTimestamp();

  const existing = await orgRef.get();
  if (existing.exists) {
    return {
      ok: true,
      organizationId: orgRef.id,
      branchId: branchRef.id,
      buildingId: buildingRef?.id ?? null,
      serviceLocationId: locationRef.id,
      membershipId: memberRef.id,
      reused: true,
    };
  }

  const batch = db().batch();
  batch.set(orgRef, {
    organizationId: orgRef.id,
    displayName,
    name: displayName,
    legalName,
    organizationType,
    ownerUserId: uid,
    ownerId: uid,
    status: 'active',
    taxNumber,
    taxOffice,
    invoiceEmail,
    invoiceAddress,
    memberIds: [uid],
    primaryBranchId: branchRef.id,
    primaryServiceLocationId: locationRef.id,
    budgetLimit: defaultBudgetLimit(),
    budgetPolicy: defaultBudgetPolicy(),
    approvalPolicy: defaultApprovalPolicy(),
    approvalRules: defaultApprovalRules(),
    isTestData: isTest,
    testRunId,
    createdAt: now,
    updatedAt: now,
    idempotencyKey,
  });

  batch.set(memberRef, {
    membershipId: memberRef.id,
    organizationId: orgRef.id,
    orgId: orgRef.id,
    userId: uid,
    role: ORG_ROLES.owner,
    status: 'active',
    organizationName: displayName,
    orgName: displayName,
    displayName: ownerName,
    permissions: ownerPermissions(),
    actorKey: actorKeyForRole(ORG_ROLES.owner),
    isTestData: isTest,
    testRunId,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(branchRef, {
    branchId: branchRef.id,
    organizationId: orgRef.id,
    displayName: branchName,
    name: branchName,
    city: branchCity,
    province: branchCity,
    district: branchDistrict,
    addressLine: branchAddressLine,
    status: 'active',
    isTestData: isTest,
    testRunId,
    createdAt: now,
    updatedAt: now,
  });

  if (buildingRef) {
    batch.set(buildingRef, {
      buildingId: buildingRef.id,
      organizationId: orgRef.id,
      branchId: branchRef.id,
      displayName: buildingName,
      name: buildingName,
      blockCode,
      status: 'active',
      isTestData: isTest,
      testRunId,
      createdAt: now,
      updatedAt: now,
    });
  }

  const fullAddress = [
    branchAddressLine,
    serviceLocationFloor ? `Kat ${serviceLocationFloor}` : null,
    serviceLocationUnit ? `Birim ${serviceLocationUnit}` : null,
    branchDistrict,
    branchCity,
  ]
    .filter(Boolean)
    .join(', ');

  batch.set(locationRef, {
    serviceLocationId: locationRef.id,
    organizationId: orgRef.id,
    branchId: branchRef.id,
    buildingId: buildingRef?.id ?? null,
    facilityId: buildingRef?.id ?? null,
    displayName: serviceLocationName,
    name: serviceLocationName,
    floor: serviceLocationFloor,
    unitLabel: serviceLocationUnit,
    city: branchCity,
    province: branchCity,
    district: branchDistrict,
    neighborhood: null,
    fullAddress: fullAddress || null,
    addressLine: branchAddressLine,
    addressNote: null,
    operatingStatus: 'active',
    allowedRequestCategories: [],
    status: 'active',
    isTestData: isTest,
    testRunId,
    createdAt: now,
    updatedAt: now,
  });

  await batch.commit();

  return {
    ok: true,
    organizationId: orgRef.id,
    branchId: branchRef.id,
    buildingId: buildingRef?.id ?? null,
    serviceLocationId: locationRef.id,
    membershipId: memberRef.id,
  };
});

/** Test hooks for unit verification without Firebase. */
export const __organizationSystemTestHooks = {
  ORG_ROLES,
  ORG_TYPES,
  ownerPermissions,
  defaultBudgetLimit,
  defaultApprovalRules,
};
