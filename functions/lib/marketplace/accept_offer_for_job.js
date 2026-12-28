"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.acceptOfferForJob = void 0;
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const notification_triggers_helpers_1 = require("../notifications/notification_triggers_helpers");
const notification_secrets_1 = require("../notifications/notification_secrets");
const legal_acceptance_assert_1 = require("../legal/legal_acceptance_assert");
const organization_membership_1 = require("./organization_membership");
const regulated_credentials_1 = require("./regulated_credentials");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.acceptOfferForJob = (0, https_1.onCall)({ secrets: [...notification_secrets_1.NOTIFICATION_CHANNEL_SECRETS] }, async (request) => {
    const uid = request.auth?.uid;
    if (!uid) {
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    }
    const jobId = String(request.data?.jobId ?? '').trim();
    const offerId = String(request.data?.offerId ?? '').trim();
    const providerId = String(request.data?.providerId ?? '').trim();
    const actorKey = String(request.data?.actorKey ?? '').trim();
    const actingRole = String(request.data?.actingRole ?? '').trim();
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
    const organizationId = String(job.organizationId ?? '').trim();
    const isCorporate = organizationId.length > 0;
    // Corporate jobs: org membership + offer-accept permission + approval gate.
    if (isCorporate) {
        const membership = await (0, organization_membership_1.resolveOrgMembership)(uid, organizationId, {
            preferredRoles: [
                organization_membership_1.ORG_ROLES.requester,
                organization_membership_1.ORG_ROLES.admin,
                organization_membership_1.ORG_ROLES.owner,
            ],
            actorKey: actorKey || undefined,
            actingRole: actingRole || organization_membership_1.ORG_ROLES.requester,
        });
        if (!(0, organization_membership_1.membershipCanAcceptOffer)(membership)) {
            throw new https_1.HttpsError('permission-denied', 'Bu teklifi kabul etme yetkiniz yok');
        }
        if (actorKey === 'supertest:corporate_viewer' ||
            actorKey === 'supertest:corporate_finance' ||
            String(membership.role ?? '') === organization_membership_1.ORG_ROLES.viewer ||
            String(membership.role ?? '') === organization_membership_1.ORG_ROLES.finance) {
            throw new https_1.HttpsError('permission-denied', 'Görüntüleyici/finans teklif seçemez');
        }
        const approvalStatus = String(job.approvalStatus ?? 'not_required');
        if (approvalStatus !== 'approved' && approvalStatus !== 'not_required') {
            throw new https_1.HttpsError('failed-precondition', 'Kurumsal onay tamamlanmadan teklif kabul edilemez');
        }
        if (job.budgetBlocked === true) {
            throw new https_1.HttpsError('failed-precondition', 'Bütçe engeli nedeniyle teklif kabul edilemez');
        }
    }
    else if (customerId !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu teklifi yalnızca iş sahibi kabul edebilir');
    }
    const isTestData = job.isTestData === true ||
        job.isMockPayment === true ||
        String(job.testRunId ?? '').trim().length > 0;
    await (0, legal_acceptance_assert_1.assertLegalRequirements)({
        uid,
        actionKey: isCorporate
            ? legal_acceptance_assert_1.LegalProtectedAction.corporateOfferAccept
            : legal_acceptance_assert_1.LegalProtectedAction.customerOfferAccept,
        isTestData,
        testRunId: String(job.testRunId ?? '').trim(),
        scope: isCorporate
            ? {
                organizationId,
                jobId,
                offerId,
            }
            : isTestData
                ? { jobId }
                : { jobId, offerId, providerId },
    });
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
    // Phase 09: regulated credential gate before assignment path.
    if ((0, regulated_credentials_1.isPestJob)(job)) {
        await (0, regulated_credentials_1.assertPestProviderEligible)({ providerId, job });
    }
    if ((0, regulated_credentials_1.isPeriodicJob)(job) && (0, regulated_credentials_1.isAuthorizedInspection)(job)) {
        await (0, regulated_credentials_1.assertPeriodicSpecialistEligible)({ providerId, job });
    }
    const currentStatus = String(job.status ?? '').trim();
    const offerType = String(offer.offerType ?? '').trim();
    const isDiscoveryOffer = offerType === 'discovery';
    if (isDiscoveryOffer) {
        if (currentStatus !== 'discovery_required' &&
            currentStatus !== 'kesif_bekliyor') {
            throw new https_1.HttpsError('failed-precondition', 'Bu keşif teklifi artık kabul edilemez');
        }
    }
    else if (currentStatus !== 'waiting_offers' &&
        currentStatus !== 'offer_received' &&
        currentStatus !== 'offer_submitted' &&
        currentStatus !== 'pending' &&
        currentStatus !== 'open' &&
        currentStatus !== 'ready_for_offers') {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş için teklif kabul edilemez');
    }
    const agreedPrice = typeof offer.price === 'number' ? offer.price : null;
    // Phase 14: server-side capacity and schedule validation before lock.
    const { assertOfferSchedulingCapacity } = await Promise.resolve().then(() => __importStar(require('./scheduling_system')));
    const schedulingValidation = await assertOfferSchedulingCapacity(providerId, { ...job, id: jobId }, offer);
    const batch = db().batch();
    const offersSnap = await db().collection('offers').where('jobId', '==', jobId).get();
    for (const doc of offersSnap.docs) {
        batch.update(doc.ref, {
            status: doc.id === offerId ? 'accepted' : 'not_selected',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
    }
    if (isDiscoveryOffer) {
        batch.update(jobRef, {
            acceptedProviderId: providerId,
            acceptedDiscoveryProviderId: providerId,
            acceptedOfferId: offerId,
            acceptedDiscoveryOfferId: offerId,
            status: 'discovery_payment_pending',
            offerStatus: 'accepted',
            discoveryStatus: 'offer_accepted',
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
    }
    else {
        batch.update(jobRef, {
            providerId,
            acceptedProviderId: providerId,
            acceptedOfferId: offerId,
            selectedOfferId: offerId,
            status: 'payment_pending',
            corporateStatus: isCorporate ? 'payment_required' : null,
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
    }
    const lockPayload = {
        activeJobId: jobId,
        isLockedByActiveJob: true,
        lockReason: 'offer_accepted_payment_pending',
        lockedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    batch.set(db().collection('users').doc(providerId), lockPayload, { merge: true });
    batch.set(db().collection('providers').doc(providerId), lockPayload, { merge: true });
    batch.set(db().collection('job_scheduling').doc(jobId), {
        jobId,
        ...schedulingValidation.schedule,
        primaryProviderId: providerId,
        activeProviderId: providerId,
        activeSlot: 'primary',
        scheduleStatus: 'assigned',
        environment: isTestData ? 'sandbox' : 'live',
        isTestData,
        testRunId: String(job.testRunId ?? '').trim(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    }, { merge: true });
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
