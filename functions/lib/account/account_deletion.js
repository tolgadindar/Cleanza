"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requestAccountDeletion = exports.ACCOUNT_DELETION_PROCESSING_DAYS = void 0;
exports.validateAccountDeletionRequest = validateAccountDeletionRequest;
exports.requestAccountDeletionHandler = requestAccountDeletionHandler;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const staff_permissions_1 = require("../admin/staff_permissions");
const crm_workspace_1 = require("../admin/crm_workspace");
const notification_triggers_helpers_1 = require("../notifications/notification_triggers_helpers");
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
    // Nothing deletes the account by itself: a person has to, within the promised days.
    const warn = (error) => console.error('ACCOUNT_DELETION_STAFF_NOTICE_FAILED', {
        uid,
        message: error instanceof Error ? error.message : String(error),
    });
    await (0, crm_workspace_1.createAccountDeletionCase)(uid, exports.ACCOUNT_DELETION_PROCESSING_DAYS).catch(warn);
    await (0, notification_triggers_helpers_1.notifyStaffAlert)({
        dedupeKey: `account_deletion_${uid}`,
        title: 'Hesap silme talebi geldi',
        body: `Bir kullanıcı hesabının silinmesini istedi. En geç ${exports.ACCOUNT_DELETION_PROCESSING_DAYS} gün içinde tamamlanmalı; ayrıntı CRM destek kaydında.`,
    }).catch(warn);
    return {
        ok: true,
        status: 'pending',
        processingDays: exports.ACCOUNT_DELETION_PROCESSING_DAYS,
        alreadyRequested: false,
    };
}
exports.requestAccountDeletion = (0, https_1.onCall)({ region: 'us-central1', enforceAppCheck: true }, requestAccountDeletionHandler);
