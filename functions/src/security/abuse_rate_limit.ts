/**
 * Server-authoritative per-user rate limits (Web P2 Step 3).
 */
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';

const db = () => adminFirestore();

export type RateLimitParams = {
  subjectId: string;
  action: string;
  maxAttempts: number;
  windowSeconds: number;
};

export async function assertUserRateLimit(params: RateLimitParams): Promise<void> {
  const { subjectId, action, maxAttempts, windowSeconds } = params;
  if (!subjectId) {
    throw new HttpsError('invalid-argument', 'İstek doğrulanamadı.');
  }

  const docId = `${action}:${subjectId}`;
  const ref = db().collection('abuse_rate_limits').doc(docId);
  const now = Date.now();
  const windowMs = windowSeconds * 1000;

  await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.data() ?? {};
    let windowStart = Number(data.windowStart ?? 0);
    let count = Number(data.count ?? 0);

    if (!windowStart || now - windowStart > windowMs) {
      windowStart = now;
      count = 0;
    }

    if (count >= maxAttempts) {
      tx.set(
        ref,
        {
          action,
          subjectId,
          windowStart,
          count,
          lastHitAt: FieldValue.serverTimestamp(),
          blockedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      throw new HttpsError(
        'resource-exhausted',
        'Çok fazla istek gönderildi. Lütfen kısa süre sonra tekrar deneyin.',
        { reasonCode: 'rate_limit_exceeded', action },
      );
    }

    tx.set(
      ref,
      {
        action,
        subjectId,
        windowStart,
        count: count + 1,
        lastHitAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  }).catch(async (error) => {
    if (
      error instanceof HttpsError &&
      error.details &&
      typeof error.details === 'object' &&
      (error.details as { reasonCode?: string }).reasonCode === 'rate_limit_exceeded'
    ) {
      await writeAbuseAudit({
        action,
        subjectId,
        reason: 'rate_limit_exceeded',
        count: maxAttempts,
        maxAttempts,
        windowSeconds,
      });
    }
    throw error;
  });
}

async function writeAbuseAudit(params: {
  action: string;
  subjectId: string;
  reason: string;
  count: number;
  maxAttempts: number;
  windowSeconds: number;
}): Promise<void> {
  await db().collection('abuse_audit_events').add({
    ...params,
    createdAt: FieldValue.serverTimestamp(),
  });
}

/** Documented limits for sensitive Phase 20 callables. */
export const RATE_LIMITS = {
  sendPlatformMessage: { maxAttempts: 30, windowSeconds: 60 },
  reportPlatformMessage: { maxAttempts: 10, windowSeconds: 300 },
  blockPlatformParticipant: { maxAttempts: 20, windowSeconds: 300 },
  saveCustomerPriceEstimate: { maxAttempts: 20, windowSeconds: 300 },
  submitCustomerPriceResearch: { maxAttempts: 15, windowSeconds: 3600 },
  submitProviderPriceIndication: { maxAttempts: 30, windowSeconds: 3600 },
  searchMarketplaceProviders: { maxAttempts: 40, windowSeconds: 60 },
  claimVerifiedPhone: { maxAttempts: 5, windowSeconds: 3600 },
  createCustomerJobRequest: { maxAttempts: 10, windowSeconds: 3600 },
  submitProviderOffer: { maxAttempts: 30, windowSeconds: 3600 },
  updateProviderOffer: { maxAttempts: 30, windowSeconds: 3600 },
  submitJobReview: { maxAttempts: 10, windowSeconds: 3600 },
  setProviderTravelCity: { maxAttempts: 20, windowSeconds: 3600 },
  saveProviderServiceArea: { maxAttempts: 20, windowSeconds: 3600 },
  setMyFixedPrices: { maxAttempts: 40, windowSeconds: 3600 },
  quoteFixedPriceOrder: { maxAttempts: 200, windowSeconds: 3600 },
  fixedPriceReminder: { maxAttempts: 120, windowSeconds: 3600 },
  suggestFixedPriceJob: { maxAttempts: 5, windowSeconds: 86400 },
} as const;
