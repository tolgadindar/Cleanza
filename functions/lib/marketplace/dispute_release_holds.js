"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getActiveReleaseHolds = getActiveReleaseHolds;
exports.assertNoBlockingReleaseHold = assertNoBlockingReleaseHold;
/**
 * Phase 16 — provider release hold checks (shared with payment verification).
 */
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const db = () => (0, admin_sdk_1.adminFirestore)();
async function getActiveReleaseHolds(jobId, paymentId) {
    let query = db().collection('provider_release_holds').where('active', '==', true);
    if (paymentId) {
        query = query.where('paymentId', '==', paymentId);
    }
    else {
        query = query.where('jobId', '==', jobId);
    }
    const snap = await query.limit(20).get();
    return snap.docs.map((d) => ({ holdId: d.id, ...d.data() }));
}
async function assertNoBlockingReleaseHold(jobId, paymentId) {
    const holds = await getActiveReleaseHolds(jobId, paymentId);
    if (holds.length > 0) {
        throw new https_1.HttpsError('failed-precondition', 'Ödeme serbest bırakma beklemesi aktif.');
    }
}
