/**
 * Product orders: the seller invoices the buyer from their own e-Archive
 * account. Cleanza shows them the details to type in, keeps the PDF on the
 * order and passes it to the buyer. The payout never waits for it.
 */
import { randomUUID } from 'crypto';
import { getStorage } from 'firebase-admin/storage';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { sendEmailNotification } from '../notifications/email_provider';
import { createNotificationForUser } from '../notifications/notification_engine';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';
import {
  readCustomerIdentityNumber,
  UNDECLARED_BUYER_INVOICE_TEXT,
} from '../payments/customer_identity_private';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { isProductInstallJob, productOrderStage } from './product_order_core';

type Json = Record<string, unknown>;

const db = () => adminFirestore();
const MAX_PDF_BYTES = 5 * 1024 * 1024;
export const INSTALL_INVOICE_LINE = 'Montaj hizmeti';

function text(value: unknown): string {
  return String(value ?? '').trim();
}

export type InvoiceLine = { title: string; quantity: number; amount: number };

/**
 * The buyer paid one total. It is split over the products and the installation
 * in proportion to the seller's own prices, to the kuruş, so the lines always
 * add up to what was charged.
 */
export function invoiceLines(items: Json[], customerTotal: number): InvoiceLine[] {
  const parts: { title: string; quantity: number; weight: number }[] = [];
  let install = 0;
  for (const item of items) {
    const quantity = Math.max(1, Number(item.quantity ?? 1));
    parts.push({ title: text(item.title) || 'Ürün', quantity, weight: Number(item.unitProductPrice ?? 0) * quantity });
    install += (Number(item.unitInstallFee ?? 0) + Number(item.unitExtraInstallFee ?? 0)) * quantity;
  }
  if (install > 0) parts.push({ title: INSTALL_INVOICE_LINE, quantity: 1, weight: install });
  const weightSum = parts.reduce((sum, p) => sum + p.weight, 0);
  const totalKurus = Math.round(customerTotal * 100);
  if (!(weightSum > 0) || !(totalKurus > 0)) return [];
  let left = totalKurus;
  return parts.map((p, i) => {
    const kurus = i === parts.length - 1 ? left : Math.round((totalKurus * p.weight) / weightSum);
    left -= kurus;
    return { title: p.title, quantity: p.quantity, amount: kurus / 100 };
  });
}

/** The caller's own completed product order; nothing is shown before that. */
async function loadSellerOrder(uid: string | undefined, jobId: string): Promise<Json> {
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(jobId)) throw new HttpsError('invalid-argument', 'Sipariş bilgisi gerekli.');
  const job = ((await db().collection('jobs').doc(jobId).get()).data() ?? {}) as Json;
  if (!isProductInstallJob(job) || text(job.acceptedProviderId) !== uid) {
    throw new HttpsError('permission-denied', 'Bu sipariş için yetkiniz yok.');
  }
  if (productOrderStage(job) !== 'completed') {
    throw new HttpsError('failed-precondition', 'Fatura bilgileri sipariş tamamlanınca açılır.');
  }
  return job;
}

export async function productInvoiceInfo(uid: string | undefined, jobId: string) {
  const job = await loadSellerOrder(uid, jobId);
  const customerId = text(job.customerId);
  const orderRef = db().collection('productOrderPrivate').doc(jobId);
  const [userSnap, summarySnap, addressSnap] = await Promise.all([
    db().collection('users').doc(customerId).get(),
    orderRef.collection('customer').doc('summary').get(),
    db().collection('jobs').doc(jobId).collection('private').doc('customer').get(),
  ]);
  const customer = (userSnap.data() ?? {}) as Json;
  const total = Number(summarySnap.data()?.customerTotal ?? 0);
  const order = (job.productOrder ?? {}) as Json;
  const identityNumber = await readCustomerIdentityNumber(customerId, customer);
  return {
    ok: true,
    customerName: text(customer.fullName),
    // A product buyer is not asked for a T.C. kimlik numarası: the seller then
    // invoices an undeclared final consumer, and is told so in the same field.
    identityNumber: identityNumber || UNDECLARED_BUYER_INVOICE_TEXT,
    identityDeclared: identityNumber !== '',
    address: text(addressSnap.data()?.fullAddress) || text(customer.verifiedAddress),
    lines: invoiceLines(Array.isArray(job.productItems) ? (job.productItems as Json[]) : [], total),
    total,
    uploaded: !!order.invoice,
  };
}

type SaveFile = (path: string, bytes: Buffer) => Promise<void>;

const saveToStorage: SaveFile = (path, bytes) =>
  getStorage()
    .bucket()
    .file(path)
    .save(bytes, {
      resumable: false,
      contentType: 'application/pdf',
      metadata: { metadata: { firebaseStorageDownloadTokens: randomUUID() } },
    });

export async function storeProductInvoice(
  uid: string | undefined,
  data: Json,
  deps: { saveFile: SaveFile; sendEmail: typeof sendEmailNotification } = {
    saveFile: saveToStorage,
    sendEmail: sendEmailNotification,
  },
) {
  const jobId = text(data.jobId);
  const job = await loadSellerOrder(uid, jobId);
  const encoded = text(data.pdfBase64);
  if (encoded.length > Math.ceil(MAX_PDF_BYTES / 3) * 4) {
    throw new HttpsError('invalid-argument', 'Fatura dosyası 5 MB’tan büyük olamaz.');
  }
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.subarray(0, 5).toString('latin1') !== '%PDF-') {
    throw new HttpsError('invalid-argument', 'Faturayı PDF dosyası olarak yükleyin.');
  }
  // Same folder as the installation photo: the buyer, the seller and staff can
  // read it under the existing Storage rule; only the server writes PDFs.
  const path = `productOrders/${jobId}/${uid}/fatura_${Date.now()}.pdf`;
  await deps.saveFile(path, bytes);
  const first = !((job.productOrder ?? {}) as Json).invoice;
  await db().collection('jobs').doc(jobId).set(
    { productOrder: { invoice: { path, uploadedAt: adminFieldValue().serverTimestamp() } } },
    { merge: true },
  );

  const customerId = text(job.customerId);
  const title = text(job.title) || 'Ürün siparişi';
  if (customerId && first) {
    await createNotificationForUser(customerId, 'paymentStatus', {
      title: 'Faturanız hazır',
      body: `${title}: satıcınız faturayı yükledi.`,
      relatedJobId: jobId,
      actionRoute: '/my_product_orders',
    }, { notificationId: `${customerId}_product_invoice_${jobId}` }).catch(() => null);
  }
  // Buyers from the ad page have no app, so the PDF also goes by e-mail.
  const email = text((await db().collection('users').doc(customerId).get()).data()?.email);
  let emailed = false;
  if (email && job.isTestData !== true) {
    const result = await deps.sendEmail({
      toEmail: email,
      subject: 'Cleanza siparişinizin faturası',
      body: `Merhaba,\n\n${title} siparişinizin faturasını satıcınız yükledi. Fatura ektedir.\n\nCleanza`,
      attachments: [{ filename: 'fatura.pdf', content: bytes }],
    });
    emailed = result.status === 'sent';
  }
  return { ok: true, emailed };
}

export const getProductInvoiceInfo = onCall({ enforceAppCheck: true }, (request) =>
  productInvoiceInfo(request.auth?.uid, text(request.data?.jobId)),
);

export const attachProductInvoice = onCall(
  { enforceAppCheck: true, secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  (request) => storeProductInvoice(request.auth?.uid, (request.data ?? {}) as Json),
);
