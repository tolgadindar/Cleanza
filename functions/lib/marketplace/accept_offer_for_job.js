"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.acceptOfferForJob = void 0;
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const notification_triggers_helpers_1 = require("../notifications/notification_triggers_helpers");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.acceptOfferForJob = (0, https_1.onCall)(async (request) => {
    const uid = request.auth?.uid;
    if (!uid) {
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    }
    const jobId = String(request.data?.jobId ?? '').trim();
    const offerId = String(request.data?.offerId ?? '').trim();
    const providerId = String(request.data?.providerId ?? '').trim();
    if (!jobId || !offerId || !providerId) {
        throw new https_1.HttpsError('invalid-argument', 'jobId, offerId ve providerId gerekli');
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists) {
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    }
    const job = jobSnap.data();
    const customerId = String(job.customerId ?? job.userId ?? '');
    if (customerId !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu teklifi yalnızca iş sahibi kabul edebilir');
    }
    const offerRef = db().collection('offers').doc(offerId);
    const offerSnap = await offerRef.get();
    if (!offerSnap.exists) {
        throw new https_1.HttpsError('not-found', 'Teklif bulunamadı');
    }
    const offer = offerSnap.data();
    if (String(offer.jobId ?? '') !== jobId) {
        throw new https_1.HttpsError('failed-precondition', 'Teklif bu işe ait değil');
    }
    if (String(offer.providerId ?? '') !== providerId) {
        throw new https_1.HttpsError('failed-precondition', 'Teklif usta bilgisi eşleşmiyor');
    }
    const currentStatus = String(job.status ?? '').trim();
    if (currentStatus !== 'waiting_offers' &&
        currentStatus !== 'offer_received' &&
        currentStatus !== 'offer_submitted' &&
        currentStatus !== 'pending' &&
        currentStatus !== 'open') {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş için teklif kabul edilemez');
    }
    const agreedPrice = typeof offer.price === 'number' ? offer.price : null;
    const batch = db().batch();
    const offersSnap = await db().collection('offers').where('jobId', '==', jobId).get();
    for (const doc of offersSnap.docs) {
        batch.update(doc.ref, {
            status: doc.id === offerId ? 'accepted' : 'not_selected',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
    }
    batch.update(jobRef, {
        providerId,
        acceptedProviderId: providerId,
        acceptedOfferId: offerId,
        status: 'payment_pending',
        offerStatus: 'accepted',
        paymentStage: 'cleanzaEscrow',
        paymentStatus: 'pending',
        isMockPayment: false,
        ...(agreedPrice != null ? { agreedPrice } : {}),
        addressLocked: true,
        fullAddressHidden: true,
        addressHiddenUntilPayment: true,
        lastStatusAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    const lockPayload = {
        activeJobId: jobId,
        isLockedByActiveJob: true,
        lockReason: 'offer_accepted_payment_pending',
        lockedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    batch.set(db().collection('users').doc(providerId), lockPayload, { merge: true });
    batch.set(db().collection('providers').doc(providerId), lockPayload, { merge: true });
    await batch.commit();
    await (0, notification_triggers_helpers_1.notifyOfferAccepted)({
        providerId,
        jobId,
        offerId,
    }).catch((error) => {
        console.error('ACCEPT_OFFER_NOTIFY_FAILED', { jobId, offerId, providerId, error });
    });
    console.log('ACCEPT_OFFER_SUCCESS', { jobId, offerId, providerId, customerId });
    return {
        success: true,
        jobId,
        status: 'payment_pending',
        paymentStatus: 'pending',
        acceptedOfferId: offerId,
        acceptedProviderId: providerId,
    };
});
