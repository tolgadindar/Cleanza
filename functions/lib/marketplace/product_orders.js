"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.autoConfirmProductOrders = exports.expireProductOrders = exports.markProductInstalled = exports.respondProductOrder = exports.cancelProductOrder = exports.createProductOrder = exports.quoteProductOrder = void 0;
exports.sellerCanSell = sellerCanSell;
exports.loadOrderQuote = loadOrderQuote;
exports.markProductOrderPaid = markProductOrderPaid;
exports.cancelProductOrderWithRefund = cancelProductOrderWithRefund;
exports.recordProductOrderCompletion = recordProductOrderCompletion;
exports.runAutoConfirmProductOrders = runAutoConfirmProductOrders;
exports.runExpireProductOrders = runExpireProductOrders;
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
const https_1 = require("firebase-functions/v2/https");
const callable_regions_1 = require("../config/callable_regions");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firestore_1 = require("firebase-admin/firestore");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const finance_config_1 = require("../pricing/finance_config");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const notification_engine_1 = require("../notifications/notification_engine");
const notification_secrets_1 = require("../notifications/notification_secrets");
const staff_alert_1 = require("../notifications/staff_alert");
const push_provider_1 = require("../notifications/push_provider");
const iyzico_config_1 = require("../payments/iyzico_config");
const iyzico_reversal_1 = require("../payments/iyzico_reversal");
const iyzico_release_1 = require("../payments/iyzico_release");
const provider_finance_private_1 = require("../payments/provider_finance_private");
const regulated_work_gate_1 = require("./regulated_work_gate");
const dispute_release_holds_1 = require("./dispute_release_holds");
const job_otp_delivery_1 = require("./job_otp_delivery");
const phase10_closure_1 = require("./phase10_closure");
const customer_job_create_sandbox_context_1 = require("./customer_job_create_sandbox_context");
const legal_company_config_1 = require("../config/legal_company_config");
const phone_identity_registry_1 = require("../identity/phone_identity_registry");
const product_install_slots_1 = require("./product_install_slots");
const product_order_core_1 = require("./product_order_core");
const product_installation_1 = require("./product_installation");
const product_order_info_email_1 = require("./product_order_info_email");
const db = () => (0, admin_sdk_1.adminFirestore)();
const FieldValue = () => (0, admin_sdk_1.adminFieldValue)();
function text(value) {
    return String(value ?? '').trim();
}
/** Turkish letters would split an SMS into several messages. */
function smsPlain(value) {
    return value
        .replace(/ı/g, 'i')
        .replace(/İ/g, 'I')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/–/g, '-');
}
/** The visit is an installation, or a handover when the buyer took the product alone. */
function visitWords(job) {
    return (0, product_installation_1.installationMode)(job) === 'none' ? { cap: 'Teslim', low: 'teslim' } : { cap: 'Montaj', low: 'montaj' };
}
/**
 * A phone push to the seller about one order. The notification engine only
 * writes the in-app bell, the e-mail and the SMS, so without this a seller
 * with the app closed heard about a paid order by SMS alone. `jobId` in the
 * data opens the order when the push is tapped. Never throws.
 */
async function pushSeller(sellerId, title, body, jobId) {
    if (!sellerId)
        return;
    await (0, push_provider_1.sendPushToUser)(sellerId, title, body, { jobId, type: 'product_order' }).catch((error) => console.error('PRODUCT_ORDER_SELLER_PUSH_FAILED', { jobId, error }));
}
function requireUid(request) {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    return uid;
}
function millis(value) {
    const v = value;
    return v?.toMillis?.() ?? 0;
}
/** Açık pazaryeri: onaylı usta satıcıdır (bkz. productSellerAllowed). */
async function sellerCanSell(sellerId) {
    const [capSnap, userSnap] = await Promise.all([
        db().collection('providerCapabilities').doc(`${sellerId}_${product_order_core_1.PRODUCT_SELLER_CAPABILITY}`).get(),
        db().collection('users').doc(sellerId).get(),
    ]);
    return (0, product_order_core_1.productSellerAllowed)((userSnap.data() ?? {}), capSnap.exists ? text(capSnap.data()?.status) : null).ok;
}
function parseItems(raw) {
    if (!Array.isArray(raw) || raw.length === 0 || raw.length > product_order_core_1.MAX_ORDER_LINES) {
        throw new https_1.HttpsError('invalid-argument', 'Sepet geçersiz.');
    }
    const seen = new Set();
    return raw.map((item) => {
        const listingId = text(item?.listingId);
        if (!listingId || seen.has(listingId)) {
            throw new https_1.HttpsError('invalid-argument', 'Sepette geçersiz ürün var.');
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
async function loadOrderQuote(params) {
    const { sellerId, items, district } = params;
    if (!sellerId)
        throw new https_1.HttpsError('invalid-argument', 'Satıcı bilgisi gerekli.');
    if (!district || district.length > 60) {
        throw new https_1.HttpsError('invalid-argument', 'İlçe seçin.');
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
    const city = (0, product_order_core_1.productCity)(listingSnaps[0]?.data()?.city);
    if (!(0, product_order_core_1.productDistricts)(city).includes(district)) {
        throw new https_1.HttpsError('invalid-argument', 'İlçe seçin.');
    }
    const lines = items.map((item, index) => {
        const listingSnap = listingSnaps[index];
        const listing = listingSnap.data() ?? {};
        const sellerPrivate = privateSnaps[index].data() ?? {};
        if (!listingSnap.exists || text(listing.status) !== 'active') {
            throw new https_1.HttpsError('failed-precondition', 'Sepetteki bir ürün artık satışta değil.');
        }
        if (text(listing.providerId) !== sellerId) {
            throw new https_1.HttpsError('failed-precondition', 'Sepette yalnız tek satıcının ürünleri olabilir.');
        }
        if (listing.inStock === false) {
            throw new https_1.HttpsError('failed-precondition', `${text(listing.title)} stokta yok.`);
        }
        if ((0, product_order_core_1.productCity)(listing.city) !== city) {
            throw new https_1.HttpsError('failed-precondition', 'Sepetteki ürünler aynı ilde satışta olmalı.');
        }
        if ((listing.isTestData === true) !== params.customerIsTest) {
            throw new https_1.HttpsError('failed-precondition', 'Ürün bu hesap için satışta değil.');
        }
        const images = Array.isArray(listing.images) ? listing.images : [];
        return {
            listingId: item.listingId,
            title: text(listing.title),
            productType: (0, product_order_core_1.listingProductType)(listing),
            condition: (0, product_order_core_1.listingCondition)(listing),
            warrantyMonths: (0, product_order_core_1.listingCondition)(listing) === 'used'
                ? Number(listing.usedDetails?.warrantyMonths ?? 0) || null
                : null,
            imageUrl: text(images[0]),
            quantity: item.quantity,
            productPrice: Number(sellerPrivate.productPrice ?? NaN),
            extraInstallFee: Number(sellerPrivate.extraInstallFee ?? 0),
        };
    });
    for (const line of lines) {
        if (!(line.productPrice > 0)) {
            throw new https_1.HttpsError('failed-precondition', 'Ürün fiyatı bulunamadı.');
        }
    }
    const fees = (zoneSnap.data()?.fees ?? {});
    const zoneFee = Number(fees[district] ?? 0);
    const config = await (0, finance_config_1.readFinanceConfig)();
    const quote = (0, product_order_core_1.computeProductOrderQuote)({ lines, zoneFee, config });
    const singleRateTotal = (0, cleanza_pricing_1.calculateCleanzaPricing)(quote.providerAmount, config, { itemCount: 1 }).customerTotal;
    return { quote, singleRateTotal, city };
}
async function readCustomer(uid) {
    return ((await db().collection('users').doc(uid).get()).data() ?? {});
}
// ---------------------------------------------------------------------------
// Müşteri: sepet fiyatı
// ---------------------------------------------------------------------------
exports.quoteProductOrder = (0, https_1.onCall)({ enforceAppCheck: true }, async (request) => {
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
        (0, product_installation_1.separateInstallationOn)(),
    ]);
    const seller = (0, provider_finance_private_1.buyerFacingSeller)(financeSnap.data() ?? {});
    const separate = separateOn && seller?.address ? (0, product_installation_1.separateInstallation)(quote) : null;
    // Müşteriye yalnız müşteri fiyatları döner — usta tutarı ve oran dönmez.
    // Tek istisna: ayrı montajda geri ödenmeyen montaj ücreti (installFee).
    return {
        ok: true,
        seller,
        installation: separate
            ? {
                ...separate,
                consentVersion: product_installation_1.INSTALL_CONSENT_VERSION,
                consent: (0, product_installation_1.installConsentText)(separate),
                defect: product_installation_1.INSTALL_DEFECT_TEXT,
                pickup: product_installation_1.INSTALL_PICKUP_TEXT,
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
exports.createProductOrder = (0, https_1.onCall)({ region: callable_regions_1.PRODUCT_PAGE_CALLABLE_REGIONS, enforceAppCheck: true }, async (request) => {
    const uid = requireUid(request);
    const data = (request.data ?? {});
    const jobId = text(data.orderId);
    if (!/^[A-Za-z0-9_-]{12,64}$/.test(jobId)) {
        throw new https_1.HttpsError('invalid-argument', 'Sipariş anahtarı geçersiz.');
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const existing = await jobRef.get();
    const checkTotal = (total) => {
        if (data.expectedTotal !== undefined && (typeof total !== 'number' || data.expectedTotal !== total)) {
            throw new https_1.HttpsError('failed-precondition', 'Toplam fiyat değişti. Sayfayı yenileyip yeni tutarı kontrol edin.');
        }
    };
    if (existing.exists) {
        const job = existing.data() ?? {};
        if (text(job.customerId) !== uid || !(0, product_order_core_1.isProductInstallJob)(job)) {
            throw new https_1.HttpsError('already-exists', 'Sipariş anahtarı kullanılmış.');
        }
        if (data.expectedTotal !== undefined) {
            const retry = parseItems(data.items);
            const saved = job.productItems;
            if (!Array.isArray(saved) || saved.length !== retry.length ||
                retry.some((item, i) => saved[i]?.listingId !== item.listingId || saved[i]?.quantity !== item.quantity) ||
                job.district !== data.district || job.acceptedProviderId !== data.sellerId ||
                (0, product_installation_1.installationMode)(job) !== (text(data.installation) || 'included')) {
                throw new https_1.HttpsError('failed-precondition', 'Sepet değişti. Lütfen siparişinizi tekrar kontrol edin.');
            }
            const summary = await db().collection('productOrderPrivate').doc(jobId).collection('customer').doc('summary').get();
            checkTotal(summary.data()?.customerTotal);
        }
        return { ok: true, jobId, offerId: (0, product_order_core_1.productOrderOfferId)(jobId), idempotent: true };
    }
    const sellerId = text(data.sellerId);
    if (sellerId === uid)
        throw new https_1.HttpsError('failed-precondition', 'Kendi ürününüzü satın alamazsınız.');
    // The separate buyer account of an usta or staff member (identity/phone_otp.ts)
    // is that same person. Read from the server-only record, not from the profile.
    const buyerAccount = await db().collection(phone_identity_registry_1.SEPARATE_BUYER_ACCOUNTS_COLLECTION).doc(uid).get();
    if (buyerAccount.exists && text(buyerAccount.data()?.ownerUid) === sellerId) {
        throw new https_1.HttpsError('failed-precondition', 'Kendi ürününüzü satın alamazsınız.');
    }
    const district = text(data.district);
    const addressLine = text(data.addressLine);
    if (addressLine.length < 10 || addressLine.length > 300) {
        throw new https_1.HttpsError('invalid-argument', 'Açık adres 10–300 karakter olmalı.');
    }
    const addressNote = text(data.addressNote).slice(0, 300);
    const preferredDate = text(data.preferredDate).slice(0, 40);
    // Appointment picked on the product page; the app does not send one.
    const wantedSlot = (data.installSlot ?? null);
    const fromAdPage = text(data.source) === 'ad_page';
    // Which ad the buyer came from; older pages and the app send none.
    const attribution = (0, product_order_core_1.orderAttribution)(data.attribution);
    const user = await readCustomer(uid);
    const sandbox = (0, customer_job_create_sandbox_context_1.resolveCustomerJobCreateSandboxContext)(user, uid, data);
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
        throw new https_1.HttpsError('invalid-argument', 'Montaj seçimi geçersiz.');
    }
    const sellerFinance = (await db().collection('providerFinancePrivate').doc(sellerId).get()).data() ?? {};
    const separate = mode !== 'included' && (0, provider_finance_private_1.buyerFacingSeller)(sellerFinance)?.address && (await (0, product_installation_1.separateInstallationOn)())
        ? (0, product_installation_1.separateInstallation)(fullQuote)
        : null;
    if (mode !== 'included' && !separate) {
        throw new https_1.HttpsError('failed-precondition', 'Montaj seçenekleri değişti. Sayfayı yenileyip tekrar seçin.');
    }
    if (mode === 'separate' && text(data.installationConsent) !== product_installation_1.INSTALL_CONSENT_VERSION) {
        throw new https_1.HttpsError('failed-precondition', 'Montaj hizmeti onayı eksik. Sayfayı yenileyip onay kutusunu işaretleyin.');
    }
    const quote = mode === 'none' ? (0, product_installation_1.productOnlyQuote)(fullQuote) : fullQuote;
    checkTotal(quote.pricing.customerTotal);
    if (!(await sellerCanSell(sellerId))) {
        throw new https_1.HttpsError('failed-precondition', 'Satıcı şu anda sipariş alamıyor.');
    }
    if (!customerIsTest) {
        if (!(0, provider_finance_private_1.canInvoiceBuyer)(sellerFinance)) {
            throw new https_1.HttpsError('failed-precondition', 'Satıcının ödeme hesabı henüz hazır değil.');
        }
    }
    const title = mode === 'none'
        ? `${quote.itemCount === 1 ? quote.lines[0].title : `${quote.itemCount} ürün`} (montajsız, elden teslim)`
        : quote.itemCount === 1
            ? `Takılı ${quote.lines[0].title}`
            : `${quote.itemCount} ürün takılı montaj`;
    // Belge kapısı (grandfather modunda etkisiz). Belgeli her tür (sigorta,
    // klima F-gaz, kombi doğalgaz) kendi hizmetiyle ayrı ayrı kapıdan geçer.
    const productTypes = quote.lines.map((l) => l.productType ?? product_order_core_1.DEFAULT_PRODUCT_TYPE);
    for (const gateJob of (0, product_order_core_1.productGateJobs)(productTypes, title)) {
        await (0, regulated_work_gate_1.assertRegulatedWorkEligible)({
            providerId: sellerId,
            job: { ...gateJob, isTestData: sandbox.markJobAsSandboxData },
        });
    }
    const orderService = (0, product_order_core_1.productOrderService)(productTypes);
    // Checked against the seller's calendar again and held while the buyer pays.
    const slot = wantedSlot
        ? await (0, product_install_slots_1.holdInstallSlot)({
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
    const offerId = (0, product_order_core_1.productOrderOfferId)(jobId);
    const job = {
        jobId,
        jobKind: product_order_core_1.PRODUCT_INSTALL_JOB_KIND,
        title,
        description: quote.lines.map((l) => `${l.quantity} × ${l.title}`).join(', '),
        category: orderService.category,
        serviceId: orderService.serviceId,
        serviceName: mode === 'none' ? 'Ürün teslimi (montajsız)' : (0, product_order_core_1.productOrderServiceName)(productTypes),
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
            productType: l.productType ?? product_order_core_1.DEFAULT_PRODUCT_TYPE,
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
        ...(0, cleanza_pricing_1.pricingFieldsForFirestore)(quote.pricing),
        isTestData,
        testRunId,
        createdAt: ts,
    });
    // Müşteriye yalnız ödeyeceği toplam açılır; komisyon/usta tutarı üst belgede kalır.
    batch.set(db().collection('productOrderPrivate').doc(jobId).collection('customer').doc('summary'), {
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
                    consentVersion: product_installation_1.INSTALL_CONSENT_VERSION,
                    consentText: (0, product_installation_1.installConsentText)(separate),
                    defectText: product_installation_1.INSTALL_DEFECT_TEXT,
                    consentedAt: ts,
                    consentedByUid: uid,
                },
            }
            : mode === 'none'
                ? { installation: { mode, pickupText: product_installation_1.INSTALL_PICKUP_TEXT } }
                : {}),
        isTestData,
        testRunId,
        createdAt: ts,
    });
    try {
        await batch.commit();
    }
    catch (error) {
        if (slot)
            await (0, product_install_slots_1.releaseInstallSlot)(sellerId, jobId, slot).catch(() => undefined);
        throw error;
    }
    console.log('PRODUCT_ORDER_CREATED', { jobId, sellerId, itemCount: quote.itemCount, isTestData });
    return { ok: true, jobId, offerId, idempotent: false };
});
/**
 * Siparişi `awaiting_seller` aşamasına alır, adresi satıcıya açar, 24 saatlik
 * onay süresini başlatır. İptal edilmiş siparişe geç gelen ödemede
 * 'cancelled' döner — çağıran tam iade yapmalıdır.
 */
async function markProductOrderPaid(params) {
    const jobRef = db().collection('jobs').doc(params.jobId);
    const outcome = await db().runTransaction(async (tx) => {
        const snap = await tx.get(jobRef);
        const job = snap.data() ?? {};
        const stage = (0, product_order_core_1.productOrderStage)(job);
        if (stage === 'cancelled' || text(job.status) === 'cancelled')
            return 'cancelled';
        // İptal (iade) sürerken gelen ödeme de iade edilir — sipariş ödenmiş sayılmaz.
        if ((0, product_order_core_1.isCancelInProgress)(job, Date.now()))
            return 'cancelled';
        if (stage !== 'awaiting_payment')
            return 'already';
        const ts = FieldValue().serverTimestamp();
        tx.set(jobRef, {
            status: 'payment_received',
            paymentStatus: params.mock ? 'mock_paid' : 'odemeAlindi',
            isPaid: true,
            paidAt: ts,
            paymentStage: 'inProgress',
            // The address stays closed here: it opens when the seller accepts.
            productOrder: {
                stage: 'awaiting_seller',
                paidAt: ts,
                sellerDeadlineAt: firestore_1.Timestamp.fromMillis(Date.now() + product_order_core_1.SELLER_RESPONSE_WINDOW_MS),
            },
            updatedAt: ts,
            lastStatusAt: ts,
        }, { merge: true });
        return 'applied';
    });
    if (outcome === 'applied') {
        await bookRequestedSlot(params.jobId).catch((error) => console.error('PRODUCT_SLOT_BOOK_FAILED', { jobId: params.jobId, error }));
        await notifyProductOrderPaid(params.jobId).catch((error) => console.error('PRODUCT_ORDER_PAID_NOTIFY_FAILED', { jobId: params.jobId, error }));
        await (0, product_order_info_email_1.sendProductOrderInfoEmail)(params.jobId).catch((error) => console.error('PRODUCT_ORDER_INFO_EMAIL_FAILED', { jobId: params.jobId, error }));
    }
    return outcome;
}
/** The buyer paid: the window they picked is theirs. */
async function bookRequestedSlot(jobId) {
    const jobRef = db().collection('jobs').doc(jobId);
    const job = (await jobRef.get()).data() ?? {};
    const requested = (0, product_install_slots_1.requestedSlotOf)(job);
    if (!requested)
        return;
    if (await (0, product_install_slots_1.bookInstallSlot)(text(job.acceptedProviderId), jobId, requested))
        return;
    // Paid after the 15-minute hold lapsed and another order took the window.
    await jobRef.set({ productOrder: { requestedSlotTaken: true } }, { merge: true });
    await (0, staff_alert_1.notifyStaffOfEvent)('Montaj saati çakışması', text(job.title), { type: 'product_order', jobId });
}
/** A cancelled order gives its window back to the seller. */
async function releaseOrderSlots(jobId, job) {
    const sellerId = text(job.acceptedProviderId);
    const booked = job.productOrder?.bookedSlot;
    for (const slot of [(0, product_install_slots_1.requestedSlotOf)(job), booked]) {
        if (slot)
            await (0, product_install_slots_1.releaseInstallSlot)(sellerId, jobId, slot);
    }
}
async function notifyProductOrderPaid(jobId) {
    const job = (await db().collection('jobs').doc(jobId).get()).data() ?? {};
    const sellerId = text(job.acceptedProviderId);
    const customerId = text(job.customerId);
    const title = text(job.title) || 'Ürün siparişi';
    const slot = (0, product_install_slots_1.requestedSlotOf)(job);
    const visit = visitWords(job);
    const slotText = slot ? ` Müşterinin istediği ${visit.low} zamanı: ${slot.label}.` : '';
    await Promise.all([
        pushSeller(sellerId, 'Yeni ürün siparişi', `${title}: ödeme alındı. 24 saat içinde onaylayın.`, jobId),
        sellerId
            ? (0, notification_engine_1.createNotificationForUser)(sellerId, 'paymentStatus', {
                title: 'Yeni ürün siparişi',
                body: `${title}: ödeme alındı. Lütfen 24 saat içinde onaylayın ya da reddedin.${slotText}`,
                relatedJobId: jobId,
                actionRoute: '/provider_product_orders',
            }, {
                notificationId: `${jobId}_product_paid_seller`,
                smsOverride: `Cleanza: Yeni urun siparisi (${title}). 24 saat icinde uygulamadan onaylayin.`,
            })
            : null,
        customerId
            ? (0, notification_engine_1.createNotificationForUser)(customerId, 'paymentStatus', {
                title: 'Siparişiniz alındı',
                body: slot
                    ? `${title}: ödemeniz alındı. ${visit.cap}: ${slot.label}. Usta 24 saat içinde onaylar; onaylamazsa ücretiniz iade edilir.`
                    : `${title}: ödemeniz güvenle alındı. Satıcı 24 saat içinde siparişi onaylayacak.`,
                relatedJobId: jobId,
                actionRoute: '/my_product_orders',
            }, {
                notificationId: `${jobId}_product_paid_customer`,
                ...(slot
                    ? {
                        smsOverride: smsPlain(`Cleanza: Siparisiniz alindi. ${visit.cap}: ${slot.label}. Usta 24 saat icinde onaylar, onaylamazsa ucretiniz iade edilir.`),
                    }
                    : {}),
            })
            : null,
    ]);
    await (0, staff_alert_1.notifyStaffOfEvent)('Yeni ürün siparişi', title, { type: 'product_order', jobId }).catch(() => undefined);
}
async function cancelProductOrderWithRefund(params) {
    const jobRef = db().collection('jobs').doc(params.jobId);
    // 1) Kilit: aynı anda gelen ödeme / satıcı onayı / ikinci iptal bu siparişi
    //    başka aşamaya geçiremez (markProductOrderPaid kilitte 'cancelled' döner
    //    ve geç gelen ödeme iade edilir). Okuma + kilit tek işlemde.
    const claim = await db().runTransaction(async (tx) => {
        const snap = await tx.get(jobRef);
        if (!snap.exists)
            throw new https_1.HttpsError('not-found', 'Sipariş bulunamadı.');
        const fresh = snap.data() ?? {};
        if (!(0, product_order_core_1.isProductInstallJob)(fresh))
            throw new https_1.HttpsError('failed-precondition', 'Bu bir ürün siparişi değil.');
        const stage = (0, product_order_core_1.productOrderStage)(fresh);
        if (stage === 'cancelled')
            return null;
        if (!(0, product_order_core_1.canCustomerCancelProductOrder)(stage)) {
            throw new https_1.HttpsError('failed-precondition', 'Montajdan sonra sipariş iptal edilemez; sorun bildirin.');
        }
        if (params.sellerWithdrew === true && !(0, product_order_core_1.canSellerWithdraw)(stage)) {
            throw new https_1.HttpsError('failed-precondition', 'Sipariş bu aşamada bırakılamaz.');
        }
        if ((0, product_order_core_1.isCancelInProgress)(fresh, Date.now())) {
            throw new https_1.HttpsError('aborted', 'İptal işlemi sürüyor; birazdan tekrar bakın.');
        }
        tx.set(jobRef, { productOrder: { cancelLockAtMs: Date.now(), cancelLockActor: params.actor } }, { merge: true });
        return fresh;
    });
    if (!claim)
        return { ok: true, idempotent: true, refundStatus: 'already' };
    const job = claim;
    // 2) Önce para, sonra durum: iade başarısızsa kilit kalkar, sipariş açık kalır ve tekrar denenir.
    let refundStatus = 'not_paid';
    try {
        if (job.isPaid === true) {
            if ((0, phase10_closure_1.isMockPaymentJob)(job)) {
                refundStatus = 'mock_refunded';
            }
            else {
                // Ödeme kaydı (deterministik id) bağlanmadan iptal gelirse de iade edilir.
                const paymentIntentId = text(job.paymentIntentId) || `iyz_${params.jobId}_${(0, product_order_core_1.productOrderOfferId)(params.jobId)}`;
                const result = await (0, iyzico_reversal_1.systemRefundIyzicoPayment)(paymentIntentId, `product_order_${params.actor}_${params.reason}`);
                refundStatus = result.state;
            }
        }
    }
    catch (error) {
        await jobRef
            .set({ productOrder: { cancelLockAtMs: FieldValue().delete(), cancelLockActor: FieldValue().delete() } }, { merge: true })
            .catch(() => undefined);
        throw error;
    }
    // 3) Kalıcı iptal (kilit altında; başka yol aşamayı değiştiremez).
    const ts = FieldValue().serverTimestamp();
    await jobRef.set({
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
    }, { merge: true });
    await releaseOrderSlots(params.jobId, job).catch((error) => console.error('PRODUCT_SLOT_RELEASE_FAILED', { jobId: params.jobId, error }));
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
    const pickup = (0, product_installation_1.installationMode)(job) === 'none';
    const refundText = job.isPaid === true ? ' Ödemenizin tamamı iade edildi.' : '';
    await Promise.all([
        // An unpaid order lapsing is not news to anyone.
        customerId && params.actor !== 'customer' && job.isPaid === true
            ? (0, notification_engine_1.createNotificationForUser)(customerId, 'paymentStatus', {
                title: 'Siparişiniz iptal edildi',
                body: `${title}: ${params.sellerWithdrew === true
                    ? pickup
                        ? 'satıcı ürünü teslim edemeyeceğini bildirdi.'
                        : 'usta montaja gelemeyeceğini bildirdi.'
                    : params.actor === 'seller'
                        ? 'satıcı siparişi onaylamadı.'
                        : 'satıcı 24 saat içinde onaylamadı.'}${refundText}`,
                relatedJobId: params.jobId,
                actionRoute: '/my_product_orders',
            }, {
                smsOverride: params.sellerWithdrew === true
                    ? pickup
                        ? 'Cleanza: Satici urunu teslim edemeyecegini bildirdi, siparisiniz iptal edildi. Odemenizin tamami iade edildi.'
                        : 'Cleanza: Usta montaja gelemeyecegini bildirdi, siparisiniz iptal edildi. Odemenizin tamami iade edildi.'
                    : 'Cleanza: Siparisiniz usta onaylamadigi icin iptal edildi. Odemenizin tamami iade edildi.',
            }).catch(() => null)
            : null,
        sellerId && params.actor !== 'seller' && job.isPaid === true
            ? (0, notification_engine_1.createNotificationForUser)(sellerId, 'paymentStatus', {
                title: 'Sipariş iptal edildi',
                body: `${title}: sipariş iptal edildi, ${pickup ? 'ürünü teslim etmeyin' : 'montaja gitmeyin'}.`,
                relatedJobId: params.jobId,
                actionRoute: '/provider_product_orders',
            }, 
            // A seller on the way to an install must not learn this from the in-app bell alone.
            { smsOverride: smsPlain(`Cleanza: Siparis iptal edildi (${title}). ${pickup ? 'Ürünü teslim etmeyin' : 'Montaja gitmeyin'}.`) }).catch(() => null)
            : null,
        sellerId && params.actor !== 'seller' && job.isPaid === true
            ? pushSeller(sellerId, 'Sipariş iptal edildi', `${title}: sipariş iptal edildi, ${pickup ? 'ürünü teslim etmeyin' : 'montaja gitmeyin'}.`, params.jobId)
            : null,
    ]);
    if (job.isPaid === true && params.actor !== 'customer') {
        await (0, staff_alert_1.notifyStaffOfEvent)(params.sellerWithdrew === true
            ? 'Usta onayladığı siparişten vazgeçti'
            : params.actor === 'seller'
                ? 'Usta ödenmiş siparişi reddetti'
                : 'Usta siparişi 24 saatte onaylamadı', title, { type: 'product_order', jobId: params.jobId }).catch(() => undefined);
    }
    return { ok: true, idempotent: false, refundStatus };
}
exports.cancelProductOrder = (0, https_1.onCall)({ enforceAppCheck: true, secrets: [iyzico_config_1.IYZICO_API_KEY, iyzico_config_1.IYZICO_SECRET_KEY, ...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (request) => {
    const uid = requireUid(request);
    const jobId = text(request.data?.jobId);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'Sipariş bilgisi gerekli.');
    const job = (await db().collection('jobs').doc(jobId).get()).data() ?? {};
    if (text(job.customerId) !== uid)
        throw new https_1.HttpsError('permission-denied', 'Bu sipariş için yetkiniz yok.');
    return cancelProductOrderWithRefund({
        jobId,
        actor: 'customer',
        actorUid: uid,
        reason: text(request.data?.reason).slice(0, 300) || 'customer_request',
    });
});
// ---------------------------------------------------------------------------
// Satıcı: onayla / reddet, montaj tamamlandı
// ---------------------------------------------------------------------------
exports.respondProductOrder = (0, https_1.onCall)({ enforceAppCheck: true, secrets: [iyzico_config_1.IYZICO_API_KEY, iyzico_config_1.IYZICO_SECRET_KEY, ...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (request) => {
    const uid = requireUid(request);
    const jobId = text(request.data?.jobId);
    const decision = text(request.data?.decision);
    if (!jobId || !['accept', 'reject', 'reschedule', 'withdraw'].includes(decision)) {
        throw new https_1.HttpsError('invalid-argument', 'Sipariş ve karar gerekli.');
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const job = (await jobRef.get()).data() ?? {};
    if (!(0, product_order_core_1.isProductInstallJob)(job) || text(job.acceptedProviderId) !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu sipariş için yetkiniz yok.');
    }
    const stage = (0, product_order_core_1.productOrderStage)(job);
    if (decision === 'reschedule')
        return rescheduleAcceptedOrder(uid, jobId, job, text(request.data?.scheduledDate));
    if (decision === 'withdraw') {
        if (!(0, product_order_core_1.canSellerWithdraw)(stage))
            throw new https_1.HttpsError('failed-precondition', 'Sipariş bu aşamada bırakılamaz.');
        const why = text(request.data?.reason).slice(0, 300);
        if (why.length < 5)
            throw new https_1.HttpsError('invalid-argument', 'Neden vazgeçtiğinizi kısaca yazın.');
        return cancelProductOrderWithRefund({
            jobId,
            actor: 'seller',
            actorUid: uid,
            reason: `seller_withdrew: ${why}`,
            sellerWithdrew: true,
        });
    }
    if (decision === 'reject') {
        if (!(0, product_order_core_1.canSellerRespond)(stage))
            throw new https_1.HttpsError('failed-precondition', 'Sipariş bu aşamada reddedilemez.');
        return cancelProductOrderWithRefund({
            jobId,
            actor: 'seller',
            actorUid: uid,
            reason: text(request.data?.reason).slice(0, 300) || 'seller_rejected',
        });
    }
    if (stage === 'accepted')
        return { ok: true, idempotent: true };
    if (!(0, product_order_core_1.canSellerRespond)(stage))
        throw new https_1.HttpsError('failed-precondition', 'Sipariş bu aşamada onaylanamaz.');
    const order = (job.productOrder ?? {});
    if ((0, product_order_core_1.isSellerResponseExpired)(millis(order.sellerDeadlineAt), Date.now())) {
        throw new https_1.HttpsError('deadline-exceeded', 'Onay süresi doldu; sipariş iptal ediliyor.');
    }
    const scheduled = new Date(text(request.data?.scheduledDate));
    const now = Date.now();
    if (Number.isNaN(scheduled.getTime()) || scheduled.getTime() < now - 60 * 60 * 1000 ||
        scheduled.getTime() > (0, product_order_core_1.latestInstallMs)(millis(order.createdAt) || now)) {
        throw new https_1.HttpsError('invalid-argument', 'Montaj tarihi, sipariş tarihinden en çok 30 gün sonrası olabilir.');
    }
    const ts = FieldValue().serverTimestamp();
    const scheduledAt = firestore_1.Timestamp.fromDate(scheduled);
    const requested = (0, product_install_slots_1.requestedSlotOf)(job);
    const chosen = (0, product_install_slots_1.installSlotContaining)(scheduled);
    const keepsRequested = requested != null && chosen != null &&
        chosen.date === requested.date && chosen.slotId === requested.slotId;
    if (chosen && !(await (0, product_install_slots_1.bookInstallSlot)(uid, jobId, chosen))) {
        throw new https_1.HttpsError('failed-precondition', 'Bu saatte başka bir siparişiniz var. Başka bir saat seçin.');
    }
    // Aşama kontrolü + yazım tek işlemde: aynı anda iptal/zaman aşımı olursa onay yazılmaz.
    const applied = await db().runTransaction(async (tx) => {
        const fresh = (await tx.get(jobRef)).data() ?? {};
        const freshStage = (0, product_order_core_1.productOrderStage)(fresh);
        if (freshStage === 'accepted')
            return false;
        const freshOrder = (fresh.productOrder ?? {});
        if (!(0, product_order_core_1.canSellerRespond)(freshStage) ||
            (0, product_order_core_1.isCancelInProgress)(fresh, Date.now()) ||
            (0, product_order_core_1.isSellerResponseExpired)(millis(freshOrder.sellerDeadlineAt), Date.now())) {
            throw new https_1.HttpsError('failed-precondition', 'Sipariş bu aşamada onaylanamaz.');
        }
        tx.set(jobRef, {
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
        }, { merge: true });
        return true;
    });
    if (!applied)
        return { ok: true, idempotent: true };
    const dateText = scheduled.toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'medium', timeStyle: 'short' });
    if (requested && !keepsRequested) {
        await (0, product_install_slots_1.releaseInstallSlot)(uid, jobId, requested).catch(() => undefined);
    }
    const changed = requested != null && !keepsRequested;
    const visit = visitWords(job);
    await (0, notification_engine_1.createNotificationForUser)(text(job.customerId), 'paymentStatus', {
        title: changed ? `${visit.cap} tarihiniz değişti` : 'Siparişiniz onaylandı',
        body: changed
            ? `${text(job.title)}: usta siparişi onayladı ama ${visit.low} tarihini değiştirdi. Yeni tarih: ${dateText}. Uygun değilse bizi arayın: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}`
            : `${text(job.title)}: ${visit.low} ${dateText} için planlandı.`,
        relatedJobId: jobId,
        actionRoute: '/my_product_orders',
    }, {
        smsOverride: smsPlain(changed
            ? `Cleanza: Usta ${visit.low} tarihini degistirdi. Yeni tarih: ${dateText}. Uygun degilse arayin: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}`
            : `Cleanza: Siparisiniz onaylandi. ${visit.cap}: ${dateText}.`),
    }).catch(() => null);
    return { ok: true, idempotent: false };
});
/** The seller moves the install time of an order they already accepted. */
async function rescheduleAcceptedOrder(uid, jobId, job, scheduledDate) {
    const jobRef = db().collection('jobs').doc(jobId);
    const scheduled = new Date(scheduledDate);
    const order = (job.productOrder ?? {});
    const refuse = (check) => {
        if (check === 'limit') {
            throw new https_1.HttpsError('failed-precondition', `Montaj tarihini en fazla ${product_order_core_1.MAX_SELLER_RESCHEDULES} kez değiştirebilirsiniz. Bizi arayın: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}`);
        }
        if (check === 'date') {
            throw new https_1.HttpsError('invalid-argument', 'Montaj tarihi ileride olmalı ve sipariş tarihinden en çok 30 gün sonrası olabilir.');
        }
        throw new https_1.HttpsError('failed-precondition', 'Montaj tarihi bu aşamada değiştirilemez.');
    };
    const check = (0, product_order_core_1.checkSellerReschedule)({
        stage: (0, product_order_core_1.productOrderStage)(job),
        reschedulesUsed: Number(order.sellerRescheduleCount ?? 0),
        newAtMs: scheduled.getTime(),
        nowMs: Date.now(),
        orderedAtMs: millis(order.createdAt),
    });
    if (check !== 'ok')
        refuse(check);
    const previousAtMs = millis(order.scheduledAt);
    if (previousAtMs === scheduled.getTime()) {
        return { ok: true, idempotent: true, reschedulesLeft: product_order_core_1.MAX_SELLER_RESCHEDULES - Number(order.sellerRescheduleCount ?? 0) };
    }
    const previous = order.bookedSlot;
    const chosen = (0, product_install_slots_1.installSlotContaining)(scheduled);
    const sameSlot = previous != null && chosen != null && previous.date === chosen.date && previous.slotId === chosen.slotId;
    if (chosen && !sameSlot && !(await (0, product_install_slots_1.bookInstallSlot)(uid, jobId, chosen))) {
        throw new https_1.HttpsError('failed-precondition', 'Bu saatte başka bir siparişiniz var. Başka bir saat seçin.');
    }
    const ts = FieldValue().serverTimestamp();
    const scheduledAt = firestore_1.Timestamp.fromDate(scheduled);
    let used = 0;
    try {
        // Stage check and write in one transaction: a cancel at the same moment wins.
        used = await db().runTransaction(async (tx) => {
            const fresh = (await tx.get(jobRef)).data() ?? {};
            const freshOrder = (fresh.productOrder ?? {});
            const freshCheck = (0, product_order_core_1.isCancelInProgress)(fresh, Date.now())
                ? 'stage'
                : (0, product_order_core_1.checkSellerReschedule)({
                    stage: (0, product_order_core_1.productOrderStage)(fresh),
                    reschedulesUsed: Number(freshOrder.sellerRescheduleCount ?? 0),
                    newAtMs: scheduled.getTime(),
                    nowMs: Date.now(),
                    orderedAtMs: millis(freshOrder.createdAt),
                });
            if (freshCheck !== 'ok')
                refuse(freshCheck);
            const next = Number(freshOrder.sellerRescheduleCount ?? 0) + 1;
            tx.set(jobRef, {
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
            }, { merge: true });
            return next;
        });
    }
    catch (error) {
        if (chosen && !sameSlot)
            await (0, product_install_slots_1.releaseInstallSlot)(uid, jobId, chosen).catch(() => undefined);
        throw error;
    }
    if (previous && !sameSlot)
        await (0, product_install_slots_1.releaseInstallSlot)(uid, jobId, previous).catch(() => undefined);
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
    await (0, notification_engine_1.createNotificationForUser)(text(job.customerId), 'paymentStatus', {
        title: `${visitWords(job).cap} tarihiniz değişti`,
        body: `${title}: usta ${visitWords(job).low} tarihini değiştirdi. Yeni tarih: ${dateText}. Uygun değilse bizi arayın: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}`,
        relatedJobId: jobId,
        actionRoute: '/my_product_orders',
    }, {
        notificationId: `${jobId}_product_rescheduled_${used}`,
        smsOverride: smsPlain(`Cleanza: Usta ${visitWords(job).low} tarihini degistirdi. Yeni tarih: ${dateText}. Uygun degilse arayin: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}`),
    }).catch(() => null);
    return { ok: true, idempotent: false, reschedulesLeft: Math.max(0, product_order_core_1.MAX_SELLER_RESCHEDULES - used) };
}
exports.markProductInstalled = (0, https_1.onCall)({ enforceAppCheck: true, secrets: [...notification_secrets_1.NOTIFICATION_SMS_SECRETS] }, async (request) => {
    const uid = requireUid(request);
    const jobId = text(request.data?.jobId);
    const photoUrl = text(request.data?.photoUrl);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'Sipariş bilgisi gerekli.');
    if (!(0, product_order_core_1.isOwnStorageObjectUrl)(photoUrl, `productOrders/${jobId}/${uid}/`)) {
        throw new https_1.HttpsError('invalid-argument', 'Takılı ürün fotoğrafı gerekli.');
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const job = (await jobRef.get()).data() ?? {};
    if (!(0, product_order_core_1.isProductInstallJob)(job) || text(job.acceptedProviderId) !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu sipariş için yetkiniz yok.');
    }
    const stage = (0, product_order_core_1.productOrderStage)(job);
    if (stage === 'installed')
        return { ok: true, idempotent: true };
    if (!(0, product_order_core_1.canMarkInstalled)(stage) || (0, product_order_core_1.isCancelInProgress)(job, Date.now())) {
        throw new https_1.HttpsError('failed-precondition', 'Önce siparişi onaylayın.');
    }
    const customerId = text(job.customerId);
    const pickup = (0, product_installation_1.installationMode)(job) === 'none';
    const workflow = (job.workflow ?? {});
    const afterMedia = Array.isArray(workflow.afterMedia) ? [...workflow.afterMedia] : [];
    afterMedia.push({ label: product_order_core_1.PRODUCT_INSTALLED_EVIDENCE_LABEL, url: photoUrl, uploadedBy: uid, uploadedAtMs: Date.now() });
    let testOtpFields = {};
    let otpState = null;
    if (job.isTestData === true) {
        testOtpFields = { testOtp: text(workflow.testOtp) || '123456' };
    }
    else {
        const otp = await (0, job_otp_delivery_1.generateAndSendJobOtp)({
            scopeId: jobId,
            customerId,
            message: (code) => `Cleanza: Urununuz ${pickup ? 'teslim edildi' : 'takildi'}. Onay kodunuz: ${code}. Memnunsaniz kodu ustaya verin; sorun varsa uygulamadan bildirin.`,
        });
        otpState = (0, job_otp_delivery_1.issuedOtpState)(otp);
    }
    const ts = FieldValue().serverTimestamp();
    await db().runTransaction(async (tx) => {
        const fresh = (await tx.get(jobRef)).data() ?? {};
        if (!(0, product_order_core_1.canMarkInstalled)((0, product_order_core_1.productOrderStage)(fresh)) || (0, product_order_core_1.isCancelInProgress)(fresh, Date.now())) {
            throw new https_1.HttpsError('failed-precondition', 'Sipariş bu aşamada güncellenemez.');
        }
        if (otpState)
            tx.set((0, job_otp_delivery_1.otpStateRef)(jobRef), otpState, { merge: true });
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
    await (0, notification_engine_1.createNotificationForUser)(customerId, 'jobStatusChanged', {
        title: pickup ? 'Ürününüz teslim edildi' : 'Ürününüz takıldı',
        body: `${pickup ? 'Teslim' : 'Montaj'} tamamlandı. Memnunsanız SMS ile gelen kodu ustaya verin; sorun varsa 3 gün içinde bildirin.`,
        relatedJobId: jobId,
        actionRoute: '/my_product_orders',
    }).catch(() => null);
    return { ok: true, idempotent: false };
});
// ---------------------------------------------------------------------------
// Tamamlanma: satış sayacı + otomatik tamamlama
// ---------------------------------------------------------------------------
/** Satış sayacını bir kez artırır (confirmJobOtp ve 3 gün kuralı ortak). */
async function recordProductOrderCompletion(jobId, job) {
    if (!(0, product_order_core_1.isProductInstallJob)(job))
        return;
    const jobRef = db().collection('jobs').doc(jobId);
    const counted = await db().runTransaction(async (tx) => {
        const fresh = (await tx.get(jobRef)).data() ?? {};
        const order = (fresh.productOrder ?? {});
        if (order.salesCounted === true)
            return false;
        const items = Array.isArray(fresh.productItems) ? fresh.productItems : [];
        for (const item of items) {
            const listingId = text(item.listingId);
            if (!listingId)
                continue;
            tx.set(db().collection('productListings').doc(listingId), { salesCount: FieldValue().increment(Math.max(1, Number(item.quantity ?? 1))) }, { merge: true });
        }
        tx.set(jobRef, { productOrder: { salesCounted: true } }, { merge: true });
        return true;
    });
    const sellerId = text(job.acceptedProviderId);
    if (!counted || !sellerId)
        return;
    await (0, notification_engine_1.createNotificationForUser)(sellerId, 'paymentStatus', {
        title: 'Faturanı yükle',
        body: `${text(job.title)}: sipariş tamamlandı. Müşterinin faturasını kesip PDF'ini siparişe yükle. Fatura bilgileri sipariş ekranında hazır.`,
        relatedJobId: jobId,
        actionRoute: '/provider_product_orders',
    }, {
        notificationId: `${sellerId}_product_invoice_due_${jobId}`,
        smsOverride: 'Cleanza: Siparis tamamlandi. Musterinin faturasini kesip uygulamadan yukleyin.',
    }).catch(() => null);
}
async function hasOpenProductIssue(jobId, job) {
    if (text(job.paymentStage) === 'dispute')
        return true;
    // Cayma bildirilmiş sipariş kendiliğinden tamamlanmaz, para satıcıya gitmez.
    if (job.productOrder?.withdrawal)
        return true;
    const [incidents, corrections, disputes, holds] = await Promise.all([
        db().collection('jobIncidents').where('jobId', '==', jobId).where('status', 'in', ['open', 'investigating']).limit(1).get(),
        db().collection('jobCorrections').where('jobId', '==', jobId).where('status', 'in', ['open', 'resubmitted', 'in_progress']).limit(1).get(),
        db().collection('dispute_cases').where('jobId', '==', jobId).limit(10).get(),
        (0, dispute_release_holds_1.getActiveReleaseHolds)(jobId),
    ]);
    const openDispute = disputes.docs.some((d) => !['resolved', 'closed', 'rejected', 'cancelled'].includes(text(d.data().status)));
    return !incidents.empty || !corrections.empty || openDispute || holds.length > 0;
}
async function autoCompleteProductOrder(jobId, job) {
    const delivery = await (0, phase10_closure_1.createFinalDeliveryRecord)({
        jobId,
        job,
        actorUid: 'system',
        otpConfirmedBy: 'auto_confirm_3d',
    });
    const mock = (0, phase10_closure_1.isMockPaymentJob)(job);
    const ts = FieldValue().serverTimestamp();
    const workflow = (job.workflow ?? {});
    const payload = {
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
    await (0, phase10_closure_1.revokeOperationalAddressAccess)(jobId, { ...job, ...payload });
    await recordProductOrderCompletion(jobId, job).catch((error) => console.error('PRODUCT_AUTO_CONFIRM_SALES_FAILED', { jobId, error }));
    if (!mock)
        await (0, iyzico_release_1.autoReleaseIyzicoPaymentForJob)(jobId);
    const customerId = text(job.customerId);
    if (customerId) {
        await (0, notification_engine_1.createNotificationForUser)(customerId, 'reviewRequest', {
            relatedJobId: jobId,
            title: 'Siparişiniz tamamlandı',
            body: 'Ürününüzü ve montajı değerlendirmek ister misiniz?',
            actionRoute: '/my_product_orders',
        }, { notificationId: `${customerId}_reviewRequest_${jobId}` }).catch(() => null);
    }
    console.log('PRODUCT_ORDER_AUTO_CONFIRMED', { jobId, mock });
}
/** 1. ve 2. gün hatırlatma, 3. gün otomatik tamamlama (yalnız product_install). */
async function runAutoConfirmProductOrders(nowMs = Date.now()) {
    const snap = await db().collection('jobs').where('productOrder.stage', '==', 'installed').limit(200).get();
    const counts = { reminded: 0, completed: 0, skipped: 0 };
    for (const doc of snap.docs) {
        const job = doc.data();
        if (!(0, product_order_core_1.isProductInstallJob)(job) || text(job.status) !== 'work_completed_waiting_otp') {
            counts.skipped += 1;
            continue;
        }
        const order = (job.productOrder ?? {});
        try {
            const action = (0, product_order_core_1.resolveAutoConfirmAction)({
                installedAtMs: (0, product_order_core_1.autoConfirmClockStartMs)(millis(order.installedAt), millis(order.scheduledAt)),
                nowMs,
                remindersSent: Number(order.autoConfirmRemindersSent ?? 0),
                hasOpenIssue: await hasOpenProductIssue(doc.id, job),
            });
            if (action === 'complete') {
                await autoCompleteProductOrder(doc.id, job);
                counts.completed += 1;
            }
            else if (action === 'remind_1' || action === 'remind_2') {
                const daysLeft = action === 'remind_1' ? 2 : 1;
                await (0, notification_engine_1.createNotificationForUser)(text(job.customerId), 'jobStatusChanged', {
                    title: (0, product_installation_1.installationMode)(job) === 'none' ? 'Teslimi onaylar mısınız?' : 'Montajı onaylar mısınız?',
                    body: `${text(job.title)}: memnunsanız kodu ustaya verin, sorun varsa bildirin. ${daysLeft} gün içinde bildirim yoksa sipariş otomatik tamamlanır.`,
                    relatedJobId: doc.id,
                    actionRoute: '/my_product_orders',
                }, { notificationId: `${doc.id}_product_${action}` }).catch(() => null);
                await doc.ref.set({ productOrder: { autoConfirmRemindersSent: action === 'remind_1' ? 1 : 2 } }, { merge: true });
                counts.reminded += 1;
            }
        }
        catch (error) {
            console.error('PRODUCT_AUTO_CONFIRM_FAILED', { jobId: doc.id, error });
        }
    }
    return counts;
}
/** The seller has not answered a paid order yet: remind them (twice at most), and tell staff at the last one. */
async function remindSellerToRespond(jobId, job, nowMs) {
    const order = (job.productOrder ?? {});
    const action = (0, product_order_core_1.resolveSellerReminder)({
        paidAtMs: millis(order.paidAt),
        deadlineMs: millis(order.sellerDeadlineAt),
        nowMs,
        remindersSent: Number(order.sellerRemindersSent ?? 0),
    });
    const sellerId = text(job.acceptedProviderId);
    if (action === 'none' || !sellerId || (0, product_order_core_1.isCancelInProgress)(job, nowMs))
        return;
    const title = text(job.title) || 'Ürün siparişi';
    const last = action === 'remind_2';
    // Marked first: a failed send is not repeated every half hour.
    await db().collection('jobs').doc(jobId).set({ productOrder: { sellerRemindersSent: last ? 2 : 1 } }, { merge: true });
    await (0, notification_engine_1.createNotificationForUser)(sellerId, 'paymentStatus', {
        title: last ? 'Siparişin onay süresi doluyor' : 'Onay bekleyen siparişiniz var',
        body: last
            ? `${title}: onay süreniz dolmak üzere. Onaylamazsanız sipariş iptal edilir ve ücret müşteriye iade edilir.`
            : `${title}: müşteri ödemeyi yaptı, onayınızı bekliyor. Uygulamadan onaylayın ya da reddedin.`,
        relatedJobId: jobId,
        actionRoute: '/provider_product_orders',
    }, {
        notificationId: `${jobId}_product_seller_${action}`,
        smsOverride: smsPlain(last
            ? `Cleanza: Siparisinizin (${title}) onay suresi doluyor. Uygulamadan onaylayin; onaylanmazsa iptal edilir.`
            : `Cleanza: Onay bekleyen siparisiniz var (${title}). Uygulamadan onaylayin.`),
    });
    await pushSeller(sellerId, last ? 'Siparişin onay süresi doluyor' : 'Onay bekleyen siparişiniz var', last ? `${title}: onaylamazsanız sipariş iptal edilir.` : `${title}: müşteri ödemeyi yaptı, onayınızı bekliyor.`, jobId);
    if (last) {
        await (0, staff_alert_1.notifyStaffOfEvent)('Usta siparişi henüz onaylamadı', title, { type: 'product_order', jobId }).catch(() => undefined);
    }
}
/** Accepted orders whose install time passed a day ago: one nudge to the seller, one alert to staff. */
async function alertOverdueInstalls(nowMs) {
    if ((0, product_order_core_1.isQuietHourInIstanbul)(nowMs))
        return 0;
    const accepted = await db().collection('jobs').where('productOrder.stage', '==', 'accepted').limit(200).get();
    let alerted = 0;
    for (const doc of accepted.docs) {
        const job = doc.data();
        const order = (job.productOrder ?? {});
        if (order.overdueInstallAlerted === true || !(0, product_order_core_1.isInstallOverdue)(millis(order.scheduledAt), nowMs))
            continue;
        if (!(0, product_order_core_1.isProductInstallJob)(job) || (0, product_order_core_1.isCancelInProgress)(job, nowMs))
            continue;
        try {
            await doc.ref.set({ productOrder: { overdueInstallAlerted: true } }, { merge: true });
            const title = text(job.title) || 'Ürün siparişi';
            const sellerId = text(job.acceptedProviderId);
            const visit = visitWords(job);
            const pickup = (0, product_installation_1.installationMode)(job) === 'none';
            if (sellerId) {
                await (0, notification_engine_1.createNotificationForUser)(sellerId, 'paymentStatus', {
                    title: `${visit.cap} tamamlandı mı?`,
                    body: `${title}: ${visit.low} tarihi geçti. Ürünü ${pickup ? 'teslim ettiyseniz' : 'taktıysanız'} fotoğrafını yükleyip siparişi tamamlayın; ${pickup ? 'edemediyseniz' : 'takamadıysanız'} bizi arayın: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}`,
                    relatedJobId: doc.id,
                    actionRoute: '/provider_product_orders',
                }, { notificationId: `${doc.id}_product_install_overdue` }).catch(() => null);
                await pushSeller(sellerId, `${visit.cap} tamamlandı mı?`, `${title}: ${visit.low} tarihi geçti. Fotoğrafı yükleyip siparişi tamamlayın.`, doc.id);
            }
            await (0, staff_alert_1.notifyStaffOfEvent)(`${visit.cap} tarihi geçti, sipariş tamamlanmadı`, title, { type: 'product_order', jobId: doc.id }).catch(() => undefined);
            alerted += 1;
        }
        catch (error) {
            console.error('PRODUCT_ORDER_OVERDUE_ALERT_FAILED', { jobId: doc.id, error });
        }
    }
    return alerted;
}
/** 24 saatte onaylanmayan ödenmiş sipariş → iptal + tam iade; 24 saatte ödenmeyen sipariş → iptal. */
async function runExpireProductOrders(nowMs = Date.now()) {
    const counts = { expiredSeller: 0, expiredUnpaid: 0, failed: 0 };
    const [awaitingSeller, awaitingPayment] = await Promise.all([
        db().collection('jobs').where('productOrder.stage', '==', 'awaiting_seller').limit(200).get(),
        db().collection('jobs').where('productOrder.stage', '==', 'awaiting_payment').limit(200).get(),
    ]);
    for (const doc of awaitingSeller.docs) {
        const order = (doc.data().productOrder ?? {});
        if (!(0, product_order_core_1.isSellerResponseExpired)(millis(order.sellerDeadlineAt), nowMs)) {
            await remindSellerToRespond(doc.id, doc.data(), nowMs).catch((error) => console.error('PRODUCT_ORDER_SELLER_REMINDER_FAILED', { jobId: doc.id, error }));
            continue;
        }
        try {
            await cancelProductOrderWithRefund({ jobId: doc.id, actor: 'system', actorUid: null, reason: 'seller_timeout_24h' });
            counts.expiredSeller += 1;
        }
        catch (error) {
            counts.failed += 1;
            console.error('PRODUCT_ORDER_EXPIRE_FAILED', { jobId: doc.id, error });
            await (0, staff_alert_1.notifyStaffOfEvent)('Ürün siparişi iadesi başarısız', doc.id, { type: 'product_order', jobId: doc.id }).catch(() => undefined);
        }
    }
    for (const doc of awaitingPayment.docs) {
        const order = (doc.data().productOrder ?? {});
        if (!(0, product_order_core_1.isUnpaidOrderExpired)(millis(order.createdAt), nowMs))
            continue;
        try {
            await cancelProductOrderWithRefund({ jobId: doc.id, actor: 'system', actorUid: null, reason: 'unpaid_24h' });
            counts.expiredUnpaid += 1;
        }
        catch (error) {
            counts.failed += 1;
            console.error('PRODUCT_ORDER_UNPAID_EXPIRE_FAILED', { jobId: doc.id, error });
        }
    }
    return counts;
}
exports.expireProductOrders = (0, scheduler_1.onSchedule)({
    schedule: 'every 30 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [iyzico_config_1.IYZICO_API_KEY, iyzico_config_1.IYZICO_SECRET_KEY, ...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS],
}, async () => {
    console.log('PRODUCT_ORDER_EXPIRE_RUN', await runExpireProductOrders());
    console.log('PRODUCT_ORDER_OVERDUE_INSTALLS', await alertOverdueInstalls(Date.now()).catch((error) => {
        console.error('PRODUCT_ORDER_OVERDUE_RUN_FAILED', { error });
        return 0;
    }));
});
exports.autoConfirmProductOrders = (0, scheduler_1.onSchedule)({
    schedule: 'every 60 minutes',
    timeZone: 'Europe/Istanbul',
    secrets: [iyzico_config_1.IYZICO_API_KEY, iyzico_config_1.IYZICO_SECRET_KEY, ...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS],
}, async () => {
    console.log('PRODUCT_ORDER_AUTO_CONFIRM_RUN', await runAutoConfirmProductOrders());
});
