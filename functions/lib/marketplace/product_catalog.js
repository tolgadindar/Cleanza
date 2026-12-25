"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setProductListingFeatured = exports.reviewProductListing = exports.setProviderInstallZones = exports.setProductListingAvailability = exports.productSellerTerms = exports.upsertProductListing = exports.SELLER_NOTICE_EVENT = void 0;
exports.listingReviewNotice = listingReviewNotice;
exports.listingNeedsTeamAlert = listingNeedsTeamAlert;
/**
 * Ürün + Montaj pazaryeri (Faz A) — satıcı ürünleri, montaj bölgeleri,
 * Cleanza ürün onayı.
 *
 * Gizlilik ayrımı (usta yalnız kendi tutarını görür, müşteri yalnız toplamı):
 *  - `productListings/{id}`: herkese açık (yayındaysa), yalnız müşteri fiyatı
 *    (`customerBasePrice`, komisyon + KDV dahil, montajsız).
 *  - `productListings/{id}/private/seller`: ustanın ürün fiyatı + ek montaj.
 *  - `providerInstallZones/{uid}`: herkese açık ilçe → müşteri montaj fiyatı.
 *  - `providerInstallZones/{uid}/private/seller`: ilçe → ustanın montaj ücreti.
 * Tüm yazımlar yalnız bu callable'lardan (firestore.rules istemciye kapalı).
 */
const tr_provinces_1 = require("../admin/tr_provinces");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const finance_config_1 = require("../pricing/finance_config");
const staff_permissions_1 = require("../admin/staff_permissions");
const notification_engine_1 = require("../notifications/notification_engine");
const email_provider_1 = require("../notifications/email_provider");
const notification_secrets_1 = require("../notifications/notification_secrets");
const staff_alert_1 = require("../notifications/staff_alert");
const provider_quick_lead_1 = require("./provider_quick_lead");
const product_order_core_1 = require("./product_order_core");
const regulated_work_gate_1 = require("./regulated_work_gate");
const provider_finance_private_1 = require("../payments/provider_finance_private");
const product_seller_terms_1 = require("./product_seller_terms");
const db = () => (0, admin_sdk_1.adminFirestore)();
const FieldValue = () => (0, admin_sdk_1.adminFieldValue)();
const MAX_LISTINGS_PER_SELLER = 50;
function text(value) {
    return String(value ?? '').trim();
}
function requireUid(request) {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    return uid;
}
async function loadApprovedSeller(uid) {
    const [capSnap, userSnap] = await Promise.all([
        db().collection('providerCapabilities').doc(`${uid}_${product_order_core_1.PRODUCT_SELLER_CAPABILITY}`).get(),
        db().collection('users').doc(uid).get(),
    ]);
    const user = (userSnap.data() ?? {});
    const verdict = (0, product_order_core_1.productSellerAllowed)(user, capSnap.exists ? text(capSnap.data()?.status) : null);
    if (!verdict.ok) {
        if (verdict.reason === 'not_provider') {
            throw new https_1.HttpsError('permission-denied', 'Ürün satışı yalnız usta hesaplarına açıktır.');
        }
        throw new https_1.HttpsError('failed-precondition', verdict.reason === 'blocked'
            ? 'Ürün satışınız Cleanza tarafından durduruldu. Destek ile iletişime geçin.'
            : 'Ürün satmak için usta hesabınızın onaylanmış olması gerekir.');
    }
    return user;
}
/** No tax plate, no product listing. Sandbox sellers only reach sandbox buyers. */
async function assertSellerCanInvoice(uid, user, message = provider_finance_private_1.PRODUCT_TAX_PLATE_MESSAGE) {
    if (user.isTestAccount === true)
        return;
    const finance = (await db().collection('providerFinancePrivate').doc(uid).get()).data() ?? {};
    if (!(0, provider_finance_private_1.canInvoiceBuyer)(finance))
        throw new https_1.HttpsError('failed-precondition', message);
}
/**
 * Kimin hesabına yazılıyor? Normalde çağıran usta. `onBehalfOfProviderId`
 * verilirse çağıran `providers.approve` yetkili aktif ekip üyesi olmalı
 * (CRM "usta adına ürün ekle"); ilan yine ustanın adına açılır, satıcı
 * uygunluğu + belge kapısı ustaya göre çalışır, ürün yine Cleanza onayına düşer.
 */
async function resolveSellerActor(request) {
    const uid = requireUid(request);
    const onBehalf = (0, product_order_core_1.parseOnBehalfOfProviderId)(request.data?.onBehalfOfProviderId);
    if (!onBehalf)
        return { sellerUid: uid, staffUid: null };
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'providers.approve');
    return { sellerUid: onBehalf, staffUid: ctx.uid };
}
async function recordStaffSellerAction(input) {
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: input.eventType,
        targetType: input.listingId ? 'productListing' : 'providerInstallZones',
        actorUid: input.staffUid,
        providerId: input.sellerUid,
        listingId: input.listingId ?? null,
        title: input.title ?? null,
        isTestData: input.isTestData,
    });
    await (0, notification_engine_1.createNotificationForUser)(input.sellerUid, exports.SELLER_NOTICE_EVENT, { title: "Cleanza ekibi Ürünlerim'i güncelledi", body: input.notifyBody, actionRoute: '/provider_products' }, { channelAllowlist: ['inApp'] }).catch(() => null);
}
/** Not 'jobStatusChanged': notification_policy drops it, so the seller never heard. */
exports.SELLER_NOTICE_EVENT = 'providerApplicationStatus';
function listingReviewNotice(approved, title, reason) {
    const heading = approved ? 'Ürününüz yayında' : 'Ürününüz onaylanmadı';
    return {
        title: heading,
        body: approved ? `${title} artık müşterilere görünüyor.` : `${title}: ${reason}`,
        emailSubject: `Cleanza: ${heading}`,
        actionRoute: '/provider_products',
    };
}
/** A new submission by a real seller; editing a product already waiting stays quiet. */
function listingNeedsTeamAlert(input) {
    return !input.staffUid && !input.isTestData && input.previousStatus !== 'pending_review';
}
const TEAM_ALERT_TIMEOUT_MS = 5000;
/** Push + e-mail. Never throws: the product is already saved and waiting in the CRM. */
async function alertTeamOfListing(listingId, sellerName, title) {
    const line = `${sellerName} • ${title}`;
    const sends = [
        (0, staff_alert_1.notifyStaffOfEvent)('Yeni ürün onay bekliyor', line, { type: 'product_listing_review', listingId }),
        (0, provider_quick_lead_1.resolveLeadAlertRecipient)().then((toEmail) => (0, email_provider_1.sendEmailNotification)({
            toEmail,
            subject: `Cleanza: Yeni ürün onay bekliyor — ${title}`,
            body: `${line}\n\nCRM > Ürünler bölümünden onaylayın ya da reddedin.`,
        })),
    ].map((send) => Promise.resolve(send).catch((error) => console.error('PRODUCT_LISTING_TEAM_ALERT_FAILED', { listingId, error: String(error) })));
    let timer;
    await Promise.race([
        Promise.all(sends),
        new Promise((resolve) => {
            timer = setTimeout(resolve, TEAM_ALERT_TIMEOUT_MS);
        }),
    ]);
    clearTimeout(timer);
}
function testMarkers(user, uid) {
    const isTestData = user.isTestAccount === true;
    return {
        isTestData,
        testRunId: isTestData
            ? text(user.activeSuperTestRunId ?? user.testRunId) || `legal_gate_${uid}`
            : null,
    };
}
exports.upsertProductListing = (0, https_1.onCall)({ enforceAppCheck: true, secrets: [...notification_secrets_1.NOTIFICATION_EMAIL_SECRETS] }, async (request) => {
    const { sellerUid: uid, staffUid } = await resolveSellerActor(request);
    const user = await loadApprovedSeller(uid);
    await assertSellerCanInvoice(uid, user);
    const data = (request.data ?? {});
    const input = (0, product_order_core_1.normalizeProductListingInput)(data, uid);
    const listingId = text(data.listingId);
    const markers = testMarkers(user, uid);
    // Belgeli tür (sigorta, klima F-gaz, kombi doğalgaz): satıcı ilanı açarken
    // de türün hizmetindeki belge kapısından geçer, müşteri satın alınamayacak
    // ürün görmesin. grandfather modunda etkisiz; sipariş anında yeniden çalışır.
    for (const gateJob of (0, product_order_core_1.productGateJobs)([input.productType], input.title)) {
        await (0, regulated_work_gate_1.assertRegulatedWorkEligible)({ providerId: uid, job: { ...gateJob, ...markers } });
    }
    let ref;
    let creating = false;
    let previousStatus = '';
    if (listingId) {
        ref = db().collection('productListings').doc(listingId);
        const snap = await ref.get();
        if (!snap.exists || text(snap.data()?.providerId) !== uid) {
            throw new https_1.HttpsError('permission-denied', 'Bu ürün size ait değil.');
        }
        previousStatus = text(snap.data()?.status);
    }
    else {
        const count = await db().collection('productListings').where('providerId', '==', uid).count().get();
        if (count.data().count >= MAX_LISTINGS_PER_SELLER) {
            throw new https_1.HttpsError('resource-exhausted', `En fazla ${MAX_LISTINGS_PER_SELLER} ürün eklenebilir.`);
        }
        ref = db().collection('productListings').doc();
        creating = true;
    }
    // Satıcı şartları: yalnız satıcının kendisi onaylar. Ekip usta adına
    // kaydedebilir, ama onay ustada bekler (yayına alma o zaman açılır).
    let termsPending = false;
    if (!(await (0, product_seller_terms_1.hasAcceptedSellerTerms)(uid))) {
        if (staffUid)
            termsPending = true;
        else if (text(data.acceptedSellerTermsVersion) === product_seller_terms_1.SELLER_TERMS_VERSION) {
            await (0, product_seller_terms_1.recordSellerTermsAcceptance)(uid, markers);
        }
        else {
            throw new https_1.HttpsError('failed-precondition', product_seller_terms_1.SELLER_TERMS_REQUIRED_MESSAGE);
        }
    }
    const config = await (0, finance_config_1.readFinanceConfig)();
    const ts = FieldValue().serverTimestamp();
    // A product is sold where its seller installs: the province of their zones.
    const zones = (await db().collection('providerInstallZones').doc(uid).get()).data() ?? {};
    const publicDoc = {
        listingId: ref.id,
        providerId: uid,
        providerName: text(user.fullName ?? user.name ?? user.displayName) || 'Cleanza Satıcısı',
        providerPhotoUrl: text(user.photoUrl ?? user.profileImageUrl) || null,
        serviceId: (0, product_order_core_1.productTypeServiceId)(input.productType),
        productType: input.productType,
        subType: input.subType,
        condition: input.condition,
        // 2. el beyanı müşteriye aynen gösterilir; sıfıra dönen ilanda silinir.
        usedDetails: input.usedDetails ?? FieldValue().delete(),
        title: input.title,
        description: input.description,
        dimensions: input.dimensions || null,
        images: input.images,
        inStock: input.inStock,
        city: (0, product_order_core_1.productCity)(zones.city),
        customerBasePrice: (0, product_order_core_1.customerDisplayPrice)(input.productPrice + input.extraInstallFee, config),
        // Her yeni ya da değişen ürün Cleanza onayına gider (belge §3.2).
        status: 'pending_review',
        submittedAt: ts,
        rejectionReason: FieldValue().delete(),
        ...markers,
        updatedAt: ts,
    };
    if (staffUid) {
        // Ekip girdi: kim girdi izi (onay ekranında ve denetimde görünür).
        publicDoc.lastEditedByStaffUid = staffUid;
        if (creating)
            publicDoc.createdByStaffUid = staffUid;
    }
    if (creating) {
        publicDoc.createdAt = ts;
        publicDoc.salesCount = 0;
        publicDoc.ratingSum = 0;
        publicDoc.ratingCount = 0;
    }
    const batch = db().batch();
    batch.set(ref, publicDoc, { merge: true });
    batch.set(ref.collection('private').doc('seller'), {
        providerId: uid,
        productPrice: input.productPrice,
        extraInstallFee: input.extraInstallFee,
        updatedAt: ts,
    });
    await batch.commit();
    if (staffUid) {
        await recordStaffSellerAction({
            staffUid,
            sellerUid: uid,
            eventType: 'product_listing_staff_upsert',
            isTestData: markers.isTestData,
            listingId: ref.id,
            title: input.title,
            notifyBody: termsPending
                ? `${input.title} adınıza eklendi. Yayına çıkması için Ürünlerim'den satıcı şartlarını onaylayın, fiyatı kontrol edin.`
                : `${input.title} adınıza eklendi, onaydan sonra yayında. Fiyatı Ürünlerim'den kontrol edin.`,
        });
    }
    if (listingNeedsTeamAlert({ staffUid, isTestData: markers.isTestData, previousStatus })) {
        await alertTeamOfListing(ref.id, String(publicDoc.providerName), input.title);
    }
    return { ok: true, listingId: ref.id, status: 'pending_review' };
});
/**
 * Satıcı şartları: metin, sürüm ve satıcının onayı. `acceptVersion` yalnız
 * satıcının kendisinden kabul edilir; ekip usta adına yalnız durumu görür.
 */
exports.productSellerTerms = (0, https_1.onCall)({ enforceAppCheck: true }, async (request) => {
    const { sellerUid, staffUid } = await resolveSellerActor(request);
    const acceptVersion = text(request.data?.acceptVersion);
    let accepted = await (0, product_seller_terms_1.hasAcceptedSellerTerms)(sellerUid);
    if (acceptVersion && !accepted) {
        if (staffUid)
            throw new https_1.HttpsError('permission-denied', 'Satıcı şartlarını yalnız usta kendisi onaylar.');
        if (acceptVersion !== product_seller_terms_1.SELLER_TERMS_VERSION) {
            throw new https_1.HttpsError('failed-precondition', 'Satıcı şartları güncellendi. Ekranı yenileyip yeniden okuyun.');
        }
        const user = await loadApprovedSeller(sellerUid);
        await (0, product_seller_terms_1.recordSellerTermsAcceptance)(sellerUid, testMarkers(user, sellerUid));
        accepted = true;
    }
    return { version: product_seller_terms_1.SELLER_TERMS_VERSION, title: product_seller_terms_1.SELLER_TERMS_TITLE, items: [...product_seller_terms_1.SELLER_TERMS_ITEMS], accepted };
});
exports.setProductListingAvailability = (0, https_1.onCall)({ enforceAppCheck: true }, async (request) => {
    const uid = requireUid(request);
    const listingId = text(request.data?.listingId);
    const action = text(request.data?.action);
    if (!listingId || !['pause', 'activate', 'in_stock', 'out_of_stock'].includes(action)) {
        throw new https_1.HttpsError('invalid-argument', 'Ürün ve işlem gerekli.');
    }
    const ref = db().collection('productListings').doc(listingId);
    const listing = (await ref.get()).data() ?? {};
    if (text(listing.providerId) !== uid)
        throw new https_1.HttpsError('permission-denied', 'Bu ürün size ait değil.');
    const status = text(listing.status);
    const ts = FieldValue().serverTimestamp();
    if (action === 'in_stock' || action === 'out_of_stock') {
        await ref.set({ inStock: action === 'in_stock', updatedAt: ts }, { merge: true });
        return { ok: true, status };
    }
    if (action === 'pause') {
        if (status !== 'active')
            throw new https_1.HttpsError('failed-precondition', 'Yalnız yayındaki ürün durdurulabilir.');
        await ref.set({ status: 'paused', updatedAt: ts }, { merge: true });
        return { ok: true, status: 'paused' };
    }
    // activate: yalnız daha önce onaylanıp durdurulmuş, değişmemiş ürün.
    if (status !== 'paused' || listing.approvedAt == null) {
        throw new https_1.HttpsError('failed-precondition', 'Ürün Cleanza onayı bekliyor.');
    }
    await assertSellerCanInvoice(uid, await loadApprovedSeller(uid));
    if (!(await (0, product_seller_terms_1.hasAcceptedSellerTerms)(uid))) {
        throw new https_1.HttpsError('failed-precondition', product_seller_terms_1.SELLER_TERMS_REQUIRED_MESSAGE);
    }
    await ref.set({ status: 'active', updatedAt: ts }, { merge: true });
    return { ok: true, status: 'active' };
});
exports.setProviderInstallZones = (0, https_1.onCall)({ enforceAppCheck: true }, async (request) => {
    const { sellerUid: uid, staffUid } = await resolveSellerActor(request);
    const user = await loadApprovedSeller(uid);
    const ref = db().collection('providerInstallZones').doc(uid);
    // The seller picks one province and installs in its districts. An app that
    // sends none (before 2026-12-21) keeps the province already saved.
    const asked = text(request.data?.city);
    const city = asked ? (0, tr_provinces_1.canonicalProvince)(asked) : (0, product_order_core_1.productCity)((await ref.get()).data()?.city);
    if (!city)
        throw new https_1.HttpsError('invalid-argument', 'İl seçin.');
    const fees = (0, product_order_core_1.normalizeInstallZoneFees)(request.data?.fees, city);
    const config = await (0, finance_config_1.readFinanceConfig)();
    const customerFees = {};
    for (const [district, fee] of Object.entries(fees)) {
        customerFees[district] = (0, product_order_core_1.customerDisplayPrice)(fee, config);
    }
    const ts = FieldValue().serverTimestamp();
    const batch = db().batch();
    // Their products follow them: a product is sold in its seller's province.
    const listings = await db().collection('productListings').where('providerId', '==', uid).get();
    for (const doc of listings.docs) {
        if ((0, product_order_core_1.productCity)(doc.data().city) !== city)
            batch.update(doc.ref, { city, updatedAt: ts });
    }
    batch.set(ref, {
        providerId: uid,
        city,
        districts: Object.keys(fees).sort(),
        customerFees,
        ...testMarkers(user, uid),
        updatedAt: ts,
    });
    batch.set(ref.collection('private').doc('seller'), { providerId: uid, fees, updatedAt: ts });
    await batch.commit();
    if (staffUid) {
        await recordStaffSellerAction({
            staffUid,
            sellerUid: uid,
            eventType: 'install_zones_staff_set',
            isTestData: testMarkers(user, uid).isTestData,
            notifyBody: `Montaj ilçeleriniz adınıza kaydedildi (${Object.keys(fees).length} ilçe). Ücretleri Ürünlerim'den kontrol edin.`,
        });
    }
    return { ok: true, districtCount: Object.keys(fees).length };
});
exports.reviewProductListing = (0, https_1.onCall)({ enforceAppCheck: true, secrets: [...notification_secrets_1.NOTIFICATION_EMAIL_SECRETS] }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'providers.approve');
    const listingId = text(request.data?.listingId);
    const decision = text(request.data?.decision);
    const reason = text(request.data?.reason).slice(0, 500);
    if (!listingId || !['approve', 'reject'].includes(decision)) {
        throw new https_1.HttpsError('invalid-argument', 'Ürün ve karar gerekli.');
    }
    if (decision === 'reject' && reason.length < 5) {
        throw new https_1.HttpsError('invalid-argument', 'Ret gerekçesi yazın.');
    }
    const ref = db().collection('productListings').doc(listingId);
    const listing = (await ref.get()).data();
    if (!listing)
        throw new https_1.HttpsError('not-found', 'Ürün bulunamadı.');
    if (text(listing.status) !== 'pending_review') {
        throw new https_1.HttpsError('failed-precondition', 'Ürün onay beklemiyor.');
    }
    if (decision === 'approve' && listing.isTestData !== true) {
        await assertSellerCanInvoice(text(listing.providerId), {}, 'Bu ustanın fatura için onaylanmış finans profili yok. Önce vergi bilgileri onaylanmalı.');
    }
    if (decision === 'approve' && !(await (0, product_seller_terms_1.hasAcceptedSellerTerms)(text(listing.providerId)))) {
        throw new https_1.HttpsError('failed-precondition', 'Usta satıcı şartlarını henüz onaylamadı. Ürünlerim ekranından onaylayınca yayına alabilirsiniz.');
    }
    const ts = FieldValue().serverTimestamp();
    await ref.set(decision === 'approve'
        ? { status: 'active', approvedAt: ts, firstApprovedAt: listing.firstApprovedAt ?? listing.approvedAt ?? ts,
            reviewedAt: ts, reviewedBy: ctx.uid, updatedAt: ts }
        : { status: 'rejected', rejectionReason: reason, reviewedAt: ts, reviewedBy: ctx.uid, updatedAt: ts }, { merge: true });
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'product_listing_reviewed',
        targetType: 'productListing',
        actorUid: ctx.uid,
        listingId,
        providerId: text(listing.providerId),
        decision,
        reason: reason || null,
        isTestData: listing.isTestData === true,
    });
    // No SMS: a new SMS text needs the owner's approval.
    await (0, notification_engine_1.createNotificationForUser)(text(listing.providerId), exports.SELLER_NOTICE_EVENT, listingReviewNotice(decision === 'approve', text(listing.title), reason), { channelAllowlist: ['inApp', 'email'] }).catch(() => null);
    return { ok: true, status: decision === 'approve' ? 'active' : 'rejected' };
});
/**
 * Staff put a live product at the front of the shop window ("Öne çıkan") or
 * take it back (owner, 2026-12-13). Nothing else writes `featured`: clients
 * cannot write a listing at all. `rank` 1-999, smaller comes first.
 */
exports.setProductListingFeatured = (0, https_1.onCall)({ enforceAppCheck: true }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'providers.approve');
    const listingId = text(request.data?.listingId);
    const featured = request.data?.featured;
    if (!listingId || typeof featured !== 'boolean') {
        throw new https_1.HttpsError('invalid-argument', 'Ürün ve öne çıkarma kararı gerekli.');
    }
    const rawRank = request.data?.rank;
    const rank = Math.floor(Number(rawRank));
    if (featured && rawRank != null && !(rank >= 1 && rank <= 999)) {
        throw new https_1.HttpsError('invalid-argument', 'Sıra 1 ile 999 arasında olmalı.');
    }
    const ref = db().collection('productListings').doc(listingId);
    const listing = (await ref.get()).data();
    if (!listing)
        throw new https_1.HttpsError('not-found', 'Ürün bulunamadı.');
    if (featured && text(listing.status) !== 'active') {
        throw new https_1.HttpsError('failed-precondition', 'Yalnız yayındaki ürün öne çıkarılabilir.');
    }
    const remove = FieldValue().delete();
    await ref.set(featured
        ? {
            featured: true,
            featuredRank: rawRank != null ? rank : remove,
            featuredAt: FieldValue().serverTimestamp(),
            featuredBy: ctx.uid,
        }
        : { featured: false, featuredRank: remove, featuredAt: remove, featuredBy: remove }, { merge: true });
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'product_listing_featured',
        targetType: 'productListing',
        actorUid: ctx.uid,
        listingId,
        providerId: text(listing.providerId),
        featured,
        rank: featured && rawRank != null ? rank : null,
        isTestData: listing.isTestData === true,
    });
    return { ok: true, featured };
});
