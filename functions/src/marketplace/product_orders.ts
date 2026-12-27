/**
 * Ürün + Montaj pazaryeri (Faz A) — sipariş callable'ları ve zamanlayıcıları.
 *
 * Sipariş = `jobs/{jobId}` (`jobKind: 'product_install'`), satıcıya doğrudan
 * atanmış, teklifsiz, sabit fiyatlı iş. Kurallar `product_order_core.ts`'de,
 * fiyat `pricing/cleanza_pricing.ts`'de. Gizlilik:
 *  - `jobs` her giriş yapana okunur → iş kaydında yalnız usta tutarları;
 *    komisyon kırılımı `productOrderPrivate/{jobId}`'de (yalnız staff); müşterinin
 *    göreceği toplam `productOrderPrivate/{jobId}/customer/summary`'de (müşteri + staff).
 *  - Tam adres `jobs/{jobId}/private/customer`'da; satıcıya ödemede değil, satıcı
 *    siparişi onaylayınca açılır (sellerSeesBuyerAddress + firestore.rules).
 *  - `offers` kaydı açılmaz: `acceptedOfferId = product_<jobId>`.
 */
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { PRODUCT_PAGE_CALLABLE_REGIONS } from '../config/callable_regions';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { Timestamp } from 'firebase-admin/firestore';

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { readFinanceConfig } from '../pricing/finance_config';
import { calculateCleanzaPricing, pricingFieldsForFirestore } from '../pricing/cleanza_pricing';
import { createNotificationForUser } from '../notifications/notification_engine';
import { NOTIFICATION_CHANNEL_SECRETS, NOTIFICATION_SMS_SECRETS } from '../notifications/notification_secrets';
import { notifyStaffOfEvent } from '../notifications/staff_alert';
import { sendPushToUser } from '../notifications/push_provider';
import { IYZICO_API_KEY, IYZICO_SECRET_KEY } from '../payments/iyzico_config';
import { systemRefundIyzicoPayment } from '../payments/iyzico_reversal';
import { autoReleaseIyzicoPaymentForJob } from '../payments/iyzico_release';
import { buyerFacingSeller, canInvoiceBuyer } from '../payments/provider_finance_private';
import { assertRegulatedWorkEligible } from './regulated_work_gate';
import { getActiveReleaseHolds } from './dispute_release_holds';
import { generateAndSendJobOtp, issuedOtpState, otpStateRef } from './job_otp_delivery';
import { createFinalDeliveryRecord, isMockPaymentJob, revokeOperationalAddressAccess } from './phase10_closure';
import { resolveCustomerJobCreateSandboxContext } from './customer_job_create_sandbox_context';
import { LegalCompanyConfig } from '../config/legal_company_config';
import { SEPARATE_BUYER_ACCOUNTS_COLLECTION } from '../identity/phone_identity_registry';
import {
  bookInstallSlot,
  holdInstallSlot,
  installSlotContaining,
  releaseInstallSlot,
  requestedSlotOf,
} from './product_install_slots';
import {
  autoConfirmClockStartMs,
  canCustomerCancelProductOrder,
  canMarkInstalled,
  canSellerRespond,
  canSellerWithdraw,
  checkSellerReschedule,
  computeProductOrderQuote,
  DEFAULT_PRODUCT_TYPE,
  isCancelInProgress,
  isInstallOverdue,
  isOwnStorageObjectUrl,
  isProductInstallJob,
  isQuietHourInIstanbul,
  isSellerResponseExpired,
  isUnpaidOrderExpired,
  latestInstallMs,
  listingCondition,
  listingProductType,
  MAX_ORDER_LINES,
  MAX_SELLER_RESCHEDULES,
  orderAttribution,
  PRODUCT_INSTALL_JOB_KIND,
  PRODUCT_INSTALLED_EVIDENCE_LABEL,
  productCity,
  productDistricts,
  PRODUCT_SELLER_CAPABILITY,
  productSellerAllowed,
  productGateJobs,
  productOrderOfferId,
  productOrderService,
  productOrderServiceName,
  productOrderStage,
  QuoteLineInput,
  resolveAutoConfirmAction,
  resolveSellerReminder,
  SELLER_RESPONSE_WINDOW_MS,
} from './product_order_core';
import {
  INSTALL_CONSENT_VERSION,
  INSTALL_DEFECT_TEXT,
  INSTALL_PICKUP_TEXT,
  installationMode,
  installConsentText,
  productOnlyQuote,
  separateInstallation,
  separateInstallationOn,
} from './product_installation';
import { sendProductOrderInfoEmail } from './product_order_info_email';

const db = () => adminFirestore();
const FieldValue = () => adminFieldValue();

function text(value: unknown): string {
  return String(value ?? '').trim();
}

/** Turkish letters would split an SMS into several messages. */
function smsPlain(value: string): string {
  return value
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'I')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/–/g, '-');
}

/** The visit is an installation, or a handover when the buyer took the product alone. */
function visitWords(job: Record<string, unknown>): { cap: string; low: string } {
  return installationMode(job) === 'none' ? { cap: 'Teslim', low: 'teslim' } : { cap: 'Montaj', low: 'montaj' };
}

/**
 * A phone push to the seller about one order. The notification engine only
 * writes the in-app bell, the e-mail and the SMS, so without this a seller
 * with the app closed heard about a paid order by SMS alone. `jobId` in the
 * data opens the order when the push is tapped. Never throws.
 */
async function pushSeller(sellerId: string, title: string, body: string, jobId: string): Promise<void> {
  if (!sellerId) return;
  await sendPushToUser(sellerId, title, body, { jobId, type: 'product_order' }).catch((error) =>
    console.error('PRODUCT_ORDER_SELLER_PUSH_FAILED', { jobId, error }),
  );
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
export async function sellerCanSell(sellerId: string): Promise<boolean> {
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
export async function loadOrderQuote(params: {
  customerIsTest: boolean;
  sellerId: string;
  items: OrderItemInput[];
  district: string;
}) {
  const { sellerId, items, district } = params;
  if (!sellerId) throw new HttpsError('invalid-argument', 'Satıcı bilgisi gerekli.');
  if (!district || district.length > 60) {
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
  // The order is in the province its products are sold in; the district must be
  // one of that province's (a district name alone can exist in two provinces).
  const city = productCity(listingSnaps[0]?.data()?.city);
  if (!productDistricts(city).includes(district)) {
    throw new HttpsError('invalid-argument', 'İlçe seçin.');
  }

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
    if (productCity(listing.city) !== city) {
      throw new HttpsError('failed-precondition', 'Sepetteki ürünler aynı ilde satışta olmalı.');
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
  return { quote, singleRateTotal, city };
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
  // The seller's legal details, shown before payment.
  const [financeSnap, separateOn] = await Promise.all([
    db().collection('providerFinancePrivate').doc(sellerId).get(),
    separateInstallationOn(),
  ]);
  const seller = buyerFacingSeller(financeSnap.data() ?? {});
  const separate = separateOn && seller?.address ? separateInstallation(quote) : null;
  // Müşteriye yalnız müşteri fiyatları döner — usta tutarı ve oran dönmez.
  // Tek istisna: ayrı montajda geri ödenmeyen montaj ücreti (installFee).
  return {
    ok: true,
    seller,
    installation: separate
      ? {
          ...separate,
          consentVersion: INSTALL_CONSENT_VERSION,
          consent: installConsentText(separate),
          defect: INSTALL_DEFECT_TEXT,
          pickup: INSTALL_PICKUP_TEXT,
        }
      : null,
    itemCount: quote.itemCount,
    customerTotal: quote.pricing.customerTotal,
    multiItemDiscount: Math.max(0, Math.round((singleRateTotal - quote.pricing.customerTotal) * 100) / 100),
    lines: quote.lines.map((l) => ({ listingId: l.listingId, title: l.title, quantity: l.quantity })),
  };
});

// ---------------------------------------------------------------------------
// Müşteri: sipariş oluşturma (idempotent, jobId = istemcinin sipariş anahtarı)
// ---------------------------------------------------------------------------

export const createProductOrder = onCall({ region: PRODUCT_PAGE_CALLABLE_REGIONS, enforceAppCheck: true }, async (request) => {
  const uid = requireUid(request);
  const data = (request.data ?? {}) as Record<string, unknown>;
  const jobId = text(data.orderId);
  if (!/^[A-Za-z0-9_-]{12,64}$/.test(jobId)) {
    throw new HttpsError('invalid-argument', 'Sipariş anahtarı geçersiz.');
  }
  const jobRef = db().collection('jobs').doc(jobId);
  const existing = await jobRef.get();
  const checkTotal = (total: unknown) => {
    if (data.expectedTotal !== undefined && (typeof total !== 'number' || data.expectedTotal !== total)) {
      throw new HttpsError('failed-precondition', 'Toplam fiyat değişti. Sayfayı yenileyip yeni tutarı kontrol edin.');
    }
  };
  if (existing.exists) {
    const job = existing.data() ?? {};
    if (text(job.customerId) !== uid || !isProductInstallJob(job)) {
      throw new HttpsError('already-exists', 'Sipariş anahtarı kullanılmış.');
    }
    if (data.expectedTotal !== undefined) {
      const retry = parseItems(data.items);
      const saved = job.productItems;
      if (!Array.isArray(saved) || saved.length !== retry.length ||
          retry.some((item,i) => saved[i]?.listingId !== item.listingId || saved[i]?.quantity !== item.quantity) ||
          job.district !== data.district || job.acceptedProviderId !== data.sellerId ||
          installationMode(job) !== (text(data.installation) || 'included')) {
        throw new HttpsError('failed-precondition','Sepet değişti. Lütfen siparişinizi tekrar kontrol edin.');
      }
      const summary = await db().collection('productOrderPrivate').doc(jobId).collection('customer').doc('summary').get();
      checkTotal(summary.data()?.customerTotal);
    }
    return { ok: true, jobId, offerId: productOrderOfferId(jobId), idempotent: true };
  }

  const sellerId = text(data.sellerId);
  if (sellerId === uid) throw new HttpsError('failed-precondition', 'Kendi ürününüzü satın alamazsınız.');
  // The separate buyer account of an usta or staff member (identity/phone_otp.ts)
  // is that same person. Read from the server-only record, not from the profile.
  const buyerAccount = await db().collection(SEPARATE_BUYER_ACCOUNTS_COLLECTION).doc(uid).get();
  if (buyerAccount.exists && text(buyerAccount.data()?.ownerUid) === sellerId) {
    throw new HttpsError('failed-precondition', 'Kendi ürününüzü satın alamazsınız.');
  }
  const district = text(data.district);
  const addressLine = text(data.addressLine);
  if (addressLine.length < 10 || addressLine.length > 300) {
    throw new HttpsError('invalid-argument', 'Açık adres 10–300 karakter olmalı.');
  }
  const addressNote = text(data.addressNote).slice(0, 300);
  const preferredDate = text(data.preferredDate).slice(0, 40);
  // Appointment picked on the product page; the app does not send one.
  const wantedSlot = (data.installSlot ?? null) as Record<string, unknown> | null;
  const fromAdPage = text(data.source) === 'ad_page';
  // Which ad the buyer came from; older pages and the app send none.
  const attribution = orderAttribution(data.attribution);

  const user = await readCustomer(uid);
  const sandbox = resolveCustomerJobCreateSandboxContext(user, uid, data);
  const customerIsTest = user.isTestAccount === true;
  const { quote: fullQuote, city } = await loadOrderQuote({
    customerIsTest,
    sellerId,
    items: parseItems(data.items),
    district,
  });
  // What the buyer chose about the installation; an app that does not know the
  // choice sends nothing and keeps the single "montaj dahil" price.
  const mode = text(data.installation) || 'included';
  if (!['included', 'separate', 'none'].includes(mode)) {
    throw new HttpsError('invalid-argument', 'Montaj seçimi geçersiz.');
  }
  const sellerFinance = (await db().collection('providerFinancePrivate').doc(sellerId).get()).data() ?? {};
  const separate =
    mode !== 'included' && buyerFacingSeller(sellerFinance)?.address && (await separateInstallationOn())
      ? separateInstallation(fullQuote)
      : null;
  if (mode !== 'included' && !separate) {
    throw new HttpsError('failed-precondition', 'Montaj seçenekleri değişti. Sayfayı yenileyip tekrar seçin.');
  }
  if (mode === 'separate' && text(data.installationConsent) !== INSTALL_CONSENT_VERSION) {
    throw new HttpsError('failed-precondition', 'Montaj hizmeti onayı eksik. Sayfayı yenileyip onay kutusunu işaretleyin.');
  }
  const quote = mode === 'none' ? productOnlyQuote(fullQuote) : fullQuote;
  checkTotal(quote.pricing.customerTotal);

  if (!(await sellerCanSell(sellerId))) {
    throw new HttpsError('failed-precondition', 'Satıcı şu anda sipariş alamıyor.');
  }
  if (!customerIsTest) {
    if (!canInvoiceBuyer(sellerFinance)) {
      throw new HttpsError('failed-precondition', 'Satıcının ödeme hesabı henüz hazır değil.');
    }
  }
  const title =
    mode === 'none'
      ? `${quote.itemCount === 1 ? quote.lines[0].title : `${quote.itemCount} ürün`} (montajsız, elden teslim)`
      : quote.itemCount === 1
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
  // Checked against the seller's calendar again and held while the buyer pays.
  const slot = wantedSlot
    ? await holdInstallSlot({
        sellerId,
        jobId,
        customerId: uid,
        slot: { date: text(wantedSlot.date), slotId: text(wantedSlot.slotId) },
      })
    : null;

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
    serviceName: mode === 'none' ? 'Ürün teslimi (montajsız)' : productOrderServiceName(productTypes),
    city,
    district,
    locationText: `${district}, ${city}`,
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
      preferredDate: slot?.label ?? (preferredDate || null),
      ...(slot ? { requestedSlot: { date: slot.date, slotId: slot.slotId, label: slot.label } } : {}),
      ...(fromAdPage ? { source: 'ad_page' } : {}),
      ...(mode !== 'included' ? { installation: { mode } } : {}),
      createdAt: ts,
    },
    ...(attribution ? { attribution, attributedAt: ts } : {}),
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
    fullAddress: `${addressLine}, ${district}/${city}`,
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
      // Exactly what the buyer was told and accepted, with the amounts.
      ...(mode === 'separate' && separate
        ? {
            installation: {
              mode,
              ...separate,
              consentVersion: INSTALL_CONSENT_VERSION,
              consentText: installConsentText(separate),
              defectText: INSTALL_DEFECT_TEXT,
              consentedAt: ts,
              consentedByUid: uid,
            },
          }
        : mode === 'none'
          ? { installation: { mode, pickupText: INSTALL_PICKUP_TEXT } }
          : {}),
      isTestData,
      testRunId,
      createdAt: ts,
    },
  );
  try {
    await batch.commit();
  } catch (error) {
    if (slot) await releaseInstallSlot(sellerId, jobId, slot).catch(() => undefined);
    throw error;
  }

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
        // The address stays closed here: it opens when the seller accepts.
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
    await bookRequestedSlot(params.jobId).catch((error) =>
      console.error('PRODUCT_SLOT_BOOK_FAILED', { jobId: params.jobId, error }),
    );
    await notifyProductOrderPaid(params.jobId).catch((error) =>
      console.error('PRODUCT_ORDER_PAID_NOTIFY_FAILED', { jobId: params.jobId, error }),
    );
    await sendProductOrderInfoEmail(params.jobId).catch((error) =>
      console.error('PRODUCT_ORDER_INFO_EMAIL_FAILED', { jobId: params.jobId, error }),
    );
  }
  return outcome;
}

/** The buyer paid: the window they picked is theirs. */
async function bookRequestedSlot(jobId: string): Promise<void> {
  const jobRef = db().collection('jobs').doc(jobId);
  const job = (await jobRef.get()).data() ?? {};
  const requested = requestedSlotOf(job);
  if (!requested) return;
  if (await bookInstallSlot(text(job.acceptedProviderId), jobId, requested)) return;
  // Paid after the 15-minute hold lapsed and another order took the window.
  await jobRef.set({ productOrder: { requestedSlotTaken: true } }, { merge: true });
  await notifyStaffOfEvent('Montaj saati çakışması', text(job.title), { type: 'product_order', jobId });
}

/** A cancelled order gives its window back to the seller. */
async function releaseOrderSlots(jobId: string, job: Record<string, unknown>): Promise<void> {
  const sellerId = text(job.acceptedProviderId);
  const booked = (job.productOrder as Record<string, unknown> | undefined)?.bookedSlot as
    | { date: string; slotId: string }
    | undefined;
  for (const slot of [requestedSlotOf(job), booked]) {
    if (slot) await releaseInstallSlot(sellerId, jobId, slot);
  }
}

async function notifyProductOrderPaid(jobId: string): Promise<void> {
  const job = (await db().collection('jobs').doc(jobId).get()).data() ?? {};
  const sellerId = text(job.acceptedProviderId);
  const customerId = text(job.customerId);
  const title = text(job.title) || 'Ürün siparişi';
  const slot = requestedSlotOf(job);
  const visit = visitWords(job);
  const slotText = slot ? ` Müşterinin istediği ${visit.low} zamanı: ${slot.label}.` : '';
  await Promise.all([
    pushSeller(sellerId, 'Yeni ürün siparişi', `${title}: ödeme alındı. 24 saat içinde onaylayın.`, jobId),
    sellerId
      ? createNotificationForUser(
          sellerId,
          'paymentStatus',
          {
            title: 'Yeni ürün siparişi',
            body: `${title}: ödeme alındı. Lütfen 24 saat içinde onaylayın ya da reddedin.${slotText}`,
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
            body: slot
              ? `${title}: ödemeniz alındı. ${visit.cap}: ${slot.label}. Usta 24 saat içinde onaylar; onaylamazsa ücretiniz iade edilir.`
              : `${title}: ödemeniz güvenle alındı. Satıcı 24 saat içinde siparişi onaylayacak.`,
            relatedJobId: jobId,
            actionRoute: '/my_product_orders',
          },
          {
            notificationId: `${jobId}_product_paid_customer`,
            ...(slot
              ? {
                  smsOverride: smsPlain(
                    `Cleanza: Siparisiniz alindi. ${visit.cap}: ${slot.label}. Usta 24 saat icinde onaylar, onaylamazsa ucretiniz iade edilir.`,
                  ),
                }
              : {}),
          },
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
  /** The seller had accepted the order and now steps back from it. */
  sellerWithdrew?: boolean;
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
    if (params.sellerWithdrew === true && !canSellerWithdraw(stage)) {
      throw new HttpsError('failed-precondition', 'Sipariş bu aşamada bırakılamaz.');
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
  await releaseOrderSlots(params.jobId, job).catch((error) =>
    console.error('PRODUCT_SLOT_RELEASE_FAILED', { jobId: params.jobId, error }),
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
  const pickup = installationMode(job) === 'none';
  const refundText = job.isPaid === true ? ' Ödemenizin tamamı iade edildi.' : '';
  await Promise.all([
    // An unpaid order lapsing is not news to anyone.
    customerId && params.actor !== 'customer' && job.isPaid === true
      ? createNotificationForUser(
          customerId,
          'paymentStatus',
          {
            title: 'Siparişiniz iptal edildi',
            body: `${title}: ${
              params.sellerWithdrew === true
                ? pickup
                  ? 'satıcı ürünü teslim edemeyeceğini bildirdi.'
                  : 'usta montaja gelemeyeceğini bildirdi.'
                : params.actor === 'seller'
                  ? 'satıcı siparişi onaylamadı.'
                  : 'satıcı 24 saat içinde onaylamadı.'
            }${refundText}`,
            relatedJobId: params.jobId,
            actionRoute: '/my_product_orders',
          },
          {
            smsOverride:
              params.sellerWithdrew === true
                ? pickup
                  ? 'Cleanza: Satici urunu teslim edemeyecegini bildirdi, siparisiniz iptal edildi. Odemenizin tamami iade edildi.'
                  : 'Cleanza: Usta montaja gelemeyecegini bildirdi, siparisiniz iptal edildi. Odemenizin tamami iade edildi.'
                : 'Cleanza: Siparisiniz usta onaylamadigi icin iptal edildi. Odemenizin tamami iade edildi.',
          },
        ).catch(() => null)
      : null,
    sellerId && params.actor !== 'seller' && job.isPaid === true
      ? createNotificationForUser(
          sellerId,
          'paymentStatus',
          {
            title: 'Sipariş iptal edildi',
            body: `${title}: sipariş iptal edildi, ${pickup ? 'ürünü teslim etmeyin' : 'montaja gitmeyin'}.`,
            relatedJobId: params.jobId,
            actionRoute: '/provider_product_orders',
          },
          // A seller on the way to an install must not learn this from the in-app bell alone.
          { smsOverride: smsPlain(`Cleanza: Siparis iptal edildi (${title}). ${pickup ? 'Ürünü teslim etmeyin' : 'Montaja gitmeyin'}.`) },
        ).catch(() => null)
      : null,
    sellerId && params.actor !== 'seller' && job.isPaid === true
      ? pushSeller(sellerId, 'Sipariş iptal edildi', `${title}: sipariş iptal edildi, ${pickup ? 'ürünü teslim etmeyin' : 'montaja gitmeyin'}.`, params.jobId)
      : null,
  ]);
  if (job.isPaid === true && params.actor !== 'customer') {
    await notifyStaffOfEvent(
      params.sellerWithdrew === true
        ? 'Usta onayladığı siparişten vazgeçti'
        : params.actor === 'seller'
          ? 'Usta ödenmiş siparişi reddetti'
          : 'Usta siparişi 24 saatte onaylamadı',
      title,
      { type: 'product_order', jobId: params.jobId },
    ).catch(() => undefined);
  }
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
    if (!jobId || !['accept', 'reject', 'reschedule', 'withdraw'].includes(decision)) {
      throw new HttpsError('invalid-argument', 'Sipariş ve karar gerekli.');
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const job = (await jobRef.get()).data() ?? {};
    if (!isProductInstallJob(job) || text(job.acceptedProviderId) !== uid) {
      throw new HttpsError('permission-denied', 'Bu sipariş için yetkiniz yok.');
    }
    const stage = productOrderStage(job);
    if (decision === 'reschedule') return rescheduleAcceptedOrder(uid, jobId, job, text(request.data?.scheduledDate));
    if (decision === 'withdraw') {
      if (!canSellerWithdraw(stage)) throw new HttpsError('failed-precondition', 'Sipariş bu aşamada bırakılamaz.');
      const why = text(request.data?.reason).slice(0, 300);
      if (why.length < 5) throw new HttpsError('invalid-argument', 'Neden vazgeçtiğinizi kısaca yazın.');
      return cancelProductOrderWithRefund({
        jobId,
        actor: 'seller',
        actorUid: uid,
        reason: `seller_withdrew: ${why}`,
        sellerWithdrew: true,
      });
    }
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
        scheduled.getTime() > latestInstallMs(millis(order.createdAt) || now)) {
      throw new HttpsError('invalid-argument', 'Montaj tarihi, sipariş tarihinden en çok 30 gün sonrası olabilir.');
    }
    const ts = FieldValue().serverTimestamp();
    const scheduledAt = Timestamp.fromDate(scheduled);
    const requested = requestedSlotOf(job);
    const chosen = installSlotContaining(scheduled);
    const keepsRequested = requested != null && chosen != null &&
      chosen.date === requested.date && chosen.slotId === requested.slotId;
    if (chosen && !(await bookInstallSlot(uid, jobId, chosen))) {
      throw new HttpsError('failed-precondition', 'Bu saatte başka bir siparişiniz var. Başka bir saat seçin.');
    }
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
          // The seller has taken the order: the buyer's address opens now.
          addressLocked: false,
          fullAddressHidden: false,
          addressHiddenUntilPayment: false,
          productOrder: {
            stage: 'accepted',
            acceptedAt: ts,
            scheduledAt,
            ...(chosen ? { bookedSlot: { date: chosen.date, slotId: chosen.slotId } } : {}),
          },
          updatedAt: ts,
          lastStatusAt: ts,
        },
        { merge: true },
      );
      return true;
    });
    if (!applied) return { ok: true, idempotent: true };
    const dateText = scheduled.toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'medium', timeStyle: 'short' });
    if (requested && !keepsRequested) {
      await releaseInstallSlot(uid, jobId, requested).catch(() => undefined);
    }
    const changed = requested != null && !keepsRequested;
    const visit = visitWords(job);
    await createNotificationForUser(
      text(job.customerId),
      'paymentStatus',
      {
        title: changed ? `${visit.cap} tarihiniz değişti` : 'Siparişiniz onaylandı',
        body: changed
          ? `${text(job.title)}: usta siparişi onayladı ama ${visit.low} tarihini değiştirdi. Yeni tarih: ${dateText}. Uygun değilse bizi arayın: ${LegalCompanyConfig.supportPhoneDisplay}`
          : `${text(job.title)}: ${visit.low} ${dateText} için planlandı.`,
        relatedJobId: jobId,
        actionRoute: '/my_product_orders',
      },
      {
        smsOverride: smsPlain(
          changed
            ? `Cleanza: Usta ${visit.low} tarihini degistirdi. Yeni tarih: ${dateText}. Uygun degilse arayin: ${LegalCompanyConfig.supportPhoneDisplay}`
            : `Cleanza: Siparisiniz onaylandi. ${visit.cap}: ${dateText}.`,
        ),
      },
    ).catch(() => null);
    return { ok: true, idempotent: false };
  },
);

/** The seller moves the install time of an order they already accepted. */
async function rescheduleAcceptedOrder(
  uid: string,
  jobId: string,
  job: Record<string, unknown>,
  scheduledDate: string,
): Promise<{ ok: true; idempotent: boolean; reschedulesLeft: number }> {
  const jobRef = db().collection('jobs').doc(jobId);
  const scheduled = new Date(scheduledDate);
  const order = (job.productOrder ?? {}) as Record<string, unknown>;
  const refuse = (check: string): never => {
    if (check === 'limit') {
      throw new HttpsError(
        'failed-precondition',
        `Montaj tarihini en fazla ${MAX_SELLER_RESCHEDULES} kez değiştirebilirsiniz. Bizi arayın: ${LegalCompanyConfig.supportPhoneDisplay}`,
      );
    }
    if (check === 'date') {
      throw new HttpsError('invalid-argument', 'Montaj tarihi ileride olmalı ve sipariş tarihinden en çok 30 gün sonrası olabilir.');
    }
    throw new HttpsError('failed-precondition', 'Montaj tarihi bu aşamada değiştirilemez.');
  };
  const check = checkSellerReschedule({
    stage: productOrderStage(job),
    reschedulesUsed: Number(order.sellerRescheduleCount ?? 0),
    newAtMs: scheduled.getTime(),
    nowMs: Date.now(),
    orderedAtMs: millis(order.createdAt),
  });
  if (check !== 'ok') refuse(check);
  const previousAtMs = millis(order.scheduledAt);
  if (previousAtMs === scheduled.getTime()) {
    return { ok: true, idempotent: true, reschedulesLeft: MAX_SELLER_RESCHEDULES - Number(order.sellerRescheduleCount ?? 0) };
  }
  const previous = order.bookedSlot as { date: string; slotId: string } | undefined;
  const chosen = installSlotContaining(scheduled);
  const sameSlot = previous != null && chosen != null && previous.date === chosen.date && previous.slotId === chosen.slotId;
  if (chosen && !sameSlot && !(await bookInstallSlot(uid, jobId, chosen))) {
    throw new HttpsError('failed-precondition', 'Bu saatte başka bir siparişiniz var. Başka bir saat seçin.');
  }
  const ts = FieldValue().serverTimestamp();
  const scheduledAt = Timestamp.fromDate(scheduled);
  let used = 0;
  try {
    // Stage check and write in one transaction: a cancel at the same moment wins.
    used = await db().runTransaction(async (tx) => {
      const fresh = (await tx.get(jobRef)).data() ?? {};
      const freshOrder = (fresh.productOrder ?? {}) as Record<string, unknown>;
      const freshCheck = isCancelInProgress(fresh, Date.now())
        ? 'stage'
        : checkSellerReschedule({
            stage: productOrderStage(fresh),
            reschedulesUsed: Number(freshOrder.sellerRescheduleCount ?? 0),
            newAtMs: scheduled.getTime(),
            nowMs: Date.now(),
            orderedAtMs: millis(freshOrder.createdAt),
          });
      if (freshCheck !== 'ok') refuse(freshCheck);
      const next = Number(freshOrder.sellerRescheduleCount ?? 0) + 1;
      tx.set(
        jobRef,
        {
          scheduledDate: scheduledAt,
          productOrder: {
            scheduledAt,
            bookedSlot: chosen ? { date: chosen.date, slotId: chosen.slotId } : FieldValue().delete(),
            sellerRescheduleCount: next,
            sellerRescheduledAt: ts,
            // The new time gets its own "is it done?" check.
            overdueInstallAlerted: false,
          },
          updatedAt: ts,
        },
        { merge: true },
      );
      return next;
    });
  } catch (error) {
    if (chosen && !sameSlot) await releaseInstallSlot(uid, jobId, chosen).catch(() => undefined);
    throw error;
  }
  if (previous && !sameSlot) await releaseInstallSlot(uid, jobId, previous).catch(() => undefined);
  const title = text(job.title) || 'Ürün siparişi';
  const dateText = scheduled.toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'medium', timeStyle: 'short' });
  await db().collection('job_task_logs').add({
    jobId,
    event: 'product_order_rescheduled',
    actor: 'seller',
    previousAtMs,
    newAtMs: scheduled.getTime(),
    createdAt: ts,
  }).catch(() => undefined);
  await createNotificationForUser(
    text(job.customerId),
    'paymentStatus',
    {
      title: `${visitWords(job).cap} tarihiniz değişti`,
      body: `${title}: usta ${visitWords(job).low} tarihini değiştirdi. Yeni tarih: ${dateText}. Uygun değilse bizi arayın: ${LegalCompanyConfig.supportPhoneDisplay}`,
      relatedJobId: jobId,
      actionRoute: '/my_product_orders',
    },
    {
      notificationId: `${jobId}_product_rescheduled_${used}`,
      smsOverride: smsPlain(
        `Cleanza: Usta ${visitWords(job).low} tarihini degistirdi. Yeni tarih: ${dateText}. Uygun degilse arayin: ${LegalCompanyConfig.supportPhoneDisplay}`,
      ),
    },
  ).catch(() => null);
  return { ok: true, idempotent: false, reschedulesLeft: Math.max(0, MAX_SELLER_RESCHEDULES - used) };
}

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
    const pickup = installationMode(job) === 'none';
    const workflow = (job.workflow ?? {}) as Record<string, unknown>;
    const afterMedia = Array.isArray(workflow.afterMedia) ? [...(workflow.afterMedia as unknown[])] : [];
    afterMedia.push({ label: PRODUCT_INSTALLED_EVIDENCE_LABEL, url: photoUrl, uploadedBy: uid, uploadedAtMs: Date.now() });

    let testOtpFields: Record<string, unknown> = {};
    let otpState: Record<string, unknown> | null = null;
    if (job.isTestData === true) {
      testOtpFields = { testOtp: text(workflow.testOtp) || '123456' };
    } else {
      const otp = await generateAndSendJobOtp({
        scopeId: jobId,
        customerId,
        message: (code) =>
          `Cleanza: Urununuz ${pickup ? 'teslim edildi' : 'takildi'}. Onay kodunuz: ${code}. Memnunsaniz kodu ustaya verin; sorun varsa uygulamadan bildirin.`,
      });
      otpState = issuedOtpState(otp);
    }
    const ts = FieldValue().serverTimestamp();
    await db().runTransaction(async (tx) => {
      const fresh = (await tx.get(jobRef)).data() ?? {};
      if (!canMarkInstalled(productOrderStage(fresh)) || isCancelInProgress(fresh, Date.now())) {
        throw new HttpsError('failed-precondition', 'Sipariş bu aşamada güncellenemez.');
      }
      if (otpState) tx.set(otpStateRef(jobRef), otpState, { merge: true });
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
          ...testOtpFields,
          otpCodeHash: FieldValue().delete(),
        },
        productOrder: { stage: 'installed', installedAt: ts, autoConfirmRemindersSent: 0 },
        updatedAt: ts,
        lastStatusAt: ts,
      }, { merge: true });
    });
    await createNotificationForUser(customerId, 'jobStatusChanged', {
      title: pickup ? 'Ürününüz teslim edildi' : 'Ürününüz takıldı',
      body: `${pickup ? 'Teslim' : 'Montaj'} tamamlandı. Memnunsanız SMS ile gelen kodu ustaya verin; sorun varsa 3 gün içinde bildirin.`,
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
  const counted = await db().runTransaction(async (tx) => {
    const fresh = (await tx.get(jobRef)).data() ?? {};
    const order = (fresh.productOrder ?? {}) as Record<string, unknown>;
    if (order.salesCounted === true) return false;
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
    return true;
  });
  const sellerId = text(job.acceptedProviderId);
  if (!counted || !sellerId) return;
  await createNotificationForUser(sellerId, 'paymentStatus', {
    title: 'Faturanı yükle',
    body: `${text(job.title)}: sipariş tamamlandı. Müşterinin faturasını kesip PDF'ini siparişe yükle. Fatura bilgileri sipariş ekranında hazır.`,
    relatedJobId: jobId,
    actionRoute: '/provider_product_orders',
  }, {
    notificationId: `${sellerId}_product_invoice_due_${jobId}`,
    smsOverride: 'Cleanza: Siparis tamamlandi. Musterinin faturasini kesip uygulamadan yukleyin.',
  }).catch(() => null);
}

async function hasOpenProductIssue(jobId: string, job: Record<string, unknown>): Promise<boolean> {
  if (text(job.paymentStage) === 'dispute') return true;
  // Cayma bildirilmiş sipariş kendiliğinden tamamlanmaz, para satıcıya gitmez.
  if ((job.productOrder as Record<string, unknown> | undefined)?.withdrawal) return true;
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
        installedAtMs: autoConfirmClockStartMs(millis(order.installedAt), millis(order.scheduledAt)),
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
          title: installationMode(job) === 'none' ? 'Teslimi onaylar mısınız?' : 'Montajı onaylar mısınız?',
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

/** The seller has not answered a paid order yet: remind them (twice at most), and tell staff at the last one. */
async function remindSellerToRespond(jobId: string, job: Record<string, unknown>, nowMs: number): Promise<void> {
  const order = (job.productOrder ?? {}) as Record<string, unknown>;
  const action = resolveSellerReminder({
    paidAtMs: millis(order.paidAt),
    deadlineMs: millis(order.sellerDeadlineAt),
    nowMs,
    remindersSent: Number(order.sellerRemindersSent ?? 0),
  });
  const sellerId = text(job.acceptedProviderId);
  if (action === 'none' || !sellerId || isCancelInProgress(job, nowMs)) return;
  const title = text(job.title) || 'Ürün siparişi';
  const last = action === 'remind_2';
  // Marked first: a failed send is not repeated every half hour.
  await db().collection('jobs').doc(jobId).set({ productOrder: { sellerRemindersSent: last ? 2 : 1 } }, { merge: true });
  await createNotificationForUser(
    sellerId,
    'paymentStatus',
    {
      title: last ? 'Siparişin onay süresi doluyor' : 'Onay bekleyen siparişiniz var',
      body: last
        ? `${title}: onay süreniz dolmak üzere. Onaylamazsanız sipariş iptal edilir ve ücret müşteriye iade edilir.`
        : `${title}: müşteri ödemeyi yaptı, onayınızı bekliyor. Uygulamadan onaylayın ya da reddedin.`,
      relatedJobId: jobId,
      actionRoute: '/provider_product_orders',
    },
    {
      notificationId: `${jobId}_product_seller_${action}`,
      smsOverride: smsPlain(
        last
          ? `Cleanza: Siparisinizin (${title}) onay suresi doluyor. Uygulamadan onaylayin; onaylanmazsa iptal edilir.`
          : `Cleanza: Onay bekleyen siparisiniz var (${title}). Uygulamadan onaylayin.`,
      ),
    },
  );
  await pushSeller(
    sellerId,
    last ? 'Siparişin onay süresi doluyor' : 'Onay bekleyen siparişiniz var',
    last ? `${title}: onaylamazsanız sipariş iptal edilir.` : `${title}: müşteri ödemeyi yaptı, onayınızı bekliyor.`,
    jobId,
  );
  if (last) {
    await notifyStaffOfEvent('Usta siparişi henüz onaylamadı', title, { type: 'product_order', jobId }).catch(() => undefined);
  }
}

/** Accepted orders whose install time passed a day ago: one nudge to the seller, one alert to staff. */
async function alertOverdueInstalls(nowMs: number): Promise<number> {
  if (isQuietHourInIstanbul(nowMs)) return 0;
  const accepted = await db().collection('jobs').where('productOrder.stage', '==', 'accepted').limit(200).get();
  let alerted = 0;
  for (const doc of accepted.docs) {
    const job = doc.data() as Record<string, unknown>;
    const order = (job.productOrder ?? {}) as Record<string, unknown>;
    if (order.overdueInstallAlerted === true || !isInstallOverdue(millis(order.scheduledAt), nowMs)) continue;
    if (!isProductInstallJob(job) || isCancelInProgress(job, nowMs)) continue;
    try {
      await doc.ref.set({ productOrder: { overdueInstallAlerted: true } }, { merge: true });
      const title = text(job.title) || 'Ürün siparişi';
      const sellerId = text(job.acceptedProviderId);
      const visit = visitWords(job);
      const pickup = installationMode(job) === 'none';
      if (sellerId) {
        await createNotificationForUser(
          sellerId,
          'paymentStatus',
          {
            title: `${visit.cap} tamamlandı mı?`,
            body: `${title}: ${visit.low} tarihi geçti. Ürünü ${pickup ? 'teslim ettiyseniz' : 'taktıysanız'} fotoğrafını yükleyip siparişi tamamlayın; ${pickup ? 'edemediyseniz' : 'takamadıysanız'} bizi arayın: ${LegalCompanyConfig.supportPhoneDisplay}`,
            relatedJobId: doc.id,
            actionRoute: '/provider_product_orders',
          },
          { notificationId: `${doc.id}_product_install_overdue` },
        ).catch(() => null);
        await pushSeller(sellerId, `${visit.cap} tamamlandı mı?`, `${title}: ${visit.low} tarihi geçti. Fotoğrafı yükleyip siparişi tamamlayın.`, doc.id);
      }
      await notifyStaffOfEvent(`${visit.cap} tarihi geçti, sipariş tamamlanmadı`, title, { type: 'product_order', jobId: doc.id }).catch(() => undefined);
      alerted += 1;
    } catch (error) {
      console.error('PRODUCT_ORDER_OVERDUE_ALERT_FAILED', { jobId: doc.id, error });
    }
  }
  return alerted;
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
    if (!isSellerResponseExpired(millis(order.sellerDeadlineAt), nowMs)) {
      await remindSellerToRespond(doc.id, doc.data(), nowMs).catch((error) =>
        console.error('PRODUCT_ORDER_SELLER_REMINDER_FAILED', { jobId: doc.id, error }),
      );
      continue;
    }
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
    console.log('PRODUCT_ORDER_OVERDUE_INSTALLS', await alertOverdueInstalls(Date.now()).catch((error) => {
      console.error('PRODUCT_ORDER_OVERDUE_RUN_FAILED', { error });
      return 0;
    }));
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
