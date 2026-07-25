import { HttpsError } from 'firebase-functions/v2/https';

export const PHASE12_STATES = [
  'initialization_pending',
  'awaiting_customer_payment',
  'verification_pending',
  'fraud_review',
  'failed',
  'cancelled',
  'refund_pending',
  'refunded',
  'paid_held',
  'release_pending',
  'release_failed',
  'provider_release_approved',
] as const;

export type Phase12PaymentState = (typeof PHASE12_STATES)[number];

export function moneyToMinor(value: unknown): number {
  const raw = String(value ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    throw new HttpsError('failed-precondition', 'Ödeme tutarı geçersiz.');
  }
  const [whole, fraction = ''] = raw.split('.');
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(minor) || minor <= 0) {
    throw new HttpsError('failed-precondition', 'Ödeme tutarı geçersiz.');
  }
  return minor;
}

export function minorToMoney(minor: number): string {
  if (!Number.isSafeInteger(minor) || minor < 0) throw new Error('invalid minor');
  return `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, '0')}`;
}

export function assertMoneyEquation(grossMinor: number, commissionMinor: number, providerMinor: number): void {
  if (grossMinor !== commissionMinor + providerMinor) {
    throw new HttpsError('failed-precondition', 'Ödeme dağılımı doğrulanamadı.');
  }
}

export function mapVerifiedState(result: Record<string, unknown>): Phase12PaymentState {
  if (result.status !== 'success' || result.paymentStatus === 'FAILURE') return 'failed';
  const fraud = Number(result.fraudStatus);
  if (fraud === 0) return 'fraud_review';
  if (fraud === -1) return 'failed';
  return result.paymentStatus === 'SUCCESS' && fraud === 1 ? 'paid_held' : 'verification_pending';
}

export function sanitizeIyzicoResult(result: Record<string, any>) {
  const item = Array.isArray(result.itemTransactions) ? result.itemTransactions[0] ?? {} : {};
  return {
    iyzicoPaymentId: result.paymentId ?? null,
    paymentTransactionId: item.paymentTransactionId ?? null,
    transactionStatus: item.transactionStatus ?? null,
    fraudStatus: result.fraudStatus ?? null,
    paymentStatus: result.paymentStatus ?? null,
    currency: result.currency ?? null,
    price: result.price ?? null,
    paidPrice: result.paidPrice ?? null,
    basketId: result.basketId ?? null,
    conversationId: result.conversationId ?? null,
    cardType: result.cardType ?? null,
    cardAssociation: result.cardAssociation ?? null,
    lastFourDigits: result.lastFourDigits ?? null,
  };
}

export function isStrictIsolatedTest(data: Record<string, unknown>, expectedRunId?: string): boolean {
  const run = String(data.testRunId ?? data.activeSuperTestRunId ?? '').trim();
  return data.isTestAccount === true && data.isSuperTestAccount === true && data.isTestData === true && run !== '' && (!expectedRunId || run === expectedRunId);
}

export function safePaymentError(): HttpsError {
  return new HttpsError('failed-precondition', 'Ödeme işlemi doğrulanamadı. Lütfen tekrar deneyin.');
}

export function assertReversalAllowed(state: unknown, actorIsCustomer: boolean): void {
  if (!actorIsCustomer) throw new HttpsError('permission-denied', 'Bu ödeme için yetkiniz yok.');
  if (!['paid_held', 'fraud_review', 'failed'].includes(String(state))) {
    throw new HttpsError('failed-precondition', 'Bu ödeme mevcut durumda iptal veya iade edilemez.');
  }
}

export function validateRetrievedPayment(
  intent: Record<string, unknown>,
  secret: Record<string, unknown>,
  result: Record<string, any>,
): ReturnType<typeof sanitizeIyzicoResult> {
  const sanitized = sanitizeIyzicoResult(result);
  const expectedGross = minorToMoney(Number(intent.grossMinor));
  const expectedProvider = minorToMoney(Number(intent.providerAmountMinor));
  const item = Array.isArray(result.itemTransactions) ? result.itemTransactions[0] ?? {} : {};
  const matches =
    sanitized.conversationId === secret.conversationId &&
    sanitized.basketId === secret.basketId &&
    sanitized.currency === 'TRY' &&
    moneyToMinor(sanitized.price) === moneyToMinor(expectedGross) &&
    moneyToMinor(sanitized.paidPrice) === moneyToMinor(expectedGross) &&
    String(item.itemId ?? '') === String(intent.paymentIntentId ?? '') &&
    moneyToMinor(item.subMerchantPrice) === moneyToMinor(expectedProvider) &&
    String(item.paymentTransactionId ?? '').trim() !== '';
  if (!matches) throw safePaymentError();
  return sanitized;
}

export type PaymentJobLinkageDecision = 'noop' | 'apply';

export function resolvePaymentJobLinkage(
  job: {
    paymentIntentId?: unknown;
    paymentProvider?: unknown;
    paymentState?: unknown;
  },
  incoming: { paymentIntentId: string; paymentState: string },
): PaymentJobLinkageDecision {
  const existingIntent = String(job.paymentIntentId ?? '').trim();
  const existingProvider = String(job.paymentProvider ?? '').trim();
  const existingState = String(job.paymentState ?? '').trim();

  if (existingIntent && existingIntent !== incoming.paymentIntentId) {
    throw new Error('CONFLICTING_PAYMENT_IDENTITY');
  }
  if (
    existingProvider &&
    existingProvider !== 'iyzico' &&
    existingProvider !== 'mock'
  ) {
    throw new Error('CONFLICTING_PAYMENT_PROVIDER');
  }
  if (
    existingIntent === incoming.paymentIntentId &&
    existingProvider === 'iyzico' &&
    existingState === incoming.paymentState
  ) {
    return 'noop';
  }
  return 'apply';
}
