import * as admin from 'firebase-admin';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { assertStaffPermission, loadStaffContext, writeStaffAudit } from '../admin/staff_permissions';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';
import { settleIyzicoCheckoutByToken } from './iyzico_callback';
import { IYZICO_API_KEY, IYZICO_SECRET_KEY } from './iyzico_config';

/**
 * Staff action: re-ask iyzico about a checkout and settle it. For a customer who
 * paid at iyzico while our callback never arrived or failed half-way (the
 * payment then sits in awaiting_customer_payment / the job never turns paid).
 * Idempotent - an already settled payment only repairs the job and re-sends the
 * (deduplicated) notifications.
 */
export const reconcileIyzicoPayment = onCall(
  { enforceAppCheck: true, secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY, ...NOTIFICATION_CHANNEL_SECRETS] },
  async (request) => {
    const ctx = await loadStaffContext(request);
    assertStaffPermission(ctx, 'payments.read_masked');
    const paymentId = String(request.data?.paymentId ?? '').trim();
    if (!paymentId) throw new HttpsError('invalid-argument', 'paymentId gerekli.');
    const secret = await admin.firestore().collection('paymentPrivate').doc(paymentId).get();
    const token = String(secret.data()?.iyzicoToken ?? '').trim();
    if (!token) throw new HttpsError('failed-precondition', 'Bu ödeme için iyzico oturumu bulunamadı.');
    const outcome = await settleIyzicoCheckoutByToken(token);
    await writeStaffAudit({
      eventType: 'payment_reconciled',
      actorUid: ctx.uid,
      paymentId,
      ok: outcome.ok,
      reason: outcome.reason,
    });
    return { ok: outcome.ok, reason: outcome.reason, state: outcome.state ?? null };
  },
);

const millis = (value: unknown): number | null => {
  const ts = value as { toMillis?: () => number } | null | undefined;
  return ts && typeof ts.toMillis === 'function' ? ts.toMillis() : null;
};

/**
 * Staff view of customer payments. `payments/{id}` is deliberately unreadable
 * from the client (admins collection only, and it holds the marketplace split),
 * so the CRM reads this sanitized projection through the Admin SDK instead of
 * the rules being loosened. No iyzico token, card or buyer data is returned.
 */
export const listStaffPayments = onCall({ enforceAppCheck: true }, async (request) => {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'payments.read_masked');
  const wantTest = request.data?.testData === true;
  const db = admin.firestore();
  const snap = await db.collection('payments').orderBy('updatedAt', 'desc').limit(150).get();
  const docs = snap.docs.filter((d) => (d.data().isTestData === true) === wantTest).slice(0, 100);
  const jobRefs = [...new Set(docs.map((d) => String(d.data().jobId ?? '')).filter(Boolean))].map((id) =>
    db.collection('jobs').doc(id),
  );
  const jobSnaps = jobRefs.length ? await db.getAll(...jobRefs) : [];
  const jobs = new Map(jobSnaps.map((j) => [j.id, j.data() ?? {}]));
  return {
    payments: docs.map((d) => {
      const p = d.data();
      const job = jobs.get(String(p.jobId ?? '')) ?? {};
      return {
        paymentId: d.id,
        jobId: String(p.jobId ?? ''),
        jobTitle: String(job.title ?? ''),
        jobStatus: String(job.status ?? ''),
        state: String(p.state ?? ''),
        grossMinor: Number(p.grossMinor ?? 0),
        providerAmountMinor: Number(p.providerAmountMinor ?? 0),
        platformCommissionMinor: Number(p.platformCommissionMinor ?? 0),
        isTestData: p.isTestData === true,
        createdAtMs: millis(p.createdAt),
        updatedAtMs: millis(p.updatedAt),
        verifiedAtMs: millis(p.verifiedAt),
      };
    }),
  };
});
