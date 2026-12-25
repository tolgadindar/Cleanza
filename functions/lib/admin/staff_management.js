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
exports.setStaffPassword = exports.generateStaffPasswordResetLink = exports.revokeStaffSessions = exports.terminateStaffAccount = exports.reactivateStaffAccount = exports.suspendStaffAccount = exports.updateStaffPermissions = exports.updateStaffProfile = exports.createStaffAccount = exports.getAdminStaffDetail = exports.getAdminStaffList = exports.ensureProtectedSuperAdmin = void 0;
exports.ensureProtectedSuperAdminHandler = ensureProtectedSuperAdminHandler;
exports.getAdminStaffListHandler = getAdminStaffListHandler;
exports.getAdminStaffDetailHandler = getAdminStaffDetailHandler;
exports.createStaffAccountHandler = createStaffAccountHandler;
exports.updateStaffProfileHandler = updateStaffProfileHandler;
exports.updateStaffPermissionsHandler = updateStaffPermissionsHandler;
exports.suspendStaffAccountHandler = suspendStaffAccountHandler;
exports.reactivateStaffAccountHandler = reactivateStaffAccountHandler;
exports.terminateStaffAccountHandler = terminateStaffAccountHandler;
exports.revokeStaffSessionsHandler = revokeStaffSessionsHandler;
exports.generateStaffPasswordResetLinkHandler = generateStaffPasswordResetLinkHandler;
exports.setStaffPasswordHandler = setStaffPasswordHandler;
const crypto_1 = require("crypto");
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const staff_permissions_1 = require("./staff_permissions");
const db = () => (0, admin_sdk_1.adminFirestore)();
const auth = () => admin.auth();
function requireReason(data) {
    const reason = String(data.reason ?? '').trim();
    if (reason.length < 3)
        throw new https_1.HttpsError('invalid-argument', 'İşlem gerekçesi zorunludur.');
    return reason;
}
function assertSandboxIsolation(actor, target) {
    const targetTest = target.isTestData === true;
    const targetRun = String(target.testRunId ?? '').trim();
    if (actor.isTestData) {
        if (!targetTest)
            throw new https_1.HttpsError('permission-denied', 'Sandbox personel yalnızca test verisini yönetebilir.');
        if (targetRun && actor.testRunId && targetRun !== actor.testRunId) {
            throw new https_1.HttpsError('permission-denied', 'Test izolasyonu doğrulanamadı.');
        }
        return;
    }
    if (targetTest)
        return;
}
function denySelfTarget(actorUid, targetUid, action) {
    if (actorUid === targetUid && action !== 'read') {
        throw new https_1.HttpsError('permission-denied', 'Kendi personel kaydınızda bu işlem yapılamaz.');
    }
}
async function getStaffOrThrow(staffId) {
    const snap = await db().collection('staff').doc(staffId).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Personel kaydı bulunamadı.');
    return { id: snap.id, data: snap.data() };
}
async function assertTargetMutable(actor, targetId, target) {
    assertSandboxIsolation(actor, target);
    if (target.isProtectedSuperAdmin === true || targetId === staff_permissions_1.PROTECTED_SUPER_ADMIN_UID) {
        const activeOthers = await (0, staff_permissions_1.countActiveProtectedSuperAdmins)(targetId);
        if (activeOthers === 0) {
            throw new https_1.HttpsError('failed-precondition', 'Korumalı süper yönetici devre dışı bırakılamaz.');
        }
    }
    if (String(target.roleTemplate ?? target.role) === 'super_admin' && !actor.isProtectedSuperAdmin) {
        throw new https_1.HttpsError('permission-denied', 'Süper yönetici rolü yalnızca korumalı süper yönetici tarafından atanabilir.');
    }
}
async function ensureProtectedSuperAdminHandler(request) {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    if (uid !== staff_permissions_1.PROTECTED_SUPER_ADMIN_UID) {
        const actor = await (0, staff_permissions_1.loadStaffContext)(request).catch(() => null);
        if (!actor?.isProtectedSuperAdmin) {
            throw new https_1.HttpsError('permission-denied', 'Korumalı süper yönetici doğrulanamadı.');
        }
    }
    const email = String(request.auth?.token?.email ?? '').trim().toLowerCase();
    const ref = db().collection('staff').doc(staff_permissions_1.PROTECTED_SUPER_ADMIN_UID);
    const existing = await ref.get();
    const before = existing.exists ? (0, staff_permissions_1.sanitizeStaffProjection)(existing.id, existing.data()) : null;
    const permissions = (0, staff_permissions_1.mergePermissionOverrides)('super_admin', {});
    const payload = {
        staffId: staff_permissions_1.PROTECTED_SUPER_ADMIN_UID,
        email,
        corporateEmail: email,
        displayName: String(request.data?.displayName ?? 'Cleanza Owner').trim(),
        firstName: String(request.data?.firstName ?? 'Cleanza').trim(),
        lastName: String(request.data?.lastName ?? 'Owner').trim(),
        role: 'super_admin',
        roleTemplate: 'super_admin',
        employmentStatus: 'active',
        status: 'active',
        isActive: true,
        active: true,
        canAccessCrm: true,
        isProtectedSuperAdmin: true,
        permissions,
        permissionsVersion: Number(existing.data()?.permissionsVersion ?? 0) + 1 || 1,
        sessionVersion: Number(existing.data()?.sessionVersion ?? 0) || 1,
        environment: 'sandbox',
        isTestData: false,
        testRunId: '',
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        createdAt: existing.data()?.createdAt ?? admin.firestore.FieldValue.serverTimestamp(),
        createdBy: existing.data()?.createdBy ?? staff_permissions_1.PROTECTED_SUPER_ADMIN_UID,
    };
    await ref.set(payload, { merge: true });
    const after = (0, staff_permissions_1.sanitizeStaffProjection)(staff_permissions_1.PROTECTED_SUPER_ADMIN_UID, payload);
    const correlationId = (0, crypto_1.randomUUID)();
    await (0, staff_permissions_1.writeStaffAudit)({
        actorUid: uid,
        action: 'staff.ensure_protected_super_admin',
        targetId: staff_permissions_1.PROTECTED_SUPER_ADMIN_UID,
        before,
        after,
        reason: 'protected_super_admin_bootstrap',
        correlationId,
        environment: 'sandbox',
        isTestData: false,
    });
    return { ok: true, staff: after, correlationId };
}
async function getAdminStaffListHandler(request) {
    const actor = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(actor, 'staff.read');
    const limit = Math.min(Math.max(Number(request.data?.limit ?? 50), 1), 100);
    let query = db().collection('staff');
    if (actor.isTestData) {
        query = query.where('isTestData', '==', true).where('testRunId', '==', actor.testRunId);
    }
    else {
        query = query.where('isTestData', '==', false);
    }
    const snap = await query.limit(limit).get();
    const items = snap.docs.map((doc) => (0, staff_permissions_1.sanitizeStaffProjection)(doc.id, doc.data()));
    return { ok: true, items, environment: actor.environment };
}
async function getAdminStaffDetailHandler(request) {
    const actor = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(actor, 'staff.read');
    const staffId = String(request.data?.staffId ?? '').trim();
    if (!staffId)
        throw new https_1.HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
    const target = await getStaffOrThrow(staffId);
    assertSandboxIsolation(actor, target.data);
    const staff = (0, staff_permissions_1.sanitizeStaffProjection)(target.id, target.data);
    const auditSnap = await db().collection('adminAuditEvents')
        .where('targetId', '==', staffId)
        .orderBy('serverTimestamp', 'desc')
        .limit(25)
        .get()
        .catch(async () => {
        const fallback = await db().collection('adminAuditEvents')
            .where('targetId', '==', staffId)
            .limit(25)
            .get();
        return fallback;
    });
    const history = auditSnap.docs.map((doc) => {
        const data = doc.data();
        return {
            id: doc.id,
            action: String(data.action ?? ''),
            actorUid: String(data.actorUid ?? ''),
            reason: String(data.reason ?? ''),
            correlationId: String(data.correlationId ?? ''),
            createdAt: data.serverTimestamp ?? data.createdAt ?? null,
        };
    });
    return { ok: true, staff, history };
}
async function createStaffAccountHandler(request) {
    const actor = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffManagementPermission)(actor, 'staff.create');
    const reason = requireReason(request.data ?? {});
    const corporateEmail = String(request.data?.corporateEmail ?? request.data?.email ?? '').trim().toLowerCase();
    const firstName = String(request.data?.firstName ?? '').trim();
    const lastName = String(request.data?.lastName ?? '').trim();
    const roleTemplate = String(request.data?.roleTemplate ?? 'customer_support_agent').trim();
    if (!corporateEmail || !firstName || !lastName) {
        throw new https_1.HttpsError('invalid-argument', 'Ad, soyad ve kurumsal e-posta zorunludur.');
    }
    if (!staff_permissions_1.ROLE_TEMPLATES.includes(roleTemplate)) {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz rol şablonu.');
    }
    if (roleTemplate === 'super_admin' && !actor.isProtectedSuperAdmin) {
        throw new https_1.HttpsError('permission-denied', 'Süper yönetici yalnızca korumalı süper yönetici tarafından oluşturulabilir.');
    }
    const isTestData = actor.isTestData ? true : request.data?.isTestData === true;
    const testRunId = isTestData ? String(request.data?.testRunId ?? actor.testRunId ?? '').trim() : '';
    if (isTestData && !testRunId)
        throw new https_1.HttpsError('invalid-argument', 'Sandbox testRunId zorunludur.');
    // Firebase Auth'un varsayılan şifre sıfırlama e-postaları (paylaşımlı
    // firebaseapp.com gönderici, SPF/DKIM yok) Gmail tarafından sık sık
    // teslim edilmiyor — yeni personel hesabını şifresiz bırakıp e-postaya
    // güvenmek yerine, hesapla birlikte bir şifre üretiyoruz (bkz.
    // generateStaffPasswordResetLinkHandler, aynı sorunun ikinci bir çözümü —
    // ama bu, e-postaya hiç bağımlı değil). Admin kendi şifresini belirtirse
    // (adminPassword) onu kullanırız; belirtmezse rastgele bir tane üretip
    // tek seferlik döndürürüz.
    const adminPassword = String(request.data?.password ?? '').trim();
    if (adminPassword && adminPassword.length < 8) {
        throw new https_1.HttpsError('invalid-argument', 'Şifre en az 8 karakter olmalıdır.');
    }
    const passwordWasAdminSupplied = adminPassword.length > 0;
    let userRecord;
    let temporaryPassword = passwordWasAdminSupplied
        ? null
        : (0, crypto_1.randomUUID)().replace(/-/g, '').slice(0, 16);
    try {
        userRecord = await auth().createUser({
            email: corporateEmail,
            displayName: `${firstName} ${lastName}`.trim(),
            password: passwordWasAdminSupplied ? adminPassword : temporaryPassword,
            disabled: false,
        });
    }
    catch (error) {
        if (error?.code === 'auth/email-already-exists') {
            userRecord = await auth().getUserByEmail(corporateEmail);
            temporaryPassword = null;
        }
        else {
            throw new https_1.HttpsError('failed-precondition', 'Personel hesabı oluşturulamadı.');
        }
    }
    const permissions = (0, staff_permissions_1.mergePermissionOverrides)(roleTemplate, request.data?.permissions);
    const staffRef = db().collection('staff').doc(userRecord.uid);
    const payload = {
        staffId: userRecord.uid,
        email: corporateEmail,
        corporateEmail,
        displayName: `${firstName} ${lastName}`.trim(),
        firstName,
        lastName,
        role: roleTemplate,
        roleTemplate,
        employmentStatus: 'invited',
        status: 'invited',
        isActive: false,
        active: false,
        canAccessCrm: permissions['crm.access'] === true,
        permissions,
        permissionsVersion: 1,
        sessionVersion: 1,
        teamId: String(request.data?.teamId ?? '').trim() || null,
        supervisorId: String(request.data?.supervisorId ?? '').trim() || null,
        isProtectedSuperAdmin: false,
        environment: isTestData ? 'sandbox' : 'live',
        isTestData,
        testRunId: isTestData ? testRunId : null,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        createdBy: actor.uid,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        assignedOpenTasks: 0,
    };
    await staffRef.set(payload, { merge: true });
    const after = (0, staff_permissions_1.sanitizeStaffProjection)(userRecord.uid, payload);
    const correlationId = (0, crypto_1.randomUUID)();
    await (0, staff_permissions_1.writeStaffAudit)({
        actorUid: actor.uid,
        action: 'staff.create',
        targetId: userRecord.uid,
        before: null,
        after,
        reason,
        correlationId,
        environment: isTestData ? 'sandbox' : 'live',
        isTestData,
        testRunId: isTestData ? testRunId : null,
    });
    return { ok: true, staffId: userRecord.uid, staff: after, correlationId, temporaryPassword };
}
async function updateStaffProfileHandler(request) {
    const actor = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffManagementPermission)(actor, 'staff.update');
    const staffId = String(request.data?.staffId ?? '').trim();
    const reason = requireReason(request.data ?? {});
    if (!staffId)
        throw new https_1.HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
    denySelfTarget(actor.uid, staffId, 'update');
    const target = await getStaffOrThrow(staffId);
    await assertTargetMutable(actor, staffId, target.data);
    const before = (0, staff_permissions_1.sanitizeStaffProjection)(target.id, target.data);
    const update = {
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    if (request.data?.firstName != null)
        update.firstName = String(request.data.firstName).trim();
    if (request.data?.lastName != null)
        update.lastName = String(request.data.lastName).trim();
    if (request.data?.teamId != null)
        update.teamId = String(request.data.teamId).trim() || null;
    if (request.data?.supervisorId != null)
        update.supervisorId = String(request.data.supervisorId).trim() || null;
    if (request.data?.roleTemplate != null) {
        const roleTemplate = String(request.data.roleTemplate).trim();
        if (!staff_permissions_1.ROLE_TEMPLATES.includes(roleTemplate)) {
            throw new https_1.HttpsError('invalid-argument', 'Geçersiz rol şablonu.');
        }
        if (roleTemplate === 'super_admin' && !actor.isProtectedSuperAdmin) {
            throw new https_1.HttpsError('permission-denied', 'Süper yönetici ataması reddedildi.');
        }
        update.roleTemplate = roleTemplate;
        update.role = roleTemplate;
        const overrides = request.data?.resetPermissionsToTemplate === true
            ? {}
            : target.data.permissions;
        update.permissions = (0, staff_permissions_1.mergePermissionOverrides)(roleTemplate, overrides);
        update.permissionsVersion = Number(target.data.permissionsVersion ?? 0) + 1;
        update.lastPermissionChangeAt = admin.firestore.FieldValue.serverTimestamp();
    }
    await db().collection('staff').doc(staffId).set(update, { merge: true });
    const merged = { ...target.data, ...update };
    const after = (0, staff_permissions_1.sanitizeStaffProjection)(staffId, merged);
    const correlationId = (0, crypto_1.randomUUID)();
    await (0, staff_permissions_1.writeStaffAudit)({
        actorUid: actor.uid,
        action: 'staff.update_profile',
        targetId: staffId,
        before,
        after,
        reason,
        correlationId,
        environment: after.environment,
        isTestData: after.isTestData,
        testRunId: after.testRunId,
    });
    return { ok: true, staff: after, correlationId };
}
async function updateStaffPermissionsHandler(request) {
    const actor = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffManagementPermission)(actor, 'staff.permissions_manage');
    const staffId = String(request.data?.staffId ?? '').trim();
    const reason = requireReason(request.data ?? {});
    if (!staffId)
        throw new https_1.HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
    denySelfTarget(actor.uid, staffId, 'permissions');
    const target = await getStaffOrThrow(staffId);
    await assertTargetMutable(actor, staffId, target.data);
    const before = (0, staff_permissions_1.sanitizeStaffProjection)(target.id, target.data);
    const currentRoleTemplate = String(target.data.roleTemplate ?? target.data.role ?? 'customer_support_agent').trim();
    const roleTemplate = String(request.data?.roleTemplate ?? currentRoleTemplate).trim();
    if (roleTemplate !== currentRoleTemplate) {
        // Same checks as the role path of updateStaffProfile: this handler changes
        // the role too, and an unknown role silently fell back to agent defaults.
        // Only on a change, so a legacy role name already on a record still saves.
        if (!staff_permissions_1.ROLE_TEMPLATES.includes(roleTemplate)) {
            throw new https_1.HttpsError('invalid-argument', 'Geçersiz rol şablonu.');
        }
        if (roleTemplate === 'super_admin' && !actor.isProtectedSuperAdmin) {
            throw new https_1.HttpsError('permission-denied', 'Süper yönetici ataması reddedildi.');
        }
    }
    const toggles = request.data?.permissions;
    if (!toggles || typeof toggles !== 'object') {
        throw new https_1.HttpsError('invalid-argument', 'Yetki listesi zorunludur.');
    }
    for (const key of Object.keys(toggles)) {
        if (!staff_permissions_1.PERMISSION_SCOPES.includes(key)) {
            throw new https_1.HttpsError('invalid-argument', 'Geçersiz yetki anahtarı.');
        }
        if (staff_permissions_1.STAFF_MANAGEMENT_PERMISSIONS.includes(key) && !actor.isProtectedSuperAdmin) {
            throw new https_1.HttpsError('permission-denied', 'Personel yönetimi yetkileri yalnızca korumalı süper yönetici tarafından verilebilir.');
        }
    }
    const permissions = (0, staff_permissions_1.resolvePermissionsForUpdate)({
        currentRoleTemplate,
        nextRoleTemplate: roleTemplate,
        stored: target.data.permissions,
        submitted: toggles,
    });
    const expiryAt = request.data?.permissionExpiryAt ?? null;
    const update = {
        roleTemplate,
        role: roleTemplate,
        permissions,
        permissionsVersion: Number(target.data.permissionsVersion ?? 0) + 1,
        permissionExpiryAt: expiryAt,
        lastPermissionChangeAt: admin.firestore.FieldValue.serverTimestamp(),
        canAccessCrm: permissions['crm.access'] === true,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    await db().collection('staff').doc(staffId).set(update, { merge: true });
    const after = (0, staff_permissions_1.sanitizeStaffProjection)(staffId, { ...target.data, ...update });
    const correlationId = (0, crypto_1.randomUUID)();
    await (0, staff_permissions_1.writeStaffAudit)({
        actorUid: actor.uid,
        action: 'staff.update_permissions',
        targetId: staffId,
        before,
        after,
        reason,
        correlationId,
        environment: after.environment,
        isTestData: after.isTestData,
        testRunId: after.testRunId,
    });
    return { ok: true, staff: after, correlationId };
}
async function setEmploymentStatus(actor, staffId, status, permission, action, reason) {
    (0, staff_permissions_1.assertStaffManagementPermission)(actor, permission);
    denySelfTarget(actor.uid, staffId, status);
    const target = await getStaffOrThrow(staffId);
    await assertTargetMutable(actor, staffId, target.data);
    const before = (0, staff_permissions_1.sanitizeStaffProjection)(target.id, target.data);
    const update = {
        employmentStatus: status,
        status,
        isActive: status === 'active',
        active: status === 'active',
        canAccessCrm: status === 'active' && (0, staff_permissions_1.mergePermissionOverrides)(String(target.data.roleTemplate ?? target.data.role ?? 'customer_support_agent'), target.data.permissions)['crm.access'] === true,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        sessionVersion: Number(target.data.sessionVersion ?? 0) + 1,
        permissionsVersion: Number(target.data.permissionsVersion ?? 0) + 1,
        suspendedAt: status === 'suspended' ? admin.firestore.FieldValue.serverTimestamp() : target.data.suspendedAt ?? null,
        terminatedAt: status === 'terminated' ? admin.firestore.FieldValue.serverTimestamp() : target.data.terminatedAt ?? null,
    };
    await db().collection('staff').doc(staffId).set(update, { merge: true });
    if (status !== 'active')
        await (0, staff_permissions_1.revokeStaffRefreshTokens)(staffId);
    const after = (0, staff_permissions_1.sanitizeStaffProjection)(staffId, { ...target.data, ...update });
    const correlationId = (0, crypto_1.randomUUID)();
    await (0, staff_permissions_1.writeStaffAudit)({
        actorUid: actor.uid,
        action,
        targetId: staffId,
        before,
        after,
        reason,
        correlationId,
        environment: after.environment,
        isTestData: after.isTestData,
        testRunId: after.testRunId,
    });
    return { staff: after, correlationId };
}
async function suspendStaffAccountHandler(request) {
    const actor = await (0, staff_permissions_1.loadStaffContext)(request);
    const staffId = String(request.data?.staffId ?? '').trim();
    const reason = requireReason(request.data ?? {});
    if (!staffId)
        throw new https_1.HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
    const result = await setEmploymentStatus(actor, staffId, 'suspended', 'staff.suspend', 'staff.suspend', reason);
    return { ok: true, ...result };
}
async function reactivateStaffAccountHandler(request) {
    const actor = await (0, staff_permissions_1.loadStaffContext)(request);
    const staffId = String(request.data?.staffId ?? '').trim();
    const reason = requireReason(request.data ?? {});
    if (!staffId)
        throw new https_1.HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
    const result = await setEmploymentStatus(actor, staffId, 'active', 'staff.update', 'staff.reactivate', reason);
    return { ok: true, ...result };
}
async function terminateStaffAccountHandler(request) {
    const actor = await (0, staff_permissions_1.loadStaffContext)(request);
    const staffId = String(request.data?.staffId ?? '').trim();
    const reason = requireReason(request.data ?? {});
    if (!staffId)
        throw new https_1.HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
    const result = await setEmploymentStatus(actor, staffId, 'terminated', 'staff.terminate', 'staff.terminate', reason);
    return { ok: true, ...result };
}
async function revokeStaffSessionsHandler(request) {
    const actor = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffManagementPermission)(actor, 'staff.sessions_revoke');
    const staffId = String(request.data?.staffId ?? '').trim();
    const reason = requireReason(request.data ?? {});
    if (!staffId)
        throw new https_1.HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
    denySelfTarget(actor.uid, staffId, 'revoke');
    const target = await getStaffOrThrow(staffId);
    await assertTargetMutable(actor, staffId, target.data);
    const before = (0, staff_permissions_1.sanitizeStaffProjection)(target.id, target.data);
    const sessionVersion = await (0, staff_permissions_1.bumpStaffSessionVersion)(staffId, Number(target.data.sessionVersion ?? 0));
    await (0, staff_permissions_1.revokeStaffRefreshTokens)(staffId);
    const after = (0, staff_permissions_1.sanitizeStaffProjection)(staffId, { ...target.data, sessionVersion });
    const correlationId = (0, crypto_1.randomUUID)();
    await (0, staff_permissions_1.writeStaffAudit)({
        actorUid: actor.uid,
        action: 'staff.revoke_sessions',
        targetId: staffId,
        before,
        after,
        reason,
        correlationId,
        environment: after.environment,
        isTestData: after.isTestData,
        testRunId: after.testRunId,
    });
    return { ok: true, staff: after, correlationId };
}
async function generateStaffPasswordResetLinkHandler(request) {
    const actor = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffManagementPermission)(actor, 'staff.create');
    const staffId = String(request.data?.staffId ?? '').trim();
    const reason = requireReason(request.data ?? {});
    if (!staffId)
        throw new https_1.HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
    const target = await getStaffOrThrow(staffId);
    assertSandboxIsolation(actor, target.data);
    const email = String(target.data.corporateEmail ?? target.data.email ?? '').trim();
    if (!email)
        throw new https_1.HttpsError('failed-precondition', 'Personel e-postası bulunamadı.');
    const link = await auth().generatePasswordResetLink(email);
    const correlationId = (0, crypto_1.randomUUID)();
    const isTestData = target.data.isTestData === true;
    await (0, staff_permissions_1.writeStaffAudit)({
        actorUid: actor.uid,
        action: 'staff.password_reset_link_generated',
        targetId: staffId,
        before: null,
        after: null,
        reason,
        correlationId,
        environment: isTestData ? 'sandbox' : 'live',
        isTestData,
        testRunId: isTestData ? String(target.data.testRunId ?? '') : null,
    });
    return { ok: true, link, correlationId };
}
// Mevcut (daha önce şifresiz oluşturulmuş veya şifresi kaybolmuş) bir
// personel hesabına, e-posta/link'e hiç bağımlı kalmadan doğrudan bir şifre
// atar — createStaffAccountHandler'daki geçici şifre mekanizmasının sonradan
// da uygulanabilir hâli. Admin kendi şifresini verirse onu kullanır,
// vermezse rastgele bir tane üretip döndürür.
async function setStaffPasswordHandler(request) {
    const actor = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffManagementPermission)(actor, 'staff.create');
    const staffId = String(request.data?.staffId ?? '').trim();
    const reason = requireReason(request.data ?? {});
    if (!staffId)
        throw new https_1.HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
    const target = await getStaffOrThrow(staffId);
    assertSandboxIsolation(actor, target.data);
    const adminPassword = String(request.data?.password ?? '').trim();
    if (adminPassword && adminPassword.length < 8) {
        throw new https_1.HttpsError('invalid-argument', 'Şifre en az 8 karakter olmalıdır.');
    }
    const password = adminPassword || (0, crypto_1.randomUUID)().replace(/-/g, '').slice(0, 16);
    await auth().updateUser(staffId, { password });
    const correlationId = (0, crypto_1.randomUUID)();
    const isTestData = target.data.isTestData === true;
    await (0, staff_permissions_1.writeStaffAudit)({
        actorUid: actor.uid,
        action: 'staff.password_set',
        targetId: staffId,
        before: null,
        after: null,
        reason,
        correlationId,
        environment: isTestData ? 'sandbox' : 'live',
        isTestData,
        testRunId: isTestData ? String(target.data.testRunId ?? '') : null,
    });
    return { ok: true, password, correlationId };
}
exports.ensureProtectedSuperAdmin = (0, https_1.onCall)({ enforceAppCheck: true }, ensureProtectedSuperAdminHandler);
exports.getAdminStaffList = (0, https_1.onCall)({ enforceAppCheck: true }, getAdminStaffListHandler);
exports.getAdminStaffDetail = (0, https_1.onCall)({ enforceAppCheck: true }, getAdminStaffDetailHandler);
exports.createStaffAccount = (0, https_1.onCall)({ enforceAppCheck: true }, createStaffAccountHandler);
exports.updateStaffProfile = (0, https_1.onCall)({ enforceAppCheck: true }, updateStaffProfileHandler);
exports.updateStaffPermissions = (0, https_1.onCall)({ enforceAppCheck: true }, updateStaffPermissionsHandler);
exports.suspendStaffAccount = (0, https_1.onCall)({ enforceAppCheck: true }, suspendStaffAccountHandler);
exports.reactivateStaffAccount = (0, https_1.onCall)({ enforceAppCheck: true }, reactivateStaffAccountHandler);
exports.terminateStaffAccount = (0, https_1.onCall)({ enforceAppCheck: true }, terminateStaffAccountHandler);
exports.revokeStaffSessions = (0, https_1.onCall)({ enforceAppCheck: true }, revokeStaffSessionsHandler);
exports.generateStaffPasswordResetLink = (0, https_1.onCall)({ enforceAppCheck: true }, generateStaffPasswordResetLinkHandler);
exports.setStaffPassword = (0, https_1.onCall)({ enforceAppCheck: true }, setStaffPasswordHandler);
