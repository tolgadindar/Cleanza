/**
 * Regular (non-corporate) job invoice/receipt data — an INTERNAL Cleanza
 * record for a paid job, not an official GİB e-Fatura. Mirrors
 * corporate_invoice.ts's getCorporateJobInvoiceData for jobs that have no
 * organizationId (the normal customer-to-usta flow). Real e-Fatura (via a
 * licensed entegratör) is not wired up; this exists so staff/customers have
 * something to download for their own bookkeeping in the meantime. All
 * amounts are computed server-side from the authoritative payment record —
 * the client never supplies or derives pricing (CLEANZA_PRICING_ARCHITECTURE
 * §16).
 */
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFirestore } from '../test_accounts/admin_sdk';
import { DEFAULT_FINANCE_CONFIG } from '../pricing/cleanza_pricing';
import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';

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

/**
 * A job has one or two payment records, so the newest is picked here: ordering
 * in the query needs a composite index that firestore.indexes.json never had.
 */
export function newestPayment<T extends { data(): FirebaseFirestore.DocumentData }>(docs: T[]): T {
  const at = (doc: T) =>
    (doc.data().updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
  return docs.reduce((newest, doc) => (at(doc) > at(newest) ? doc : newest));
}

export async function getJobInvoiceRecordHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const jobId = text(request.data?.jobId);
  if (!jobId) throw new HttpsError('invalid-argument', 'jobId gerekli.');

  const jobSnap = await db().collection('jobs').doc(jobId).get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
  const job = jobSnap.data() as Record<string, unknown>;

  // Corporate jobs have their own dedicated flow (org-membership finance
  // check) — keep this callable scoped to the regular customer job path so
  // the two authorization models never overlap.
  if (text(job.organizationId)) {
    throw new HttpsError(
      'failed-precondition',
      'Bu iş kurumsal bir işe ait — getCorporateJobInvoiceData kullanın.',
    );
  }

  const isCustomer = text(job.customerId) === uid || text(job.userId) === uid;
  if (!isCustomer) {
    const staff = await loadStaffContext(request);
    assertStaffPermission(staff, 'accounting.review');
  }

  const paymentQuery = await db()
    .collection('payments')
    .where('jobId', '==', jobId)
    .get();
  if (paymentQuery.empty) {
    throw new HttpsError('failed-precondition', 'Bu iş için ödeme kaydı bulunamadı.');
  }
  const payment = newestPayment(paymentQuery.docs).data() as Record<string, unknown>;
  const state = text(payment.state);
  if (!CAPTURED_PAYMENT_STATES.has(state)) {
    throw new HttpsError('failed-precondition', 'Bu iş için henüz tahsil edilmiş bir ödeme yok.');
  }

  const providerId = text(job.acceptedProviderId) || text(job.providerId);
  let providerName: string | null = null;
  if (providerId) {
    const providerSnap = await db().collection('users').doc(providerId).get();
    const providerData = providerSnap.data() ?? {};
    providerName =
      text(providerData.fullName) ||
      `${text(providerData.firstName)} ${text(providerData.lastName)}`.trim() ||
      text(providerData.displayName) ||
      null;
  }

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
    invoiceNumber: `KYT-${jobId}`,
    isOfficialEInvoice: false,
    isIndividual: true,
    issuedAt: new Date().toISOString(),
    currency: 'TRY',
    organization: {
      legalName: text(job.customerName) || text(job.customerPublicName) || null,
      taxNumber: null,
      invoiceAddress: text(job.publicLocationText) || null,
      invoiceEmail: text(job.customerEmail) || null,
    },
    job: {
      id: jobId,
      title: text(job.title) || null,
      category: text(job.category) || text(job.serviceId) || null,
    },
    provider: {
      name: providerName,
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

export const getJobInvoiceRecord = onCall(getJobInvoiceRecordHandler);
