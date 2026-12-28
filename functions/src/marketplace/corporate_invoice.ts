/**
 * Corporate invoice/receipt data — an INTERNAL Cleanza record for a paid
 * corporate job, not an official GİB e-Fatura. Real e-Fatura (via a
 * licensed entegratör, e.g. TÜRMOB-LUCA) is not yet wired up; this exists
 * so corporate finance users have something to download for their own
 * bookkeeping in the meantime. All amounts are computed server-side from
 * the authoritative payment record — the client never supplies or derives
 * pricing (CLEANZA_PRICING_ARCHITECTURE §16).
 */
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFirestore } from '../test_accounts/admin_sdk';
import { DEFAULT_FINANCE_CONFIG } from '../pricing/cleanza_pricing';
import { newestPayment } from './job_invoice';
import { membershipCanFinance, resolveOrgMembership } from './organization_membership';

const db = () => adminFirestore();

const CAPTURED_PAYMENT_STATES = new Set([
  'paid_held',
  'provider_release_approved',
  'release_pending',
  'release_failed',
]);

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

async function assertAuthed(request: CallableRequest): Promise<string> {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  return uid;
}

export async function getCorporateJobInvoiceDataHandler(
  request: CallableRequest,
) {
  const uid = await assertAuthed(request);
  const jobId = text(request.data?.jobId);
  if (!jobId) throw new HttpsError('invalid-argument', 'jobId gerekli.');

  const jobSnap = await db().collection('jobs').doc(jobId).get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
  const job = jobSnap.data() as Record<string, unknown>;
  const organizationId = text(job.organizationId);
  if (!organizationId) {
    throw new HttpsError(
      'failed-precondition',
      'Bu iş kurumsal bir işe ait değil.',
    );
  }

  const membership = await resolveOrgMembership(uid, organizationId, {
    actorKey: text(request.data?.actorKey) || undefined,
    actingRole: text(request.data?.actingRole) || undefined,
  });
  if (!membershipCanFinance(membership)) {
    throw new HttpsError(
      'permission-denied',
      'Fatura kayıtlarını görüntülemek için finans yetkisi gerekir.',
    );
  }

  const paymentQuery = await db()
    .collection('payments')
    .where('jobId', '==', jobId)
    .where('organizationId', '==', organizationId)
    .get();
  if (paymentQuery.empty) {
    throw new HttpsError('failed-precondition', 'Bu iş için ödeme kaydı bulunamadı.');
  }
  const payment = newestPayment(paymentQuery.docs).data() as Record<string, unknown>;
  const state = text(payment.state);
  if (!CAPTURED_PAYMENT_STATES.has(state)) {
    throw new HttpsError(
      'failed-precondition',
      'Bu iş için henüz tahsil edilmiş bir ödeme yok.',
    );
  }

  const orgSnap = await db().collection('organizations').doc(organizationId).get();
  const org = (orgSnap.data() || {}) as Record<string, unknown>;

  const grossMinor = Number(payment.grossMinor ?? 0);
  const providerAmountMinor = Number(payment.providerAmountMinor ?? 0);
  const platformCommissionMinor = Number(
    payment.platformCommissionMinor ?? grossMinor - providerAmountMinor,
  );
  const vatRate = DEFAULT_FINANCE_CONFIG.vatRate;
  const platformFeeGross = platformCommissionMinor / 100;
  const platformFeeNet = roundMoney(platformFeeGross / (1 + vatRate));
  const platformFeeVat = roundMoney(platformFeeGross - platformFeeNet);

  return {
    invoiceNumber: `INV-${jobId}`,
    isOfficialEInvoice: false,
    issuedAt: new Date().toISOString(),
    currency: 'TRY',
    organization: {
      legalName: text(org.legalName) || text(org.displayName) || null,
      taxNumber: text(org.taxNumber) || null,
      invoiceAddress: text(org.invoiceAddress) || null,
      invoiceEmail: text(org.invoiceEmail) || null,
    },
    job: {
      id: jobId,
      title: text(job.title) || null,
      category: text(job.category) || text(job.serviceId) || null,
    },
    amounts: {
      providerAmount: roundMoney(providerAmountMinor / 100),
      platformFeeNet,
      platformFeeVat,
      vatRate,
      customerTotal: roundMoney(grossMinor / 100),
    },
  };
}

export const getCorporateJobInvoiceData = onCall(
  getCorporateJobInvoiceDataHandler,
);
