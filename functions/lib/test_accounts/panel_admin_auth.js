"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SIMPLE_TEST_EMAILS = exports.PANEL_ADMIN_EMAILS = exports.SUPER_ADMIN_EMAIL = exports.SUPER_ADMIN_UID = void 0;
exports.isSimpleTestEmail = isSimpleTestEmail;
exports.targetRoleForEmail = targetRoleForEmail;
exports.assertPanelAdmin = assertPanelAdmin;
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("./admin_sdk");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.SUPER_ADMIN_UID = 'dXtNiK0DTmVuFN5A7ORRJfNrJtd2';
exports.SUPER_ADMIN_EMAIL = 'cleanza.app@gmail.com';
exports.PANEL_ADMIN_EMAILS = new Set([
    exports.SUPER_ADMIN_EMAIL,
    'tolgaadindaar3535@gmail.com',
]);
exports.SIMPLE_TEST_EMAILS = [
    'customer.test@cleanza.com.tr',
    'provider.test@cleanza.com.tr',
    'discovery.test@cleanza.com.tr',
];
function isSimpleTestEmail(email) {
    return exports.SIMPLE_TEST_EMAILS.includes(email.trim().toLowerCase());
}
function targetRoleForEmail(email) {
    const normalized = email.trim().toLowerCase();
    if (normalized === 'customer.test@cleanza.com.tr')
        return 'customer';
    if (normalized === 'discovery.test@cleanza.com.tr')
        return 'discovery';
    return 'provider';
}
function parseTruthyFlag(value) {
    if (value === true)
        return true;
    if (value === 1)
        return true;
    if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase();
        return normalized === 'true' || normalized === '1';
    }
    return false;
}
function isActiveAdminOrOwnerDoc(data) {
    if (!data)
        return false;
    const role = String(data.role ?? '').trim().toLowerCase();
    return (role === 'admin' || role === 'owner') && parseTruthyFlag(data.isActive);
}
/** Mirrors web-admin + CRM staff admin access. */
async function assertPanelAdmin(request) {
    const uid = request.auth?.uid;
    if (!uid) {
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    }
    const email = request.auth?.token?.email?.toLowerCase();
    const adminDoc = await db().collection('admins').doc(uid).get();
    if (adminDoc.exists && isActiveAdminOrOwnerDoc(adminDoc.data())) {
        return;
    }
    const staffDoc = await db().collection('staff').doc(uid).get();
    if (staffDoc.exists && isActiveAdminOrOwnerDoc(staffDoc.data())) {
        return;
    }
    if (uid === exports.SUPER_ADMIN_UID || (email && exports.PANEL_ADMIN_EMAILS.has(email))) {
        return;
    }
    if (email) {
        const whitelistDoc = await db().collection('admin_whitelist').doc(email).get();
        if (whitelistDoc.exists) {
            return;
        }
    }
    if (request.auth?.token?.admin === true) {
        return;
    }
    throw new https_1.HttpsError('permission-denied', 'Bu işlemi yapma yetkiniz yok.');
}
