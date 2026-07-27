/**
 * Phase 20 P1 — Customer price estimate history (no automatic job creation).
 */
import { randomUUID } from 'crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { assertUserRateLimit, RATE_LIMITS } from '../security/abuse_rate_limit';
import { observeAppCheckToken } from '../security/app_check_policy';
import { text } from '../identity/phone_verification_core';

const db = () => adminFirestore();

function correlationId(): string {
  return `est_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function estimatesCol(uid: string) {
  return db().collection('customer_price_estimates').doc(uid).collection('estimates');
}

export async function saveCustomerPriceEstimateHandler(request: CallableRequest) {
  observeAppCheckToken(request, 'saveCustomerPriceEstimate');
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');

  await assertUserRateLimit({
    subjectId: uid,
    action: 'saveCustomerPriceEstimate',
    ...RATE_LIMITS.saveCustomerPriceEstimate,
  });

  const estimate = request.data?.estimate;
  if (!estimate || typeof estimate !== 'object') {
    throw new HttpsError('invalid-argument', 'Tahmin verisi gerekli.');
  }
  const input = request.data?.input;
  const estimateId = text(request.data?.estimateId) || estimatesCol(uid).doc().id;
  const ref = estimatesCol(uid).doc(estimateId);

  const est = estimate as Record<string, unknown>;
  await ref.set(
    {
      estimateId,
      customerId: uid,
      categoryId: text(input?.categoryId ?? est.categoryId),
      categoryName: text(input?.categoryName ?? est.categoryName),
      city: text(input?.city ?? est.city),
      district: text(input?.district ?? est.district),
      scopeLabel: text(input?.scopeLabel ?? est.scopeLabel),
      urgency: text(input?.urgency ?? est.urgency) || null,
      minTry: Number(est.minTry ?? est.min ?? 0),
      maxTry: Number(est.maxTry ?? est.max ?? 0),
      confidence: text(est.confidence) || 'medium',
      factors: Array.isArray(est.factors) ? est.factors : [],
      nonBindingWarning:
        text(est.nonBindingWarning) ||
        'Bu tahmin bağlayıcı değildir; nihai fiyat iş kapsamına göre değişebilir.',
      validUntil: est.validUntil ?? null,
      environment: text(request.data?.environment) || 'sandbox',
      isTestData: Boolean(request.data?.testRunId),
      testRunId: text(request.data?.testRunId) || null,
      savedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      correlationId: correlationId(),
    },
    { merge: true },
  );
  return { ok: true, estimateId };
}

export async function listCustomerPriceEstimatesHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const limit = Math.min(Math.max(Number(request.data?.limit ?? 20), 1), 50);
  const snap = await estimatesCol(uid).orderBy('savedAt', 'desc').limit(limit).get();
  const estimates = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return { ok: true, estimates };
}

export async function getCustomerPriceEstimateRecordHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const estimateId = text(request.data?.estimateId);
  if (!estimateId) throw new HttpsError('invalid-argument', 'Tahmin kimliği gerekli.');
  const snap = await estimatesCol(uid).doc(estimateId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Kayıtlı tahmin bulunamadı.');
  return { ok: true, estimate: { id: snap.id, ...snap.data() } };
}

export const saveCustomerPriceEstimate = onCall({ region: 'us-central1' }, saveCustomerPriceEstimateHandler);
export const listCustomerPriceEstimates = onCall({ region: 'us-central1' }, listCustomerPriceEstimatesHandler);
export const getCustomerPriceEstimateRecord = onCall({ region: 'us-central1' }, getCustomerPriceEstimateRecordHandler);
