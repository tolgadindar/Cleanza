"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requestAccountDeletion = exports.ACCOUNT_DELETION_PROCESSING_DAYS = void 0;
exports.validateAccountDeletionRequest = validateAccountDeletionRequest;
exports.requestAccountDeletionHandler = requestAccountDeletionHandler;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const staff_permissions_1 = require("../admin/staff_permissions");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.ACCOUNT_DELETION_PROCESSING_DAYS = 30;
function validateAccountDeletionRequest(input) {
    if (!input.uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    if (input.uid === staff_permissions_1.PROTECTED_SUPER_ADMIN_UID) {
        throw new https_1.HttpsError('failed-precondition', 'Korunan yönetici hesabı bu kanaldan silinemez.');
    }
    if (!input.authTime || input.nowSeconds - input.authTime > 10 * 60) {
        throw new https_1.HttpsError('failed-precondition', 'Güvenliğiniz için yeniden giriş yapıp işlemi tekrar deneyin.');
    }
}
async function requestAccountDeletionHandler(request) {
    const uid = String(request.auth?.uid ?? '').trim();
    const authTime = Number(request.auth?.token?.auth_time ?? 0);
    const nowSeconds = Math.floor(Date.now() / 1000);
    validateAccountDeletionRequest({ uid, authTime, nowSeconds });
    const requestRef = db().collection('accountDeletionRequests').doc(uid);
    const userRef = db().collection('users').doc(uid);
    const existing = await requestRef.get();
    if (existing.exists && existing.data()?.status === 'pending') {
        return {
            ok: true,
            status: 'pending',
            processingDays: exports.ACCOUNT_DELETION_PROCESSING_DAYS,
            alreadyRequested: true,
        };
    }
    const batch = db().batch();
    batch.set(requestRef, {
        uid,
        status: 'pending',
        source: 'in_app',
        requestedAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        processingDays: exports.ACCOUNT_DELETION_PROCESSING_DAYS,
        legalRetentionReviewRequired: true,
    }, { merge: true });
    batch.set(userRef, {
        accountDeletionStatus: 'pending',
        accountDeletionRequestedAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    await batch.commit();
    await (0, admin_sdk_1.adminAuth)().revokeRefreshTokens(uid);
    return {
        ok: true,
        status: 'pending',
        processingDays: exports.ACCOUNT_DELETION_PROCESSING_DAYS,
        alreadyRequested: false,
    };
}
exports.requestAccountDeletion = (0, https_1.onCall)({ region: 'us-central1', enforceAppCheck: true }, requestAccountDeletionHandler);
