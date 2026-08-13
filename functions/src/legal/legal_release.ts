import * as admin from 'firebase-admin';
import { createHash } from 'crypto';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { missingProductionFields } from '../config/legal_company_config';

const db = () => admin.firestore();

type ReleaseAcceptancePayload = {
  userId?: string;
  role?: string;
  documentType?: string;
  documentVersion?: string;
  documentHash?: string;
  accepted?: boolean;
  jobId?: string;
  transactionId?: string;
  testRunId?: string;
  isTestData?: boolean;
  appPlatform?: string;
  appVersion?: string;
  locale?: string;
  environment?: string;
};

function requireAuth(request: CallableRequest): string {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  }
  return request.auth.uid;
}

function sha256(content: string): string {
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

/** Append-only legal release acceptance record. */
export async function recordLegalReleaseAcceptanceHandler(
  request: CallableRequest<ReleaseAcceptancePayload>,
) {
  const authUid = requireAuth(request);
  const data = request.data ?? {};
  const userId = String(data.userId ?? authUid).trim();
  if (userId !== authUid) {
    throw new HttpsError('permission-denied', 'Başkası adına kayıt oluşturulamaz.');
  }

  const documentType = String(data.documentType ?? '').trim();
  const documentVersion = String(data.documentVersion ?? '').trim();
  const documentHash = String(data.documentHash ?? '').trim().toLowerCase();
  if (!documentType || !documentVersion || !documentHash) {
    throw new HttpsError('invalid-argument', 'Belge kimliği eksik.');
  }

  const ref = await db().collection('legalReleaseAcceptances').add({
    userId,
    role: String(data.role ?? 'customer').trim(),
    documentType,
    documentVersion,
    documentHash,
    accepted: data.accepted === true,
    acceptedAt: admin.firestore.FieldValue.serverTimestamp(),
    withdrawnAt: null,
    jobId: data.jobId ? String(data.jobId) : null,
    transactionId: data.transactionId ? String(data.transactionId) : null,
    appPlatform: data.appPlatform ?? null,
    appVersion: data.appVersion ?? null,
    locale: data.locale ?? 'tr',
    environment: data.environment ?? null,
    isTestData: data.isTestData === true,
    testRunId: data.isTestData ? String(data.testRunId ?? '') : null,
    recordKind: 'acceptance',
    contentHashAlgorithm: 'SHA-256',
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  return { ok: true, acceptanceId: ref.id };
}

/** Marketing withdrawal — new audit event; prior acceptance preserved. */
export async function withdrawLegalReleaseConsentHandler(
  request: CallableRequest<ReleaseAcceptancePayload>,
) {
  const authUid = requireAuth(request);
  const data = request.data ?? {};
  const userId = String(data.userId ?? authUid).trim();
  if (userId !== authUid) {
    throw new HttpsError('permission-denied', 'Başkası adına işlem yapılamaz.');
  }

  const documentType = String(data.documentType ?? '').trim();
  const documentVersion = String(data.documentVersion ?? '').trim();
  const documentHash = String(data.documentHash ?? '').trim().toLowerCase();

  const ref = await db().collection('legalReleaseAcceptances').add({
    userId,
    role: String(data.role ?? 'customer').trim(),
    documentType,
    documentVersion,
    documentHash,
    accepted: false,
    acceptedAt: null,
    withdrawnAt: admin.firestore.FieldValue.serverTimestamp(),
    appPlatform: data.appPlatform ?? null,
    appVersion: data.appVersion ?? null,
    locale: data.locale ?? 'tr',
    environment: data.environment ?? null,
    isTestData: data.isTestData === true,
    testRunId: data.isTestData ? String(data.testRunId ?? '') : null,
    recordKind: 'withdrawal',
    contentHashAlgorithm: 'SHA-256',
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  return { ok: true, withdrawalId: ref.id };
}

export function assertLegalReleaseProductionReady(isTestData: boolean): void {
  if (isTestData) return;
  const missing = missingProductionFields();
  if (missing.length > 0) {
    throw new HttpsError(
      'failed-precondition',
      'LEGAL_RELEASE_NOT_READY',
    );
  }
}

export const recordLegalReleaseAcceptance = onCall(
  { region: 'us-central1' },
  recordLegalReleaseAcceptanceHandler,
);

export const withdrawLegalReleaseConsent = onCall(
  { region: 'us-central1' },
  withdrawLegalReleaseConsentHandler,
);

export const __legalReleaseTestHelpers = { sha256, assertLegalReleaseProductionReady };
