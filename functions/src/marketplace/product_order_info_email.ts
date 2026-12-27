/**
 * Ödeme alınınca ön bilgiler ve satış koşulları alıcıya e-postayla gider.
 * Sandbox siparişinde ve e-postası olmayan alıcıda gönderilmez; sonuç
 * siparişin üstüne yazılır (kime ulaşmadığı görülsün).
 */
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { sendEmailNotification } from '../notifications/email_provider';
import { buyerFacingSeller } from '../payments/provider_finance_private';
import { orderInfoEmail } from './product_buyer_messages';

type Json = Record<string, unknown>;
const db = () => adminFirestore();
const text = (value: unknown) => String(value ?? '').trim();

export type ProductOrderEmailOutcome = 'sent' | 'failed' | 'config_missing' | 'no_email' | 'test';

export async function sendProductOrderInfoEmail(
  jobId: string,
  deps: { sendEmail?: typeof sendEmailNotification } = {},
): Promise<ProductOrderEmailOutcome> {
  const jobRef = db().collection('jobs').doc(jobId);
  const job = ((await jobRef.get()).data() ?? {}) as Json;
  if (job.isTestData === true) return 'test';
  const sellerId = text(job.acceptedProviderId);
  const [userSnap, summarySnap, financeSnap] = await Promise.all([
    db().collection('users').doc(text(job.customerId)).get(),
    db().collection('productOrderPrivate').doc(jobId).collection('customer').doc('summary').get(),
    db().collection('providerFinancePrivate').doc(sellerId).get(),
  ]);
  const user = (userSnap.data() ?? {}) as Json;
  const toEmail = text(user.email);
  let outcome: ProductOrderEmailOutcome = 'no_email';
  if (toEmail) {
    const order = (job.productOrder ?? {}) as Json;
    const createdAt = order.createdAt as { toMillis?: () => number } | undefined;
    const items = Array.isArray(job.productItems) ? (job.productItems as Json[]) : [];
    const { subject, body } = orderInfoEmail({
      orderNo: jobId,
      customerName: text(job.customerName),
      orderedAtMs: createdAt?.toMillis?.() ?? Date.now(),
      lines: items.map((i) => ({ title: text(i.title) || 'Ürün', quantity: Math.max(1, Number(i.quantity ?? 1)) })),
      total: Number(summarySnap.data()?.customerTotal ?? 0),
      district: text(job.district),
      city: text(job.city),
      installWish: text(order.preferredDate),
      seller: buyerFacingSeller((financeSnap.data() ?? {}) as Json),
      sellerName: text(job.providerName) || 'Cleanza Satıcısı',
      installation: (summarySnap.data()?.installation ?? null) as Parameters<typeof orderInfoEmail>[0]['installation'],
    });
    outcome = (await (deps.sendEmail ?? sendEmailNotification)({ toEmail, subject, body })).status;
  }
  await jobRef.set(
    { productOrder: { infoEmail: { status: outcome, at: adminFieldValue().serverTimestamp() } } },
    { merge: true },
  );
  if (outcome !== 'sent') console.warn('PRODUCT_ORDER_INFO_EMAIL_NOT_SENT', { jobId, outcome });
  return outcome;
}
