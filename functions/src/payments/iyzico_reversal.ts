import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { callIyzico, createIyzicoClient } from './iyzico_client';
import { assertIyzicoConfigured, assertIyzicoEnvironmentForRecord, IYZICO_API_KEY, IYZICO_SECRET_KEY, readIyzicoConfig } from './iyzico_config';
import { assertReversalAllowed, minorToMoney } from './phase12_domain';
import { assertLiveFinanceOwnership, assertPrivateFinanceIsolation } from './provider_finance_private';

const db = () => admin.firestore();

export async function reverseIyzicoPaymentHandler(request: CallableRequest<{paymentIntentId?: string; operation?: string}>) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const id = String(request.data?.paymentIntentId ?? '').trim();
  const operation = String(request.data?.operation ?? '').trim();
  if (!id || !['cancel', 'refund'].includes(operation)) throw new HttpsError('invalid-argument', 'Geçerli ödeme ve işlem zorunludur.');
  const ref = db().collection('payments').doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Ödeme kaydı bulunamadı.');
  const payment = snap.data() ?? {};
  if (payment.state === 'cancelled' || payment.state === 'refunded') return {ok: true, state: payment.state, idempotent: true};
  assertReversalAllowed(payment.state, payment.customerId === request.auth.uid);
  const providerId = String(payment.providerId ?? '');
  const finance = await db().collection('providerFinancePrivate').doc(providerId).get();
  if (!finance.exists) throw new HttpsError('failed-precondition', 'Ödeme hesabı bilgileri eksik.');
  if (payment.isTestData === true) {
    assertPrivateFinanceIsolation(finance.data() ?? {}, providerId, String(payment.testRunId ?? ''));
  } else {
    assertLiveFinanceOwnership(finance.data() ?? {}, providerId);
  }
  const config = readIyzicoConfig();
  assertIyzicoConfigured(config);
  const paymentEnvironment = assertIyzicoEnvironmentForRecord(
    config,
    payment.isTestData === true,
    payment.environment,
  );
  const client = createIyzicoClient(config);
  const conversationId = `reverse_${id}_${operation}`;
  const body = operation === 'cancel'
    ? {locale: 'tr', conversationId, paymentId: payment.iyzicoPaymentId}
    : {locale: 'tr', conversationId, paymentTransactionId: payment.paymentTransactionId, price: minorToMoney(Number(payment.grossMinor)), currency: 'TRY'};
  const api = operation === 'cancel' ? client.cancel : client.refund;
  const now = admin.firestore.FieldValue.serverTimestamp();
  if (operation === 'refund') await ref.update({state: 'refund_pending', updatedAt: now});
  try {
    const result: any = await callIyzico(api.create.bind(api), body);
    if (result.status !== 'success') throw new Error('reversal_failed');
    const state = operation === 'cancel' ? 'cancelled' : 'refunded';
    await ref.update({state, reversedAt: now, updatedAt: now});
    await db().collection('paymentAuditEvents').add({paymentIntentId: id, eventType: state, environment: paymentEnvironment, createdAt: now});
    return {ok: true, state, idempotent: false};
  } catch (_) {
    if (operation === 'refund') await ref.update({state: 'paid_held', updatedAt: admin.firestore.FieldValue.serverTimestamp()});
    throw new HttpsError('unavailable', 'İptal veya iade işlemi tamamlanamadı. Lütfen tekrar deneyin.');
  }
}

export const reverseIyzicoPayment = onCall(
  {secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY], enforceAppCheck: true},
  reverseIyzicoPaymentHandler,
);
