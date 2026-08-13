"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SANDBOX_TERMINAL_STATUSES = exports.resetSandboxCustomerJobTestState = void 0;
exports.handleResetSandboxCustomerJobTestState = handleResetSandboxCustomerJobTestState;
/**
 * Authorized sandbox cleanup for customer job creation acceptance testing.
 * Affects only isTestData == true records owned by approved sandbox accounts.
 */
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-admin/firestore");
const admin_sdk_1 = require("./admin_sdk");
const panel_admin_auth_1 = require("./panel_admin_auth");
const customer_open_jobs_policy_1 = require("../marketplace/customer_open_jobs_policy");
const approved_sandbox_test_policy_1 = require("./approved_sandbox_test_policy");
const db = () => (0, admin_sdk_1.adminFirestore)();
async function loadUser(uid) {
    const snap = await db().collection('users').doc(uid).get();
    if (!snap.exists) {
        throw new https_1.HttpsError('not-found', 'Kullanıcı bulunamadı.');
    }
    return snap.data();
}
function assertAuthorizedCaller(request, targetUser, targetUid) {
    const callerUid = request.auth.uid;
    if (callerUid === targetUid) {
        const approved = (0, approved_sandbox_test_policy_1.resolveApprovedSandboxUser)(targetUid, targetUser);
        if (approved.isApproved)
            return;
        throw new https_1.HttpsError('permission-denied', 'Bu işlem yalnızca onaylı test hesapları içindir.');
    }
    // Admin / Super Test panel path validated separately.
}
async function handleResetSandboxCustomerJobTestState(request) {
    if (!request.auth?.uid) {
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    }
    const input = (request.data ?? {});
    const dryRun = input.dryRun === true;
    const targetUid = String(input.targetUid ?? request.auth.uid).trim();
    if (!targetUid) {
        throw new https_1.HttpsError('invalid-argument', 'Hedef kullanıcı gerekli.');
    }
    const targetUser = await loadUser(targetUid);
    const approved = (0, approved_sandbox_test_policy_1.resolveApprovedSandboxUser)(targetUid, targetUser);
    const callerUid = request.auth.uid;
    if (callerUid !== targetUid) {
        await (0, panel_admin_auth_1.assertPanelAdmin)(request);
        if (!approved.isApproved) {
            throw new https_1.HttpsError('permission-denied', 'Hedef kullanıcı onaylı sandbox test hesabı değil.');
        }
    }
    else {
        assertAuthorizedCaller(request, targetUser, targetUid);
    }
    const expectedTestRunId = String(input.testRunId ?? targetUser.testRunId ?? targetUser.activeSuperTestRunId ?? '').trim();
    const rateLimitDocId = `createCustomerJobRequest:${targetUid}`;
    const rateLimitRef = db().collection('abuse_rate_limits').doc(rateLimitDocId);
    const rateLimitSnap = await rateLimitRef.get();
    let rateLimitDocDeleted = false;
    if (rateLimitSnap.exists && !dryRun) {
        await rateLimitRef.delete();
        rateLimitDocDeleted = true;
    }
    else if (rateLimitSnap.exists) {
        rateLimitDocDeleted = true;
    }
    const jobsSnap = await db()
        .collection('jobs')
        .where('customerId', '==', targetUid)
        .limit(200)
        .get();
    const archivedJobIds = [];
    let productionRecordsAffected = 0;
    let openJobsBefore = 0;
    for (const doc of jobsSnap.docs) {
        const data = doc.data();
        if (data.isTestData !== true) {
            productionRecordsAffected += 1;
            continue;
        }
        if (expectedTestRunId &&
            String(data.testRunId ?? '').trim() &&
            String(data.testRunId ?? '').trim() !== expectedTestRunId) {
            continue;
        }
        if (!(0, customer_open_jobs_policy_1.isOpenCustomerJobStatus)(data.status))
            continue;
        openJobsBefore += 1;
        if (dryRun) {
            archivedJobIds.push(doc.id);
            continue;
        }
        await doc.ref.set({
            status: 'cancelled',
            offerStatus: 'cancelled',
            cancelledAt: firestore_1.FieldValue.serverTimestamp(),
            cancelledBy: callerUid,
            cancelReason: 'sandbox_test_reset',
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        }, { merge: true });
        archivedJobIds.push(doc.id);
    }
    if (productionRecordsAffected > 0 && callerUid === targetUid && !dryRun) {
        // Safety: never auto-cancel when production jobs are mixed in for self-reset.
        throw new https_1.HttpsError('failed-precondition', 'Üretim iş kayıtları tespit edildi; sandbox sıfırlama durduruldu.', { productionRecordsAffected });
    }
    return {
        ok: true,
        dryRun,
        targetUid,
        rateLimitDocDeleted,
        openJobsBefore,
        jobsArchived: archivedJobIds.length,
        archivedJobIds,
        productionRecordsAffected,
    };
}
exports.resetSandboxCustomerJobTestState = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => handleResetSandboxCustomerJobTestState(request));
/** Exported for tests. */
exports.SANDBOX_TERMINAL_STATUSES = customer_open_jobs_policy_1.CUSTOMER_JOB_TERMINAL_STATUSES;
