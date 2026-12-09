import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

export const PAYMENT_PROVIDER_IYZICO = 'iyzico';

export const RELEASE_ELIGIBLE_PAYMENT_STATES = new Set([
  'paid_held',
  'release_pending',
]);

export const DISPLAY_ELIGIBLE_PAYMENT_STATES = new Set([
  'paid_held',
  'release_pending',
  'provider_release_approved',
]);

export const RELEASE_BLOCKED_PAYMENT_STATES = new Set([
  'fraud_review',
  'cancelled',
  'refunded',
  'failed',
  'initialization_pending',
  'awaiting_customer_payment',
  'verification_pending',
  'refund_pending',
  'release_failed',
]);

export type PaymentVerificationPurpose = 'release' | 'display' | 'status';

export class PaymentVerificationError extends Error {
  constructor(readonly code: string, message?: string) {
    super(message ?? code);
    this.name = 'PaymentVerificationError';
  }
}

function readString(value: unknown): string {
  return String(value ?? '').trim();
}

export function jobOtpConfirmed(job: Record<string, unknown>): boolean {
  const workflow = (job.workflow ?? {}) as Record<string, unknown>;
  return (
    job.otpConfirmedAt != null ||
    job.otpVerified === true ||
    job.otpConfirmed === true ||
    workflow.otpConfirmed === true ||
    workflow.customerOtpConfirmedAt != null
  );
}

export function assertJobClosureForRelease(
  job: Record<string, unknown>,
  deliveryExists: boolean,
  hasOpenCorrections: boolean,
): void {
  if (hasOpenCorrections) {
    throw new PaymentVerificationError('OPEN_CORRECTIONS', 'Açık düzeltme varken ödeme bırakılamaz.');
  }
  if (!deliveryExists) {
    throw new PaymentVerificationError('MISSING_FINAL_DELIVERY', 'Final teslimat kaydı bulunamadı.');
  }
  const status = readString(job.status);
  if (job.completedAt == null && status !== 'completed') {
    throw new PaymentVerificationError('JOB_NOT_CLOSED', 'İş kapanmadan ödeme bırakılamaz.');
  }
  // Ürün + montaj siparişi (yalnız jobKind 'product_install'): montajdan
  // sonra 3 gün itirazsız geçerse sistem tamamlar (autoConfirmedAt). Diğer
  // tüm işlerde OTP kapısı aynen geçerli.
  const productAutoConfirmed =
    readString(job.jobKind) === 'product_install' && job.autoConfirmedAt != null;
  if (!jobOtpConfirmed(job) && !productAutoConfirmed) {
    throw new PaymentVerificationError('OTP_NOT_CONFIRMED', 'OTP onayı tamamlanmadan ödeme bırakılamaz.');
  }
  if (readString(job.paymentStage) === 'dispute') {
    throw new PaymentVerificationError('JOB_IN_DISPUTE', 'İtiraz açıkken ödeme bırakılamaz.');
  }
}

export async function assertJobClosureForReleaseWithHolds(
  job: Record<string, unknown>,
  deliveryExists: boolean,
  hasOpenCorrections: boolean,
  jobId: string,
  paymentId?: string,
): Promise<void> {
  assertJobClosureForRelease(job, deliveryExists, hasOpenCorrections);
  const { getActiveReleaseHolds } = await import('../marketplace/dispute_release_holds');
  const holds = await getActiveReleaseHolds(jobId, paymentId);
  if (holds.length > 0) {
    throw new PaymentVerificationError('RELEASE_HOLD_ACTIVE', 'Ödeme serbest bırakma beklemesi aktif.');
  }
}

export function assertProviderReleaseActor(
  job: Record<string, unknown>,
  payment: Record<string, unknown>,
  actorUid: string,
): void {
  const providerId = readString(job.acceptedProviderId ?? job.providerId ?? payment.providerId);
  if (!providerId || providerId !== actorUid) {
    throw new PaymentVerificationError('PROVIDER_NOT_ASSIGNED', 'Bu ödeme için yetkiniz yok.');
  }
}

export function validatePaymentRecordForJob(input: {
  paymentId: string;
  payment: Record<string, unknown>;
  jobId: string;
  job: Record<string, unknown>;
  purpose: PaymentVerificationPurpose;
}): { paymentIntentId: string; state: string; offerId: string; providerId: string } {
  const paymentId = readString(input.paymentId);
  const jobId = readString(input.jobId);
  if (!paymentId) throw new PaymentVerificationError('MISSING_PAYMENT_ID');
  if (!jobId) throw new PaymentVerificationError('MISSING_JOB_ID');

  const paymentJobId = readString(input.payment.jobId);
  if (!paymentJobId || paymentJobId !== jobId) {
    throw new PaymentVerificationError('PAYMENT_JOB_MISMATCH');
  }

  const jobPaymentIntentId = readString(input.job.paymentIntentId);
  if (!jobPaymentIntentId || jobPaymentIntentId !== paymentId) {
    throw new PaymentVerificationError('PAYMENT_INTENT_MISMATCH');
  }

  const jobProvider = readString(input.job.paymentProvider).toLowerCase();
  if (jobProvider !== PAYMENT_PROVIDER_IYZICO) {
    throw new PaymentVerificationError('JOB_PROVIDER_MISMATCH');
  }

  const paymentProvider = readString(input.payment.provider ?? PAYMENT_PROVIDER_IYZICO).toLowerCase();
  if (paymentProvider !== PAYMENT_PROVIDER_IYZICO) {
    throw new PaymentVerificationError('PAYMENT_PROVIDER_MISMATCH');
  }

  const acceptedOfferId = readString(input.job.acceptedOfferId ?? input.job.selectedOfferId);
  const paymentOfferId = readString(input.payment.offerId);
  if (!acceptedOfferId || !paymentOfferId || acceptedOfferId !== paymentOfferId) {
    throw new PaymentVerificationError('OFFER_MISMATCH');
  }

  const jobProviderId = readString(input.job.acceptedProviderId ?? input.job.providerId);
  const paymentProviderId = readString(input.payment.providerId);
  if (!jobProviderId || !paymentProviderId || jobProviderId !== paymentProviderId) {
    throw new PaymentVerificationError('PROVIDER_IDENTITY_MISMATCH');
  }

  const state = readString(input.payment.state).toLowerCase();
  if (!state) throw new PaymentVerificationError('MISSING_PAYMENT_STATE');
  if (RELEASE_BLOCKED_PAYMENT_STATES.has(state)) {
    throw new PaymentVerificationError('INCOMPATIBLE_PAYMENT_STATE');
  }

  if (input.purpose === 'release') {
    if (state === 'provider_release_approved') {
      throw new PaymentVerificationError('ALREADY_RELEASED');
    }
    if (!RELEASE_ELIGIBLE_PAYMENT_STATES.has(state)) {
      throw new PaymentVerificationError('RELEASE_STATE_NOT_ELIGIBLE');
    }
  } else if (input.purpose === 'display' && !DISPLAY_ELIGIBLE_PAYMENT_STATES.has(state)) {
    throw new PaymentVerificationError('DISPLAY_STATE_NOT_ELIGIBLE');
  }

  return {
    paymentIntentId: paymentId,
    state,
    offerId: paymentOfferId,
    providerId: paymentProviderId,
  };
}

const db = () => admin.firestore();

function toHttpsError(error: unknown): HttpsError {
  if (error instanceof PaymentVerificationError) {
    switch (error.code) {
      case 'PROVIDER_NOT_ASSIGNED':
        return new HttpsError('permission-denied', 'Bu ödeme için yetkiniz yok.');
      case 'MISSING_PAYMENT_ID':
      case 'MISSING_JOB_ID':
      case 'PAYMENT_JOB_MISMATCH':
      case 'PAYMENT_INTENT_MISMATCH':
      case 'JOB_PROVIDER_MISMATCH':
      case 'PAYMENT_PROVIDER_MISMATCH':
      case 'OFFER_MISMATCH':
      case 'PROVIDER_IDENTITY_MISMATCH':
      case 'MISSING_PAYMENT_STATE':
      case 'INCOMPATIBLE_PAYMENT_STATE':
      case 'RELEASE_STATE_NOT_ELIGIBLE':
      case 'DISPLAY_STATE_NOT_ELIGIBLE':
      case 'ALREADY_RELEASED':
        return new HttpsError('failed-precondition', 'Ödeme kaydı doğrulanamadı.');
      default:
        return new HttpsError('failed-precondition', 'Ödeme kaydı doğrulanamadı.');
    }
  }
  if (error instanceof HttpsError) return error;
  return new HttpsError('failed-precondition', 'Ödeme kaydı doğrulanamadı.');
}

export async function verifyIyzicoPaymentForJobHandler(
  request: CallableRequest<{ jobId?: string; purpose?: PaymentVerificationPurpose }>,
) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const jobId = readString(request.data?.jobId);
  if (!jobId) throw new HttpsError('invalid-argument', 'İş bilgisi zorunludur.');
  const purpose = (readString(request.data?.purpose) || 'display') as PaymentVerificationPurpose;

  const jobSnap = await db().collection('jobs').doc(jobId).get();
  if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
  const job = jobSnap.data() ?? {};

  const actorUid = request.auth.uid;
  const customerId = readString(job.customerId ?? job.userId);
  const providerId = readString(job.acceptedProviderId ?? job.providerId);
  if (![customerId, providerId].includes(actorUid)) {
    throw new HttpsError('permission-denied', 'Bu iş için yetkiniz yok.');
  }

  const paymentIntentId = readString(job.paymentIntentId);
  if (!paymentIntentId) throw new HttpsError('failed-precondition', 'Ödeme kaydı bulunamadı.');

  const paymentSnap = await db().collection('payments').doc(paymentIntentId).get();
  if (!paymentSnap.exists) throw new HttpsError('not-found', 'Ödeme kaydı bulunamadı.');

  try {
    const verified = validatePaymentRecordForJob({
      paymentId: paymentIntentId,
      payment: paymentSnap.data() ?? {},
      jobId,
      job,
      purpose,
    });
    return {
      valid: true,
      jobId,
      paymentIntentId: verified.paymentIntentId,
      offerId: verified.offerId,
      providerId: verified.providerId,
      state: verified.state,
      purpose,
    };
  } catch (error) {
    throw toHttpsError(error);
  }
}

export const verifyIyzicoPaymentForJob = onCall(
  { enforceAppCheck: true },
  verifyIyzicoPaymentForJobHandler,
);
