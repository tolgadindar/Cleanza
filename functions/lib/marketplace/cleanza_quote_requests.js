"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.presentCleanzaQuotes = exports.declineCleanzaQuote = exports.submitCleanzaQuote = exports.requestCleanzaQuotes = exports.CLEANZA_QUOTE_OFFER = exports.QUOTE_TEXTS = exports.PROVIDER_QUOTES_ROUTE = exports.MAX_OPEN_QUOTE_REQUESTS = exports.CLEANZA_QUOTES = void 0;
exports.quoteJobBlock = quoteJobBlock;
exports.offersReadyCopy = offersReadyCopy;
exports.closeCleanzaQuotes = closeCleanzaQuotes;
/**
 * "Cleanza Halletsin": collect prices from several ustas, the customer picks one
 * (owner decision 2026-12-28).
 *
 * Staff ask up to MAX_OPEN_QUOTE_REQUESTS suitable ustas. Each answers without
 * seeing the open address or the customer's name and phone, and never sees the
 * other prices. The answers live in `cleanzaQuotes/{jobId}_{providerId}`, NOT in
 * `offers`: that collection is readable by every signed-in user and belongs to
 * the customer's list. When staff present the prices they become ordinary
 * pending offers in one go, with one message to the customer; from there
 * acceptOfferForJob, checkout, closing and payout are unchanged.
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
const push_provider_1 = require("../notifications/push_provider");
const staff_alert_1 = require("../notifications/staff_alert");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const app_check_policy_1 = require("../security/app_check_policy");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const job_cancelled_statuses_1 = require("./job_cancelled_statuses");
const project_desk_core_1 = require("./project_desk_core");
const provider_offer_eligibility_1 = require("./provider_offer_eligibility");
const submit_provider_offer_1 = require("./submit_provider_offer");
exports.CLEANZA_QUOTES = 'cleanzaQuotes';
exports.MAX_OPEN_QUOTE_REQUESTS = 5;
exports.PROVIDER_QUOTES_ROUTE = '/provider_quotes';
const PROVIDER_QUOTES_LINK = `https://cleanza-app-35ca2.web.app/#${exports.PROVIDER_QUOTES_ROUTE}`;
/** Texts the usta receives. New wording needs the owner's approval. */
exports.QUOTE_TEXTS = {
    requestTitle: 'Bir iş için fiyatınızı istiyoruz',
    requestBody: 'İşi inceleyip fiyatınızı yazın. Seçilirseniz size haber veririz.',
    requestSms: `Cleanza: Bir is icin fiyatinizi istiyoruz. Inceleyip fiyatinizi yazin: ${PROVIDER_QUOTES_LINK}`,
    notSelected: {
        title: 'Bu iş için başka bir teklif seçildi',
        body: 'Fiyat verdiğiniz için teşekkürler. Uygun bir iş olduğunda yine soracağız.',
        sms: 'Cleanza: Fiyat verdiginiz is icin baska bir teklif secildi. Tesekkurler, uygun bir iste yine soracagiz.',
    },
    jobCancelled: {
        title: 'Fiyat verdiğiniz iş iptal edildi',
        body: 'Bu iş için bir şey yapmanız gerekmiyor. Teşekkürler.',
        sms: 'Cleanza: Fiyat verdiginiz is iptal edildi. Bir sey yapmaniz gerekmiyor, tesekkurler.',
    },
};
/** Marks an offer made from a collected price; onOfferCreated sends no message for it. */
exports.CLEANZA_QUOTE_OFFER = 'cleanza_quote';
/** The usta can still answer or change the price here. */
const OPEN_QUOTE_STATUSES = new Set(['requested', 'quoted']);
/** Counts against the limit; `presented` lives on as a normal offer. */
const ACTIVE_QUOTE_STATUSES = new Set([...OPEN_QUOTE_STATUSES, 'presented']);
const db = () => (0, admin_sdk_1.adminFirestore)();
const text = (value) => String(value ?? '').trim();
const nameOf = (provider) => text(provider?.publicDisplayName ?? provider?.displayName) || 'Usta';
const quoteRef = (jobId, providerId) => db().collection(exports.CLEANZA_QUOTES).doc(`${jobId}_${providerId}`);
/** Why prices cannot be collected (or presented) for this job; null when they can. */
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
        if (previous && ACTIVE_QUOTE_STATUSES.has(text(previous.status)))
            return round;
        const open = all.docs.filter((d) => ACTIVE_QUOTE_STATUSES.has(text(d.data().status))).length;
        if (open >= exports.MAX_OPEN_QUOTE_REQUESTS) {
            throw new https_1.HttpsError('failed-precondition', `Bir iş için aynı anda en çok ${exports.MAX_OPEN_QUOTE_REQUESTS} ustadan fiyat istenir.`);
        }
        tx.set(ref, {
            jobId,
            providerId,
            providerName: nameOf(provider),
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
    if (quote.status === 'presented') {
        throw new https_1.HttpsError('failed-precondition', 'Fiyatınız müşteriye sunuldu. Teklifler bölümünden değiştirebilirsiniz.');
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
/**
 * Staff open the chosen prices to the customer in one go (owner decision
 * 2026-12-28: the customer picks). Each becomes an ordinary pending offer, so
 * the customer's offer list and acceptOfferForJob work as for any job.
 */
exports.presentCleanzaQuotes = (0, https_1.onCall)({ region: 'us-central1', secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'emergency.reassign');
    const jobId = text(request.data?.jobId);
    const raw = Array.isArray(request.data?.quotes) ? request.data.quotes : [];
    const chosen = new Map(raw.map((q) => [text(q?.providerId), Number(q?.price)]));
    if (!jobId || !chosen.size || chosen.size > exports.MAX_OPEN_QUOTE_REQUESTS || chosen.has('')) {
        throw new https_1.HttpsError('invalid-argument', 'Müşteriye sunulacak fiyatları seçin.');
    }
    const job = await readJob(jobId);
    const providerIds = [...chosen.keys()];
    for (const providerId of providerIds) {
        const provider = (await db().collection('users').doc(providerId).get()).data();
        await assertUstaSuitable(providerId, provider, jobId, job).catch((error) => {
            if (!(error instanceof https_1.HttpsError))
                throw error;
            throw new https_1.HttpsError('failed-precondition', `${nameOf(provider)}: ${error.message}`);
        });
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const presented = await db().runTransaction(async (tx) => {
        const [jobSnap, quotes, offers, users, finances] = await Promise.all([
            tx.get(jobRef),
            tx.get(db().collection(exports.CLEANZA_QUOTES).where('jobId', '==', jobId)),
            tx.get(db().collection('offers').where('jobId', '==', jobId)),
            Promise.all(providerIds.map((id) => tx.get(db().collection('users').doc(id)))),
            Promise.all(providerIds.map((id) => tx.get(db().collection('providerFinancePrivate').doc(id)))),
        ]);
        const fresh = requireOpenJob(jobSnap.data());
        const customerId = text(fresh.customerId ?? fresh.userId);
        const totals = offers.docs
            .map((d) => d.data())
            .filter((o) => o.status === 'pending')
            .map((o) => (0, offer_received_copy_1.offerCustomerTotal)(o, fresh))
            .filter((total) => total != null);
        const offerIds = [];
        providerIds.forEach((providerId, index) => {
            const provider = (users[index].data() ?? {});
            const name = nameOf(provider);
            const quoteDoc = quotes.docs.find((d) => d.data().providerId === providerId);
            const quote = quoteDoc?.data();
            if (!quoteDoc || text(quote?.status) !== 'quoted') {
                throw new https_1.HttpsError('failed-precondition', `${name}: sunulacak bir fiyatı yok.`);
            }
            // The usta may have changed the price while staff were looking at the list.
            if (Number(quote?.price) !== chosen.get(providerId)) {
                throw new https_1.HttpsError('aborted', `${name} fiyatını değiştirdi. Yeni fiyata bakıp tekrar sunun.`);
            }
            const activeJobId = text(provider.activeJobId);
            if (activeJobId && activeJobId !== jobId) {
                throw new https_1.HttpsError('failed-precondition', `${name}: devam eden başka bir işi var.`);
            }
            // Without an iyzico account the customer could not pay (seen 2026-10-03).
            if (!text(finances[index].data()?.subMerchantKey)) {
                throw new https_1.HttpsError('failed-precondition', `${name}: ödeme hesabı hazır değil. Önce IBAN ve vergi bilgisini onaylayın.`);
            }
            const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(Number(quote?.price), undefined, {
                isEmergency: fresh.isEmergency === true,
            });
            const offerRef = db().collection('offers').doc();
            offerIds.push(offerRef.id);
            totals.push(pricing.customerTotal);
            // No e-mail or phone here: the customer's app reads this document.
            tx.set(offerRef, {
                jobId,
                providerId,
                customerId,
                providerName: name,
                price: pricing.providerAmount,
                note: quote?.note ?? null,
                status: 'pending',
                offerType: exports.CLEANZA_QUOTE_OFFER,
                createdAt: now,
                updatedAt: now,
                ...(0, cleanza_pricing_1.pricingFieldsForCustomer)(pricing),
                providerEquipped: (0, submit_provider_offer_1.resolveOfferEquipmentMatch)(provider.equipmentCapabilities, fresh),
                ...(provider.isTestAccount === true ? { isTestAccount: true } : {}),
            });
            tx.update(quoteDoc.ref, {
                status: 'presented',
                offerId: offerRef.id,
                presentedAt: now,
                presentedByUid: ctx.uid,
                updatedAt: now,
            });
        });
        tx.update(jobRef, {
            status: 'offer_received',
            offerStatus: 'offers_received',
            offerCount: totals.length,
            // The prices replace the site visit; the offer list stays hidden with these on.
            requiresDiscovery: false,
            discoveryRequired: false,
            visibleToDiscoveryProviders: false,
            visibleToDiscoveryOperators: false,
            discoveryStatus: (0, admin_sdk_1.adminFieldValue)().delete(),
            lastStatusAt: now,
            updatedAt: now,
        });
        return { customerId, offerIds, count: totals.length, lowest: Math.min(...totals) };
    });
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'cleanza_quotes_presented',
        targetType: 'job',
        actorUid: ctx.uid,
        jobId,
        providerIds,
        offerIds: presented.offerIds,
        isTestData: job.isTestData === true,
    });
    const copy = offersReadyCopy({ jobId, count: presented.count, lowest: presented.lowest });
    const notified = await (0, notification_engine_1.createNotificationForUser)(presented.customerId, 'offerReceived', {
        title: copy.title,
        body: copy.body,
        relatedJobId: jobId,
        // Starts the same reminders as any other offer.
        relatedOfferId: presented.offerIds[0],
        actionRoute: event_catalog_1.EVENT_COPY.offerReceived.actionRoute,
    }, {
        notificationId: `${presented.customerId}_offerReceived_${presented.offerIds[0]}`,
        smsOverride: copy.smsBody,
    }).catch((error) => {
        console.error('CLEANZA_QUOTES_PRESENT_NOTIFY_FAILED', { jobId, error });
        return null;
    });
    await (0, push_provider_1.sendPushToUser)(presented.customerId, copy.title, copy.body, { type: 'new_offer', jobId }).catch((error) => console.error('CLEANZA_QUOTES_PRESENT_PUSH_FAILED', { jobId, error }));
    return { ok: true, jobId, count: presented.count, notified: notified != null };
});
/** One message for the whole list; `lowest` is what the customer pays. */
function offersReadyCopy(input) {
    const amount = (0, offer_received_copy_1.formatTl)(input.lowest);
    const line = input.count === 1
        ? `İşiniz için 1 teklif hazır, toplam ${amount} TL`
        : `İşiniz için ${input.count} teklif hazır, en düşüğü toplam ${amount} TL`;
    return {
        title: 'Teklifleriniz hazır',
        body: `${line}. İnceleyip ustanızı seçin.`,
        smsBody: `Cleanza: ${line}. İnceleyip ustanızı seçin: ${(0, offer_received_copy_1.customerJobLink)(input.jobId)}`,
    };
}
/**
 * The job takes no more prices: the customer picked an usta, it went another
 * way, or it was cancelled. Everyone who gave a price and was not picked hears it.
 */
async function closeCleanzaQuotes(jobId, job) {
    const snap = await db().collection(exports.CLEANZA_QUOTES).where('jobId', '==', jobId).get();
    const active = snap.docs.filter((d) => ACTIVE_QUOTE_STATUSES.has(text(d.data().status)));
    if (!active.length)
        return;
    const winner = text(job.acceptedProviderId ?? job.providerId);
    const cancelled = (0, job_cancelled_statuses_1.isCancelledJobStatus)(job.status);
    const batch = db().batch();
    const losers = [];
    for (const doc of active) {
        const quote = doc.data();
        const providerId = text(quote.providerId);
        const won = !cancelled && providerId === winner;
        const priced = quote.status !== 'requested';
        if (priced && !won)
            losers.push({ providerId, round: Number(quote.round ?? 1) });
        batch.update(doc.ref, {
            status: won ? 'selected' : priced && !cancelled ? 'not_selected' : 'closed',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
    }
    await batch.commit();
    const copy = cancelled ? exports.QUOTE_TEXTS.jobCancelled : exports.QUOTE_TEXTS.notSelected;
    await Promise.all(losers.map(({ providerId, round }) => (0, notification_engine_1.createNotificationForUser)(providerId, 'jobInvitation', {
        title: copy.title,
        body: copy.body,
        emailSubject: `Cleanza | ${copy.title}`,
        actionRoute: exports.PROVIDER_QUOTES_ROUTE,
    }, {
        notificationId: `${providerId}_cleanzaQuoteClosed_${jobId}_${round}`,
        smsOverride: copy.sms,
    }).catch((error) => console.error('CLEANZA_QUOTE_CLOSED_NOTIFY_FAILED', { jobId, providerId, error }))));
}
