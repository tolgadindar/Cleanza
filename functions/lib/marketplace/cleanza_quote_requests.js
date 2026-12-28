"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.selectCleanzaQuote = exports.declineCleanzaQuote = exports.submitCleanzaQuote = exports.requestCleanzaQuotes = exports.QUOTE_TEXTS = exports.PROVIDER_QUOTES_ROUTE = exports.MAX_OPEN_QUOTE_REQUESTS = exports.CLEANZA_QUOTES = void 0;
exports.quoteJobBlock = quoteJobBlock;
exports.closeOpenCleanzaQuotes = closeOpenCleanzaQuotes;
/**
 * "Cleanza Halletsin": collect prices from several ustas, the team picks one
 * (owner decision 2026-12-28).
 *
 * Staff ask up to MAX_OPEN_QUOTE_REQUESTS suitable ustas. Each answers without
 * seeing the open address or the customer's name and phone, and never sees the
 * other prices. The answers live in `cleanzaQuotes/{jobId}_{providerId}`, NOT in
 * `offers`: that collection is readable by every signed-in user, notifies the
 * customer and moves the job's status. Only the picked price becomes an offer,
 * through the same job/offer shape as dispatchJobToInternalTeam, so checkout,
 * closing and payout are unchanged. The customer sees one total.
 */
const https_1 = require("firebase-functions/v2/https");
const internal_team_dispatch_1 = require("../admin/internal_team_dispatch");
const staff_permissions_1 = require("../admin/staff_permissions");
const ai_core_1 = require("../ai/ai_core");
const phone_identity_registry_1 = require("../identity/phone_identity_registry");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const legal_acceptance_assert_1 = require("../legal/legal_acceptance_assert");
const event_catalog_1 = require("../notifications/event_catalog");
const notification_engine_1 = require("../notifications/notification_engine");
const notification_secrets_1 = require("../notifications/notification_secrets");
const offer_received_copy_1 = require("../notifications/offer_received_copy");
const staff_alert_1 = require("../notifications/staff_alert");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const app_check_policy_1 = require("../security/app_check_policy");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const project_desk_core_1 = require("./project_desk_core");
const provider_offer_eligibility_1 = require("./provider_offer_eligibility");
exports.CLEANZA_QUOTES = 'cleanzaQuotes';
exports.MAX_OPEN_QUOTE_REQUESTS = 5;
exports.PROVIDER_QUOTES_ROUTE = '/provider_quotes';
const PROVIDER_QUOTES_LINK = `https://cleanza-app-35ca2.web.app/#${exports.PROVIDER_QUOTES_ROUTE}`;
/** Texts the usta receives. New wording needs the owner's approval. */
exports.QUOTE_TEXTS = {
    requestTitle: 'Bir iş için fiyatınızı istiyoruz',
    requestBody: 'İşi inceleyip fiyatınızı yazın. Seçilirseniz size haber veririz.',
    requestSms: `Cleanza: Bir is icin fiyatinizi istiyoruz. Inceleyip fiyatinizi yazin: ${PROVIDER_QUOTES_LINK}`,
    selectedBody: 'Fiyatınız seçildi. Müşteri ödeme yapınca adres açılır.',
    selectedSms: 'Cleanza: Fiyatiniz secildi. Musteri odeme yapinca haber verecegiz, once yola cikmayin.',
};
/** Statuses that still count against the limit and may still be picked. */
const OPEN_QUOTE_STATUSES = new Set(['requested', 'quoted']);
const db = () => (0, admin_sdk_1.adminFirestore)();
const text = (value) => String(value ?? '').trim();
const quoteRef = (jobId, providerId) => db().collection(exports.CLEANZA_QUOTES).doc(`${jobId}_${providerId}`);
/** Why prices cannot be collected (or picked) for this job; null when they can. */
function quoteJobBlock(job) {
    if (job.cleanzaManaged !== true)
        return 'Bu iş "Cleanza Halletsin" işi değil.';
    if (text(job.organizationId))
        return 'Kurumsal işte bu yol kullanılamaz.';
    if (text(job.invitedProviderId))
        return 'Bu işe tek bir usta davet edilmiş.';
    if (text(job.providerId) || text(job.acceptedProviderId) || job.dispatchedToInternalTeam === true) {
        return 'Bu işe zaten bir usta atanmış.';
    }
    if ((0, project_desk_core_1.isProjectDeskMarketplaceBlocked)(job))
        return 'Bu iş Proje Masası incelemesinde.';
    if (!(0, internal_team_dispatch_1.isDispatchableJob)(job))
        return 'Bu iş artık fiyat almıyor.';
    const paymentStatus = text(job.paymentStatus);
    if (paymentStatus && paymentStatus !== 'not_paid')
        return 'Ödeme süreci başlamış.';
    return null;
}
/** The normal offer gate, run as if this usta were the job's invitee. */
async function assertUstaSuitable(providerId, provider, jobId, job) {
    if (!provider)
        throw new https_1.HttpsError('not-found', 'Usta hesabı bulunamadı.');
    if ((job.isTestData === true) !== (provider.isTestAccount === true)) {
        throw new https_1.HttpsError('failed-precondition', 'Test ve gerçek hesap ayrımı uyuşmuyor.');
    }
    const customerId = text(job.customerId ?? job.userId);
    if (providerId === customerId || (await (0, phone_identity_registry_1.separateBuyerOwnerUid)(customerId)) === providerId) {
        throw new https_1.HttpsError('failed-precondition', 'İş sahibi kendi işine fiyat veremez.');
    }
    await (0, provider_offer_eligibility_1.assertProviderCanSubmitOffer)({
        providerId,
        provider,
        job: { ...job, id: jobId, invitedProviderId: providerId },
    });
}
function requireOpenJob(job) {
    if (!job)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    const block = quoteJobBlock(job);
    if (block)
        throw new https_1.HttpsError('failed-precondition', block);
    return job;
}
const readJob = async (jobId) => requireOpenJob((await db().collection('jobs').doc(jobId).get()).data());
exports.requestCleanzaQuotes = (0, https_1.onCall)({ region: 'us-central1', secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'emergency.reassign');
    const jobId = text(request.data?.jobId);
    const raw = Array.isArray(request.data?.providerIds) ? request.data.providerIds : [];
    const providerIds = [...new Set(raw.map(text).filter(Boolean))];
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli.');
    if (!providerIds.length || providerIds.length > exports.MAX_OPEN_QUOTE_REQUESTS) {
        throw new https_1.HttpsError('invalid-argument', `1 ile ${exports.MAX_OPEN_QUOTE_REQUESTS} arasında usta seçin.`);
    }
    const job = await readJob(jobId);
    const results = [];
    // One by one: an unsuitable usta must not stop the others.
    for (const providerId of providerIds) {
        try {
            const provider = (await db().collection('users').doc(providerId).get()).data();
            await assertUstaSuitable(providerId, provider, jobId, job);
            const round = await openRequest({ jobId, providerId, provider: provider, staffUid: ctx.uid });
            const notified = await (0, notification_engine_1.createNotificationForUser)(providerId, 'jobInvitation', {
                title: exports.QUOTE_TEXTS.requestTitle,
                body: exports.QUOTE_TEXTS.requestBody,
                emailSubject: `Cleanza | ${exports.QUOTE_TEXTS.requestTitle}`,
                actionRoute: exports.PROVIDER_QUOTES_ROUTE,
            }, {
                notificationId: `${providerId}_cleanzaQuote_${jobId}_${round}`,
                smsOverride: exports.QUOTE_TEXTS.requestSms,
            }).catch((error) => {
                console.error('CLEANZA_QUOTE_NOTIFY_FAILED', { jobId, providerId, error });
                return null;
            });
            results.push({ providerId, ok: true, notified: notified != null });
        }
        catch (error) {
            if (!(error instanceof https_1.HttpsError))
                throw error;
            results.push({ providerId, ok: false, message: error.message });
        }
    }
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'cleanza_quotes_requested',
        targetType: 'job',
        actorUid: ctx.uid,
        jobId,
        providerIds: results.filter((r) => r.ok).map((r) => r.providerId),
        isTestData: job.isTestData === true,
    });
    return { ok: true, jobId, results };
});
/** Returns the round; asking an usta again whose request is open changes nothing. */
async function openRequest(input) {
    const { jobId, providerId, provider } = input;
    const jobRef = db().collection('jobs').doc(jobId);
    const ref = quoteRef(jobId, providerId);
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    return db().runTransaction(async (tx) => {
        const [jobSnap, existing, all] = await Promise.all([
            tx.get(jobRef),
            tx.get(ref),
            tx.get(db().collection(exports.CLEANZA_QUOTES).where('jobId', '==', jobId)),
        ]);
        const job = requireOpenJob(jobSnap.data());
        const previous = existing.data();
        const round = Number(previous?.round ?? 0);
        if (previous && OPEN_QUOTE_STATUSES.has(text(previous.status)))
            return round;
        const open = all.docs.filter((d) => OPEN_QUOTE_STATUSES.has(text(d.data().status))).length;
        if (open >= exports.MAX_OPEN_QUOTE_REQUESTS) {
            throw new https_1.HttpsError('failed-precondition', `Bir iş için aynı anda en çok ${exports.MAX_OPEN_QUOTE_REQUESTS} ustadan fiyat istenir.`);
        }
        tx.set(ref, {
            jobId,
            providerId,
            providerName: text(provider.publicDisplayName ?? provider.displayName) || 'Usta',
            status: 'requested',
            round: round + 1,
            jobTitle: text(job.title) || text(job.category),
            jobCategory: text(job.category),
            // The customer may have typed a phone number into the description.
            jobDescription: (0, ai_core_1.redactSensitiveFragments)(text(job.description)).text,
            jobCity: text(job.city),
            jobDistrict: text(job.district),
            jobIsEmergency: job.isEmergency === true,
            isTestData: job.isTestData === true,
            requestedByUid: input.staffUid,
            requestedAt: now,
            updatedAt: now,
        });
        return round + 1;
    });
}
async function ownOpenQuote(tx, jobId, uid) {
    const ref = quoteRef(jobId, uid);
    const [jobSnap, snap] = await Promise.all([tx.get(db().collection('jobs').doc(jobId)), tx.get(ref)]);
    const quote = snap.data();
    if (!quote || text(quote.providerId) !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu iş için sizden fiyat istenmedi.');
    }
    if (!OPEN_QUOTE_STATUSES.has(text(quote.status))) {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş artık fiyat almıyor.');
    }
    return { ref, job: requireOpenJob(jobSnap.data()) };
}
/** The usta sends a price, or changes it while nothing is picked yet. */
exports.submitCleanzaQuote = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    (0, app_check_policy_1.observeAppCheckToken)(request, 'submitCleanzaQuote');
    const uid = text(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    await (0, abuse_rate_limit_1.assertUserRateLimit)({ subjectId: uid, action: 'submitCleanzaQuote', ...abuse_rate_limit_1.RATE_LIMITS.submitProviderOffer });
    await (0, phone_verification_core_1.assertProviderCanSubmitOffer)(uid, request.auth?.token?.phone_number);
    const jobId = text(request.data?.jobId);
    const price = Number(request.data?.price);
    const note = (0, ai_core_1.redactSensitiveFragments)(text(request.data?.note)).text.slice(0, 500);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'İş kimliği gerekli.');
    if (!Number.isFinite(price) || price <= 0)
        throw new https_1.HttpsError('invalid-argument', 'Geçerli bir fiyat yazın.');
    const job = await readJob(jobId);
    await (0, legal_acceptance_assert_1.assertLegalRequirements)({
        uid,
        actionKey: legal_acceptance_assert_1.LegalProtectedAction.providerOfferSubmit,
        isTestData: job.isTestData === true,
        testRunId: text(job.testRunId),
    });
    const provider = (await db().collection('users').doc(uid).get()).data();
    await assertUstaSuitable(uid, provider, jobId, job);
    await db().runTransaction(async (tx) => {
        const own = await ownOpenQuote(tx, jobId, uid);
        const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(price, undefined, { isEmergency: own.job.isEmergency === true });
        const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
        tx.update(own.ref, {
            status: 'quoted',
            price: pricing.providerAmount,
            // For the CRM list, urgent fee included; the usta's screen never shows it.
            customerTotal: pricing.customerTotal,
            note: note || null,
            quotedAt: now,
            updatedAt: now,
        });
    });
    await (0, staff_alert_1.notifyStaffOfEvent)('Ustadan fiyat geldi', `${text(job.title) || 'Halletsin işi'}: ${(0, offer_received_copy_1.formatTl)(price)} TL. CRM > İşler bölümünden bakın.`, { type: 'cleanza_quote', jobId }).catch((error) => console.error('notifyStaffOfEvent(cleanza_quote) failed', error));
    return { ok: true, jobId };
});
exports.declineCleanzaQuote = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const uid = text(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const jobId = text(request.data?.jobId);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'İş kimliği gerekli.');
    await db().runTransaction(async (tx) => {
        const own = await ownOpenQuote(tx, jobId, uid);
        const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
        tx.update(own.ref, { status: 'declined', declinedAt: now, updatedAt: now });
    });
    return { ok: true, jobId };
});
/** Staff pick one price: it becomes the job's accepted offer, the customer pays. */
exports.selectCleanzaQuote = (0, https_1.onCall)({ region: 'us-central1', secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'emergency.reassign');
    const jobId = text(request.data?.jobId);
    const providerId = text(request.data?.providerId);
    const expectedPrice = Number(request.data?.expectedPrice);
    if (!jobId || !providerId || !Number.isFinite(expectedPrice)) {
        throw new https_1.HttpsError('invalid-argument', 'jobId, providerId ve expectedPrice gerekli.');
    }
    const job = await readJob(jobId);
    const userRef = db().collection('users').doc(providerId);
    await assertUstaSuitable(providerId, (await userRef.get()).data(), jobId, job);
    const jobRef = db().collection('jobs').doc(jobId);
    const offerRef = db().collection('offers').doc();
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const picked = await db().runTransaction(async (tx) => {
        const [jobSnap, userSnap, financeSnap, quotes, offers] = await Promise.all([
            tx.get(jobRef),
            tx.get(userRef),
            tx.get(db().collection('providerFinancePrivate').doc(providerId)),
            tx.get(db().collection(exports.CLEANZA_QUOTES).where('jobId', '==', jobId)),
            tx.get(db().collection('offers').where('jobId', '==', jobId)),
        ]);
        const fresh = requireOpenJob(jobSnap.data());
        const provider = (userSnap.data() ?? {});
        const quote = quotes.docs.find((d) => d.data().providerId === providerId)?.data();
        if (text(quote?.status) !== 'quoted') {
            throw new https_1.HttpsError('failed-precondition', 'Bu ustanın geçerli bir fiyatı yok.');
        }
        // The usta may have changed the price while staff were looking at the list.
        if (Number(quote?.price) !== expectedPrice) {
            throw new https_1.HttpsError('aborted', 'Usta fiyatını değiştirdi. Yeni fiyata bakıp tekrar seçin.');
        }
        const activeJobId = text(provider.activeJobId);
        if (activeJobId && activeJobId !== jobId) {
            throw new https_1.HttpsError('failed-precondition', 'Ustanın devam eden başka bir işi var.');
        }
        // Without an iyzico account the customer could not pay (seen 2026-10-03).
        if (!text(financeSnap.data()?.subMerchantKey)) {
            throw new https_1.HttpsError('failed-precondition', 'Ustanın ödeme hesabı hazır değil. Önce IBAN ve vergi bilgisini onaylayın.');
        }
        const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(expectedPrice, undefined, {
            isEmergency: fresh.isEmergency === true,
        });
        tx.set(offerRef, {
            jobId,
            providerId,
            customerId: text(fresh.customerId ?? fresh.userId),
            providerName: text(provider.publicDisplayName ?? provider.displayName) || 'Usta',
            providerEmail: text(provider.email),
            price: pricing.providerAmount,
            note: null,
            status: 'accepted',
            offerType: 'cleanza_quote',
            createdAt: now,
            updatedAt: now,
            ...(0, cleanza_pricing_1.pricingFieldsForCustomer)(pricing),
            ...(provider.isTestAccount === true ? { isTestAccount: true } : {}),
        });
        for (const doc of offers.docs)
            tx.update(doc.ref, { status: 'not_selected', updatedAt: now });
        for (const doc of quotes.docs) {
            const mine = doc.data().providerId === providerId;
            if (!mine && !OPEN_QUOTE_STATUSES.has(text(doc.data().status)))
                continue;
            tx.update(doc.ref, {
                status: mine ? 'selected' : 'not_selected',
                ...(mine ? { selectedAt: now, selectedByUid: ctx.uid, offerId: offerRef.id } : {}),
                updatedAt: now,
            });
        }
        tx.update(jobRef, {
            providerId,
            acceptedProviderId: providerId,
            acceptedOfferId: offerRef.id,
            selectedOfferId: offerRef.id,
            status: 'payment_pending',
            offerStatus: 'accepted',
            paymentStage: 'cleanzaEscrow',
            paymentStatus: 'pending',
            isMockPayment: false,
            agreedPrice: pricing.providerAmount,
            visibleToNormalProviders: false,
            addressLocked: true,
            fullAddressHidden: true,
            addressHiddenUntilPayment: true,
            lastStatusAt: now,
            updatedAt: now,
        });
        const lock = {
            activeJobId: jobId,
            isLockedByActiveJob: true,
            lockReason: 'offer_accepted_payment_pending',
            lockedAt: now,
            updatedAt: now,
        };
        tx.set(userRef, lock, { merge: true });
        tx.set(db().collection('providers').doc(providerId), lock, { merge: true });
        return { customerTotal: pricing.customerTotal, price: pricing.providerAmount };
    });
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'cleanza_quote_selected',
        targetType: 'job',
        actorUid: ctx.uid,
        jobId,
        providerId,
        offerId: offerRef.id,
        price: picked.price,
        isTestData: job.isTestData === true,
    });
    const copy = event_catalog_1.EVENT_COPY.offerAccepted;
    await (0, notification_engine_1.createNotificationForUser)(providerId, 'offerAccepted', {
        title: copy.title,
        body: exports.QUOTE_TEXTS.selectedBody,
        relatedJobId: jobId,
        relatedOfferId: offerRef.id,
        actionRoute: copy.actionRoute,
    }, {
        notificationId: `${providerId}_offerAccepted_${offerRef.id}`,
        smsOverride: exports.QUOTE_TEXTS.selectedSms,
    }).catch((error) => console.error('CLEANZA_QUOTE_SELECTED_NOTIFY_FAILED', { jobId, providerId, error }));
    return { ok: true, jobId, offerId: offerRef.id, ...picked };
});
/** The job was cancelled or went another way: nobody should still be asked for a price. */
async function closeOpenCleanzaQuotes(jobId) {
    const snap = await db().collection(exports.CLEANZA_QUOTES).where('jobId', '==', jobId).get();
    const open = snap.docs.filter((d) => OPEN_QUOTE_STATUSES.has(text(d.data().status)));
    if (!open.length)
        return;
    const batch = db().batch();
    for (const doc of open) {
        batch.update(doc.ref, { status: 'closed', updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp() });
    }
    await batch.commit();
}
