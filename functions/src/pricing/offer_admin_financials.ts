import * as admin from 'firebase-admin';
import {
  calculateCleanzaPricing,
  pricingFieldsForFirestore,
  readProviderAmountFromOffer,
} from './cleanza_pricing';
import { readFinanceConfig } from './finance_config';

export async function createOfferAdminFinancials(
  offerId: string,
  offer: Record<string, unknown>,
): Promise<void> {
  const providerAmount = readProviderAmountFromOffer(offer);
  if (!Number.isFinite(providerAmount) || providerAmount <= 0) {
    console.error('ADMIN_FINANCE_SERVER_CREATE_SKIPPED invalid providerAmount', {
      offerId,
      providerAmount,
    });
    return;
  }

  const financeConfig = await readFinanceConfig();
  const pricing = calculateCleanzaPricing(providerAmount, financeConfig, {
    isEmergency: offer.isEmergency === true,
  });
  const ref = admin
    .firestore()
    .collection('offers')
    .doc(offerId)
    .collection('admin_financials')
    .doc('current');

  await ref.set({
    ...pricingFieldsForFirestore(pricing),
    source: 'onOfferCreated',
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  console.log('ADMIN_FINANCE_SERVER_CREATE_SUCCESS', { offerId });
}
