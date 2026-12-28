"use strict";
/**
 * Keşif operatörü kabul isteği akışı.
 *
 * Akış: discovery_request_open → operatör kabul isteği → müşteri seçer →
 * ödeme → otomatik atama → saha keşif görevi.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.repairStuckDiscoveryJobs = exports.advanceDiscoveryWorkflow = exports.selectDiscoveryOperator = exports.submitDiscoveryOperatorRequest = void 0;
const phone_identity_registry_1 = require("../identity/phone_identity_registry");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const discovery_pricing_1 = require("./discovery_pricing");
const notification_engine_1 = require("../notifications/notification_engine");
const legal_acceptance_assert_1 = require("../legal/legal_acceptance_assert");
const discovery_workflow_order_1 = require("./discovery_workflow_order");
const db = () => (0, admin_sdk_1.adminFirestore)();
const OPEN_DISCOVERY_PARENT_STATUSES = new Set([
    'discovery_request_open',
    'waiting_operator_requests',
    'operator_requests_received',
    'discovery_assignment_pending',
    'discovery_required',
]);
const OPEN_DISCOVERY_STATUSES = new Set([
    'waiting_operator_requests',
    'operator_requests_received',
    'request_open',
    'pending',
]);
function parseTruthy(value) {
    if (value === true)
        return true;
    if (typeof value === 'string') {
        const n = value.trim().toLowerCase();
        return n === 'true' || n === '1';
    }
    return false;
}
function isDiscoveryOperator(op) {
    const role = String(op.providerRole ?? op.primaryRole ?? '').toLowerCase();
    const roles = Array.isArray(op.roles) ? op.roles.map((r) => String(r).toLowerCase()) : [];
    return (parseTruthy(op.isDiscoveryOperator) ||
        parseTruthy(op.isDiscoveryProvider) ||
        role === 'discovery_operator' ||
        role === 'provider_discovery' ||
        roles.includes('discovery') ||
        roles.includes('discovery_operator'));
}
async function assertDiscoveryOperator(uid) {
    const snap = await db().collection('users').doc(uid).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Kullanıcı bulunamadı');
    const op = snap.data();
    if (!isDiscoveryOperator(op)) {
        throw new https_1.HttpsError('permission-denied', 'Bu işlem yalnızca Saha Keşif Operatörü içindir');
    }
    if (!parseTruthy(op.isActive) && op.status !== 'approved' && op.providerStatus !== 'approved') {
        if (!(parseTruthy(op.isSuperTestAccount) && parseTruthy(op.isTestAccount))) {
            throw new https_1.HttpsError('failed-precondition', 'Operatör hesabı aktif değil');
        }
    }
    return op;
}
function isOpenForOperatorRequests(job) {
    const status = String(job.status ?? '').trim().toLowerCase();
    const ds = String(job.discoveryStatus ?? '').trim().toLowerCase();
    return OPEN_DISCOVERY_PARENT_STATUSES.has(status) || OPEN_DISCOVERY_STATUSES.has(ds);
}
/** Operatör keşif talebine kabul isteği gönderir (fiyat/teklif değildir). */
exports.submitDiscoveryOperatorRequest = (0, https_1.onCall)(async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const jobId = String(request.data?.jobId ?? '').trim();
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli');
    const op = await assertDiscoveryOperator(uid);
    if (op.canSubmitDiscoveryRequests === false) {
        throw new https_1.HttpsError('permission-denied', 'Keşif kabul isteği gönderme yetkiniz yok');
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = jobSnap.data();
    if (job.cleanzaManaged === true) {
        throw new https_1.HttpsError('failed-precondition', 'Bu iş Cleanza tarafından yürütülüyor');
    }
    if (!isOpenForOperatorRequests(job)) {
        throw new https_1.HttpsError('failed-precondition', 'Bu keşif talebi artık kabul isteği almıyor');
    }
    if (!parseTruthy(job.visibleToDiscoveryOperators) &&
        !parseTruthy(job.visibleToDiscoveryProviders)) {
        throw new https_1.HttpsError('failed-precondition', 'Keşif talebi operatörlere kapalı');
    }
    const isTestJob = job.isTestData === true && String(job.testRunId ?? '').trim().length > 0;
    const isSuperOp = parseTruthy(op.isSuperTestAccount) && parseTruthy(op.isTestAccount);
    const jobTestRunId = String(job.testRunId ?? '').trim();
    const userRunId = String(op.activeSuperTestRunId ?? '').trim();
    const persona = String(op.activeTestPersona ?? '').trim().toLowerCase();
    const customerActorKey = String(job.customerActorKey ?? '').trim();
    const superTestSameUidAllowed = isTestJob &&
        isSuperOp &&
        persona === 'discovery_operator' &&
        jobTestRunId.length > 0 &&
        userRunId === jobTestRunId &&
        customerActorKey === 'supertest:customer' &&
        parseTruthy(job.visibleToDiscoveryOperators);
    const jobCustomerId = String(job.customerId ?? '');
    if ((jobCustomerId === uid || (await (0, phone_identity_registry_1.separateBuyerOwnerUid)(jobCustomerId)) === uid) &&
        !superTestSameUidAllowed) {
        throw new https_1.HttpsError('permission-denied', 'Kendi işinize kabul isteği gönderemezsiniz');
    }
    const operatorCity = String(op.city ?? '').trim();
    const jobCity = String(job.city ?? '').trim();
    if (!superTestSameUidAllowed &&
        operatorCity &&
        jobCity &&
        operatorCity.toLowerCase() !== jobCity.toLowerCase()) {
        throw new https_1.HttpsError('failed-precondition', 'Bu keşif talebi şehrinizde değil');
    }
    // Çift istek engeli: Super Test'te actor key; üretimde operatorId (doc id).
    const operatorActorKey = isTestJob
        ? 'supertest:discovery_operator'
        : 'discovery_operator';
    if (isTestJob) {
        const existingByActor = await jobRef
            .collection('discoveryOperatorRequests')
            .where('operatorActorKey', '==', operatorActorKey)
            .limit(5)
            .get();
        const pendingDup = existingByActor.docs.find((d) => {
            const st = String(d.data().status ?? '');
            return st === 'pending_customer_selection' || st === 'selected_pending_payment';
        });
        if (pendingDup) {
            throw new https_1.HttpsError('already-exists', 'Bu iş için kabul isteğiniz zaten gönderildi.');
        }
    }
    const existing = await jobRef.collection('discoveryOperatorRequests').doc(uid).get();
    if (existing.exists) {
        const st = String(existing.data().status ?? '');
        if (st === 'pending_customer_selection' || st === 'selected_pending_payment') {
            throw new https_1.HttpsError('already-exists', 'Bu iş için kabul isteğiniz zaten gönderildi.');
        }
    }
    const operatorName = String(op.publicDisplayName ?? op.displayName ?? op.fullName ?? op.name ?? 'Saha Keşif Operatörü').trim();
    const tier = String(job.discoveryTier ?? 'standard');
    const pricing = job.discoveryPricing;
    const pricingComputed = (0, discovery_pricing_1.computeDiscoveryPricing)(tier);
    const operatorBaseAmount = typeof pricing?.operatorBaseAmount === 'number'
        ? pricing.operatorBaseAmount
        : pricingComputed.operatorBaseAmount;
    const customerTotal = typeof pricing?.customerTotal === 'number'
        ? pricing.customerTotal
        : typeof job.discoveryCustomerTotal === 'number'
            ? job.discoveryCustomerTotal
            : pricingComputed.customerTotal;
    const customerId = String(job.customerId ?? job.userId ?? '').trim();
    const testRunId = jobTestRunId || null;
    const operatorProfileSnapshot = {
        displayName: operatorName,
        city: operatorCity || null,
        rating: typeof op.rating === 'number' ? op.rating : null,
        completedDiscoveryCount: typeof op.completedDiscoveryCount === 'number' ? op.completedDiscoveryCount : 0,
        photoUrl: op.photoUrl ?? op.profilePhotoUrl ?? null,
    };
    const requestRef = jobRef.collection('discoveryOperatorRequests').doc(uid);
    await requestRef.set({
        requestId: uid,
        jobId,
        customerId,
        customerActorKey: String(job.customerActorKey ?? '') || null,
        operatorId: uid,
        operatorActorKey,
        operatorName,
        operatorProfileSnapshot,
        operatorEmail: String(op.email ?? '').trim() || null,
        operatorCity,
        operatorRating: typeof op.rating === 'number' ? op.rating : null,
        operatorCompletedDiscoveryCount: typeof op.completedDiscoveryCount === 'number' ? op.completedDiscoveryCount : 0,
        operatorBaseAmount,
        discoveryTier: tier,
        discoveryTierLabel: job.discoveryTierLabel ?? null,
        customerTotal,
        status: 'pending_customer_selection',
        ...(isTestJob
            ? {
                isTestData: true,
                testRunId,
                testActorPersona: 'discovery_operator',
                testActorKey: 'supertest:discovery_operator',
            }
            : {}),
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    const allRequests = await jobRef.collection('discoveryOperatorRequests').get();
    const pendingCount = allRequests.docs.filter((d) => {
        const st = String(d.data().status ?? '');
        return st === 'pending_customer_selection' || st === 'selected_pending_payment';
    }).length;
    await jobRef.update({
        discoveryRequestCount: pendingCount,
        discoveryStatus: 'operator_requests_received',
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    if (customerId) {
        await (0, notification_engine_1.createNotificationForUser)(customerId, 'offerReceived', {
            relatedJobId: jobId,
            title: 'Yeni keşif operatörü isteği',
            body: 'Keşif talebiniz için bir operatör kabul isteği gönderdi.',
            actionRoute: '/job_detail',
        }).catch((e) => console.error('DISCOVERY_REQUEST_NOTIFY_FAILED', e));
    }
    console.log('DISCOVERY_OPERATOR_REQUEST_SUBMITTED', {
        jobId,
        operatorId: uid,
        pendingCount,
    });
    return { ok: true, jobId, requestId: uid, discoveryRequestCount: pendingCount };
});
/** Müşteri bir keşif operatörünü seçer; ödeme ekranına yönlendirilir. */
exports.selectDiscoveryOperator = (0, https_1.onCall)(async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const jobId = String(request.data?.jobId ?? '').trim();
    const operatorId = String(request.data?.operatorId ?? '').trim();
    if (!jobId || !operatorId) {
        throw new https_1.HttpsError('invalid-argument', 'jobId ve operatorId gerekli');
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = jobSnap.data();
    const customerId = String(job.customerId ?? job.userId ?? '');
    if (customerId !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu işlem yalnızca müşteri içindir');
    }
    const status = String(job.status ?? '');
    if (status !== 'discovery_request_open' && status !== 'discovery_payment_pending') {
        throw new https_1.HttpsError('failed-precondition', 'Operatör seçimi bu aşamada yapılamaz');
    }
    const requestRef = jobRef.collection('discoveryOperatorRequests').doc(operatorId);
    const reqSnap = await requestRef.get();
    if (!reqSnap.exists) {
        throw new https_1.HttpsError('not-found', 'Operatör kabul isteği bulunamadı');
    }
    const reqData = reqSnap.data();
    const operatorName = String(reqData.operatorName ?? 'Saha Keşif Operatörü');
    const batch = db().batch();
    batch.update(requestRef, {
        status: 'selected_pending_payment',
        selectedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    const allRequests = await jobRef.collection('discoveryOperatorRequests').get();
    for (const doc of allRequests.docs) {
        if (doc.id !== operatorId) {
            batch.update(doc.ref, {
                status: 'not_selected',
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            });
        }
    }
    batch.update(jobRef, {
        selectedDiscoveryOperatorId: operatorId,
        selectedDiscoveryOperatorRequestId: operatorId,
        selectedDiscoveryOperatorName: operatorName,
        selectedDiscoveryOperatorActorKey: String(reqData.operatorActorKey ?? '').trim() ||
            (job.isTestData === true ? 'supertest:discovery_operator' : null),
        status: 'discovery_payment_pending',
        discoveryStatus: 'operator_selected_payment_pending',
        visibleToDiscoveryOperators: false,
        paymentStatus: 'pending',
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        lastStatusAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    await batch.commit();
    console.log('DISCOVERY_OPERATOR_SELECTED', { jobId, operatorId });
    return { ok: true, jobId, operatorId, status: 'discovery_payment_pending' };
});
/** Operatör keşif iş akışı adımını ilerletir. */
exports.advanceDiscoveryWorkflow = (0, https_1.onCall)(async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const jobId = String(request.data?.jobId ?? '').trim();
    const step = String(request.data?.step ?? '').trim();
    if (!jobId || !step) {
        throw new https_1.HttpsError('invalid-argument', 'jobId ve step gerekli');
    }
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = jobSnap.data();
    const assignedId = String(job.assignedDiscoveryOperatorId ?? '').trim();
    if (assignedId !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu keşif görevi size atanmamış');
    }
    const isTestData = job.isTestData === true ||
        job.isMockPayment === true ||
        String(job.testRunId ?? '').trim().length > 0;
    // Super Test isolation: active run id must match when both sides are set.
    if (isTestData) {
        const jobRun = String(job.testRunId ?? '').trim();
        const userSnap = await db().collection('users').doc(uid).get();
        const user = (userSnap.data() ?? {});
        const activeRun = String(user.activeSuperTestRunId ?? user.activeTestRunId ?? '').trim();
        if (jobRun &&
            activeRun &&
            jobRun !== activeRun &&
            user.isSuperTestAccount === true) {
            throw new https_1.HttpsError('failed-precondition', 'Bu test kaydı aktif test çalıştırmasına ait değil.', { code: 'TEST_RUN_MISMATCH', jobRun, activeRun });
        }
        if (job.discoveryPaymentPaid !== true && job.isPaid !== true) {
            const paymentStatus = String(job.paymentStatus ?? '').toLowerCase();
            if (paymentStatus !== 'mock_paid' && paymentStatus !== 'paid') {
                throw new https_1.HttpsError('failed-precondition', 'Keşif ödemesi tamamlanmadan göreve başlanamaz.');
            }
        }
    }
    // Travel / form steps require discovery task agreement acceptance.
    if (step === 'on_the_way' ||
        step === 'arrived' ||
        step === 'started' ||
        step === 'forms_saved') {
        await (0, legal_acceptance_assert_1.assertLegalRequirements)({
            uid,
            actionKey: legal_acceptance_assert_1.LegalProtectedAction.discoveryAccept,
            isTestData,
            scope: {
                jobId,
                discoveryRequestId: jobId,
                projectId: jobId,
            },
        });
    }
    const currentStatus = String(job.status ?? '').trim();
    const workflow = job.workflow ?? {};
    // Idempotent no-op when already at target status.
    if ((0, discovery_workflow_order_1.isDiscoveryAdvanceIdempotent)(step, currentStatus)) {
        console.log('DISCOVERY_WORKFLOW_IDEMPOTENT', { jobId, step, operatorId: uid });
        return { ok: true, jobId, step, idempotent: true };
    }
    if (!(0, discovery_workflow_order_1.isDiscoveryAdvanceAllowed)(step, currentStatus)) {
        throw new https_1.HttpsError('failed-precondition', 'Bu adım henüz kullanılamıyor. Önce mevcut adımı tamamlayın.', { code: 'DISCOVERY_STEP_OUT_OF_ORDER', currentStatus, step });
    }
    const updates = {
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        lastStatusAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    const workflowUpdates = { ...workflow };
    switch (step) {
        case 'on_the_way':
            updates.status = 'discovery_operator_on_the_way';
            updates.discoveryStatus = 'operator_on_the_way';
            updates.departedAt = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
            workflowUpdates.discoveryOnTheWayAt = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
            workflowUpdates.departedAt = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
            break;
        case 'arrived':
            updates.status = 'discovery_operator_arrived';
            updates.discoveryStatus = 'operator_arrived';
            updates.arrivedAt = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
            workflowUpdates.discoveryArrivedAt = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
            workflowUpdates.arrivedAt = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
            break;
        case 'started':
            updates.status = 'discovery_in_progress';
            updates.discoveryStatus = 'form_in_progress';
            updates.discoveryStartedAt = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
            workflowUpdates.discoveryStartedAt = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
            break;
        case 'forms_saved':
            updates.discoveryStatus = 'forms_saved';
            workflowUpdates.discoveryFormsSavedAt = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
            if (request.data?.formData) {
                updates.discoveryReportDraft = request.data.formData;
                updates.discoveryDraft = request.data.formData;
            }
            break;
        case 'media_added':
            updates.discoveryStatus = 'media_added';
            workflowUpdates.discoveryMediaAddedAt = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
            break;
        case 'measurements_saved':
            updates.discoveryStatus = 'measurements_saved';
            workflowUpdates.discoveryMeasurementsSavedAt = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
            if (request.data?.measurements) {
                updates.discoveryMeasurements = request.data.measurements;
            }
            break;
        default:
            throw new https_1.HttpsError('invalid-argument', 'Geçersiz adım');
    }
    updates.workflow = workflowUpdates;
    await jobRef.update(updates);
    console.log('DISCOVERY_WORKFLOW_ADVANCED', { jobId, step, operatorId: uid });
    return { ok: true, jobId, step };
});
/** Takılmış keşif işlerini onar (admin/test). */
exports.repairStuckDiscoveryJobs = (0, https_1.onCall)(async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const jobId = String(request.data?.jobId ?? '').trim();
    if (!jobId)
        throw new https_1.HttpsError('invalid-argument', 'jobId gerekli');
    const jobRef = db().collection('jobs').doc(jobId);
    const jobSnap = await jobRef.get();
    if (!jobSnap.exists)
        throw new https_1.HttpsError('not-found', 'İş bulunamadı');
    const job = jobSnap.data();
    const repairs = [];
    const selectedId = String(job.selectedDiscoveryOperatorId ?? '').trim();
    const assignedId = String(job.assignedDiscoveryOperatorId ?? '').trim();
    const paymentStatus = String(job.paymentStatus ?? '').toLowerCase();
    const status = String(job.status ?? '');
    // Ödeme alındı ama operatör atanmamış.
    if ((paymentStatus === 'mock_paid' || paymentStatus === 'paid') &&
        selectedId &&
        !assignedId) {
        const operatorName = String(job.selectedDiscoveryOperatorName ?? 'Operatör');
        await jobRef.update({
            status: 'discovery_paid_assigned',
            discoveryStatus: 'operator_assigned_payment_received',
            assignedDiscoveryOperatorId: selectedId,
            assignedDiscoveryOperatorName: operatorName,
            discoveryOperatorId: selectedId,
            discoveryAssignedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
        const lockPayload = {
            activeDiscoveryJobId: jobId,
            isLockedByDiscoveryJob: true,
            activeJobId: jobId,
            isLockedByActiveJob: true,
            lockReason: 'active_discovery_task',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        };
        await db().collection('users').doc(selectedId).set(lockPayload, { merge: true });
        await db().collection('providers').doc(selectedId).set(lockPayload, { merge: true });
        repairs.push('assigned_operator_from_selection');
    }
    // Operatör atanmış ama kilit yok.
    const effectiveAssigned = String((await jobRef.get()).data()?.assignedDiscoveryOperatorId ?? (assignedId || selectedId)).trim();
    if (effectiveAssigned) {
        const opSnap = await db().collection('users').doc(effectiveAssigned).get();
        const op = (opSnap.data() ?? {});
        if (op.activeDiscoveryJobId !== jobId) {
            await db().collection('users').doc(effectiveAssigned).set({
                activeDiscoveryJobId: jobId,
                isLockedByDiscoveryJob: true,
                activeJobId: jobId,
                isLockedByActiveJob: true,
                lockReason: 'active_discovery_task',
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            }, { merge: true });
            repairs.push('operator_lock_restored');
        }
    }
    // Yanlış durum: seçilmiş operatör var, ödeme bekliyor.
    if (selectedId && status === 'discovery_request_open') {
        await jobRef.update({
            status: 'discovery_payment_pending',
            discoveryStatus: 'operator_selected_payment_pending',
            paymentStatus: 'pending',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
        repairs.push('status_fixed_to_payment_pending');
    }
    // Test-only: açık keşif talebi alanlarını kanonikleştir (istek uydurma yok).
    const isTest = job.isTestData === true && String(job.testRunId ?? '').trim().length > 0;
    // Never for "Cleanza Halletsin" jobs: this repair would re-open them to operators.
    if (isTest &&
        job.cleanzaManaged !== true &&
        (job.requiresDiscovery === true || job.discoveryRequired === true)) {
        const patch = {};
        const curStatus = String(job.status ?? '');
        const openLike = !selectedId &&
            !assignedId &&
            (curStatus === 'discovery_required' ||
                curStatus === 'waiting_operator_requests' ||
                curStatus === 'open' ||
                curStatus === 'discovery_request_open' ||
                curStatus === '');
        if (openLike && curStatus !== 'discovery_request_open') {
            patch.status = 'discovery_request_open';
            repairs.push('status_canonical_discovery_request_open');
        }
        const ds = String(job.discoveryStatus ?? '');
        if (openLike &&
            ds !== 'waiting_operator_requests' &&
            ds !== 'operator_requests_received') {
            patch.discoveryStatus = 'waiting_operator_requests';
            repairs.push('discoveryStatus_canonical_waiting_operator_requests');
        }
        if (job.visibleToDiscoveryOperators !== true) {
            patch.visibleToDiscoveryOperators = true;
            patch.visibleToDiscoveryProviders = true;
            repairs.push('visibleToDiscoveryOperators_true');
        }
        if (job.visibleToNormalProviders === true && openLike) {
            patch.visibleToNormalProviders = false;
            repairs.push('visibleToNormalProviders_false');
        }
        if (job.fulfillmentModel !== 'discovery_project' && openLike) {
            patch.fulfillmentModel = 'discovery_project';
            repairs.push('fulfillmentModel_discovery_project');
        }
        if (job.isProjectParent !== true && openLike) {
            patch.isProjectParent = true;
            repairs.push('isProjectParent_true');
        }
        if (Object.keys(patch).length > 0) {
            patch.updatedAt = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
            await jobRef.update(patch);
        }
        // Request count senkronu (mevcut isteklere göre; yeni istek uydurulmaz).
        const reqs = await jobRef.collection('discoveryOperatorRequests').get();
        const pendingCount = reqs.docs.filter((d) => {
            const st = String(d.data().status ?? '');
            return st === 'pending_customer_selection' || st === 'selected_pending_payment';
        }).length;
        const customerId = String(job.customerId ?? '').trim();
        const testRunId = String(job.testRunId ?? '').trim();
        if (pendingCount > 0) {
            const latest = (await jobRef.get()).data();
            if (Number(latest.discoveryRequestCount ?? 0) !== pendingCount) {
                await jobRef.update({
                    discoveryRequestCount: pendingCount,
                    discoveryStatus: 'operator_requests_received',
                    updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
                });
                repairs.push(`discoveryRequestCount_synced_${pendingCount}`);
            }
            // Eksik müşteri bildirimi (yalnızca mevcut istekler için; yeni istek uydurulmaz).
            if (customerId) {
                try {
                    const top = await db()
                        .collection('notifications')
                        .where('userId', '==', customerId)
                        .where('relatedJobId', '==', jobId)
                        .where('type', '==', 'discovery_operator_request')
                        .limit(1)
                        .get();
                    if (top.empty) {
                        const firstReq = reqs.docs[0];
                        await (0, notification_engine_1.createNotificationForUser)(customerId, 'offerReceived', {
                            relatedJobId: jobId,
                            title: 'Yeni keşif operatörü isteği',
                            body: 'Keşif talebiniz için bir operatör kabul isteği gönderdi.',
                            actionRoute: '/job_detail',
                        });
                        repairs.push('customer_notification_restored');
                    }
                }
                catch (e) {
                    console.error('DISCOVERY_REPAIR_NOTIFY_FAILED', e);
                }
            }
        }
        // activeSuperTestRunId eksikse job.testRunId ile onar.
        if (customerId && testRunId) {
            const userSnap = await db().collection('users').doc(customerId).get();
            const user = (userSnap.data() ?? {});
            if (parseTruthy(user.isSuperTestAccount) &&
                String(user.activeSuperTestRunId ?? '').trim() !== testRunId) {
                await db().collection('users').doc(customerId).set({
                    activeSuperTestRunId: testRunId,
                    activeSuperTestParentJobId: jobId,
                    updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
                }, { merge: true });
                repairs.push('activeSuperTestRunId_restored');
            }
        }
    }
    console.log('DISCOVERY_REPAIR_COMPLETED', { jobId, repairs });
    return { ok: true, jobId, repairs };
});
