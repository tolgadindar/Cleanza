/**
 * What happens after iyzico sends the buyer back for a product order: a failed
 * payment frees the appointment, and a buyer who came from the ad page is
 * returned to that page's result screen. Every other payment is left alone.
 */
import * as admin from 'firebase-admin';

import { isProductInstallJob } from './product_order_core';
import { releaseInstallSlot, requestedSlotOf } from './product_install_slots';

/** The usta/app hosting site serves the static ad pages (web/go). */
export const PRODUCT_PAGE_ORIGIN = 'https://cleanza-app-35ca2.web.app';

export async function afterProductCheckout(outcome: {
  ok: boolean;
  state?: string;
  jobId?: string;
}): Promise<string | null> {
  const jobId = String(outcome.jobId ?? '');
  if (!jobId) return null;
  const job = (await admin.firestore().collection('jobs').doc(jobId).get()).data() ?? {};
  if (!isProductInstallJob(job)) return null;
  const order = (job.productOrder ?? {}) as Record<string, unknown>;

  // A payment under fraud review may still go through, so its window stays held.
  const slot = requestedSlotOf(job);
  if (!outcome.ok && outcome.state !== 'fraud_review' && job.isPaid !== true && slot) {
    await releaseInstallSlot(String(job.acceptedProviderId ?? ''), jobId, slot);
  }
  if (order.source !== 'ad_page') return null;
  return `${PRODUCT_PAGE_ORIGIN}/go/urun-sonuc?ok=${outcome.ok ? 1 : 0}&siparis=${encodeURIComponent(jobId)}`;
}
