/**
 * Phase 16 — provider release hold checks (shared with payment verification).
 */
import { HttpsError } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';

type Json = Record<string, unknown>;
const db = () => adminFirestore();

export async function getActiveReleaseHolds(
  jobId: string,
  paymentId?: string,
): Promise<Json[]> {
  let query = db().collection('provider_release_holds').where('active', '==', true);
  if (paymentId) {
    query = query.where('paymentId', '==', paymentId);
  } else {
    query = query.where('jobId', '==', jobId);
  }
  const snap = await query.limit(20).get();
  return snap.docs.map((d) => ({ holdId: d.id, ...(d.data() as Json) }));
}

export async function assertNoBlockingReleaseHold(jobId: string, paymentId?: string): Promise<void> {
  const holds = await getActiveReleaseHolds(jobId, paymentId);
  if (holds.length > 0) {
    throw new HttpsError('failed-precondition', 'Ödeme serbest bırakma beklemesi aktif.');
  }
}
