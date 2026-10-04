import * as admin from 'firebase-admin';
import {CallableRequest, HttpsError, onCall} from 'firebase-functions/v2/https';
import {isApprovedFinanceProfile} from './provider_finance_private';
import {notifyProviderCompanyNudge} from '../notifications/notification_triggers_helpers';

export const VOUCHER_STATES = ['draft', 'accounting_review', 'approved', 'issued', 'delivered_for_signature', 'signed', 'payment_authorized', 'cancelled'] as const;
const NEXT: Record<string, string[]> = {draft: ['accounting_review', 'cancelled'], accounting_review: ['approved', 'cancelled'], approved: ['issued', 'cancelled'], issued: ['delivered_for_signature', 'cancelled'], delivered_for_signature: ['signed', 'cancelled'], signed: ['payment_authorized', 'cancelled'], payment_authorized: [], cancelled: []};
export type TaxComponent = {code: string; rateBasisPoints: number; amountMinor?: number};

export function calculateVoucher(grossMinor: number, components: TaxComponent[]) {
  if (!Number.isInteger(grossMinor) || grossMinor <= 0) throw new HttpsError('invalid-argument', 'Brüt tutar geçersiz.');
  const normalized = components.map((c) => {
    if (!c.code || !Number.isInteger(c.rateBasisPoints) || c.rateBasisPoints < 0 || c.rateBasisPoints > 10000) throw new HttpsError('invalid-argument', 'Muhasebe vergi kuralı geçersiz.');
    return {...c, amountMinor: Math.round(grossMinor * c.rateBasisPoints / 10000)};
  });
  const withheldMinor = normalized.reduce((sum, c) => sum + (c.amountMinor ?? 0), 0);
  if (withheldMinor > grossMinor) throw new HttpsError('invalid-argument', 'Kesintiler brüt tutarı aşamaz.');
  return {grossMinor, taxComponents: normalized, withheldMinor, netPayableMinor: grossMinor - withheldMinor};
}

export function voucherId(providerId: string, jobId: string, paymentId: string) { return `${providerId}_${jobId}_${paymentId}`; }
export function assertVoucherTransition(from: string, to: string) {
  if (!(NEXT[from] ?? []).includes(to)) throw new HttpsError('failed-precondition', 'Gider pusulası durum geçişi geçersiz.');
}

export function assertIssueDeadline(deadlineMillis: number, nowMillis = Date.now()) {
  if (!Number.isFinite(deadlineMillis) || deadlineMillis < nowMillis) {
    throw new HttpsError('failed-precondition', 'Yasal düzenleme son tarihi geçmiş.');
  }
}

async function accountingActor(uid: string) {
  const user = (await admin.firestore().collection('users').doc(uid).get()).data() ?? {};
  if (user.isAdmin !== true && !['admin', 'staff', 'super_admin', 'accounting'].includes(String(user.role ?? ''))) throw new HttpsError('permission-denied', 'Muhasebe yetkisi gerekli.');
}

export async function createExpenseVoucherHandler(request: CallableRequest<Record<string, unknown>>) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  await accountingActor(request.auth.uid);
  const providerId = String(request.data?.providerId ?? ''), jobId = String(request.data?.jobId ?? ''), paymentId = String(request.data?.paymentId ?? '');
  const description = String(request.data?.description ?? '').trim();
  const testRunId = String(request.data?.testRunId ?? '').trim();
  if (!providerId || !jobId || !paymentId || !description) throw new HttpsError('invalid-argument', 'Gider pusulası bağlamı eksik.');
  const financeRef = admin.firestore().collection('providerFinancePrivate').doc(providerId);
  const finance = (await financeRef.get()).data() ?? {};
  if (!isApprovedFinanceProfile(finance) || finance.legalStatus !== 'PERSONAL_NON_TAXPAYER') throw new HttpsError('failed-precondition', 'Muhasebe onaylı bireysel profil gerekli.');
  if (finance.isTestData === true && (!testRunId || finance.testRunId !== testRunId)) throw new HttpsError('permission-denied', 'Test izolasyonu eşleşmedi.');
  const totals = calculateVoucher(Number(request.data?.grossMinor), (request.data?.taxComponents ?? []) as TaxComponent[]);
  const id = voucherId(providerId, jobId, paymentId), ref = admin.firestore().collection('expenseVouchersPrivate').doc(id);
  await admin.firestore().runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) throw new HttpsError('already-exists', 'Bu iş ve ödeme için gider pusulası zaten var.');
    const sequenceRef = admin.firestore().collection('privateCounters').doc('expenseVoucher');
    const sequenceSnap = await tx.get(sequenceRef); const sequence = Number(sequenceSnap.data()?.value ?? 0) + 1;
    tx.set(sequenceRef, {value: sequence}, {merge: true});
    tx.create(ref, {voucherId: id, serial: `GP-${new Date().getUTCFullYear()}-${String(sequence).padStart(8, '0')}`, sequence, providerId, providerIdentityRef: financeRef.path, jobId, paymentId, serviceDescription: description, serviceCompletionAt: request.data?.serviceCompletionAt, issueDeadline: request.data?.issueDeadline, ...totals, state: 'draft', isTestData: finance.isTestData === true, testRunId: finance.testRunId ?? null, createdAt: admin.firestore.FieldValue.serverTimestamp(), createdBy: request.auth!.uid, auditHistory: [{from: null, to: 'draft', actorId: request.auth!.uid, at: admin.firestore.Timestamp.now()}]});
  });
  return {ok: true, voucherId: id, state: 'draft'};
}

export async function advanceExpenseVoucherHandler(request: CallableRequest<Record<string, unknown>>) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  await accountingActor(request.auth.uid);
  const id = String(request.data?.voucherId ?? ''), next = String(request.data?.state ?? '');
  const ref = admin.firestore().collection('expenseVouchersPrivate').doc(id);
  let voucherProviderId = '';
  await admin.firestore().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'Gider pusulası bulunamadı.');
    const data = snap.data() ?? {}; const from = String(data.state ?? '');
    voucherProviderId = String(data.providerId ?? '').trim();
    assertVoucherTransition(from, next);
    const update: Record<string, unknown> = {state: next, updatedAt: admin.firestore.FieldValue.serverTimestamp(), updatedBy: request.auth!.uid, auditHistory: admin.firestore.FieldValue.arrayUnion({from, to: next, actorId: request.auth!.uid, at: admin.firestore.Timestamp.now()})};
    if (next === 'issued') {
      assertIssueDeadline(Number(data.issueDeadline?.toMillis?.() ?? NaN));
      update.issuedAt = admin.firestore.FieldValue.serverTimestamp();
    }
    if (next === 'delivered_for_signature') {
      const evidence = String(request.data?.deliveryEvidenceRef ?? '').trim();
      if (!evidence) throw new HttpsError('invalid-argument', 'Teslim kanıtı zorunludur.');
      update.deliveryEvidenceRef = evidence; update.deliveredAt = admin.firestore.FieldValue.serverTimestamp();
    }
    if (next === 'signed') {
      const evidence = String(request.data?.signatureEvidenceRef ?? '').trim();
      if (!evidence) throw new HttpsError('invalid-argument', 'İmza kanıtı zorunludur.');
      update.signatureEvidenceRef = evidence; update.signedAt = admin.firestore.FieldValue.serverTimestamp();
    }
    if (next === 'payment_authorized') update.paymentAuthorizedAt = admin.firestore.FieldValue.serverTimestamp();
    tx.update(ref, update);
  });
  if (next === 'issued' && voucherProviderId) {
    await notifyProviderCompanyNudge({providerId: voucherProviderId, kind: 'voucher'}).catch((error) =>
      console.error('COMPANY_NUDGE_FAILED', {voucherId: id, message: error instanceof Error ? error.message : String(error)}),
    );
  }
  return {ok: true, voucherId: id, state: next};
}

/**
 * Lets a provider see their own gider pusulası (expense voucher) history —
 * previously there was no way for a provider to discover past vouchers
 * without already knowing the document id (they are created by accounting,
 * not the provider), so "where are my past invoices" had no answer.
 */
export async function listMyExpenseVouchersHandler(request: CallableRequest<Record<string, unknown>>) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const snapshot = await admin.firestore().collection('expenseVouchersPrivate')
    .where('providerId', '==', request.auth.uid)
    .orderBy('createdAt', 'desc')
    .limit(100)
    .get();
  const vouchers = snapshot.docs.map((doc) => {
    const data = doc.data();
    return {
      voucherId: doc.id,
      serial: data.serial ?? null,
      jobId: data.jobId ?? null,
      serviceDescription: data.serviceDescription ?? null,
      state: data.state ?? 'draft',
      grossMinor: data.grossMinor ?? 0,
      withheldMinor: data.withheldMinor ?? 0,
      netPayableMinor: data.netPayableMinor ?? 0,
      issuedAt: data.issuedAt ?? null,
      createdAt: data.createdAt ?? null,
    };
  });
  return {ok: true, vouchers};
}

export async function getExpenseVoucherPrintDocumentHandler(request: CallableRequest<Record<string, unknown>>) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const id = String(request.data?.voucherId ?? '').trim();
  const snap = await admin.firestore().collection('expenseVouchersPrivate').doc(id).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Gider pusulası bulunamadı.');
  const data = snap.data() ?? {};
  const user = (await admin.firestore().collection('users').doc(request.auth.uid).get()).data() ?? {};
  const privileged = user.isAdmin === true || ['admin', 'staff', 'super_admin', 'accounting'].includes(String(user.role ?? ''));
  if (!privileged && data.providerId !== request.auth.uid) throw new HttpsError('permission-denied', 'Bu belge için yetkiniz yok.');
  if (!['issued', 'delivered_for_signature', 'signed', 'payment_authorized'].includes(String(data.state ?? ''))) throw new HttpsError('failed-precondition', 'Belge henüz yazdırılamaz.');
  return {ok: true, document: {serial: data.serial, jobId: data.jobId, serviceDescription: data.serviceDescription, serviceCompletionAt: data.serviceCompletionAt, issuedAt: data.issuedAt, grossMinor: data.grossMinor, taxComponents: data.taxComponents, withheldMinor: data.withheldMinor, netPayableMinor: data.netPayableMinor, state: data.state}};
}

export const createExpenseVoucher = onCall({enforceAppCheck: true}, createExpenseVoucherHandler);
export const advanceExpenseVoucher = onCall({enforceAppCheck: true}, advanceExpenseVoucherHandler);
export const getExpenseVoucherPrintDocument = onCall({enforceAppCheck: true}, getExpenseVoucherPrintDocumentHandler);
export const listMyExpenseVouchers = onCall({enforceAppCheck: true}, listMyExpenseVouchersHandler);
