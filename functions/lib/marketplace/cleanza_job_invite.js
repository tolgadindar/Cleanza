"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inviteProviderToCleanzaJob = void 0;
exports.evaluateCleanzaInvite = evaluateCleanzaInvite;
exports.cleanzaInvitePatch = cleanzaInvitePatch;
/**
 * "Cleanza Halletsin" invite (owner decision 2026-12-03).
 *
 * A customer's managed job is never shown to ustas. Cleanza books the work with
 * its own account (users.assistedBookingEnabled), then staff pick exactly one
 * approved usta here. Only that usta can see the job and send an offer
 * (assertCleanzaManagedAccess / JobVisibilityService); from the offer on, the
 * normal accept / pay / complete flow applies.
 */
const https_1 = require("firebase-functions/v2/https");
const staff_permissions_1 = require("../admin/staff_permissions");
const notification_secrets_1 = require("../notifications/notification_secrets");
const notification_engine_1 = require("../notifications/notification_engine");
const event_catalog_1 = require("../notifications/event_catalog");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const project_desk_core_1 = require("./project_desk_core");
const provider_offer_eligibility_1 = require("./provider_offer_eligibility");
const db = () => (0, admin_sdk_1.adminFirestore)();
const INVITABLE_STATUSES = new Set([
    'open',
    'pending',
    'waiting_offers',
    'offer_received',
    'offer_submitted',
    'pending_offers',
    'published',
    'ready_for_offers',
    // A managed job in a discovery category waits here; no operator can see it.
    'discovery_request_open',
]);
function text(value) {
    return String(value ?? '').trim();
}
/** Pure job-side guard, so it can be tested without Firestore. */
function evaluateCleanzaInvite(input) {
    const fail = (message) => ({ ok: false, message });
    const { job, owner, providerId, provider } = input;
    if (job.cleanzaManaged !== true)
        return fail('Bu iş "Cleanza Halletsin" işi değil.');
    if (owner?.assistedBookingEnabled !== true) {
        return fail('Müşterinin kendi talebine usta davet edilemez. İşi Cleanza hesabıyla yeniden oluşturun.');
    }
    if (text(job.organizationId))
        return fail('Kurumsal işe usta davet edilemez.');
    if (text(job.providerId) || text(job.acceptedProviderId) || job.dispatchedToInternalTeam === true) {
        return fail('Bu işe zaten bir usta atanmış.');
    }
    const status = text(job.status);
    if (!INVITABLE_STATUSES.has(status)) {
        return fail(`Bu iş davete açık değil (durum: ${status || 'bilinmiyor'}).`);
    }
    const paymentStatus = text(job.paymentStatus);
    if (paymentStatus && paymentStatus !== 'not_paid')
        return fail('Ödeme süreci başlamış.');
    if ((0, project_desk_core_1.isProjectDeskMarketplaceBlocked)(job))
        return fail('Bu iş Proje Masası incelemesinde.');
    if (providerId === text(job.customerId ?? job.userId))
        return fail('İş sahibi davet edilemez.');
    if (!provider)
        return fail('Usta hesabı bulunamadı.');
    if (provider.providerStatus !== 'approved')
        return fail('Usta hesabı onaylı değil.');
    if ((job.isTestData === true) !== (provider.isTestAccount === true)) {
        return fail('Test ve gerçek hesap ayrımı uyuşmuyor.');
    }
    return { ok: true };
}
/** Job fields written for a newly invited usta (timestamps added by caller). */
function cleanzaInvitePatch(providerId) {
    return {
        invitedProviderId: providerId,
        cleanzaManaged: true,
        // Stays false so app builds that predate the invite keep hiding the job.
        visibleToNormalProviders: false,
        visibleToDiscoveryProviders: false,
        visibleToDiscoveryOperators: false,
        status: 'open',
        offerStatus: 'waiting_offers',
        requiresDiscovery: false,
        discoveryRequired: false,
        offerCount: 0,
    };
}
exports.inviteProviderToCleanzaJob = (0, https_1.onCall)({ region: 'us-central1', secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'emergency.reassign');
    const jobId = text(request.data?.jobId);
    const providerId = text(request.data?.providerId);
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli.');
    if (!providerId)
        throw new https_1.HttpsError('invalid-argument', 'providerId gerekli.');
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
    const job = jobSnap.data();
    const ownerId = text(job.customerId ?? job.userId);
    const [ownerSnap, providerSnap] = await Promise.all([
        ownerId ? db().collection('users').doc(ownerId).get() : Promise.resolve(null),
        db().collection('users').doc(providerId).get(),
    ]);
    const owner = ownerSnap?.data();
    const provider = providerSnap.data();
    const decision = evaluateCleanzaInvite({ job, owner, providerId, provider });
    if (!decision.ok)
        throw new https_1.HttpsError('failed-precondition', decision.message);
    // Dry run of the real offer gate, so staff see a blocker (IBAN, category,
    // area, certificate) now instead of the usta hitting it later.
    try {
        await (0, provider_offer_eligibility_1.assertProviderCanSubmitOffer)({
            providerId,
            provider: provider,
            job: { ...job, id: jobId, ...cleanzaInvitePatch(providerId) },
        });
    }
    catch (error) {
        if (!(error instanceof https_1.HttpsError))
            throw error;
        throw new https_1.HttpsError('failed-precondition', `Bu usta henüz teklif veremez: ${error.message}`, error.details);
    }
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    let previousProviderId = '';
    let revision = 0;
    let alreadyInvited = false;
    await db().runTransaction(async (tx) => {
        const [freshSnap, offersSnap] = await Promise.all([
            tx.get(jobRef),
            tx.get(db().collection('offers').where('jobId', '==', jobId)),
        ]);
        if (!freshSnap.exists)
            throw new https_1.HttpsError('not-found', 'İş bulunamadı.');
        const fresh = freshSnap.data();
        previousProviderId = text(fresh.invitedProviderId);
        revision = Number(fresh.inviteRevision ?? 0);
        // Same usta again (double click): keep their offer and counters.
        alreadyInvited = previousProviderId === providerId;
        const freshDecision = evaluateCleanzaInvite({ job: fresh, owner, providerId, provider });
        if (!freshDecision.ok)
            throw new https_1.HttpsError('failed-precondition', freshDecision.message);
        if (alreadyInvited)
            return;
        revision += 1;
        tx.update(jobRef, {
            ...cleanzaInvitePatch(providerId),
            discoveryStatus: FieldValue.delete(),
            inviteRevision: revision,
            invitedByUid: ctx.uid,
            invitedAt: FieldValue.serverTimestamp(),
            // Restarts the listing window from the invite, not the booking.
            publishedAt: FieldValue.serverTimestamp(),
            lastStatusAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
        });
        for (const doc of offersSnap.docs) {
            const offer = doc.data();
            if (offer.status !== 'pending')
                continue;
            tx.update(doc.ref, { status: 'not_selected', updatedAt: FieldValue.serverTimestamp() });
        }
    });
    if (!alreadyInvited) {
        await (0, staff_permissions_1.writeStaffAudit)({
            eventType: 'cleanza_job_provider_invited',
            targetType: 'job',
            actorUid: ctx.uid,
            jobId,
            providerId,
            previousProviderId: previousProviderId || null,
            isTestData: job.isTestData === true,
        });
    }
    // The invite stands even if delivery fails; staff are told and can retry
    // (same notification id, so a delivered invite is never sent twice).
    const copy = event_catalog_1.EVENT_COPY.jobInvitation;
    const notificationId = await (0, notification_engine_1.createNotificationForUser)(providerId, 'jobInvitation', {
        title: copy.title,
        body: copy.body,
        relatedJobId: jobId,
        actionRoute: copy.actionRoute,
    }, { notificationId: `${providerId}_jobInvitation_${jobId}_${revision}` }).catch((error) => {
        console.error('CLEANZA_INVITE_NOTIFY_FAILED', { jobId, providerId, error });
        return null;
    });
    return { ok: true, jobId, providerId, alreadyInvited, notified: notificationId != null };
});
