"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createTestLoginToken = void 0;
const https_1 = require("firebase-functions/v2/https");
const panel_admin_auth_1 = require("./panel_admin_auth");
const admin_sdk_1 = require("./admin_sdk");
exports.createTestLoginToken = (0, https_1.onCall)(async (request) => {
    await (0, panel_admin_auth_1.assertPanelAdmin)(request);
    const targetEmail = String(request.data?.targetEmail ?? '')
        .trim()
        .toLowerCase();
    console.log('TEST_LOGIN_TOKEN_REQUESTED', {
        requestedBy: request.auth?.uid,
        targetEmail,
    });
    if (!(0, panel_admin_auth_1.isSimpleTestEmail)(targetEmail)) {
        console.log('TEST_LOGIN_TOKEN_DENIED reason=invalid_target', { targetEmail });
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz test hesabı');
    }
    let authUser;
    try {
        authUser = await (0, admin_sdk_1.adminAuth)().getUserByEmail(targetEmail);
    }
    catch (error) {
        if (error?.code === 'auth/user-not-found') {
            console.log('TEST_LOGIN_TOKEN_DENIED reason=user_not_found', { targetEmail });
            throw new https_1.HttpsError('failed-precondition', 'Test hesabı bulunamadı. Önce Test Hesaplarını Oluştur / Onar butonuna basın.');
        }
        console.error('TEST_LOGIN_TOKEN_DENIED reason=auth_lookup_failed', {
            targetEmail,
            error: error?.message ?? String(error),
        });
        throw new https_1.HttpsError('internal', 'Test hesabı doğrulanamadı');
    }
    if (authUser.disabled) {
        console.log('TEST_LOGIN_TOKEN_DENIED reason=disabled', { targetEmail, uid: authUser.uid });
        throw new https_1.HttpsError('failed-precondition', 'Test hesabı devre dışı');
    }
    const targetRole = (0, panel_admin_auth_1.targetRoleForEmail)(targetEmail);
    const token = await (0, admin_sdk_1.adminAuth)().createCustomToken(authUser.uid, {
        isTestLogin: true,
        testLogin: true,
        targetRole,
        targetEmail,
    });
    console.log('TEST_LOGIN_TOKEN_GRANTED', {
        targetEmail,
        uid: authUser.uid,
        targetRole,
        requestedBy: request.auth?.uid,
    });
    return {
        success: true,
        token,
        role: targetRole,
        targetRole,
        targetEmail,
        email: targetEmail,
        uid: authUser.uid,
    };
});
