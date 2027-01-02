/**
 * Ordering at an usta's fixed price. Rules and texts: fixed_price_order_core.ts.
 *
 *   quote -> createCustomerJobRequest (same form, photo, address and legal steps
 *   as any job; prepareFixedPriceOrder locks the price) -> the usta says yes ->
 *   an ordinary pending offer -> acceptOfferForJob, checkout, closing, payout.
 *
 * No money moves before the usta's yes. `fixedPriceOrders/{jobId}` is server
 * only and holds what the usta is paid; the job carries the customer total.
 * Closed to customers until system_settings/fixedPrices has both `customerOpen`
 * and `orderOpen` (`orderTrialUids` names accounts that may try it before). From then on every district opens where an usta who can take
 * the order has priced it, in any province, also where `market_locations` is
 * still closed; `closedPlaces` and a category closed by hand stay closed.
 */
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { assertEnvironmentIsolation } from '../admin/admin_control_center';
import { canonicalProvince } from '../admin/tr_provinces';
import { separateBuyerOwnerUid } from '../identity/phone_identity_registry';
import { assertProviderCanSubmitOffer as assertPhoneVerifiedForOffer } from '../identity/phone_verification_core';
import { assertLegalRequirements, LegalProtectedAction } from '../legal/legal_acceptance_assert';
import { createNotificationForUser } from '../notifications/notification_engine';
import { NOTIFICATION_CHANNEL_SECRETS } from '../notifications/notification_secrets';
import { sendPushToUser } from '../notifications/push_provider';
import { notifyStaffOfEvent } from '../notifications/staff_alert';
import { calculateCleanzaPricing, pricingFieldsForCustomer, readProviderAmountFromOffer } from '../pricing/cleanza_pricing';
import { assertUserRateLimit, RATE_LIMITS } from '../security/abuse_rate_limit';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import { resolveCustomerJobCreateSandboxContext } from './customer_job_create_sandbox_context';
import { fixedPriceCustomerTotal, fixedPriceJobsFor, isStalePrice, livePrices, publicProviderName, timeMs } from './fixed_price_core';
import {
  checkFeeConsent,
  checkOrderAnswers,
  CUSTOMER_PAY_MS,
  DECLINE_REASONS,
  feeConsentFor,
  FIXED_PRICE_OFFER,
  FIXED_PRICE_ORDER_TEXTS as TEXTS,
  normalizeOrderItems,
  openOrderDistricts,
  orderDescription,
  OrderItem,
  orderJobIds,
  orderOptions,
  orderService,
  orderTitle,
  USTA_ANSWER_MS,
} from './fixed_price_order_core';
import { isCancelledJobStatus } from './job_cancelled_statuses';
import { productCity } from './product_order_core';
import { assertProviderCanSubmitOffer } from './provider_offer_eligibility';
import { resolveOfferEquipmentMatch } from './submit_provider_offer';

type Json = Record<string, unknown>;

export const FIXED_PRICE_ORDERS = 'fixedPriceOrders';
export const PROVIDER_ORDERS_ROUTE = '/provider_fixed_orders';
const PROVIDER_ORDERS_LINK = `https://cleanza-app-35ca2.web.app/#${PROVIDER_ORDERS_ROUTE}`;
/** waiting: for the usta; approved: for the customer's payment; the rest is over. */
const OPEN_ORDER_STATUSES = ['waiting', 'approved'];

const db = () => adminFirestore();
const jobRef = (jobId: string) => db().collection('jobs').doc(jobId);
const orderRef = (jobId: string) => db().collection(FIXED_PRICE_ORDERS).doc(jobId);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const numbers = (raw: unknown): Record<string, number> =>
  Object.fromEntries(Object.entries((raw ?? {}) as Json).filter((e): e is [string, number] => typeof e[1] === 'number'));

const read = async (collection: string, id: string): Promise<Json> =>
  (await db().collection(collection).doc(id).get()).data() ?? {};

/** Where and what this viewer can order from this usta; null while closed. */
export async function fixedPriceOrderOptions(params: { viewer: Json; viewerId: string; user: Json; saved: Json }) {
  const { viewer, viewerId, user, saved } = params;
  const settings = await read('system_settings', 'fixedPrices');
  const prices = livePrices(user, saved);
  const jobIds = fixedPriceJobsFor(user).map((job) => job.id).filter((id) => prices[id] !== undefined);
  const viewerIsTest = viewer.isTestAccount === true;
  if (viewerIsTest !== (user.isTestAccount === true) || isStalePrice(timeMs(saved.confirmedAt), Date.now())) return null;
  const districts = openOrderDistricts(
    settings,
    { id: viewerId, isTest: viewerIsTest },
    productCity(saved.city),
    Object.keys(numbers(saved.fees)),
  );
  return orderOptions({ districts, jobIds });
}

type Quote = { usta: Json; items: OrderItem[]; prices: Record<string, number>; fee: number; amount: number; total: number };

/** Checks everything that can stop an order, then prices it from the usta's saved list. */
async function quoteOrder(params: {
  customerId: string;
  customer: Json;
  providerId: string;
  /** The job's province; left out while only asking for the total. */
  city?: string;
  district: string;
  neighborhood: string;
  items: unknown;
  testRunId?: string;
}): Promise<Quote> {
  const { customerId, customer, providerId, district } = params;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(providerId)) throw new HttpsError('invalid-argument', 'Usta bilgisi gerekli.');
  const items = normalizeOrderItems(params.items);
  const [usta, saved] = await Promise.all([read('users', providerId), read('providerFixedPrices', providerId)]);
  const options = await fixedPriceOrderOptions({ viewer: customer, viewerId: customerId, user: usta, saved });
  if (!options) throw new HttpsError('failed-precondition', 'Hazır fiyattan sipariş henüz açık değil.');
  // District names repeat across provinces: the price counts only in its own.
  const city = productCity(saved.city);
  if ((params.city !== undefined && canonicalProvince(params.city) !== city) || !options.districts.includes(district)) {
    throw new HttpsError('failed-precondition', 'Bu ustadan bu ilçede sipariş verilemiyor.');
  }
  if (customerId && (providerId === customerId || (await separateBuyerOwnerUid(customerId)) === providerId)) {
    throw new HttpsError('failed-precondition', 'Kendi fiyatınızdan sipariş veremezsiniz.');
  }
  const orderable = new Set(options.jobs.map((job) => job.id));
  const prices = livePrices(usta, saved);
  const fees = numbers(saved.fees);
  const total = items.every(({ job }) => orderable.has(job.id))
    ? fixedPriceCustomerTotal({ prices, fees, jobIds: orderJobIds(items), district })
    : null;
  if (total === null) {
    throw new HttpsError('failed-precondition', 'Usta fiyat listesini değiştirdi. Sayfayı yenileyip tekrar seçin.');
  }
  await assertUstaCanTake(
    providerId,
    usta,
    askedJob(items, { city, district, neighborhood: params.neighborhood }, customer, params.testRunId),
  ).catch((error) => {
    if (!(error instanceof HttpsError)) throw error;
    // The gate speaks to the usta ("your IBAN is missing"); the customer only needs the outcome.
    console.warn('FIXED_PRICE_ORDER_USTA_NOT_READY', { providerId, reason: error.message });
    throw new HttpsError('failed-precondition', 'Bu usta şu an yeni iş alamıyor. Başka bir ustanın fiyatını seçebilirsiniz.');
  });
  const amount = orderJobIds(items).reduce((sum, id) => sum + prices[id], fees[district]);
  return { usta, items, prices, fee: fees[district], amount, total };
}

/** The job as the usta gate reads it, before there is one. */
function askedJob(items: readonly OrderItem[], place: Json, customer: Json, testRunId?: string): Json {
  return { ...jobService(items), title: orderTitle(items), ...place, isTestData: customer.isTestAccount === true, testRunId };
}

/** For the price comparison: could this usta take an order for the job right now? */
export async function ustaCanTakeOrder(params: {
  viewer: Json;
  viewerId: string;
  providerId: string;
  user: Json;
  jobId: string;
  city: string;
  district: string;
}): Promise<boolean> {
  const { viewer, viewerId, providerId, user, jobId, city, district } = params;
  const testRunId = resolveCustomerJobCreateSandboxContext(viewer, viewerId, {}).jobSandboxTestRunId;
  const items = normalizeOrderItems([{ jobId, quantity: 1 }]);
  return assertUstaCanTake(providerId, user, askedJob(items, { city, district, neighborhood: '' }, viewer, testRunId)).then(
    () => true,
    (error) => {
      if (!(error instanceof HttpsError)) console.error('FIXED_PRICE_CAN_ORDER_CHECK_FAILED', { providerId, error: String(error) });
      return false;
    },
  );
}

function jobService(items: readonly OrderItem[]): Json {
  const { serviceId, name } = orderService(items);
  return { serviceId, serviceName: name, serviceType: name, categoryId: serviceId, category: name, categoryName: name };
}

/** The normal offer gate, plus what would break the payment after the usta's yes. */
async function assertUstaCanTake(providerId: string, usta: Json, job: Json): Promise<void> {
  if (job.isTestData === true && usta.isTestAccount === true) {
    // A test usta has no training record and cannot open an iyzico account, so
    // the full gate would end every trial here. Only the server writes these
    // markers, and checkout has its own check: no payment starts from this.
    assertEnvironmentIsolation(usta, 'sandbox', text(job.testRunId));
    assertNotBusy(usta, text(job.id));
    return;
  }
  // The job is hidden from every usta, the chosen one is the exception.
  await assertProviderCanSubmitOffer({ providerId, provider: usta, job: { ...job, visibleToNormalProviders: true } });
  assertPayable(usta, await read('providerFinancePrivate', providerId), text(job.id));
}

function assertNotBusy(usta: Json, jobId: string): void {
  const active = text(usta.activeJobId);
  if (active && active !== jobId) {
    throw new HttpsError('failed-precondition', 'Devam eden bir işiniz var. Onu bitirince bu siparişi onaylayabilirsiniz.');
  }
}

function assertPayable(usta: Json, finance: Json, jobId: string): void {
  assertNotBusy(usta, jobId);
  if (usta.isTestAccount === true) return; // see assertUstaCanTake
  // Without an iyzico account the customer could not pay (seen 2026-10-03).
  if (!text(finance.subMerchantKey)) {
    throw new HttpsError('failed-precondition', 'Ödeme hesabınız hazır değil. Önce IBAN ve vergi bilgilerinizi tamamlayın.');
  }
}

export async function quoteFixedPriceOrderHandler(request: CallableRequest<Json>) {
  const uid = text(request.auth?.uid);
  if (uid) {
    await assertUserRateLimit({ subjectId: uid, action: 'quoteFixedPriceOrder', ...RATE_LIMITS.quoteFixedPriceOrder });
  }
  const data = request.data ?? {};
  const customer = uid ? await read('users', uid) : {};
  const quote = await quoteOrder({
    customerId: uid,
    customer,
    providerId: text(data.providerId),
    district: text(data.district),
    neighborhood: '',
    items: data.items,
    // The same test run the job itself will carry (undefined for real customers).
    testRunId: resolveCustomerJobCreateSandboxContext(customer, uid, {}).jobSandboxTestRunId,
  });
  return { total: quote.total, feeConsent: feeConsentFor(quote.fee) };
}

/**
 * Called by createCustomerJobRequest: re-checks the order on the server's own
 * data and returns the fields of the job and the server-only order record. The
 * caller writes both in one batch.
 */
export async function prepareFixedPriceOrder(params: {
  jobId: string;
  customerId: string;
  customer: Json;
  city: string;
  district: string;
  neighborhood: string;
  testRunId?: string;
  /** What staff set by hand in `market_locations` for the place; `false` keeps a category closed. */
  categoryOverrides?: Record<string, boolean>;
  /** `{ providerId, items, answers, seenTotal, feeConsent }` as the app sent it. */
  raw: unknown;
}): Promise<{ jobPatch: Json; order: Json }> {
  const { jobId, customerId, customer } = params;
  const raw = (params.raw ?? {}) as Json;
  const providerId = text(raw.providerId);
  const quote = await quoteOrder({ ...params, providerId, items: raw.items });
  const { items, prices, fee, amount, total } = quote;
  if (items.some(({ job }) => params.categoryOverrides?.[job.serviceId] === false)) {
    throw new HttpsError('failed-precondition', 'Bu hizmet bu ilçede şu an kapalı.');
  }
  const answers = checkOrderAnswers(items, raw.answers);
  if (raw.seenTotal !== total) {
    throw new HttpsError('failed-precondition', 'Usta fiyatını az önce değiştirdi. Geri dönüp yeni tutara bakın.');
  }
  const feeConsent = checkFeeConsent(fee, raw.feeConsent);
  const mine = await db().collection(FIXED_PRICE_ORDERS).where('customerId', '==', customerId).get();
  if (mine.docs.some((doc) => doc.data().providerId === providerId && OPEN_ORDER_STATUSES.includes(text(doc.data().status)))) {
    throw new HttpsError('failed-precondition', 'Bu ustaya verdiğiniz bir sipariş zaten açık. İşlerim bölümünden bakabilirsiniz.');
  }

  const title = orderTitle(items);
  const expiresAtMs = Date.now() + USTA_ANSWER_MS;
  const isTestData = customer.isTestAccount === true;
  const now = adminFieldValue().serverTimestamp();
  return {
    jobPatch: {
      ...jobService(items),
      title,
      description: orderDescription(items, answers),
      isEmergency: false,
      // Hidden from every usta: only the chosen one is asked, through the order record.
      visibleToNormalProviders: false,
      fixedPriceOrder: {
        status: 'waiting',
        providerId,
        providerName: publicProviderName(quote.usta),
        customerTotal: total,
      },
    },
    order: {
      jobId,
      customerId,
      providerId,
      status: 'waiting',
      title,
      city: params.city,
      district: params.district,
      neighborhood: params.neighborhood,
      items: items.map(({ job, quantity }) => ({ jobId: job.id, title: job.title, quantity, unitPrice: prices[job.id] })),
      answers,
      serviceFee: fee,
      feeConsent: feeConsent && { ...feeConsent, acceptedAt: now },
      providerAmount: amount,
      customerTotal: total,
      expiresAtMs,
      isTestData,
      createdAt: now,
      updatedAt: now,
    },
  };
}

type Copy = { title: string; body: string };

/** In the notification list, by e-mail and as a push; SMS only where `sms` is given. */
async function tell(uid: string, jobId: string, step: string, copy: Copy, options: { route: string; sms?: string; isTest: boolean }) {
  await createNotificationForUser(
    uid,
    // The event only picks the channel settings; the texts are ours.
    options.sms ? 'jobInvitation' : 'paymentStatus',
    { title: copy.title, body: copy.body, emailSubject: `Cleanza | ${copy.title}`, relatedJobId: jobId, actionRoute: options.route },
    {
      notificationId: `${uid}_fixedPriceOrder_${step}_${jobId}`,
      channelAllowlist: options.isTest ? ['inApp'] : options.sms ? ['inApp', 'email', 'sms'] : ['inApp', 'email'],
      ...(options.sms ? { smsOverride: options.sms } : {}),
    },
  ).catch((error) => console.error('FIXED_PRICE_ORDER_NOTIFY_FAILED', { jobId, step, error: String(error) }));
  await sendPushToUser(uid, copy.title, copy.body, { type: 'fixed_price_order', jobId }).catch((error) =>
    console.error('FIXED_PRICE_ORDER_PUSH_FAILED', { jobId, step, error: String(error) }),
  );
}

async function tellStaff(order: Json, title: string): Promise<void> {
  if (order.isTestData === true) return;
  await notifyStaffOfEvent(title, `${text(order.title)}, ${text(order.district)}. CRM > İşler bölümünden bakın.`, {
    type: 'fixed_price_order',
    jobId: text(order.jobId),
  }).catch((error) => console.error('FIXED_PRICE_ORDER_STAFF_ALERT_FAILED', { error: String(error) }));
}

/** From onJobCreated: the chosen usta and the team hear it, nobody else. */
export async function announceFixedPriceOrder(jobId: string): Promise<void> {
  const order = await read(FIXED_PRICE_ORDERS, jobId);
  if (order.status !== 'waiting') return;
  await tell(text(order.providerId), jobId, 'new', TEXTS.toUsta, {
    route: PROVIDER_ORDERS_ROUTE,
    sms: `${TEXTS.toUsta.sms} ${PROVIDER_ORDERS_LINK}`,
    isTest: order.isTestData === true,
  });
  await tellStaff(order, 'Hazır fiyattan sipariş geldi');
}

function requireUid(request: CallableRequest<Json>): string {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  return uid;
}

/** The usta's open orders. No customer name, phone or address: those open with the payment. */
export async function listMyFixedPriceOrdersHandler(request: CallableRequest<Json>) {
  const uid = requireUid(request);
  const snap = await db().collection(FIXED_PRICE_ORDERS).where('providerId', '==', uid).get();
  const now = Date.now();
  const open = snap.docs
    .map((doc) => doc.data() as Json)
    .filter((order) => OPEN_ORDER_STATUSES.includes(text(order.status)) && Number(order.expiresAtMs) > now)
    .sort((a, b) => Number(a.expiresAtMs) - Number(b.expiresAtMs));
  return {
    orders: open.map((order) => ({
      jobId: order.jobId,
      status: order.status,
      title: order.title,
      place: [order.neighborhood, order.district].map(text).filter(Boolean).join(', '),
      items: order.items,
      answers: order.answers,
      serviceFee: order.serviceFee,
      providerAmount: order.providerAmount,
      expiresAtMs: order.expiresAtMs,
    })),
    reasons: DECLINE_REASONS,
  };
}

const stillOpen = (job: Json | undefined, status: 'waiting' | 'approved'): boolean =>
  job !== undefined && !text(job.providerId) &&
  (status === 'waiting' ? ['open', 'waiting_offers'] : ['offer_received']).includes(text(job.status));

/** Ends an open order and its unpaid job. */
function closeJob(tx: FirebaseFirestore.Transaction, jobId: string, orderStatus: string, extra: Json = {}): void {
  const now = adminFieldValue().serverTimestamp();
  tx.update(orderRef(jobId), { status: orderStatus, ...extra, updatedAt: now });
  tx.update(jobRef(jobId), {
    status: 'cancelled',
    cancelledBy: 'system',
    cancellationSource: `fixed_price_${orderStatus}`,
    'fixedPriceOrder.status': orderStatus,
    lastStatusAt: now,
    updatedAt: now,
  });
}

/** The usta says yes (the customer can pay) or no (the order closes). */
export async function respondFixedPriceOrderHandler(request: CallableRequest<Json>) {
  const uid = requireUid(request);
  await assertUserRateLimit({ subjectId: uid, action: 'respondFixedPriceOrder', ...RATE_LIMITS.submitProviderOffer });
  const jobId = text(request.data?.jobId);
  const accept = request.data?.accept;
  const reason = text(request.data?.reason);
  if (!jobId || jobId.includes('/') || typeof accept !== 'boolean') throw new HttpsError('invalid-argument', 'Sipariş bilgisi gerekli.');
  if (!accept && !Object.prototype.hasOwnProperty.call(DECLINE_REASONS, reason)) {
    throw new HttpsError('invalid-argument', 'Neden alamadığınızı seçin.');
  }
  const mine = await read(FIXED_PRICE_ORDERS, jobId);
  if (mine.providerId !== uid) throw new HttpsError('permission-denied', 'Bu sipariş size ait değil.');

  if (accept) {
    await assertPhoneVerifiedForOffer(uid, request.auth?.token?.phone_number as string | undefined);
    const job = await read('jobs', jobId);
    await assertLegalRequirements({
      uid,
      actionKey: LegalProtectedAction.providerOfferSubmit,
      // No test run, as in submitProviderOffer: a test usta accepts the terms
      // under their own run id, not the customer's.
      isTestData: job.isTestData === true,
    });
    await assertUstaCanTake(uid, await read('users', uid), { ...job, id: jobId });
  }

  await db().runTransaction(async (tx) => {
    const [orderSnap, jobSnap, userSnap, financeSnap] = await Promise.all([
      tx.get(orderRef(jobId)),
      tx.get(jobRef(jobId)),
      tx.get(db().collection('users').doc(uid)),
      tx.get(db().collection('providerFinancePrivate').doc(uid)),
    ]);
    const order = (orderSnap.data() ?? {}) as Json;
    const job = jobSnap.data() as Json | undefined;
    if (order.status !== 'waiting' || !stillOpen(job, 'waiting') || Number(order.expiresAtMs) <= Date.now()) {
      throw new HttpsError('failed-precondition', 'Bu sipariş artık açık değil.');
    }
    if (!accept) return closeJob(tx, jobId, 'declined', { declineReason: reason });

    const usta = (userSnap.data() ?? {}) as Json;
    assertPayable(usta, (financeSnap.data() ?? {}) as Json, jobId);
    const pricing = calculateCleanzaPricing(Number(order.providerAmount), undefined, { isEmergency: false });
    if (pricing.customerTotal !== order.customerTotal) {
      throw new HttpsError('internal', 'Sipariş tutarı doğrulanamadı. Cleanza ekibine yazın.');
    }
    const now = adminFieldValue().serverTimestamp();
    const offer = db().collection('offers').doc();
    tx.set(offer, {
      jobId,
      providerId: uid,
      customerId: order.customerId,
      providerName: publicProviderName(usta),
      price: pricing.providerAmount,
      note: null,
      status: 'pending',
      offerType: FIXED_PRICE_OFFER,
      createdAt: now,
      updatedAt: now,
      ...pricingFieldsForCustomer(pricing),
      providerEquipped: resolveOfferEquipmentMatch(usta.equipmentCapabilities, job as Json),
      ...(usta.isTestAccount === true ? { isTestAccount: true } : {}),
    });
    tx.update(orderRef(jobId), {
      status: 'approved',
      offerId: offer.id,
      expiresAtMs: Date.now() + CUSTOMER_PAY_MS,
      updatedAt: now,
    });
    tx.update(jobRef(jobId), {
      status: 'offer_received',
      offerStatus: 'offers_received',
      offerCount: 1,
      'fixedPriceOrder.status': 'approved',
      lastStatusAt: now,
      updatedAt: now,
    });
  });

  // After a yes the customer hears it from onOfferCreated, like any offer.
  if (!accept) {
    await tell(text(mine.customerId), jobId, 'declined', reason === 'scope' ? TEXTS.outOfScope : TEXTS.declined, {
      route: '/job_detail',
      isTest: mine.isTestData === true,
    });
    await tellStaff(mine, `Usta siparişi almadı: ${DECLINE_REASONS[reason as keyof typeof DECLINE_REASONS]}`);
  }
  return { ok: true };
}

/**
 * For the checkout: false for an ordinary job. An order is paid only at the
 * amount the usta said yes to, whatever the offer document says by now.
 */
export async function assertFixedPriceOffer(jobId: string, offerId: string, offer: Json): Promise<boolean> {
  const order = await read(FIXED_PRICE_ORDERS, jobId);
  if (!order.jobId) return false;
  if (order.offerId !== offerId || !['approved', 'accepted'].includes(text(order.status))
    || readProviderAmountFromOffer(offer) !== order.providerAmount) {
    throw new HttpsError('failed-precondition', 'Sipariş tutarı doğrulanamadı. Cleanza ekibine yazın.');
  }
  return true;
}

/** From onJobStatusUpdated: the customer paid, or gave the order up. */
export async function settleFixedPriceOrder(jobId: string, job: Json): Promise<void> {
  const cancelled = isCancelledJobStatus(job.status);
  if (!cancelled && ['open', 'waiting_offers', 'offer_received'].includes(text(job.status))) return;
  const order = await db().runTransaction(async (tx) => {
    const current = ((await tx.get(orderRef(jobId))).data() ?? {}) as Json;
    if (!OPEN_ORDER_STATUSES.includes(text(current.status))) return null;
    tx.update(orderRef(jobId), {
      status: cancelled ? 'cancelled' : 'accepted',
      updatedAt: adminFieldValue().serverTimestamp(),
    });
    return current;
  });
  if (!order || !cancelled) return;
  await tell(text(order.providerId), jobId, 'cancelled', TEXTS.cancelledToUsta, {
    route: PROVIDER_ORDERS_ROUTE,
    isTest: order.isTestData === true,
  });
}

/** Closes orders the usta did not answer, the customer did not pay or the usta took back. */
export async function runFixedPriceOrderExpiry(nowMs: number): Promise<number> {
  const snap = await db().collection(FIXED_PRICE_ORDERS).where('status', 'in', OPEN_ORDER_STATUSES).get();
  let closed = 0;
  for (const doc of snap.docs) {
    const jobId = doc.id;
    try {
      const outcome = await db().runTransaction(async (tx) => {
        const order = ((await tx.get(orderRef(jobId))).data() ?? {}) as Json;
        const status = text(order.status);
        if (status !== 'waiting' && status !== 'approved') return null;
        const job = (await tx.get(jobRef(jobId))).data() as Json | undefined;
        const offerRef = status === 'approved' ? db().collection('offers').doc(text(order.offerId)) : null;
        const offer = offerRef ? (await tx.get(offerRef)).data() : null;
        const takenBack = offerRef !== null && offer?.status !== 'pending';
        if (!stillOpen(job, status)) return null;
        if (!takenBack && Number(order.expiresAtMs) > nowMs) return null;
        closeJob(tx, jobId, takenBack ? 'declined' : 'expired');
        if (offerRef && !takenBack) {
          tx.update(offerRef, { status: 'withdrawn', updatedAt: adminFieldValue().serverTimestamp() });
        }
        return { order, copy: takenBack ? TEXTS.declined : status === 'waiting' ? TEXTS.noAnswer : TEXTS.payTimeOver };
      });
      if (!outcome) continue;
      closed += 1;
      await tell(text(outcome.order.customerId), jobId, 'closed', outcome.copy, {
        route: '/job_detail',
        isTest: outcome.order.isTestData === true,
      });
      await tellStaff(outcome.order, `Hazır fiyat siparişi kapandı: ${outcome.copy.title}`);
    } catch (error) {
      // One broken order must not keep the others open.
      console.error('FIXED_PRICE_ORDER_EXPIRY_FAILED', { jobId, error: String(error) });
    }
  }
  return closed;
}

export const quoteFixedPriceOrder = onCall({ enforceAppCheck: true }, quoteFixedPriceOrderHandler);
export const listMyFixedPriceOrders = onCall({ enforceAppCheck: true }, listMyFixedPriceOrdersHandler);
export const respondFixedPriceOrder = onCall(
  { enforceAppCheck: true, secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  respondFixedPriceOrderHandler,
);
export const fixedPriceOrderExpiryCron = onSchedule(
  { schedule: 'every 60 minutes', timeZone: 'Europe/Istanbul', secrets: [...NOTIFICATION_CHANNEL_SECRETS] },
  async () => {
    const closed = await runFixedPriceOrderExpiry(Date.now());
    if (closed) console.log('FIXED_PRICE_ORDERS_CLOSED', { closed });
  },
);
