/**
 * Ürün + Montaj pazaryeri (Faz A) — sipariş callable'ları ve zamanlayıcıları.
 *
 * Sipariş = `jobs/{jobId}` (`jobKind: 'product_install'`), satıcıya doğrudan
 * atanmış, teklifsiz, sabit fiyatlı iş. Kurallar `product_order_core.ts`'de,
 * fiyat `pricing/cleanza_pricing.ts`'de. Gizlilik:
 *  - `jobs` her giriş yapana okunur → iş kaydında yalnız usta tutarları;
 *    komisyon kırılımı `productOrderPrivate/{jobId}`'de (yalnız staff); müşterinin
 *    göreceği toplam `productOrderPrivate/{jobId}/customer/summary`'de (müşteri + staff).
 *  - Tam adres `jobs/{jobId}/private/customer`'da; ödeme sonrası yalnız satıcıya açılır.
 *  - `offers` kaydı açılmaz: `acceptedOfferId = product_<jobId>`.
 */
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { Timestamp } from 'firebase-admin/firestore';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { readFinanceConfig } from '../pricing/finance_config';
import { calculateCleanzaPricing, pricingFieldsForFirestore } from '../pricing/cleanza_pricing';
import { createNotificationForUser } from '../notifications/notification_engine';
import { NOTIFICATION_CHANNEL_SECRETS, NOTIFICATION_SMS_SECRETS } from '../notifications/notification_secrets';
import { notifyStaffOfEvent } from '../notifications/staff_alert';
import { IYZICO_API_KEY, IYZICO_SECRET_KEY } from '../payments/iyzico_config';
import { systemRefundIyzicoPayment } from '../payments/iyzico_reversal';
import { autoReleaseIyzicoPaymentForJob } from '../payments/iyzico_release';
import { isApprovedFinanceProfile } from '../payments/provider_finance_private';
import { assertRegulatedWorkEligible } from './regulated_work_gate';
import { getActiveReleaseHolds } from './dispute_release_holds';
import { generateAndSendJobOtp } from './job_otp_delivery';
import { createFinalDeliveryRecord, isMockPaymentJob, revokeOperationalAddressAccess } from './phase10_closure';
import { resolveCustomerJobCreateSandboxContext } from './customer_job_create_sandbox_context';
import {
  canCustomerCancelProductOrder,
  canMarkInstalled,
  canSellerRespond,
  computeProductOrderQuote,
  DEFAULT_PRODUCT_TYPE,
  isCancelInProgress,
  isOwnStorageObjectUrl,
  isProductInstallJob,
  isSellerResponseExpired,
  isUnpaidOrderExpired,
  listingCondition,
  listingProductType,
  izmirDistricts,
  MAX_ORDER_LINES,
  PRODUCT_INSTALL_JOB_KIND,
  PRODUCT_INSTALLED_EVIDENCE_LABEL,
  PRODUCT_PILOT_CITY,
  PRODUCT_SELLER_CAPABILITY,
  productSellerAllowed,
  productGateJobs,
  productOrderOfferId,
  productOrderService,
  productOrderServiceName,
  productOrderStage,
  QuoteLineInput,
  resolveAutoConfirmAction,
  SELLER_RESPONSE_WINDOW_MS,
} from './product_order_core';

const db = () => adminFirestore();
const FieldValue = () => adminFieldValue();

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function requireUid(request: { auth?: { uid?: string } | null }): string {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  return uid;
}

function millis(value: unknown): number {
  const v = value as { toMillis?: () => number } | null | undefined;
  return v?.toMillis?.() ?? 0;
}

/** Açık pazaryeri: onaylı usta satıcıdır (bkz. productSellerAllowed). */
async function sellerCanSell(sellerId: string): Promise<boolean> {
  const [capSnap, userSnap] = await Promise.all([
    db().collection('providerCapabilities').doc(`${sellerId}_${PRODUCT_SELLER_CAPABILITY}`).get(),
    db().collection('users').doc(sellerId).get(),
  ]);
  return productSellerAllowed(
    (userSnap.data() ?? {}) as Record<string, unknown>,
    capSnap.exists ? text(capSnap.data()?.status) : null,
  ).ok;
}

type OrderItemInput = { listingId: string; quantity: number };

function parseItems(raw: unknown): OrderItemInput[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_ORDER_LINES) {
    throw new HttpsError('invalid-argument', 'Sepet geçersiz.');
  }
  const seen = new Set<string>();
  return (raw as Array<Record<string, unknown>>).map((item) => {
    const listingId = text(item?.listingId);
    if (!listingId || seen.has(listingId)) {
      throw new HttpsError('invalid-argument', 'Sepette geçersiz ürün var.');
    }
    seen.add(listingId);
    return { listingId, quantity: Number(item?.quantity ?? 1) };
  });
}

/**
 * Sepeti sunucuda doğrular: tüm ürünler aynı satıcının, yayında, stokta,
 * pilot şehirde ve müşteriyle aynı test/canlı ortamında olmalı; satıcı
 * seçilen ilçeye montaj yapmalı. Fiyatı istemciden asla almaz.
 */
async function loadOrderQuote(params: {
  customerIsTest: boolean;
  sellerId: string;
  items: OrderItemInput[];
  district: string;
}) {
  const { sellerId, items, district } = params;
  if (!sellerId) throw new HttpsError('invalid-argument', 'Satıcı bilgisi gerekli.');
  if (!izmirDistricts().includes(district)) {
    throw new HttpsError('invalid-argument', 'İlçe seçin.');
  }
  const listingRefs = items.map((i) => db().collection('productListings').doc(i.listingId));
  const privateRefs = listingRefs.map((ref) => ref.collection('private').doc('seller'));
  const zonePrivateRef = db()
    .collection('providerInstallZones')
    .doc(sellerId)
    .collection('private')
    .doc('seller');
  const snaps = await db().getAll(...listingRefs, ...privateRefs, zonePrivateRef);
  const listingSnaps = snaps.slice(0, items.length);
  const privateSnaps = snaps.slice(items.length, items.length * 2);
  const zoneSnap = snaps[snaps.length - 1];

  const lines: QuoteLineInput[] = items.map((item, index) => {
    const listingSnap = listingSnaps[index];
    const listing = listingSnap.data() ?? {};
    const sellerPrivate = privateSnaps[index].data() ?? {};
    if (!listingSnap.exists || text(listing.status) !== 'active') {
      throw new HttpsError('failed-precondition', 'Sepetteki bir ürün artık satışta değil.');
    }
    if (text(listing.providerId) !== sellerId) {
      throw new HttpsError('failed-precondition', 'Sepette yalnız tek satıcının ürünleri olabilir.');
    }
    if (listing.inStock === false) {
      throw new HttpsError('failed-precondition', `${text(listing.title)} stokta yok.`);
    }
    if (text(listing.city) !== PRODUCT_PILOT_CITY) {
      throw new HttpsError('failed-precondition', 'Bu ürün yalnız İzmir için satışta.');
    }
    if ((listing.isTestData === true) !== params.customerIsTest) {
      throw new HttpsError('failed-precondition', 'Ürün bu hesap için satışta değil.');
    }
    const images = Array.isArray(listing.images) ? (listing.images as unknown[]) : [];
    return {
      listingId: item.listingId,
      title: text(listing.title),
      productType: listingProductType(listing),
      condition: listingCondition(listing),
      warrantyMonths:
        listingCondition(listing) === 'used'
          ? Number((listing.usedDetails as Record<string, unknown> | undefined)?.warrantyMonths ?? 0) || null
          : null,
      imageUrl: text(images[0]),
      quantity: item.quantity,
      productPrice: Number(sellerPrivate.productPrice ?? NaN),
      extraInstallFee: Number(sellerPrivate.extraInstallFee ?? 0),
    };
  });
  for (const line of lines) {
    if (!(line.productPrice > 0)) {
      throw new HttpsError('failed-precondition', 'Ürün fiyatı bulunamadı.');
    }
  }
  const fees = (zoneSnap.data()?.fees ?? {}) as Record<string, unknown>;
  const zoneFee = Number(fees[district] ?? 0);
  const config = await readFinanceConfig();
  const quote = computeProductOrderQuote({ lines, zoneFee, config });
  const singleRateTotal = calculateCleanzaPricing(quote.providerAmount, config, { itemCount: 1 }).customerTotal;
  return { quote, singleRateTotal };
}

async function readCustomer(uid: string): Promise<Record<string, unknown>> {
  return ((await db().collection('users').doc(uid).get()).data() ?? {}) as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Müşteri: sepet fiyatı
// ---------------------------------------------------------------------------

export const quoteProductOrder = onCall({ enforceAppCheck: true }, async (request) => {
  const uid = requireUid(request);
  const user = await readCustomer(uid);
  const sellerId = text(request.data?.sellerId);
  const { quote, singleRateTotal } = await loadOrderQuote({
    customerIsTest: user.isTestAccount === true,
    sellerId,
    items: parseItems(request.data?.items),
    district: text(request.data?.district),
  });
  // Müşteriye yalnız müşteri fiyatları döner — usta tutarı ve oran dönmez.
  return {
    ok: true,
    itemCount: quote.itemCount,
    customerTotal: quote.pricing.customerTotal,
    multiItemDiscount: Math.max(0, Math.round((singleRateTotal - quote.pricing.customerTotal) * 100) / 100),
    lines: quote.lines.map((l) => ({ listingId: l.listingId, title: l.title, quantity: l.quantity })),
  };
});

// ---------------------------------------------------------------------------
// Müşteri: sipariş oluşturma (idempotent, jobId = istemcinin sipariş anahtarı)
// ---------------------------------------------------------------------------

export const createProductOrder = onCall({ enforceAppCheck: true }, async (request) => {
  const uid = requireUid(request);
  const data = (request.data ?? {}) as Record<string, unknown>;
  const jobId = text(data.orderId);
  if (!/^[A-Za-z0-9_-]{12,64}$/.test(jobId)) {
    throw new HttpsError('invalid-argument', 'Sipariş anahtarı geçersiz.');
  }
  const jobRef = db().collection('jobs').doc(jobId);
  const existing = await jobRef.get();
  if (existing.exists) {
    const job = existing.data() ?? {};
    if (text(job.customerId) !== uid || !isProductInstallJob(job)) {
      throw new HttpsError('already-exists', 'Sipariş anahtarı kullanılmış.');
    }
    return { ok: true, jobId, offerId: productOrderOfferId(jobId), idempotent: true };
  }

  const sellerId = text(data.sellerId);
  if (sellerId === uid) throw new HttpsError('failed-precondition', 'Kendi ürününüzü satın alamazsınız.');
  const district = text(data.district);
  const addressLine = text(data.addressLine);
  if (addressLine.length < 10 || addressLine.length > 300) {
    throw new HttpsError('invalid-argument', 'Açık adres 10–300 karakter olmalı.');
  }
  const addressNote = text(data.addressNote).slice(0, 300);
  const preferredDate = text(data.preferredDate).slice(0, 40);

  const user = await readCustomer(uid);
  const sandbox = resolveCustomerJobCreateSandboxContext(user, uid, data);
  const customerIsTest = user.isTestAccount === true;
  const { quote } = await loadOrderQuote({
    customerIsTest,
    sellerId,
    items: parseItems(data.items),
    district,
  });

  if (!(await sellerCanSell(sellerId))) {
    throw new HttpsError('failed-precondition', 'Satıcı şu anda sipariş alamıyor.');
  }
  if (!customerIsTest) {
    const finance = (await db().collection('providerFinancePrivate').doc(sellerId).get()).data() ?? {};
    if (!isApprovedFinanceProfile(finance)) {
      throw new HttpsError('failed-precondition', 'Satıcının ödeme hesabı henüz hazır değil.');
    }
  }
  const title =
    quote.itemCount === 1
      ? `Takılı ${quote.lines[0].title}`
      : `${quote.itemCount} ürün takılı montaj`;
  // Belge kapısı (grandfather modunda etkisiz). Belgeli her tür (sigorta,
  // klima F-gaz, kombi doğalgaz) kendi hizmetiyle ayrı ayrı kapıdan geçer.
  const productTypes = quote.lines.map((l) => l.productType ?? DEFAULT_PRODUCT_TYPE);
  for (const gateJob of productGateJobs(productTypes, title)) {
    await assertRegulatedWorkEligible({
      providerId: sellerId,
      job: { ...gateJob, isTestData: sandbox.markJobAsSandboxData },
    });
  }
  const orderService = productOrderService(productTypes);

  const sellerSnap = await db().collection('users').doc(sellerId).get();
  const seller = sellerSnap.data() ?? {};
  const ts = FieldValue().serverTimestamp();
  const isTestData = sandbox.markJobAsSandboxData;
  const testRunId = isTestData ? sandbox.jobSandboxTestRunId ?? null : null;
  const offerId = productOrderOfferId(jobId);

  const job: Record<string, unknown> = {
    jobId,
    jobKind: PRODUCT_INSTALL_JOB_KIND,
    title,
    description: quote.lines.map((l) => `${l.quantity} × ${l.title}`).join(', '),
    category: orderService.category,
    serviceId: orderService.serviceId,
    serviceName: productOrderServiceName(productTypes),
    city: PRODUCT_PILOT_CITY,
    district,
    locationText: `${district}, ${PRODUCT_PILOT_CITY}`,
    customerId: uid,
    userId: uid,
    customerName: text(user.fullName ?? user.name) || null,
    status: 'payment_pending',
    offerStatus: 'offerAccepted',
    acceptedProviderId: sellerId,
    providerId: sellerId,
    providerName: text(seller.fullName ?? seller.name ?? seller.displayName) || null,
    acceptedOfferId: offerId,
    // Usta tutarı (ürün + montaj). Müşteri toplamı burada DURMAZ.
    agreedPrice: quote.providerAmount,
    productItems: quote.lines.map((l) => ({
      listingId: l.listingId,
      title: l.title,
      productType: l.productType ?? DEFAULT_PRODUCT_TYPE,
      condition: l.condition ?? 'new',
      warrantyMonths: l.warrantyMonths ?? null,
      imageUrl: l.imageUrl,
      quantity: l.quantity,
      unitProductPrice: l.productPrice,
      unitExtraInstallFee: l.extraInstallFee,
      unitInstallFee: l.unitInstallFee,
      lineProviderAmount: l.lineProviderAmount,
    })),
    productOrder: {
      stage: 'awaiting_payment',
      sellerId,
      itemCount: quote.itemCount,
      preferredDate: preferredDate || null,
      createdAt: ts,
    },
    paymentStatus: 'pending',
    isPaid: false,
    phase10ReviewRequired: false,
    fullAddressHidden: true,
    addressHiddenUntilPayment: true,
    addressLocked: true,
    hasPrivateCustomerData: true,
    isTestData,
    testRunId,
    createdAt: ts,
    updatedAt: ts,
    lastStatusAt: ts,
  };

  const batch = db().batch();
  batch.create(jobRef, job);
  batch.set(jobRef.collection('private').doc('customer'), {
    customerId: uid,
    userId: uid,
    fullAddress: `${addressLine}, ${district}/${PRODUCT_PILOT_CITY}`,
    addressLine,
    addressNote: addressNote || null,
    customerPhone: text(user.phoneNumberE164 ?? user.phoneNumber) || null,
    updatedAt: ts,
  });
  batch.set(db().collection('productOrderPrivate').doc(jobId), {
    jobId,
    customerId: uid,
    sellerId,
    itemCount: quote.itemCount,
    ...pricingFieldsForFirestore(quote.pricing),
    isTestData,
    testRunId,
    createdAt: ts,
  });
  // Müşteriye yalnız ödeyeceği toplam açılır; komisyon/usta tutarı üst belgede kalır.
  batch.set(
    db().collection('productOrderPrivate').doc(jobId).collection('customer').doc('summary'),
    {
      jobId,
      customerId: uid,
      customerTotal: quote.pricing.customerTotal,
      itemCount: quote.itemCount,
      isTestData,
      testRunId,
      createdAt: ts,
    },
  );
  await batch.commit();

  console.log('PRODUCT_ORDER_CREATED', { jobId, sellerId, itemCount: quote.itemCount, isTestData });
  return { ok: true, jobId, offerId, idempotent: false };
});

// ---------------------------------------------------------------------------
// Ödeme alındı (iyzico callback ve mock ödeme ortak yolu)
// ---------------------------------------------------------------------------

export type ProductOrderPaidOutcome = 'applied' | 'already' | 'cancelled';

/**
 * Siparişi `awaiting_seller` aşamasına alır, adresi satıcıya açar, 24 saatlik
 * onay süresini başlatır. İptal edilmiş siparişe geç gelen ödemede
 * 'cancelled' döner — çağıran tam iade yapmalıdır.
 */
export async function markProductOrderPaid(params: {
  jobId: string;
  mock: boolean;
}): Promise<ProductOrderPaidOutcome> {
  const jobRef = db().collection('jobs').doc(params.jobId);
  const outcome = await db().runTransaction(async (tx) => {
    const snap = await tx.get(jobRef);
    const job = snap.data() ?? {};
    const stage = productOrderStage(job);
    if (stage === 'cancelled' || text(job.status) === 'cancelled') return 'cancelled' as const;
    // İptal (iade) sürerken gelen ödeme de iade edilir — sipariş ödenmiş sayılmaz.
    if (isCancelInProgress(job, Date.now())) return 'cancelled' as const;
    if (stage !== 'awaiting_payment') return 'already' as const;
    const ts = FieldValue().serverTimestamp();
    tx.set(
      jobRef,
      {
        status: 'payment_received',
        paymentStatus: params.mock ? 'mock_paid' : 'odemeAlindi',
        isPaid: true,
        paidAt: ts,
        paymentStage: 'inProgress',
        addressLocked: false,
        fullAddressHidden: false,
        addressHiddenUntilPayment: false,
        productOrder: {
          stage: 'awaiting_seller',
          paidAt: ts,
          sellerDeadlineAt: Timestamp.fromMillis(Date.now() + SELLER_RESPONSE_WINDOW_MS),
        },
        updatedAt: ts,
        lastStatusAt: ts,
      },
      { merge: true },
    );
    return 'applied' as const;
  });
  if (outcome === 'applied') {
    await notifyProductOrderPaid(params.jobId).catch((error) =>
      console.error('PRODUCT_ORDER_PAID_NOTIFY_FAILED', { jobId: params.jobId, error }),
    );
  }
  return outcome;
}

async function notifyProductOrderPaid(jobId: string): Promise<void> {
  const job = (await db().collection('jobs').doc(jobId).get()).data() ?? {};
  const sellerId = text(job.acceptedProviderId);
  const customerId = text(job.customerId);
  const title = text(job.title) || 'Ürün siparişi';
  await Promise.all([
    sellerId
      ? createNotificationForUser(
          sellerId,
          'paymentStatus',
          {
            title: 'Yeni ürün siparişi',
            body: `${title}: ödeme alındı. Lütfen 24 saat içinde onaylayın ya da reddedin.`,
            relatedJobId: jobId,
            actionRoute: '/provider_product_orders',
          },
          {
            notificationId: `${jobId}_product_paid_seller`,
            smsOverride: `Cleanza: Yeni urun siparisi (${title}). 24 saat icinde uygulamadan onaylayin.`,
          },
        )
      : null,
    customerId
      ? createNotificationForUser(
          customerId,
          'paymentStatus',
          {
            title: 'Siparişiniz alındı',
            body: `${title}: ödemeniz güvenle alındı. Satıcı 24 saat içinde siparişi onaylayacak.`,
            relatedJobId: jobId,
            actionRoute: '/my_product_orders',
          },
          { notificationId: `${jobId}_product_paid_customer` },
        )
      : null,
  ]);
  await notifyStaffOfEvent('Yeni ürün siparişi', title, { type: 'product_order', jobId }).catch(() => undefined);
}

// ---------------------------------------------------------------------------
// İptal + tam iade (müşteri, satıcı reddi, 24 saat, ödenmemiş sipariş)
// ---------------------------------------------------------------------------

export type ProductCancelActor = 'customer' | 'seller' | 'system';

export async function cancelProductOrderWithRefund(params: {
  jobId: string;
  actor: ProductCancelActor;
  actorUid: string | null;
  reason: string;
}): Promise<{ ok: true; idempotent: boolean; refundStatus: string }> {
  const jobRef = db().collection('jobs').doc(params.jobId);
  // 1) Kilit: aynı anda gelen ödeme / satıcı onayı / ikinci iptal bu siparişi
  //    başka aşamaya geçiremez (markProductOrderPaid kilitte 'cancelled' döner
  //    ve geç gelen ödeme iade edilir). Okuma + kilit tek işlemde.
  const claim = await db().runTransaction(async (tx) => {
    const snap = await tx.get(jobRef);
    if (!snap.exists) throw new HttpsError('not-found', 'Sipariş bulunamadı.');
    const fresh = snap.data() ?? {};
    if (!isProductInstallJob(fresh)) throw new HttpsError('failed-precondition', 'Bu bir ürün siparişi değil.');
    const stage = productOrderStage(fresh);
    if (stage === 'cancelled') return null;
    if (!canCustomerCancelProductOrder(stage)) {
      throw new HttpsError('failed-precondition', 'Montajdan sonra sipariş iptal edilemez; sorun bildirin.');
    }
    if (isCancelInProgress(fresh, Date.now())) {
      throw new HttpsError('aborted', 'İptal işlemi sürüyor; birazdan tekrar bakın.');
    }
    tx.set(jobRef, { productOrder: { cancelLockAtMs: Date.now(), cancelLockActor: params.actor } }, { merge: true });
    return fresh;
  });
  if (!claim) return { ok: true, idempotent: true, refundStatus: 'already' };
  const job = claim;

  // 2) Önce para, sonra durum: iade başarısızsa kilit kalkar, sipariş açık kalır ve tekrar denenir.
  let refundStatus = 'not_paid';
  try {
    if (job.isPaid === true) {
      if (isMockPaymentJob(job)) {
        refundStatus = 'mock_refunded';
      } else {
        // Ödeme kaydı (deterministik id) bağlanmadan iptal gelirse de iade edilir.
        const paymentIntentId =
          text(job.paymentIntentId) || `iyz_${params.jobId}_${productOrderOfferId(params.jobId)}`;
        const result = await systemRefundIyzicoPayment(paymentIntentId, `product_order_${params.actor}_${params.reason}`);
        refundStatus = result.state;
      }
    }
  } catch (error) {
    await jobRef
      .set({ productOrder: { cancelLockAtMs: FieldValue().delete(), cancelLockActor: FieldValue().delete() } }, { merge: true })
      .catch(() => undefined);
    throw error;
  }

  // 3) Kalıcı iptal (kilit altında; başka yol aşamayı değiştiremez).
  const ts = FieldValue().serverTimestamp();
  await jobRef.set(
    {
      status: 'cancelled',
      cancelledAt: ts,
      cancelledBy: params.actorUid ?? 'system',
      cancellationSource: `product_order_${params.actor}`,
      cancelReason: params.reason,
      addressLocked: true,
      fullAddressHidden: true,
      addressHiddenUntilPayment: true,
      ...(job.isPaid === true ? { paymentStage: 'refunded', paymentState: refundStatus } : {}),
      productOrder: {
        stage: 'cancelled',
        cancelledAt: ts,
        cancelledBy: params.actor,
        refundStatus,
        cancelLockAtMs: FieldValue().delete(),
      },
      updatedAt: ts,
      lastStatusAt: ts,
    },
    { merge: true },
  );
  await db().collection('job_task_logs').add({
    jobId: params.jobId,
    event: 'product_order_cancelled',
    actor: params.actor,
    reason: params.reason,
    refundStatus,
    createdAt: ts,
  }).catch(() => undefined);

  const customerId = text(job.customerId);
  const sellerId = text(job.acceptedProviderId);
  const title = text(job.title) || 'Ürün siparişi';
  const refundText = job.isPaid === true ? ' Ödemenizin tamamı iade edildi.' : '';
  await Promise.all([
    customerId && params.actor !== 'customer'
      ? createNotificationForUser(customerId, 'jobStatusChanged', {
          title: 'Siparişiniz iptal edildi',
          body: `${title}: ${params.actor === 'seller' ? 'satıcı siparişi onaylamadı.' : 'satıcı 24 saat içinde onaylamadı.'}${refundText}`,
          relatedJobId: params.jobId,
          actionRoute: '/my_product_orders',
        }).catch(() => null)
      : null,
    sellerId && params.actor !== 'seller' && job.isPaid === true
      ? createNotificationForUser(sellerId, 'jobStatusChanged', {
          title: 'Sipariş iptal edildi',
          body: `${title}: sipariş iptal edildi, montaja gitmeyin.`,
          relatedJobId: params.jobId,
          actionRoute: '/provider_product_orders',
        }).catch(() => null)
      : null,
  ]);
  return { ok: true, idempotent: false, refundStatus };
}

export const cancelProductOrder = onCall(
  { enforceAppCheck: true, secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY, ...NOTIFICATION_CHANNEL_SECRETS] },
  async (request) => {
    const uid = requireUid(request);
    const jobId = text(request.data?.jobId);
    if (!jobId) throw new HttpsError('invalid-argument', 'Sipariş bilgisi gerekli.');
    const job = (await db().collection('jobs').doc(jobId).get()).data() ?? {};
    if (text(job.customerId) !== uid) throw new HttpsError('permission-denied', 'Bu sipariş için yetkiniz yok.');
    return cancelProductOrderWithRefund({
      jobId,
      actor: 'customer',
      actorUid: uid,
      reason: text(request.data?.reason).slice(0, 300) || 'customer_request',
    });
  },
);

// ---------------------------------------------------------------------------
// Satıcı: onayla / reddet, montaj tamamlandı
// ---------------------------------------------------------------------------

export const respondProductOrder = onCall(
  { enforceAppCheck: true, secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY, ...NOTIFICATION_CHANNEL_SECRETS] },
  async (request) => {
    const uid = requireUid(request);
    const jobId = text(request.data?.jobId);
    const decision = text(request.data?.decision);
    if (!jobId || !['accept', 'reject'].includes(decision)) {
      throw new HttpsError('invalid-argument', 'Sipariş ve karar gerekli.');
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const job = (await jobRef.get()).data() ?? {};
    if (!isProductInstallJob(job) || text(job.acceptedProviderId) !== uid) {
      throw new HttpsError('permission-denied', 'Bu sipariş için yetkiniz yok.');
    }
    const stage = productOrderStage(job);
    if (decision === 'reject') {
      if (!canSellerRespond(stage)) throw new HttpsError('failed-precondition', 'Sipariş bu aşamada reddedilemez.');
      return cancelProductOrderWithRefund({
        jobId,
        actor: 'seller',
        actorUid: uid,
        reason: text(request.data?.reason).slice(0, 300) || 'seller_rejected',
      });
    }
    if (stage === 'accepted') return { ok: true, idempotent: true };
    if (!canSellerRespond(stage)) throw new HttpsError('failed-precondition', 'Sipariş bu aşamada onaylanamaz.');
    const order = (job.productOrder ?? {}) as Record<string, unknown>;
    if (isSellerResponseExpired(millis(order.sellerDeadlineAt), Date.now())) {
      throw new HttpsError('deadline-exceeded', 'Onay süresi doldu; sipariş iptal ediliyor.');
    }
    const scheduled = new Date(text(request.data?.scheduledDate));
    const now = Date.now();
    if (Number.isNaN(scheduled.getTime()) || scheduled.getTime() < now - 60 * 60 * 1000 ||
        scheduled.getTime() > now + 30 * 24 * 60 * 60 * 1000) {
      throw new HttpsError('invalid-argument', 'Montaj tarihi 30 gün içinde olmalı.');
    }
    const ts = FieldValue().serverTimestamp();
    const scheduledAt = Timestamp.fromDate(scheduled);
    // Aşama kontrolü + yazım tek işlemde: aynı anda iptal/zaman aşımı olursa onay yazılmaz.
    const applied = await db().runTransaction(async (tx) => {
      const fresh = (await tx.get(jobRef)).data() ?? {};
      const freshStage = productOrderStage(fresh);
      if (freshStage === 'accepted') return false;
      const freshOrder = (fresh.productOrder ?? {}) as Record<string, unknown>;
      if (
        !canSellerRespond(freshStage) ||
        isCancelInProgress(fresh, Date.now()) ||
        isSellerResponseExpired(millis(freshOrder.sellerDeadlineAt), Date.now())
      ) {
        throw new HttpsError('failed-precondition', 'Sipariş bu aşamada onaylanamaz.');
      }
      tx.set(
        jobRef,
        {
          scheduledDate: scheduledAt,
          productOrder: { stage: 'accepted', acceptedAt: ts, scheduledAt },
          updatedAt: ts,
          lastStatusAt: ts,
        },
        { merge: true },
      );
      return true;
    });
    if (!applied) return { ok: true, idempotent: true };
    const dateText = scheduled.toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'medium', timeStyle: 'short' });
    await createNotificationForUser(text(job.customerId), 'jobStatusChanged', {
      title: 'Siparişiniz onaylandı',
      body: `${text(job.title)}: montaj ${dateText} için planlandı.`,
      relatedJobId: jobId,
      actionRoute: '/my_product_orders',
    }).catch(() => null);
    return { ok: true, idempotent: false };
  },
);

export const markProductInstalled = onCall(
  { enforceAppCheck: true, secrets: [...NOTIFICATION_SMS_SECRETS] },
  async (request) => {
    const uid = requireUid(request);
    const jobId = text(request.data?.jobId);
    const photoUrl = text(request.data?.photoUrl);
    if (!jobId) throw new HttpsError('invalid-argument', 'Sipariş bilgisi gerekli.');
    if (!isOwnStorageObjectUrl(photoUrl, `productOrders/${jobId}/${uid}/`)) {
      throw new HttpsError('invalid-argument', 'Takılı ürün fotoğrafı gerekli.');
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const job = (await jobRef.get()).data() ?? {};
    if (!isProductInstallJob(job) || text(job.acceptedProviderId) !== uid) {
      throw new HttpsError('permission-denied', 'Bu sipariş için yetkiniz yok.');
    }
    const stage = productOrderStage(job);
    if (stage === 'installed') return { ok: true, idempotent: true };
    if (!canMarkInstalled(stage) || isCancelInProgress(job, Date.now())) {
      throw new HttpsError('failed-precondition', 'Önce siparişi onaylayın.');
    }

    const customerId = text(job.customerId);
    const workflow = (job.workflow ?? {}) as Record<string, unknown>;
    const afterMedia = Array.isArray(workflow.afterMedia) ? [...(workflow.afterMedia as unknown[])] : [];
    afterMedia.push({ label: PRODUCT_INSTALLED_EVIDENCE_LABEL, url: photoUrl, uploadedBy: uid, uploadedAtMs: Date.now() });

    let otpFields: Record<string, unknown> = {};
    if (job.isTestData === true) {
      otpFields = { testOtp: text(workflow.testOtp) || '123456' };
    } else {
      const otp = await generateAndSendJobOtp({
        scopeId: jobId,
        customerId,
        message: (code) =>
          `Cleanza: Urununuz takildi. Onay kodunuz: ${code}. Memnunsaniz kodu ustaya verin; sorun varsa uygulamadan bildirin.`,
      });
      otpFields = { otpCodeHash: otp.codeHash, otpSendStatus: otp.sendStatus, otpLastSentAt: FieldValue().serverTimestamp() };
    }
    const ts = FieldValue().serverTimestamp();
    await db().runTransaction(async (tx) => {
      const fresh = (await tx.get(jobRef)).data() ?? {};
      if (!canMarkInstalled(productOrderStage(fresh)) || isCancelInProgress(fresh, Date.now())) {
        throw new HttpsError('failed-precondition', 'Sipariş bu aşamada güncellenemez.');
      }
      tx.set(jobRef, {
        status: 'work_completed_waiting_otp',
        progressPercent: 100,
        workflow: {
          ...workflow,
          afterMedia,
          afterMediaCompleted: true,
          otpRequired: true,
          otpConfirmed: false,
          providerCompletedAt: ts,
          ...otpFields,
        },
        productOrder: { stage: 'installed', installedAt: ts, autoConfirmRemindersSent: 0 },
        updatedAt: ts,
        lastStatusAt: ts,
      }, { merge: true });
    });
    await createNotificationForUser(customerId, 'jobStatusChanged', {
      title: 'Ürününüz takıldı',
      body: 'Montaj tamamlandı. Memnunsanız SMS ile gelen kodu ustaya verin; sorun varsa 3 gün içinde bildirin.',
      relatedJobId: jobId,
      actionRoute: '/my_product_orders',
    }).catch(() => null);
    return { ok: true, idempotent: false };
  },
);

// ---------------------------------------------------------------------------
// Tamamlanma: satış sayacı + otomatik tamamlama
// ---------------------------------------------------------------------------

/** Satış sayacını bir kez artırır (confirmJobOtp ve 3 gün kuralı ortak). */
export async function recordProductOrderCompletion(jobId: string, job: Record<string, unknown>): Promise<void> {
  if (!isProductInstallJob(job)) return;
  const jobRef = db().collection('jobs').doc(jobId);
  await db().runTransaction(async (tx) => {
    const fresh = (await tx.get(jobRef)).data() ?? {};
    const order = (fresh.productOrder ?? {}) as Record<string, unknown>;
    if (order.salesCounted === true) return;
    const items = Array.isArray(fresh.productItems) ? (fresh.productItems as Array<Record<string, unknown>>) : [];
    for (const item of items) {
      const listingId = text(item.listingId);
      if (!listingId) continue;
      tx.set(
        db().collection('productListings').doc(listingId),
        { salesCount: FieldValue().increment(Math.max(1, Number(item.quantity ?? 1))) },
        { merge: true },
      );
    }
    tx.set(jobRef, { productOrder: { salesCounted: true } }, { merge: true });
  });
}

async function hasOpenProductIssue(jobId: string, job: Record<string, unknown>): Promise<boolean> {
  if (text(job.paymentStage) === 'dispute') return true;
  const [incidents, corrections, disputes, holds] = await Promise.all([
    db().collection('jobIncidents').where('jobId', '==', jobId).where('status', 'in', ['open', 'investigating']).limit(1).get(),
    db().collection('jobCorrections').where('jobId', '==', jobId).where('status', 'in', ['open', 'resubmitted', 'in_progress']).limit(1).get(),
    db().collection('dispute_cases').where('jobId', '==', jobId).limit(10).get(),
    getActiveReleaseHolds(jobId),
  ]);
  const openDispute = disputes.docs.some(
    (d) => !['resolved', 'closed', 'rejected', 'cancelled'].includes(text(d.data().status)),
  );
  return !incidents.empty || !corrections.empty || openDispute || holds.length > 0;
}

async function autoCompleteProductOrder(jobId: string, job: Record<string, unknown>): Promise<void> {
  const delivery = await createFinalDeliveryRecord({
    jobId,
    job,
    actorUid: 'system',
    otpConfirmedBy: 'auto_confirm_3d',
  });
  const mock = isMockPaymentJob(job);
  const ts = FieldValue().serverTimestamp();
  const workflow = (job.workflow ?? {}) as Record<string, unknown>;
  const payload: Record<string, unknown> = {
    status: 'completed',
    completedAt: ts,
    completedDate: ts,
    autoConfirmedAt: ts,
    finalDeliveryId: delivery.finalDeliveryId,
    operationalAddressRevoked: true,
    workflow: { ...workflow, completedAt: ts, finalDeliveryId: delivery.finalDeliveryId, autoConfirmedAt: ts },
    productOrder: { stage: 'completed', completedAt: ts, completedBy: 'auto_confirm_3d' },
    updatedAt: ts,
    lastStatusAt: ts,
  };
  if (mock) {
    payload.paymentReleaseStatus = 'mock_released';
    payload.payoutStatus = 'mock_completed';
    payload.paymentStage = 'released';
  }
  await db().collection('jobs').doc(jobId).set(payload, { merge: true });
  await revokeOperationalAddressAccess(jobId, { ...job, ...payload });
  await recordProductOrderCompletion(jobId, job).catch((error) =>
    console.error('PRODUCT_AUTO_CONFIRM_SALES_FAILED', { jobId, error }),
  );
  if (!mock) await autoReleaseIyzicoPaymentForJob(jobId);
  const customerId = text(job.customerId);
  if (customerId) {
    await createNotificationForUser(customerId, 'reviewRequest', {
      relatedJobId: jobId,
      title: 'Siparişiniz tamamlandı',
      body: 'Ürününüzü ve montajı değerlendirmek ister misiniz?',
      actionRoute: '/my_product_orders',
    }, { notificationId: `${customerId}_reviewRequest_${jobId}` }).catch(() => null);
  }
  console.log('PRODUCT_ORDER_AUTO_CONFIRMED', { jobId, mock });
}

/** 1. ve 2. gün hatırlatma, 3. gün otomatik tamamlama (yalnız product_install). */
export async function runAutoConfirmProductOrders(nowMs: number = Date.now()): Promise<Record<string, number>> {
  const snap = await db().collection('jobs').where('productOrder.stage', '==', 'installed').limit(200).get();
  const counts = { reminded: 0, completed: 0, skipped: 0 };
  for (const doc of snap.docs) {
    const job = doc.data() as Record<string, unknown>;
    if (!isProductInstallJob(job) || text(job.status) !== 'work_completed_waiting_otp') {
      counts.skipped += 1;
      continue;
    }
    const order = (job.productOrder ?? {}) as Record<string, unknown>;
    try {
      const action = resolveAutoConfirmAction({
        installedAtMs: millis(order.installedAt),
        nowMs,
        remindersSent: Number(order.autoConfirmRemindersSent ?? 0),
        hasOpenIssue: await hasOpenProductIssue(doc.id, job),
      });
      if (action === 'complete') {
        await autoCompleteProductOrder(doc.id, job);
        counts.completed += 1;
      } else if (action === 'remind_1' || action === 'remind_2') {
        const daysLeft = action === 'remind_1' ? 2 : 1;
        await createNotificationForUser(text(job.customerId), 'jobStatusChanged', {
          title: 'Montajı onaylar mısınız?',
          body: `${text(job.title)}: memnunsanız kodu ustaya verin, sorun varsa bildirin. ${daysLeft} gün içinde bildirim yoksa sipariş otomatik tamamlanır.`,
          relatedJobId: doc.id,
          actionRoute: '/my_product_orders',
        }, { notificationId: `${doc.id}_product_${action}` }).catch(() => null);
        await doc.ref.set(
          { productOrder: { autoConfirmRemindersSent: action === 'remind_1' ? 1 : 2 } },
          { merge: true },
        );
        counts.reminded += 1;
      }
    } catch (error) {
      console.error('PRODUCT_AUTO_CONFIRM_FAILED', { jobId: doc.id, error });
    }
  }
  return counts;
}

/** 24 saatte onaylanmayan ödenmiş sipariş → iptal + tam iade; 24 saatte ödenmeyen sipariş → iptal. */
export async function runExpireProductOrders(nowMs: number = Date.now()): Promise<Record<string, number>> {
  const counts = { expiredSeller: 0, expiredUnpaid: 0, failed: 0 };
  const [awaitingSeller, awaitingPayment] = await Promise.all([
    db().collection('jobs').where('productOrder.stage', '==', 'awaiting_seller').limit(200).get(),
    db().collection('jobs').where('productOrder.stage', '==', 'awaiting_payment').limit(200).get(),
  ]);
  for (const doc of awaitingSeller.docs) {
    const order = (doc.data().productOrder ?? {}) as Record<string, unknown>;
    if (!isSellerResponseExpired(millis(order.sellerDeadlineAt), nowMs)) continue;
    try {
      await cancelProductOrderWithRefund({ jobId: doc.id, actor: 'system', actorUid: null, reason: 'seller_timeout_24h' });
      counts.expiredSeller += 1;
    } catch (error) {
      counts.failed += 1;
      console.error('PRODUCT_ORDER_EXPIRE_FAILED', { jobId: doc.id, error });
      await notifyStaffOfEvent('Ürün siparişi iadesi başarısız', doc.id, { type: 'product_order', jobId: doc.id }).catch(() => undefined);
    }
  }
  for (const doc of awaitingPayment.docs) {
    const order = (doc.data().productOrder ?? {}) as Record<string, unknown>;
    if (!isUnpaidOrderExpired(millis(order.createdAt), nowMs)) continue;
    try {
      await cancelProductOrderWithRefund({ jobId: doc.id, actor: 'system', actorUid: null, reason: 'unpaid_24h' });
      counts.expiredUnpaid += 1;
    } catch (error) {
      counts.failed += 1;
      console.error('PRODUCT_ORDER_UNPAID_EXPIRE_FAILED', { jobId: doc.id, error });
    }
  }
  return counts;
}

export const expireProductOrders = onSchedule(
  {
    schedule: 'every 30 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY, ...NOTIFICATION_CHANNEL_SECRETS],
  },
  async () => {
    console.log('PRODUCT_ORDER_EXPIRE_RUN', await runExpireProductOrders());
  },
);

export const autoConfirmProductOrders = onSchedule(
  {
    schedule: 'every 60 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [IYZICO_API_KEY, IYZICO_SECRET_KEY, ...NOTIFICATION_CHANNEL_SECRETS],
  },
  async () => {
    console.log('PRODUCT_ORDER_AUTO_CONFIRM_RUN', await runAutoConfirmProductOrders());
  },
);
