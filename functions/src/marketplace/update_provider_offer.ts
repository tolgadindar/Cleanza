/**
 * Server-authoritative provider offer price update.
 *
 * Mirrors submit_provider_offer.ts: the client must never compute or write
 * commission/VAT/customerTotal fields directly (see cleanza_pricing.ts —
 * "Client tarafından gönderilen finansal toplamlar güvenilir kabul edilmez").
 * Previously this recompute happened client-side and was written straight to
 * Firestore (see firestore.rules isValidProviderOfferPriceUpdate, now
 * removed); this callable replaces that path.
 */
import { FieldValue } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { redactSensitiveFragments } from '../ai/ai_core';
import {
  calculateCleanzaPricing,
  pricingFieldsForCustomer,
  pricingFieldsForFirestore,
} from '../pricing/cleanza_pricing';
import { assertUserRateLimit, RATE_LIMITS } from '../security/abuse_rate_limit';
import { observeAppCheckToken } from '../security/app_check_policy';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { text } from '../identity/phone_verification_core';
import { FIXED_PRICE_OFFER } from './fixed_price_order_core';

const db = () => adminFirestore();

const OPEN_JOB_PAYMENT_STATUSES = new Set(['not_paid', 'odeme_alinmadi', 'pending']);

export async function updateProviderOfferHandler(request: CallableRequest) {
  observeAppCheckToken(request, 'updateProviderOffer');
  const providerId = text(request.auth?.uid);
  if (!providerId) throw new HttpsError('unauthenticated', 'Giriş gerekli.');

  await assertUserRateLimit({
    subjectId: providerId,
    action: 'updateProviderOffer',
    ...RATE_LIMITS.updateProviderOffer,
  });

  const offerId = text(request.data?.offerId);
  const newPrice = Number(request.data?.price ?? request.data?.newPrice);
  // The customer reads the note: no phone, e-mail or IBAN in it.
  const note = redactSensitiveFragments(text(request.data?.note)).text || null;
  if (!offerId) throw new HttpsError('invalid-argument', 'Teklif kimliği gerekli.');
  if (!Number.isFinite(newPrice) || newPrice <= 0) {
    throw new HttpsError('invalid-argument', 'Geçerli bir teklif tutarı girin.');
  }

  const offerRef = db().collection('offers').doc(offerId);

  await db().runTransaction(async (tx) => {
    const offerSnap = await tx.get(offerRef);
    if (!offerSnap.exists) throw new HttpsError('not-found', 'Teklif bulunamadı.');
    const offer = offerSnap.data() as Record<string, unknown>;

    if (text(offer.providerId) !== providerId) {
      throw new HttpsError('permission-denied', 'Bu teklifi güncelleme yetkiniz yok.');
    }
    if (text(offer.status) !== 'pending') {
      throw new HttpsError('failed-precondition', 'Yalnızca bekleyen teklifler güncellenebilir.');
    }

    if (offer.offerType === FIXED_PRICE_OFFER) {
      throw new HttpsError(
        'failed-precondition',
        'Hazır fiyattan gelen siparişin tutarı değişmez. Ek iş çıkarsa ek iş kaydı açın.',
      );
    }

    const jobId = text(offer.jobId);
    if (!jobId) throw new HttpsError('failed-precondition', 'Teklif iş bilgisi eksik.');
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await tx.get(jobRef);
    if (!jobSnap.exists) throw new HttpsError('not-found', 'İş bulunamadı.');
    const job = jobSnap.data() as Record<string, unknown>;

    const assignedProvider = text(job.providerId);
    if (assignedProvider) {
      throw new HttpsError('failed-precondition', 'Bu işe zaten bir usta atanmış.');
    }
    const paymentStatus = 'paymentStatus' in job ? text(job.paymentStatus) : null;
    if (paymentStatus !== null && !OPEN_JOB_PAYMENT_STATUSES.has(paymentStatus)) {
      throw new HttpsError('failed-precondition', 'Ödeme başladıktan sonra teklif güncellenemez.');
    }

    const oldAmount = Number(offer.price ?? 0);
    const pricing = calculateCleanzaPricing(newPrice, undefined, {
      isEmergency: job.isEmergency === true,
    });
    // Public offer doc is readable by any signed-in user (firestore.rules
    // `offers/{offerId}: allow read: if isSignedIn()`) — only customer-safe
    // fields belong here. Internal revenue fields (cleanzaGrossRevenue,
    // cleanzaNetAfterIyzico) live exclusively in the staff-only
    // admin_financials/current subcollection below.
    const publicFields = pricingFieldsForCustomer(pricing);
    const adminFields = pricingFieldsForFirestore(pricing);
    const historyEntry = {
      oldAmount,
      newAmount: pricing.providerAmount,
      changedAt: FieldValue.serverTimestamp(),
      changedBy: providerId,
    };

    tx.update(offerRef, {
      price: pricing.providerAmount,
      ...publicFields,
      ...(note != null ? { note } : {}),
      updatedAt: FieldValue.serverTimestamp(),
      editHistory: FieldValue.arrayUnion([historyEntry]),
    });

    tx.set(offerRef.collection('admin_financials').doc('current'), {
      ...adminFields,
      source: 'updateProviderOffer',
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  });

  return { ok: true, offerId };
}

export const updateProviderOffer = onCall({ region: 'us-central1' }, updateProviderOfferHandler);
