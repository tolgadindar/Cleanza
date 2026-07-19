/**
 * Canonical pre-launch transactional reset (admin-only).
 *
 * Deletes only SAFE test/pre-launch transactional records.
 * Preserves Auth users, member profiles, approvals, catalogs, legal templates.
 * Never deletes production or unclassified records automatically.
 */
import { randomUUID } from 'crypto';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { FieldPath, FieldValue, QueryDocumentSnapshot, DocumentReference } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

import { assertPanelAdmin } from './panel_admin_auth';
import {
  adminAuth,
  adminFieldValue,
  adminFirestore,
  ensureAdminApp,
} from './admin_sdk';

const db = () => adminFirestore();

export const PRELAUNCH_RESET_CONFIRMATION = 'CONFIRM_PRELAUNCH_RESET';
const SUPER_EMAIL = 'cleanza.supertest@cleanza.com.tr';
const CREATED_FOR_VALUES = new Set([
  'cleanza_super_test',
  'cleanza_simple_test',
]);

const TEST_EMAILS = [
  SUPER_EMAIL,
  'customer.test@cleanza.com.tr',
  'provider.test@cleanza.com.tr',
  'discovery.test@cleanza.com.tr',
] as const;

/** Server allowlist — clients cannot invent collection names. */
export const PRELAUNCH_TRANSACTIONAL_COLLECTIONS = [
  'jobs',
  'offers',
  'payments',
  'notifications',
  'notification_reminders',
  'tasks',
  'testRuns',
  'accountingEntries',
  'auditLogs',
  'teamProjectPackages',
  'teamProjectOffers',
  'teamProjectIssues',
  'teamProjectRatings',
  'teamInvitations',
  'teamProjects',
  'job_task_logs',
  'job_locations',
  'messages',
  'chats',
  'reviews',
  'legalDocumentInstances',
  'legalAcceptances',
  'legalAuditEvents',
  'contractChangeOrders',
  'legalDisputeCases',
  'protectedPendingActions',
  'projectExecutionModelChangeRequests',
] as const;

export type PrelaunchCollection =
  (typeof PRELAUNCH_TRANSACTIONAL_COLLECTIONS)[number];

export type Classification = 'safe_to_delete' | 'preserve' | 'blocked';

export interface ClassifiedDoc {
  path: string;
  collection: string;
  id: string;
  classification: Classification;
  reason: string;
  testRunId: string | null;
  status: string | null;
  customerId: string | null;
  parentId: string | null;
}

export interface PrelaunchResetResult {
  ok: boolean;
  dryRun: boolean;
  idempotencyKey: string;
  auditId: string;
  summary: Record<string, number>;
  collections: Record<
    string,
    { scanned: number; safe: number; blocked: number; deleted: number }
  >;
  preservedIdentity: {
    authUsers: number;
    userProfiles: number;
    providerDocs: number;
    staffDocs: number;
    adminDocs: number;
    legalTemplates: number;
  };
  blockedSamples: Array<{ path: string; reason: string }>;
  deletedSamples: string[];
  storageObjectsRemoved: number;
  pointersCleared: number;
  freshSuperTestRunId: string | null;
  rootCauseNote: string;
}

function parseTruthy(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    const n = value.trim().toLowerCase();
    return n === 'true' || n === '1';
  }
  return false;
}

function str(value: unknown): string {
  return String(value ?? '').trim();
}

/** Pure classifier — exported for unit tests. */
export function classifyTransactionalDoc(
  data: Record<string, unknown>,
  opts: {
    collection: string;
    testUids: Set<string>;
  },
): { classification: Classification; reason: string } {
  if (
    parseTruthy(data.isProduction) ||
    parseTruthy(data.productionData) ||
    str(data.environment).toLowerCase() === 'production'
  ) {
    return { classification: 'blocked', reason: 'production_marker' };
  }

  const provider = str(data.paymentProvider).toLowerCase();
  const isMock =
    parseTruthy(data.isMockPayment) ||
    provider === 'mock' ||
    str(data.paymentStatus).toLowerCase() === 'mock_paid';
  if (
    opts.collection === 'payments' &&
    (provider === 'iyzico' || provider === 'paytr') &&
    !isMock
  ) {
    return { classification: 'blocked', reason: 'real_payment_provider' };
  }

  if (opts.collection === 'testRuns') {
    if (parseTruthy(data.isTestData) || parseTruthy(data.isSuperTestRun)) {
      return { classification: 'safe_to_delete', reason: 'test_run' };
    }
    return { classification: 'blocked', reason: 'unclassified_test_run' };
  }

  if (parseTruthy(data.isTestData)) {
    return { classification: 'safe_to_delete', reason: 'isTestData' };
  }
  if (str(data.testRunId)) {
    return { classification: 'safe_to_delete', reason: 'testRunId' };
  }
  if (CREATED_FOR_VALUES.has(str(data.createdFor))) {
    return { classification: 'safe_to_delete', reason: 'createdFor' };
  }

  const email = str(
    data.createdByUserEmail ?? data.customerEmail ?? data.email,
  ).toLowerCase();
  if ((TEST_EMAILS as readonly string[]).includes(email)) {
    return { classification: 'safe_to_delete', reason: 'test_email' };
  }

  const actor = str(
    data.customerActorKey ?? data.requesterActorKey ?? data.createdByActorKey,
  );
  if (actor.startsWith('supertest:')) {
    return { classification: 'safe_to_delete', reason: 'supertest_actor' };
  }

  const ownerIds = [
    str(data.customerId),
    str(data.userId),
    str(data.providerId),
    str(data.acceptedProviderId),
    str(data.createdBy),
  ].filter(Boolean);
  if (ownerIds.some((id) => opts.testUids.has(id))) {
    return { classification: 'safe_to_delete', reason: 'owned_by_test_uid' };
  }

  return { classification: 'blocked', reason: 'unclassified' };
}

async function resolveTestUids(): Promise<Set<string>> {
  const uids = new Set<string>();
  for (const email of TEST_EMAILS) {
    try {
      const user = await adminAuth().getUserByEmail(email);
      uids.add(user.uid);
    } catch {
      // account may not exist
    }
  }
  const snap = await db()
    .collection('users')
    .where('isSuperTestAccount', '==', true)
    .limit(50)
    .get();
  for (const doc of snap.docs) {
    uids.add(doc.id);
  }
  return uids;
}

async function paginateCollection(
  collection: string,
  pageSize = 400,
): Promise<QueryDocumentSnapshot[]> {
  const all: QueryDocumentSnapshot[] = [];
  let last: QueryDocumentSnapshot | undefined;
  for (;;) {
    let q = db()
      .collection(collection)
      .orderBy(FieldPath.documentId())
      .limit(pageSize);
    if (last) q = q.startAfter(last);
    const snap = await q.get();
    if (snap.empty) break;
    all.push(...snap.docs);
    last = snap.docs[snap.docs.length - 1];
    if (snap.size < pageSize) break;
  }
  return all;
}

async function deleteSubcollections(
  parent: DocumentReference,
  names: string[],
): Promise<string[]> {
  const deleted: string[] = [];
  for (const name of names) {
    const snap = await parent.collection(name).limit(500).get();
    for (const doc of snap.docs) {
      // one more nesting for private/* leaves
      if (name === 'private') {
        const nested = await doc.ref.listCollections();
        for (const sub of nested) {
          const nestedSnap = await sub.limit(200).get();
          for (const n of nestedSnap.docs) {
            await n.ref.delete();
            deleted.push(n.ref.path);
          }
        }
      }
      await doc.ref.delete();
      deleted.push(doc.ref.path);
    }
  }
  return deleted;
}

async function countCollection(name: string): Promise<number> {
  try {
    const snap = await db().collection(name).count().get();
    return snap.data().count;
  } catch {
    const docs = await paginateCollection(name, 500);
    return docs.length;
  }
}

async function gatherIdentityCounts(): Promise<PrelaunchResetResult['preservedIdentity']> {
  let authUsers = 0;
  try {
    let pageToken: string | undefined;
    do {
      const page = await adminAuth().listUsers(1000, pageToken);
      authUsers += page.users.length;
      pageToken = page.pageToken;
    } while (pageToken);
  } catch {
    authUsers = -1;
  }
  return {
    authUsers,
    userProfiles: await countCollection('users'),
    providerDocs: await countCollection('providers'),
    staffDocs: await countCollection('staff'),
    adminDocs: await countCollection('admins'),
    legalTemplates: await countCollection('legalDocumentTemplates'),
  };
}

const TRANSACTIONAL_POINTER_CLEAR: Record<string, unknown> = {
  activeSuperTestRunId: FieldValue.delete(),
  activeSuperTestScenario: FieldValue.delete(),
  activeSuperTestStep: FieldValue.delete(),
  activeSuperTestParentJobId: FieldValue.delete(),
  activeCustomerJobId: FieldValue.delete(),
  activeCustomerProjectId: FieldValue.delete(),
  activeCustomerFlowType: FieldValue.delete(),
  hasActiveCustomerFlow: false,
  activeJobId: FieldValue.delete(),
  isLockedByActiveJob: false,
  activeDiscoveryJobId: FieldValue.delete(),
  isLockedByDiscoveryJob: false,
  lockReason: FieldValue.delete(),
  lockedAt: FieldValue.delete(),
  pendingActionId: FieldValue.delete(),
  pendingPaymentId: FieldValue.delete(),
  activeAssignmentId: FieldValue.delete(),
  activeWorkPackageId: FieldValue.delete(),
  activeProjectId: FieldValue.delete(),
  currentProjectId: FieldValue.delete(),
  currentJobId: FieldValue.delete(),
  superTestState: {
    customer: { activeJobId: null, activeProjectId: null, hasActiveFlow: false },
    provider: { activeJobId: null, isLocked: false },
    discoveryOperator: { activeJobId: null, isLocked: false },
  },
  updatedAt: FieldValue.serverTimestamp(),
};

async function clearTransactionalPointers(testUids: Set<string>): Promise<number> {
  let cleared = 0;
  for (const uid of testUids) {
    await db().collection('users').doc(uid).set(TRANSACTIONAL_POINTER_CLEAR, {
      merge: true,
    });
    await db()
      .collection('providers')
      .doc(uid)
      .set(
        {
          activeJobId: FieldValue.delete(),
          isLockedByActiveJob: false,
          activeDiscoveryJobId: FieldValue.delete(),
          isLockedByDiscoveryJob: false,
          lockReason: FieldValue.delete(),
          lockedAt: FieldValue.delete(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    cleared += 1;
  }
  return cleared;
}

async function deleteStorageForJobIds(jobIds: string[]): Promise<number> {
  if (jobIds.length === 0) return 0;
  ensureAdminApp();
  let removed = 0;
  try {
    const bucket = getStorage().bucket();
    for (const jobId of jobIds.slice(0, 400)) {
      for (const prefix of [
        `jobs/${jobId}/`,
        `job_media/${jobId}/`,
        `evidence/${jobId}/`,
        `discovery/${jobId}/`,
      ]) {
        const [files] = await bucket.getFiles({ prefix, maxResults: 200 });
        for (const file of files) {
          // Never touch profile / provider verification / system prefixes.
          const name = file.name;
          if (
            name.startsWith('profile/') ||
            name.startsWith('providers/') ||
            name.startsWith('provider_docs/') ||
            name.startsWith('legal_templates/') ||
            name.startsWith('system/') ||
            name.startsWith('catalog/')
          ) {
            continue;
          }
          await file.delete({ ignoreNotFound: true });
          removed += 1;
        }
      }
    }
  } catch (e) {
    console.warn('PRELAUNCH_RESET_STORAGE_PARTIAL', e);
  }
  return removed;
}

async function mintFreshSuperTestRun(superUid: string): Promise<string> {
  const runRef = db().collection('testRuns').doc();
  const testRunId = runRef.id;
  await runRef.set({
    testRunId,
    isTestData: true,
    isSuperTestRun: true,
    scenarioType: 'discovery_sequential_project',
    status: 'active',
    createdByUid: superUid,
    createdFor: 'cleanza_super_test',
    parentJobId: null,
    jobCount: 0,
    projectCount: 0,
    createdAt: adminFieldValue().serverTimestamp(),
    updatedAt: adminFieldValue().serverTimestamp(),
  });
  await db()
    .collection('users')
    .doc(superUid)
    .set(
      {
        activeSuperTestRunId: testRunId,
        activeSuperTestScenario: 'discovery_sequential_project',
        activeSuperTestStep: 'ready',
        activeSuperTestParentJobId: FieldValue.delete(),
        activeTestPersona: 'customer',
        hasActiveCustomerFlow: false,
        activeCustomerJobId: FieldValue.delete(),
        activeCustomerProjectId: FieldValue.delete(),
        updatedAt: adminFieldValue().serverTimestamp(),
      },
      { merge: true },
    );
  return testRunId;
}

export async function runPrelaunchResetCore(params: {
  dryRun: boolean;
  actorUid: string;
  actorEmail?: string;
  idempotencyKey?: string;
  mintFreshRun?: boolean;
}): Promise<PrelaunchResetResult> {
  ensureAdminApp();
  const idempotencyKey = str(params.idempotencyKey) || randomUUID();
  const auditRef = db().collection('prelaunchResetAudits').doc();
  const testUids = await resolveTestUids();
  const identityBefore = await gatherIdentityCounts();

  const collections: PrelaunchResetResult['collections'] = {};
  const blockedSamples: Array<{ path: string; reason: string }> = [];
  const deletedSamples: string[] = [];
  const safeJobIds: string[] = [];
  let deletedTotal = 0;
  let safeTotal = 0;
  let blockedTotal = 0;
  let scannedTotal = 0;

  for (const collection of PRELAUNCH_TRANSACTIONAL_COLLECTIONS) {
    collections[collection] = {
      scanned: 0,
      safe: 0,
      blocked: 0,
      deleted: 0,
    };
    let docs: QueryDocumentSnapshot[] = [];
    try {
      docs = await paginateCollection(collection);
    } catch (e) {
      console.warn('PRELAUNCH_RESET_COL_SCAN_FAILED', collection, e);
      continue;
    }

    for (const doc of docs) {
      const data = (doc.data() ?? {}) as Record<string, unknown>;
      collections[collection].scanned += 1;
      scannedTotal += 1;
      const { classification, reason } = classifyTransactionalDoc(data, {
        collection,
        testUids,
      });

      if (classification === 'blocked') {
        collections[collection].blocked += 1;
        blockedTotal += 1;
        if (blockedSamples.length < 40) {
          blockedSamples.push({ path: doc.ref.path, reason });
        }
        continue;
      }

      collections[collection].safe += 1;
      safeTotal += 1;
      if (collection === 'jobs') safeJobIds.push(doc.id);

      if (params.dryRun) continue;

      if (collection === 'jobs') {
        const subDeleted = await deleteSubcollections(doc.ref, [
          'discoveryOperatorRequests',
          'private',
        ]);
        deletedSamples.push(...subDeleted.slice(0, 5));
        deletedTotal += subDeleted.length;
      }
      if (collection === 'teamProjects') {
        const subDeleted = await deleteSubcollections(doc.ref, [
          'milestones',
          'assignments',
          'evidence',
          'auditLogs',
        ]);
        deletedTotal += subDeleted.length;
      }
      if (collection === 'offers') {
        const subDeleted = await deleteSubcollections(doc.ref, [
          'admin_financials',
        ]);
        deletedTotal += subDeleted.length;
      }

      await doc.ref.delete();
      collections[collection].deleted += 1;
      deletedTotal += 1;
      if (deletedSamples.length < 80) deletedSamples.push(doc.ref.path);
    }
  }

  // Cascade: child jobs that reference deleted parents via parentDiscoveryJobId
  // already scanned in jobs pagination if they carry markers; additionally
  // remove orphans whose parent is gone and customer is test uid.
  if (!params.dryRun) {
    const orphanChildren = await db()
      .collection('jobs')
      .where('isProjectChild', '==', true)
      .limit(400)
      .get();
    for (const doc of orphanChildren.docs) {
      const data = (doc.data() ?? {}) as Record<string, unknown>;
      const { classification } = classifyTransactionalDoc(data, {
        collection: 'jobs',
        testUids,
      });
      if (classification !== 'safe_to_delete') continue;
      const parentId = str(data.parentDiscoveryJobId ?? data.parentJobId);
      if (!parentId) continue;
      const parent = await db().collection('jobs').doc(parentId).get();
      if (parent.exists) continue;
      await deleteSubcollections(doc.ref, ['discoveryOperatorRequests', 'private']);
      await doc.ref.delete();
      deletedTotal += 1;
      collections.jobs.deleted += 1;
    }
  }

  let storageObjectsRemoved = 0;
  let pointersCleared = 0;
  let freshSuperTestRunId: string | null = null;

  if (!params.dryRun) {
    storageObjectsRemoved = await deleteStorageForJobIds(safeJobIds);
    pointersCleared = await clearTransactionalPointers(testUids);

    if (params.mintFreshRun !== false) {
      try {
        const superUser = await adminAuth().getUserByEmail(SUPER_EMAIL);
        freshSuperTestRunId = await mintFreshSuperTestRun(superUser.uid);
      } catch (e) {
        console.warn('PRELAUNCH_RESET_FRESH_RUN_FAILED', e);
      }
    }
  }

  const identityAfter = params.dryRun
    ? identityBefore
    : await gatherIdentityCounts();

  const identityDrift =
    !params.dryRun &&
    identityBefore.authUsers >= 0 &&
    identityAfter.authUsers >= 0 &&
    (identityBefore.authUsers !== identityAfter.authUsers ||
      identityBefore.userProfiles !== identityAfter.userProfiles ||
      identityBefore.providerDocs !== identityAfter.providerDocs ||
      identityBefore.staffDocs !== identityAfter.staffDocs ||
      identityBefore.adminDocs !== identityAfter.adminDocs ||
      identityBefore.legalTemplates !== identityAfter.legalTemplates);

  if (identityDrift) {
    throw new HttpsError(
      'internal',
      'Kimlik/korunan koleksiyon sayıları beklenmedik şekilde değişti. Sıfırlama durduruldu.',
    );
  }

  const result: PrelaunchResetResult = {
    ok: true,
    dryRun: params.dryRun,
    idempotencyKey,
    auditId: auditRef.id,
    summary: {
      scannedTotal,
      safeTotal,
      blockedTotal,
      deletedTotal,
      storageObjectsRemoved,
      pointersCleared,
    },
    collections,
    preservedIdentity: identityBefore,
    blockedSamples,
    deletedSamples,
    storageObjectsRemoved,
    pointersCleared,
    freshSuperTestRunId,
    rootCauseNote:
      'Prior cleanupSuperTestData used limit(800) marker scans, skipped teamProjects without isTestData, omitted payments/legal/private/job children cascades, and UI rehydrated via SuperTestSession + customerId job streams.',
  };

  await auditRef.set({
    auditId: auditRef.id,
    idempotencyKey,
    dryRun: params.dryRun,
    actorUid: params.actorUid,
    actorEmail: params.actorEmail ?? null,
    createdAt: adminFieldValue().serverTimestamp(),
    summary: result.summary,
    collections: result.collections,
    preservedIdentity: result.preservedIdentity,
    blockedSampleCount: blockedSamples.length,
    freshSuperTestRunId,
    ok: true,
  });

  return result;
}

export const resetPrelaunchTransactionalData = onCall(
  { timeoutSeconds: 540, memory: '1GiB' },
  async (request: CallableRequest) => {
    await assertPanelAdminOrSuperTestResetOperator(request);
    // Default dryRun=true; execute only when dryRun === false.
    const isDryRun = request.data?.dryRun === false ? false : true;
    const confirmation = str(request.data?.confirmationToken);
    const idempotencyKey = str(request.data?.idempotencyKey) || undefined;
    const mintFreshRun = request.data?.mintFreshRun !== false;

    if (!isDryRun && confirmation !== PRELAUNCH_RESET_CONFIRMATION) {
      throw new HttpsError(
        'failed-precondition',
        'Onay jetonu gerekli. dryRun=false için confirmationToken=CONFIRM_PRELAUNCH_RESET gönderin.',
      );
    }

    return runPrelaunchResetCore({
      dryRun: isDryRun,
      actorUid: request.auth!.uid,
      actorEmail: str(request.auth?.token?.email),
      idempotencyKey,
      mintFreshRun,
    });
  },
);

/**
 * Panel admins always; Super Test account may run this pre-launch wipe only
 * (test transactional data). Never grants Auth-user deletion.
 */
async function assertPanelAdminOrSuperTestResetOperator(
  request: CallableRequest,
): Promise<void> {
  try {
    await assertPanelAdmin(request);
    return;
  } catch (e) {
    if (!(e instanceof HttpsError) || e.code !== 'permission-denied') {
      throw e;
    }
  }
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli');
  const email = str(request.auth?.token?.email).toLowerCase();
  if (email !== SUPER_EMAIL) {
    throw new HttpsError('permission-denied', 'Bu işlemi yapma yetkiniz yok.');
  }
  const snap = await db().collection('users').doc(uid).get();
  const data = (snap.data() ?? {}) as Record<string, unknown>;
  if (!parseTruthy(data.isSuperTestAccount) || !parseTruthy(data.isTestAccount)) {
    throw new HttpsError('permission-denied', 'Bu işlemi yapma yetkiniz yok.');
  }
}

/** Test helper: confirmation gate. */
export function assertConfirmationForExecution(
  dryRun: boolean,
  token: string,
): boolean {
  if (dryRun) return true;
  return token === PRELAUNCH_RESET_CONFIRMATION;
}
