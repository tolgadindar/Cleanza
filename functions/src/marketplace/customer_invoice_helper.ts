/**
 * Customer e-Arşiv invoice preparation helper — NOT a GİB submission. Cleanza
 * does not have a programmatic entegratör connection yet (2026-10-11); staff
 * manually create the real e-Arşiv Fatura in the external portal (TÜRMOB
 * Luca). This callable computes the net/KDV split from the canonical payment
 * record so staff copy correct numbers instead of recalculating by hand —
 * the exact mistake that caused a wrong first submission on 2026-10-11.
 * See job_invoice.ts for the parallel customer-facing receipt record.
 *
 * TCKN exposure: FEATURE_OWNERSHIP.md forbids projecting the customer's T.C.
 * kimlik number onto any client-readable surface. This tool is the one
 * explicit, narrow exception — the external portal requires it — so the
 * number is included only when the caller is super_admin, and every such
 * read is logged to adminAuditEvents.
 */
import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFirestore } from '../test_accounts/admin_sdk';
import { DEFAULT_FINANCE_CONFIG } from '../pricing/cleanza_pricing';
import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';
import { readCustomerIdentityNumber } from '../payments/customer_identity_private';
import { FIRM_INVOICES_COLLECTION } from './customer_request_link_core';

const db = () => adminFirestore();

const CAPTURED_PAYMENT_STATES = ['paid_held', 'provider_release_approved', 'release_pending', 'release_failed'];

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function splitPlatformFee(payment: FirebaseFirestore.DocumentData): { net: number; vat: number } {
  const netMinor = Number(payment.platformFeeNetMinor ?? NaN);
  const vatMinor = Number(payment.platformFeeVatMinor ?? NaN);
  if (Number.isFinite(netMinor) && Number.isFinite(vatMinor)) {
    return { net: roundMoney(netMinor / 100), vat: roundMoney(vatMinor / 100) };
  }
  // Payments created before this field existed — reverse-engineer from the
  // aggregated commission, same approach job_invoice.ts already used.
  const grossMinor = Number(payment.grossMinor ?? 0);
  const providerAmountMinor = Number(payment.providerAmountMinor ?? 0);
  const commissionMinor = Number(payment.platformCommissionMinor ?? grossMinor - providerAmountMinor);
  const vatRate = DEFAULT_FINANCE_CONFIG.vatRate;
  const commissionGross = commissionMinor / 100;
  const net = roundMoney(commissionGross / (1 + vatRate));
  return { net, vat: roundMoney(commissionGross - net) };
}

export async function listCustomerInvoiceHelperItemsHandler(request: CallableRequest<Record<string, unknown>>) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'accounting.review');
  const includeTckn = ctx.roleTemplate === 'super_admin';

  const snap = await db()
    .collection('payments')
    .where('state', 'in', CAPTURED_PAYMENT_STATES)
    .limit(150)
    .get();
  const paymentDocs = snap.docs
    .filter((d) => d.data().isTestData !== true && !d.data().customerInvoiceMarkedAt)
    .sort((a, b) => {
      const am = (a.data().releasedAt ?? a.data().updatedAt)?.toMillis?.() ?? 0;
      const bm = (b.data().releasedAt ?? b.data().updatedAt)?.toMillis?.() ?? 0;
      return bm - am;
    });

  const jobIds = [...new Set(paymentDocs.map((d) => text(d.data().jobId)).filter(Boolean))];
  const jobSnaps = jobIds.length
    ? await db().getAll(...jobIds.map((id) => db().collection('jobs').doc(id)))
    : [];
  const jobsById = new Map(jobSnaps.map((s) => [s.id, s.data() ?? {}]));

  // Firm details the customer typed on the request page (customer_request_link.ts).
  const firmSnaps = jobIds.length
    ? await db().getAll(...jobIds.map((id) => db().collection(FIRM_INVOICES_COLLECTION).doc(id)))
    : [];
  const firmsByJob = new Map(firmSnaps.filter((s) => s.exists).map((s) => [s.id, s.data() ?? {}]));

  let auditLogged = false;
  const rawItems = await Promise.all(paymentDocs.map(async (d) => {
    const payment = d.data();
    const jobId = text(payment.jobId);
    const job = jobsById.get(jobId) ?? {};
    // Product sales: the usta invoices the buyer; Cleanza bills its commission to
    // the usta monthly (payments/commission_invoices.ts).
    if (text(job.jobKind) === 'product_install') return null;
    // Corporate jobs invoice through the organization, not an individual customer.
    if (text(job.organizationId)) return null;

    const { net: platformFeeNet, vat: platformFeeVat } = splitPlatformFee(payment);
    const providerAmount = roundMoney(Number(payment.providerAmountMinor ?? 0) / 100);
    const customerTotal = roundMoney(Number(payment.grossMinor ?? 0) / 100);

    let customerTckn: string | null = null;
    if (includeTckn) {
      const customerId = text(payment.customerId) || text(job.customerId) || text(job.userId);
      if (customerId) {
        customerTckn = (await readCustomerIdentityNumber(customerId, {})) || null;
        auditLogged = true;
      }
    }

    const firm = firmsByJob.get(jobId);
    return {
      paymentId: d.id,
      firm: firm
        ? { title: text(firm.title), taxOffice: text(firm.taxOffice), taxNumber: text(firm.taxNumber) }
        : null,
      jobId,
      jobTitle: text(job.title) || text(job.serviceName) || text(job.categoryLabel) || null,
      customerName: text(job.customerName) || text(job.customerPublicName) || null,
      customerEmail: text(job.customerEmail) || null,
      customerAddress: text(job.fullAddress) || text(job.publicLocationText) || null,
      customerTckn,
      amounts: {
        providerAmount,
        platformFeeNet,
        platformFeeVat,
        vatRate: DEFAULT_FINANCE_CONFIG.vatRate,
        customerTotal,
      },
      releasedAtMs: (payment.releasedAt ?? payment.updatedAt)?.toMillis?.() ?? null,
    };
  }));
  const items = rawItems.filter((item): item is NonNullable<typeof item> => item !== null);

  if (auditLogged) {
    const uid = text(request.auth?.uid);
    await db().collection('adminAuditEvents').add({
      actorUid: uid,
      action: 'customer_invoice_helper_tckn_view',
      targetType: 'customer_invoice_helper',
      targetId: 'list',
      reason: 'super_admin, müşteri e-Arşiv fatura yardımcı ekranında TCKN görüntüledi.',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    }).catch((error) => {
      console.error('CUSTOMER_INVOICE_HELPER_TCKN_AUDIT_FAILED', { uid, error });
    });
  }

  return { ok: true, items };
}

export async function markCustomerInvoiceHandledHandler(request: CallableRequest<Record<string, unknown>>) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'accounting.review');
  const paymentId = text(request.data?.paymentId);
  if (!paymentId) throw new HttpsError('invalid-argument', 'paymentId gerekli.');
  const note = text(request.data?.note).slice(0, 500);
  const uid = text(request.auth?.uid);

  await db().collection('payments').doc(paymentId).set({
    customerInvoiceMarkedAt: admin.firestore.FieldValue.serverTimestamp(),
    customerInvoiceMarkedByUid: uid,
    customerInvoiceNote: note || null,
  }, { merge: true });

  await db().collection('adminAuditEvents').add({
    actorUid: uid,
    action: 'customer_invoice_marked_handled',
    targetType: 'payment',
    targetId: paymentId,
    reason: note || 'Müşteri e-Arşiv faturası elle TÜRMOB’a girildi olarak işaretlendi.',
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  }).catch((error) => {
    console.error('CUSTOMER_INVOICE_MARKED_AUDIT_FAILED', { uid, error });
  });

  return { ok: true };
}

export const listCustomerInvoiceHelperItems = onCall(
  { enforceAppCheck: true },
  listCustomerInvoiceHelperItemsHandler,
);
export const markCustomerInvoiceHandled = onCall(
  { enforceAppCheck: true },
  markCustomerInvoiceHandledHandler,
);
