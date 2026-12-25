/**
 * Cleanza's commission on product sales is billed to the usta once a month, in
 * one invoice. This lists what to bill and records that it was billed; the
 * invoice itself is issued outside Cleanza.
 *
 * Counted: completed product orders whose payment is still captured (a refunded
 * or cancelled payment drops out). Amounts come from the payment record
 * (`platformFeeNetMinor` / `platformFeeVatMinor`), never from the client.
 */
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';
import { isProductInstallJob } from '../marketplace/product_order_core';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';

type Json = Record<string, unknown>;

const db = () => adminFirestore();
const COLLECTION = 'commissionInvoices';
/** Money was taken and has not gone back to the buyer. */
export const BILLABLE_PAYMENT_STATES = ['paid_held', 'provider_release_approved', 'release_pending', 'release_failed'];
const ORDER_LIMIT = 1000;

function text(value: unknown): string {
  return String(value ?? '').trim();
}

/** "2026-12" for the Istanbul calendar month of an instant. */
export function istanbulMonth(ms: number): string {
  return new Date(ms + 3 * 60 * 60 * 1000).toISOString().slice(0, 7);
}

export type CommissionOrder = {
  jobId: string;
  providerId: string;
  title: string;
  completedAtMs: number;
  netMinor: number;
  vatMinor: number;
};

export function commissionOrder(jobId: string, job: Json, payment: Json): CommissionOrder | null {
  if (!BILLABLE_PAYMENT_STATES.includes(text(payment.state))) return null;
  const netMinor = Number(payment.platformFeeNetMinor ?? NaN);
  const vatMinor = Number(payment.platformFeeVatMinor ?? NaN);
  if (!Number.isFinite(netMinor) || !Number.isFinite(vatMinor)) return null;
  const order = (job.productOrder ?? {}) as Json;
  const completedAtMs = (order.completedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
  return {
    jobId,
    providerId: text(job.acceptedProviderId),
    title: text(job.title),
    completedAtMs,
    netMinor,
    vatMinor,
  };
}

async function loadMonth(month: string, includeTest: boolean): Promise<CommissionOrder[]> {
  const jobs = await db().collection('jobs').where('productOrder.stage', '==', 'completed').limit(ORDER_LIMIT).get();
  const inMonth = jobs.docs.filter((d) => {
    const job = d.data() as Json;
    const done = ((job.productOrder as Json | undefined)?.completedAt as { toMillis?: () => number } | undefined)?.toMillis?.();
    return isProductInstallJob(job) && !!done && istanbulMonth(done) === month && (job.isTestData === true) === includeTest;
  });
  const orders = await Promise.all(
    inMonth.map(async (d) => {
      const payments = await db().collection('payments').where('jobId', '==', d.id).limit(10).get();
      for (const p of payments.docs) {
        const row = commissionOrder(d.id, d.data() as Json, p.data() as Json);
        if (row) return row;
      }
      return null;
    }),
  );
  return orders.filter((o): o is CommissionOrder => o !== null && !!o.providerId);
}

function requireMonth(value: unknown): string {
  const month = text(value);
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) throw new HttpsError('invalid-argument', 'Ay seçin.');
  return month;
}

const sum = (orders: CommissionOrder[], key: 'netMinor' | 'vatMinor') =>
  orders.reduce((total, o) => total + o[key], 0);

/** Sandbox marks never occupy the real month. */
const markId = (month: string, providerId: string, test: boolean) => `${month}_${providerId}${test ? '_test' : ''}`;

export async function listCommissionInvoicesHandler(request: CallableRequest<Json>) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'accounting.review');
  const month = requireMonth(request.data?.month);
  const includeTest = request.data?.includeTest === true;
  const orders = await loadMonth(month, includeTest);
  const providerIds = [...new Set(orders.map((o) => o.providerId))];
  const rows = await Promise.all(
    providerIds.map(async (providerId) => {
      const [user, finance, mark] = await Promise.all([
        db().collection('users').doc(providerId).get(),
        db().collection('providerFinancePrivate').doc(providerId).get(),
        db().collection(COLLECTION).doc(markId(month, providerId, includeTest)).get(),
      ]);
      const f = (finance.data() ?? {}) as Json;
      const mine = orders.filter((o) => o.providerId === providerId).sort((a, b) => a.completedAtMs - b.completedAtMs);
      const netMinor = sum(mine, 'netMinor');
      const vatMinor = sum(mine, 'vatMinor');
      const issued = mark.data();
      return {
        providerId,
        providerName: text(user.data()?.fullName) || 'Usta',
        title: text(f.registeredTitle) || text(f.legalCompanyTitle),
        taxOffice: text(f.taxOffice),
        taxNumber: text(f.taxNumber),
        net: netMinor / 100,
        vat: vatMinor / 100,
        total: (netMinor + vatMinor) / 100,
        orders: mine.map((o) => ({
          jobId: o.jobId,
          title: o.title,
          completedAtMs: o.completedAtMs,
          net: o.netMinor / 100,
          vat: o.vatMinor / 100,
        })),
        issued: issued
          ? {
              invoiceNo: text(issued.invoiceNo),
              invoiceDate: text(issued.invoiceDate),
              total: (Number(issued.netMinor ?? 0) + Number(issued.vatMinor ?? 0)) / 100,
            }
          : null,
      };
    }),
  );
  rows.sort((a, b) => a.providerName.localeCompare(b.providerName, 'tr'));
  return { ok: true, month, rows };
}

export async function markCommissionInvoiceHandler(request: CallableRequest<Json>, nowMs: number = Date.now()) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'accounting.review');
  const month = requireMonth(request.data?.month);
  const providerId = text(request.data?.providerId);
  const invoiceNo = text(request.data?.invoiceNo);
  const invoiceDate = text(request.data?.invoiceDate);
  const includeTest = request.data?.includeTest === true;
  if (!providerId || providerId.includes('/')) throw new HttpsError('invalid-argument', 'Usta seçin.');
  if (invoiceNo.length < 3 || invoiceNo.length > 40) throw new HttpsError('invalid-argument', 'Fatura numarasını yazın.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(invoiceDate)) throw new HttpsError('invalid-argument', 'Fatura tarihini seçin.');
  // One invoice per month: marking early would leave later sales unbilled.
  if (month >= istanbulMonth(nowMs)) {
    throw new HttpsError('failed-precondition', 'Ay bitmeden o ayın faturası işaretlenemez.');
  }
  const orders = (await loadMonth(month, includeTest)).filter((o) => o.providerId === providerId);
  if (orders.length === 0) throw new HttpsError('failed-precondition', 'Bu ayda faturalanacak sipariş yok.');
  const ref = db().collection(COLLECTION).doc(markId(month, providerId, includeTest));
  const record = {
    month,
    providerId,
    invoiceNo,
    invoiceDate,
    netMinor: sum(orders, 'netMinor'),
    vatMinor: sum(orders, 'vatMinor'),
    jobIds: orders.map((o) => o.jobId),
    markedByUid: ctx.uid,
    isTestData: includeTest,
  };
  await db().runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) {
      throw new HttpsError('already-exists', 'Bu ustanın bu ayki faturası zaten kesildi olarak işaretli.');
    }
    const at = adminFieldValue().serverTimestamp();
    tx.set(ref, { ...record, markedAt: at });
    tx.set(db().collection('adminAuditEvents').doc(), {
      actorUid: ctx.uid,
      action: 'commission_invoice_marked',
      targetType: 'commissionInvoice',
      targetId: ref.id,
      reason: `Komisyon faturası ${invoiceNo} (${invoiceDate}) kesildi olarak işaretlendi.`,
      createdAt: at,
    });
  });
  return { ok: true };
}

export const listCommissionInvoices = onCall({ enforceAppCheck: true }, (request) =>
  listCommissionInvoicesHandler(request),
);
export const markCommissionInvoice = onCall({ enforceAppCheck: true }, (request) =>
  markCommissionInvoiceHandler(request),
);
