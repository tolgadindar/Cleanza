"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SIMPLE_TEST_EMAILS = exports.PANEL_ADMIN_EMAILS = exports.PROTECTED_SUPER_ADMIN_UID = exports.SUPER_ADMIN_EMAIL = exports.SUPER_ADMIN_UID = void 0;
exports.isSimpleTestEmail = isSimpleTestEmail;
exports.targetRoleForEmail = targetRoleForEmail;
exports.assertPanelAdmin = assertPanelAdmin;
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("./admin_sdk");
const staff_permissions_1 = require("../admin/staff_permissions");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.SUPER_ADMIN_UID = 'dXtNiK0DTmVuFN5A7ORRJfNrJtd2';
exports.SUPER_ADMIN_EMAIL = 'cleanza.app@gmail.com';
exports.PROTECTED_SUPER_ADMIN_UID = '43Dzs7UYFZSdFgLlXuq2n7CM39k1';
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
    const role = String(data.role ?? data.roleTemplate ?? '').trim().toLowerCase();
    const active = parseTruthyFlag(data.isActive) || parseTruthyFlag(data.active)
        || String(data.employmentStatus ?? data.status ?? '').toLowerCase() === 'active';
    return (role === 'admin' || role === 'owner' || role === 'super_admin') && active;
}
/** CRM / admin callable gate — prefers granular staff permissions, keeps legacy fallbacks. */
async function assertPanelAdmin(request) {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    try {
        const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
        (0, staff_permissions_1.assertStaffPermission)(ctx, 'crm.access');
        return;
    }
    catch (error) {
        if (error instanceof https_1.HttpsError && error.code !== 'permission-denied')
            throw error;
    }
    const email = request.auth?.token?.email?.toLowerCase();
    if (uid === exports.PROTECTED_SUPER_ADMIN_UID)
        return;
    const adminDoc = await db().collection('admins').doc(uid).get();
    if (adminDoc.exists && isActiveAdminOrOwnerDoc(adminDoc.data())) {
        return;
    }
    const staffDoc = await db().collection('staff').doc(uid).get();
    if (staffDoc.exists && isActiveAdminOrOwnerDoc(staffDoc.data())) {
        return;
    }
    if (email) {
        const whitelistDoc = await db().collection('admin_whitelist').doc(email).get();
        if (whitelistDoc.exists && isActiveAdminOrOwnerDoc(whitelistDoc.data())) {
            return;
        }
    }
    throw new https_1.HttpsError('permission-denied', 'Bu işlemi yapma yetkiniz yok.');
}
