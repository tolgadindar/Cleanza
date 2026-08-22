import { FieldValue } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { PROTECTED_SUPER_ADMIN_UID } from '../admin/staff_permissions';
import { adminAuth, adminFirestore } from '../test_accounts/admin_sdk';

const db = () => adminFirestore();

export const ACCOUNT_DELETION_PROCESSING_DAYS = 30;

export function validateAccountDeletionRequest(input: {
  uid: string;
  authTime: number;
  nowSeconds: number;
}) {
  if (!input.uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  if (input.uid === PROTECTED_SUPER_ADMIN_UID) {
    throw new HttpsError(
      'failed-precondition',
      'Korunan yönetici hesabı bu kanaldan silinemez.',
    );
  }
  if (!input.authTime || input.nowSeconds - input.authTime > 10 * 60) {
    throw new HttpsError(
      'failed-precondition',
      'Güvenliğiniz için yeniden giriş yapıp işlemi tekrar deneyin.',
    );
  }
}

export async function requestAccountDeletionHandler(request: CallableRequest) {
  const uid = String(request.auth?.uid ?? '').trim();
  const authTime = Number(request.auth?.token?.auth_time ?? 0);
  const nowSeconds = Math.floor(Date.now() / 1000);
  validateAccountDeletionRequest({ uid, authTime, nowSeconds });

  const requestRef = db().collection('accountDeletionRequests').doc(uid);
  const userRef = db().collection('users').doc(uid);
  const existing = await requestRef.get();
  if (existing.exists && existing.data()?.status === 'pending') {
    return {
      ok: true,
      status: 'pending',
      processingDays: ACCOUNT_DELETION_PROCESSING_DAYS,
      alreadyRequested: true,
    };
  }

  const batch = db().batch();
  batch.set(
    requestRef,
    {
      uid,
      status: 'pending',
      source: 'in_app',
      requestedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      processingDays: ACCOUNT_DELETION_PROCESSING_DAYS,
      legalRetentionReviewRequired: true,
    },
    { merge: true },
  );
  batch.set(
    userRef,
    {
      accountDeletionStatus: 'pending',
      accountDeletionRequestedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  await batch.commit();
  await adminAuth().revokeRefreshTokens(uid);

  return {
    ok: true,
    status: 'pending',
    processingDays: ACCOUNT_DELETION_PROCESSING_DAYS,
    alreadyRequested: false,
  };
}

export const requestAccountDeletion = onCall(
  { region: 'us-central1', enforceAppCheck: true },
  requestAccountDeletionHandler,
);
