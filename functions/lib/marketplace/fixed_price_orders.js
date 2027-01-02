"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fixedPriceOrderExpiryCron = exports.respondFixedPriceOrder = exports.listMyFixedPriceOrders = exports.quoteFixedPriceOrder = exports.PROVIDER_ORDERS_ROUTE = exports.FIXED_PRICE_ORDERS = void 0;
exports.fixedPriceOrderOptions = fixedPriceOrderOptions;
exports.ustaCanTakeOrder = ustaCanTakeOrder;
exports.quoteFixedPriceOrderHandler = quoteFixedPriceOrderHandler;
exports.prepareFixedPriceOrder = prepareFixedPriceOrder;
exports.announceFixedPriceOrder = announceFixedPriceOrder;
exports.listMyFixedPriceOrdersHandler = listMyFixedPriceOrdersHandler;
exports.respondFixedPriceOrderHandler = respondFixedPriceOrderHandler;
exports.assertFixedPriceOffer = assertFixedPriceOffer;
exports.settleFixedPriceOrder = settleFixedPriceOrder;
exports.runFixedPriceOrderExpiry = runFixedPriceOrderExpiry;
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
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const admin_control_center_1 = require("../admin/admin_control_center");
const tr_provinces_1 = require("../admin/tr_provinces");
const phone_identity_registry_1 = require("../identity/phone_identity_registry");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const legal_acceptance_assert_1 = require("../legal/legal_acceptance_assert");
const notification_engine_1 = require("../notifications/notification_engine");
const notification_secrets_1 = require("../notifications/notification_secrets");
const push_provider_1 = require("../notifications/push_provider");
const staff_alert_1 = require("../notifications/staff_alert");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const customer_job_create_sandbox_context_1 = require("./customer_job_create_sandbox_context");
const fixed_price_core_1 = require("./fixed_price_core");
const fixed_price_order_core_1 = require("./fixed_price_order_core");
const job_cancelled_statuses_1 = require("./job_cancelled_statuses");
const product_order_core_1 = require("./product_order_core");
const provider_offer_eligibility_1 = require("./provider_offer_eligibility");
const submit_provider_offer_1 = require("./submit_provider_offer");
exports.FIXED_PRICE_ORDERS = 'fixedPriceOrders';
exports.PROVIDER_ORDERS_ROUTE = '/provider_fixed_orders';
const PROVIDER_ORDERS_LINK = `https://cleanza-app-35ca2.web.app/#${exports.PROVIDER_ORDERS_ROUTE}`;
/** waiting: for the usta; approved: for the customer's payment; the rest is over. */
const OPEN_ORDER_STATUSES = ['waiting', 'approved'];
const db = () => (0, admin_sdk_1.adminFirestore)();
const jobRef = (jobId) => db().collection('jobs').doc(jobId);
const orderRef = (jobId) => db().collection(exports.FIXED_PRICE_ORDERS).doc(jobId);
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const numbers = (raw) => Object.fromEntries(Object.entries((raw ?? {})).filter((e) => typeof e[1] === 'number'));
const read = async (collection, id) => (await db().collection(collection).doc(id).get()).data() ?? {};
/** Where and what this viewer can order from this usta; null while closed. */
async function fixedPriceOrderOptions(params) {
    const { viewer, viewerId, user, saved } = params;
    const settings = await read('system_settings', 'fixedPrices');
    const prices = (0, fixed_price_core_1.livePrices)(user, saved);
    const jobIds = (0, fixed_price_core_1.fixedPriceJobsFor)(user).map((job) => job.id).filter((id) => prices[id] !== undefined);
    const viewerIsTest = viewer.isTestAccount === true;
    if (viewerIsTest !== (user.isTestAccount === true) || (0, fixed_price_core_1.isStalePrice)((0, fixed_price_core_1.timeMs)(saved.confirmedAt), Date.now()))
        return null;
    const districts = (0, fixed_price_order_core_1.openOrderDistricts)(settings, { id: viewerId, isTest: viewerIsTest }, (0, product_order_core_1.productCity)(saved.city), Object.keys(numbers(saved.fees)));
    return (0, fixed_price_order_core_1.orderOptions)({ districts, jobIds });
}
/** Checks everything that can stop an order, then prices it from the usta's saved list. */
async function quoteOrder(params) {
    const { customerId, customer, providerId, district } = params;
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(providerId))
        throw new https_1.HttpsError('invalid-argument', 'Usta bilgisi gerekli.');
    const items = (0, fixed_price_order_core_1.normalizeOrderItems)(params.items);
    const [usta, saved] = await Promise.all([read('users', providerId), read('providerFixedPrices', providerId)]);
    const options = await fixedPriceOrderOptions({ viewer: customer, viewerId: customerId, user: usta, saved });
    if (!options)
        throw new https_1.HttpsError('failed-precondition', 'Hazır fiyattan sipariş henüz açık değil.');
    // District names repeat across provinces: the price counts only in its own.
    const city = (0, product_order_core_1.productCity)(saved.city);
    if ((params.city !== undefined && (0, tr_provinces_1.canonicalProvince)(params.city) !== city) || !options.districts.includes(district)) {
        throw new https_1.HttpsError('failed-precondition', 'Bu ustadan bu ilçede sipariş verilemiyor.');
    }
    if (customerId && (providerId === customerId || (await (0, phone_identity_registry_1.separateBuyerOwnerUid)(customerId)) === providerId)) {
        throw new https_1.HttpsError('failed-precondition', 'Kendi fiyatınızdan sipariş veremezsiniz.');
    }
    const orderable = new Set(options.jobs.map((job) => job.id));
    const prices = (0, fixed_price_core_1.livePrices)(usta, saved);
    const fees = numbers(saved.fees);
    const total = items.every(({ job }) => orderable.has(job.id))
        ? (0, fixed_price_core_1.fixedPriceCustomerTotal)({ prices, fees, jobIds: (0, fixed_price_order_core_1.orderJobIds)(items), district })
        : null;
    if (total === null) {
        throw new https_1.HttpsError('failed-precondition', 'Usta fiyat listesini değiştirdi. Sayfayı yenileyip tekrar seçin.');
    }
    await assertUstaCanTake(providerId, usta, askedJob(items, { city, district, neighborhood: params.neighborhood }, customer, params.testRunId)).catch((error) => {
        if (!(error instanceof https_1.HttpsError))
            throw error;
        // The gate speaks to the usta ("your IBAN is missing"); the customer only needs the outcome.
        console.warn('FIXED_PRICE_ORDER_USTA_NOT_READY', { providerId, reason: error.message });
        throw new https_1.HttpsError('failed-precondition', 'Bu usta şu an yeni iş alamıyor. Başka bir ustanın fiyatını seçebilirsiniz.');
    });
    const amount = (0, fixed_price_order_core_1.orderJobIds)(items).reduce((sum, id) => sum + prices[id], fees[district]);
    return { usta, items, prices, fee: fees[district], amount, total };
}
/** The job as the usta gate reads it, before there is one. */
function askedJob(items, place, customer, testRunId) {
    return { ...jobService(items), title: (0, fixed_price_order_core_1.orderTitle)(items), ...place, isTestData: customer.isTestAccount === true, testRunId };
}
/** For the price comparison: could this usta take an order for the job right now? */
async function ustaCanTakeOrder(params) {
    const { viewer, viewerId, providerId, user, jobId, city, district } = params;
    const testRunId = (0, customer_job_create_sandbox_context_1.resolveCustomerJobCreateSandboxContext)(viewer, viewerId, {}).jobSandboxTestRunId;
    const items = (0, fixed_price_order_core_1.normalizeOrderItems)([{ jobId, quantity: 1 }]);
    return assertUstaCanTake(providerId, user, askedJob(items, { city, district, neighborhood: '' }, viewer, testRunId)).then(() => true, (error) => {
        if (!(error instanceof https_1.HttpsError))
            console.error('FIXED_PRICE_CAN_ORDER_CHECK_FAILED', { providerId, error: String(error) });
        return false;
    });
}
function jobService(items) {
    const { serviceId, name } = (0, fixed_price_order_core_1.orderService)(items);
    return { serviceId, serviceName: name, serviceType: name, categoryId: serviceId, category: name, categoryName: name };
}
/** The normal offer gate, plus what would break the payment after the usta's yes. */
async function assertUstaCanTake(providerId, usta, job) {
    if (job.isTestData === true && usta.isTestAccount === true) {
        // A test usta has no training record and cannot open an iyzico account, so
        // the full gate would end every trial here. Only the server writes these
        // markers, and checkout has its own check: no payment starts from this.
        (0, admin_control_center_1.assertEnvironmentIsolation)(usta, 'sandbox', text(job.testRunId));
        assertNotBusy(usta, text(job.id));
        return;
    }
    // The job is hidden from every usta, the chosen one is the exception.
    await (0, provider_offer_eligibility_1.assertProviderCanSubmitOffer)({ providerId, provider: usta, job: { ...job, visibleToNormalProviders: true } });
    assertPayable(usta, await read('providerFinancePrivate', providerId), text(job.id));
}
function assertNotBusy(usta, jobId) {
    const active = text(usta.activeJobId);
    if (active && active !== jobId) {
        throw new https_1.HttpsError('failed-precondition', 'Devam eden bir işiniz var. Onu bitirince bu siparişi onaylayabilirsiniz.');
    }
}
function assertPayable(usta, finance, jobId) {
    assertNotBusy(usta, jobId);
    if (usta.isTestAccount === true)
        return; // see assertUstaCanTake
    // Without an iyzico account the customer could not pay (seen 2026-10-03).
    if (!text(finance.subMerchantKey)) {
        throw new https_1.HttpsError('failed-precondition', 'Ödeme hesabınız hazır değil. Önce IBAN ve vergi bilgilerinizi tamamlayın.');
    }
}
async function quoteFixedPriceOrderHandler(request) {
    const uid = text(request.auth?.uid);
    if (uid) {
        await (0, abuse_rate_limit_1.assertUserRateLimit)({ subjectId: uid, action: 'quoteFixedPriceOrder', ...abuse_rate_limit_1.RATE_LIMITS.quoteFixedPriceOrder });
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
        testRunId: (0, customer_job_create_sandbox_context_1.resolveCustomerJobCreateSandboxContext)(customer, uid, {}).jobSandboxTestRunId,
    });
    return { total: quote.total, feeConsent: (0, fixed_price_order_core_1.feeConsentFor)(quote.fee) };
}
/**
 * Called by createCustomerJobRequest: re-checks the order on the server's own
 * data and returns the fields of the job and the server-only order record. The
 * caller writes both in one batch.
 */
async function prepareFixedPriceOrder(params) {
    const { jobId, customerId, customer } = params;
    const raw = (params.raw ?? {});
    const providerId = text(raw.providerId);
    const quote = await quoteOrder({ ...params, providerId, items: raw.items });
    const { items, prices, fee, amount, total } = quote;
    if (items.some(({ job }) => params.categoryOverrides?.[job.serviceId] === false)) {
        throw new https_1.HttpsError('failed-precondition', 'Bu hizmet bu ilçede şu an kapalı.');
    }
    const answers = (0, fixed_price_order_core_1.checkOrderAnswers)(items, raw.answers);
    if (raw.seenTotal !== total) {
        throw new https_1.HttpsError('failed-precondition', 'Usta fiyatını az önce değiştirdi. Geri dönüp yeni tutara bakın.');
    }
    const feeConsent = (0, fixed_price_order_core_1.checkFeeConsent)(fee, raw.feeConsent);
    const mine = await db().collection(exports.FIXED_PRICE_ORDERS).where('customerId', '==', customerId).get();
    if (mine.docs.some((doc) => doc.data().providerId === providerId && OPEN_ORDER_STATUSES.includes(text(doc.data().status)))) {
        throw new https_1.HttpsError('failed-precondition', 'Bu ustaya verdiğiniz bir sipariş zaten açık. İşlerim bölümünden bakabilirsiniz.');
    }
    const title = (0, fixed_price_order_core_1.orderTitle)(items);
    const expiresAtMs = Date.now() + fixed_price_order_core_1.USTA_ANSWER_MS;
    const isTestData = customer.isTestAccount === true;
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    return {
        jobPatch: {
            ...jobService(items),
            title,
            description: (0, fixed_price_order_core_1.orderDescription)(items, answers),
            isEmergency: false,
            // Hidden from every usta: only the chosen one is asked, through the order record.
            visibleToNormalProviders: false,
            fixedPriceOrder: {
                status: 'waiting',
                providerId,
                providerName: (0, fixed_price_core_1.publicProviderName)(quote.usta),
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
/** In the notification list, by e-mail and as a push; SMS only where `sms` is given. */
async function tell(uid, jobId, step, copy, options) {
    await (0, notification_engine_1.createNotificationForUser)(uid, 
    // The event only picks the channel settings; the texts are ours.
    options.sms ? 'jobInvitation' : 'paymentStatus', { title: copy.title, body: copy.body, emailSubject: `Cleanza | ${copy.title}`, relatedJobId: jobId, actionRoute: options.route }, {
        notificationId: `${uid}_fixedPriceOrder_${step}_${jobId}`,
        channelAllowlist: options.isTest ? ['inApp'] : options.sms ? ['inApp', 'email', 'sms'] : ['inApp', 'email'],
        ...(options.sms ? { smsOverride: options.sms } : {}),
    }).catch((error) => console.error('FIXED_PRICE_ORDER_NOTIFY_FAILED', { jobId, step, error: String(error) }));
    await (0, push_provider_1.sendPushToUser)(uid, copy.title, copy.body, { type: 'fixed_price_order', jobId }).catch((error) => console.error('FIXED_PRICE_ORDER_PUSH_FAILED', { jobId, step, error: String(error) }));
}
async function tellStaff(order, title) {
    if (order.isTestData === true)
        return;
    await (0, staff_alert_1.notifyStaffOfEvent)(title, `${text(order.title)}, ${text(order.district)}. CRM > İşler bölümünden bakın.`, {
        type: 'fixed_price_order',
        jobId: text(order.jobId),
    }).catch((error) => console.error('FIXED_PRICE_ORDER_STAFF_ALERT_FAILED', { error: String(error) }));
}
/** From onJobCreated: the chosen usta and the team hear it, nobody else. */
async function announceFixedPriceOrder(jobId) {
    const order = await read(exports.FIXED_PRICE_ORDERS, jobId);
    if (order.status !== 'waiting')
        return;
    await tell(text(order.providerId), jobId, 'new', fixed_price_order_core_1.FIXED_PRICE_ORDER_TEXTS.toUsta, {
        route: exports.PROVIDER_ORDERS_ROUTE,
        sms: `${fixed_price_order_core_1.FIXED_PRICE_ORDER_TEXTS.toUsta.sms} ${PROVIDER_ORDERS_LINK}`,
        isTest: order.isTestData === true,
    });
    await tellStaff(order, 'Hazır fiyattan sipariş geldi');
}
function requireUid(request) {
    const uid = text(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    return uid;
}
/** The usta's open orders. No customer name, phone or address: those open with the payment. */
async function listMyFixedPriceOrdersHandler(request) {
    const uid = requireUid(request);
    const snap = await db().collection(exports.FIXED_PRICE_ORDERS).where('providerId', '==', uid).get();
    const now = Date.now();
    const open = snap.docs
        .map((doc) => doc.data())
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
        reasons: fixed_price_order_core_1.DECLINE_REASONS,
    };
}
const stillOpen = (job, status) => job !== undefined && !text(job.providerId) &&
    (status === 'waiting' ? ['open', 'waiting_offers'] : ['offer_received']).includes(text(job.status));
/** Ends an open order and its unpaid job. */
function closeJob(tx, jobId, orderStatus, extra = {}) {
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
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
async function respondFixedPriceOrderHandler(request) {
    const uid = requireUid(request);
    await (0, abuse_rate_limit_1.assertUserRateLimit)({ subjectId: uid, action: 'respondFixedPriceOrder', ...abuse_rate_limit_1.RATE_LIMITS.submitProviderOffer });
    const jobId = text(request.data?.jobId);
    const accept = request.data?.accept;
    const reason = text(request.data?.reason);
    if (!jobId || jobId.includes('/') || typeof accept !== 'boolean')
        throw new https_1.HttpsError('invalid-argument', 'Sipariş bilgisi gerekli.');
    if (!accept && !Object.prototype.hasOwnProperty.call(fixed_price_order_core_1.DECLINE_REASONS, reason)) {
        throw new https_1.HttpsError('invalid-argument', 'Neden alamadığınızı seçin.');
    }
    const mine = await read(exports.FIXED_PRICE_ORDERS, jobId);
    if (mine.providerId !== uid)
        throw new https_1.HttpsError('permission-denied', 'Bu sipariş size ait değil.');
    if (accept) {
        await (0, phone_verification_core_1.assertProviderCanSubmitOffer)(uid, request.auth?.token?.phone_number);
        const job = await read('jobs', jobId);
        await (0, legal_acceptance_assert_1.assertLegalRequirements)({
            uid,
            actionKey: legal_acceptance_assert_1.LegalProtectedAction.providerOfferSubmit,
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
        const order = (orderSnap.data() ?? {});
        const job = jobSnap.data();
        if (order.status !== 'waiting' || !stillOpen(job, 'waiting') || Number(order.expiresAtMs) <= Date.now()) {
            throw new https_1.HttpsError('failed-precondition', 'Bu sipariş artık açık değil.');
        }
        if (!accept)
            return closeJob(tx, jobId, 'declined', { declineReason: reason });
        const usta = (userSnap.data() ?? {});
        assertPayable(usta, (financeSnap.data() ?? {}), jobId);
        const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(Number(order.providerAmount), undefined, { isEmergency: false });
        if (pricing.customerTotal !== order.customerTotal) {
            throw new https_1.HttpsError('internal', 'Sipariş tutarı doğrulanamadı. Cleanza ekibine yazın.');
        }
        const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
        const offer = db().collection('offers').doc();
        tx.set(offer, {
            jobId,
            providerId: uid,
            customerId: order.customerId,
            providerName: (0, fixed_price_core_1.publicProviderName)(usta),
            price: pricing.providerAmount,
            note: null,
            status: 'pending',
            offerType: fixed_price_order_core_1.FIXED_PRICE_OFFER,
            createdAt: now,
            updatedAt: now,
            ...(0, cleanza_pricing_1.pricingFieldsForCustomer)(pricing),
            providerEquipped: (0, submit_provider_offer_1.resolveOfferEquipmentMatch)(usta.equipmentCapabilities, job),
            ...(usta.isTestAccount === true ? { isTestAccount: true } : {}),
        });
        tx.update(orderRef(jobId), {
            status: 'approved',
            offerId: offer.id,
            expiresAtMs: Date.now() + fixed_price_order_core_1.CUSTOMER_PAY_MS,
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
        await tell(text(mine.customerId), jobId, 'declined', reason === 'scope' ? fixed_price_order_core_1.FIXED_PRICE_ORDER_TEXTS.outOfScope : fixed_price_order_core_1.FIXED_PRICE_ORDER_TEXTS.declined, {
            route: '/job_detail',
            isTest: mine.isTestData === true,
        });
        await tellStaff(mine, `Usta siparişi almadı: ${fixed_price_order_core_1.DECLINE_REASONS[reason]}`);
    }
    return { ok: true };
}
/**
 * For the checkout: false for an ordinary job. An order is paid only at the
 * amount the usta said yes to, whatever the offer document says by now.
 */
async function assertFixedPriceOffer(jobId, offerId, offer) {
    const order = await read(exports.FIXED_PRICE_ORDERS, jobId);
    if (!order.jobId)
        return false;
    if (order.offerId !== offerId || !['approved', 'accepted'].includes(text(order.status))
        || (0, cleanza_pricing_1.readProviderAmountFromOffer)(offer) !== order.providerAmount) {
        throw new https_1.HttpsError('failed-precondition', 'Sipariş tutarı doğrulanamadı. Cleanza ekibine yazın.');
    }
    return true;
}
/** From onJobStatusUpdated: the customer paid, or gave the order up. */
async function settleFixedPriceOrder(jobId, job) {
    const cancelled = (0, job_cancelled_statuses_1.isCancelledJobStatus)(job.status);
    if (!cancelled && ['open', 'waiting_offers', 'offer_received'].includes(text(job.status)))
        return;
    const order = await db().runTransaction(async (tx) => {
        const current = ((await tx.get(orderRef(jobId))).data() ?? {});
        if (!OPEN_ORDER_STATUSES.includes(text(current.status)))
            return null;
        tx.update(orderRef(jobId), {
            status: cancelled ? 'cancelled' : 'accepted',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
        return current;
    });
    if (!order || !cancelled)
        return;
    await tell(text(order.providerId), jobId, 'cancelled', fixed_price_order_core_1.FIXED_PRICE_ORDER_TEXTS.cancelledToUsta, {
        route: exports.PROVIDER_ORDERS_ROUTE,
        isTest: order.isTestData === true,
    });
}
/** Closes orders the usta did not answer, the customer did not pay or the usta took back. */
async function runFixedPriceOrderExpiry(nowMs) {
    const snap = await db().collection(exports.FIXED_PRICE_ORDERS).where('status', 'in', OPEN_ORDER_STATUSES).get();
    let closed = 0;
    for (const doc of snap.docs) {
        const jobId = doc.id;
        try {
            const outcome = await db().runTransaction(async (tx) => {
                const order = ((await tx.get(orderRef(jobId))).data() ?? {});
                const status = text(order.status);
                if (status !== 'waiting' && status !== 'approved')
                    return null;
                const job = (await tx.get(jobRef(jobId))).data();
                const offerRef = status === 'approved' ? db().collection('offers').doc(text(order.offerId)) : null;
                const offer = offerRef ? (await tx.get(offerRef)).data() : null;
                const takenBack = offerRef !== null && offer?.status !== 'pending';
                if (!stillOpen(job, status))
                    return null;
                if (!takenBack && Number(order.expiresAtMs) > nowMs)
                    return null;
                closeJob(tx, jobId, takenBack ? 'declined' : 'expired');
                if (offerRef && !takenBack) {
                    tx.update(offerRef, { status: 'withdrawn', updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp() });
                }
                return { order, copy: takenBack ? fixed_price_order_core_1.FIXED_PRICE_ORDER_TEXTS.declined : status === 'waiting' ? fixed_price_order_core_1.FIXED_PRICE_ORDER_TEXTS.noAnswer : fixed_price_order_core_1.FIXED_PRICE_ORDER_TEXTS.payTimeOver };
            });
            if (!outcome)
                continue;
            closed += 1;
            await tell(text(outcome.order.customerId), jobId, 'closed', outcome.copy, {
                route: '/job_detail',
                isTest: outcome.order.isTestData === true,
            });
            await tellStaff(outcome.order, `Hazır fiyat siparişi kapandı: ${outcome.copy.title}`);
        }
        catch (error) {
            // One broken order must not keep the others open.
            console.error('FIXED_PRICE_ORDER_EXPIRY_FAILED', { jobId, error: String(error) });
        }
    }
    return closed;
}
exports.quoteFixedPriceOrder = (0, https_1.onCall)({ enforceAppCheck: true }, quoteFixedPriceOrderHandler);
exports.listMyFixedPriceOrders = (0, https_1.onCall)({ enforceAppCheck: true }, listMyFixedPriceOrdersHandler);
exports.respondFixedPriceOrder = (0, https_1.onCall)({ enforceAppCheck: true, secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, respondFixedPriceOrderHandler);
exports.fixedPriceOrderExpiryCron = (0, scheduler_1.onSchedule)({ schedule: 'every 60 minutes', timeZone: 'Europe/Istanbul', secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async () => {
    const closed = await runFixedPriceOrderExpiry(Date.now());
    if (closed)
        console.log('FIXED_PRICE_ORDERS_CLOSED', { closed });
});
