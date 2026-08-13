/**
 * Authorized sandbox cleanup for customer job creation acceptance testing.
 * Affects only isTestData == true records owned by approved sandbox accounts.
 */
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';

import { adminFirestore } from './admin_sdk';
import { assertPanelAdmin } from './panel_admin_auth';
import {
  isOpenCustomerJobStatus,
  CUSTOMER_JOB_TERMINAL_STATUSES,
} from '../marketplace/customer_open_jobs_policy';
import {
  resolveApprovedSandboxUser,
} from './approved_sandbox_test_policy';

const db = () => adminFirestore();

export type ResetSandboxCustomerJobTestStateInput = {
  targetUid?: string;
  testRunId?: string;
  dryRun?: boolean;
};

export type ResetSandboxCustomerJobTestStateResult = {
  ok: boolean;
  dryRun: boolean;
  targetUid: string;
  rateLimitDocDeleted: boolean;
  openJobsBefore: number;
  jobsArchived: number;
  archivedJobIds: string[];
  productionRecordsAffected: number;
};

async function loadUser(uid: string): Promise<Record<string, unknown>> {
  const snap = await db().collection('users').doc(uid).get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Kullanıcı bulunamadı.');
  }
  return snap.data() as Record<string, unknown>;
}

function assertAuthorizedCaller(
  request: CallableRequest,
  targetUser: Record<string, unknown>,
  targetUid: string,
): void {
  const callerUid = request.auth!.uid;
  if (callerUid === targetUid) {
    const approved = resolveApprovedSandboxUser(targetUid, targetUser);
    if (approved.isApproved) return;
    throw new HttpsError('permission-denied', 'Bu işlem yalnızca onaylı test hesapları içindir.');
  }
  // Admin / Super Test panel path validated separately.
}

export async function handleResetSandboxCustomerJobTestState(
  request: CallableRequest,
): Promise<ResetSandboxCustomerJobTestStateResult> {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  }

  const input = (request.data ?? {}) as ResetSandboxCustomerJobTestStateInput;
  const dryRun = input.dryRun === true;
  const targetUid = String(input.targetUid ?? request.auth.uid).trim();
  if (!targetUid) {
    throw new HttpsError('invalid-argument', 'Hedef kullanıcı gerekli.');
  }

  const targetUser = await loadUser(targetUid);
  const approved = resolveApprovedSandboxUser(targetUid, targetUser);
  const callerUid = request.auth.uid;

  if (callerUid !== targetUid) {
    await assertPanelAdmin(request);
    if (!approved.isApproved) {
      throw new HttpsError(
        'permission-denied',
        'Hedef kullanıcı onaylı sandbox test hesabı değil.',
      );
    }
  } else {
    assertAuthorizedCaller(request, targetUser, targetUid);
  }

  const expectedTestRunId = String(
    input.testRunId ?? targetUser.testRunId ?? targetUser.activeSuperTestRunId ?? '',
  ).trim();

  const rateLimitDocId = `createCustomerJobRequest:${targetUid}`;
  const rateLimitRef = db().collection('abuse_rate_limits').doc(rateLimitDocId);
  const rateLimitSnap = await rateLimitRef.get();
  let rateLimitDocDeleted = false;
  if (rateLimitSnap.exists && !dryRun) {
    await rateLimitRef.delete();
    rateLimitDocDeleted = true;
  } else if (rateLimitSnap.exists) {
    rateLimitDocDeleted = true;
  }

  const jobsSnap = await db()
    .collection('jobs')
    .where('customerId', '==', targetUid)
    .limit(200)
    .get();

  const archivedJobIds: string[] = [];
  let productionRecordsAffected = 0;
  let openJobsBefore = 0;

  for (const doc of jobsSnap.docs) {
    const data = doc.data() as Record<string, unknown>;
    if (data.isTestData !== true) {
      productionRecordsAffected += 1;
      continue;
    }
    if (
      expectedTestRunId &&
      String(data.testRunId ?? '').trim() &&
      String(data.testRunId ?? '').trim() !== expectedTestRunId
    ) {
      continue;
    }
    if (!isOpenCustomerJobStatus(data.status)) continue;
    openJobsBefore += 1;
    if (dryRun) {
      archivedJobIds.push(doc.id);
      continue;
    }
    await doc.ref.set(
      {
        status: 'cancelled',
        offerStatus: 'cancelled',
        cancelledAt: FieldValue.serverTimestamp(),
        cancelledBy: callerUid,
        cancelReason: 'sandbox_test_reset',
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    archivedJobIds.push(doc.id);
  }

  if (productionRecordsAffected > 0 && callerUid === targetUid && !dryRun) {
    // Safety: never auto-cancel when production jobs are mixed in for self-reset.
    throw new HttpsError(
      'failed-precondition',
      'Üretim iş kayıtları tespit edildi; sandbox sıfırlama durduruldu.',
      { productionRecordsAffected },
    );
  }

  return {
    ok: true,
    dryRun,
    targetUid,
    rateLimitDocDeleted,
    openJobsBefore,
    jobsArchived: archivedJobIds.length,
    archivedJobIds,
    productionRecordsAffected,
  };
}

export const resetSandboxCustomerJobTestState = onCall(
  { region: 'us-central1' },
  async (request: CallableRequest) => handleResetSandboxCustomerJobTestState(request),
);

/** Exported for tests. */
export const SANDBOX_TERMINAL_STATUSES = CUSTOMER_JOB_TERMINAL_STATUSES;
