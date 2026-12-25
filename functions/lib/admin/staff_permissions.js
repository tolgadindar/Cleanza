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
exports.STAFF_MANAGEMENT_PERMISSIONS = exports.ROLE_TEMPLATES = exports.PERMISSION_SCOPES = exports.PROTECTED_SUPER_ADMIN_UID = void 0;
exports.permissionsMapFromScopes = permissionsMapFromScopes;
exports.defaultPermissionsForRoleTemplate = defaultPermissionsForRoleTemplate;
exports.mergePermissionOverrides = mergePermissionOverrides;
exports.resolvePermissionsForUpdate = resolvePermissionsForUpdate;
exports.isStaffEmploymentActive = isStaffEmploymentActive;
exports.sanitizeStaffProjection = sanitizeStaffProjection;
exports.isRecentSignIn = isRecentSignIn;
exports.assertRecentSignIn = assertRecentSignIn;
exports.loadStaffContext = loadStaffContext;
exports.assertStaffPermission = assertStaffPermission;
exports.staffHasPermission = staffHasPermission;
exports.assertStaffManagementPermission = assertStaffManagementPermission;
exports.countActiveProtectedSuperAdmins = countActiveProtectedSuperAdmins;
exports.writeStaffAudit = writeStaffAudit;
exports.revokeStaffRefreshTokens = revokeStaffRefreshTokens;
exports.bumpStaffSessionVersion = bumpStaffSessionVersion;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const db = () => (0, admin_sdk_1.adminFirestore)();
/** Authorized owner — protected super_admin (Phase 13 agent access control). */
exports.PROTECTED_SUPER_ADMIN_UID = '43Dzs7UYFZSdFgLlXuq2n7CM39k1';
exports.PERMISSION_SCOPES = [
    'crm.access',
    'dashboard.read',
    'customers.read',
    'customers.update_identity',
    'customers.suspend',
    'providers.read',
    'providers.review',
    'providers.approve',
    'providers.suspend',
    'providers.reactivate',
    'provider_map.read',
    'operational_location.read',
    'jobs.read',
    'jobs.assign',
    'jobs.correct',
    'jobs.force_closure',
    'emergency.read',
    'emergency.invite',
    'emergency.reassign',
    'payments.read_masked',
    'accounting.review',
    'vouchers.manage',
    'disputes.manage',
    'quality.manage',
    'market_locations.read',
    'market_locations.manage',
    'audit.read',
    'staff.read',
    'staff.create',
    'staff.update',
    'staff.permissions_manage',
    'staff.suspend',
    'staff.terminate',
    'staff.sessions_revoke',
    'cases.read',
    'cases.create',
    'cases.assign',
    'cases.update',
    'cases.close',
    'cases.escalate',
    'cases.reopen',
    'tasks.read',
    'tasks.create',
    'tasks.assign',
    'tasks.complete',
    'followups.read',
    'followups.manage',
    'supervisor.read',
    'supervisor.manage',
    'schedule.read',
    'schedule.manage',
    'schedule.reschedule',
    'schedule.backup_activate',
    'provider_quality.read',
    'provider_quality.review',
    'provider_quality.restrict',
    'provider_quality.promote',
    'academy.manage',
    'academy.content.manage',
    'academy.assessment.manage',
    'academy.certifications.manage',
    'disputes.read',
    'disputes.triage',
    'disputes.evidence.review',
    'disputes.decide',
    'disputes.reopen',
    'warranty.manage',
    'damage.review',
    'correction.manage',
    'refunds.review',
    'refunds.approve',
    'compensation.review',
    'compensation.approve',
    'release_hold.manage',
    'critical_incidents.manage',
    'pricing.read',
    'pricing.manage',
    'pricing.outliers.review',
    'pricing.fixed_packages.manage',
    'campaigns.read',
    'campaigns.manage',
    'campaigns.approve',
    'referrals.read',
    'growth.analytics.read',
    'messaging.read',
    'messaging.manage',
    'messaging.send',
    'ai.customer_assistant.use',
    'ai.provider_assistant.use',
    'ai.copilot.use',
    'ai.moderation.review',
    'ai.risk.review',
    'ai.prompts.read',
    'ai.prompts.manage',
    'ai.feedback.read',
    'pilot_readiness.read',
    'pilot_readiness.evaluate',
    'pilot_launch.approve',
    'pilot_monitoring.read',
    'project.read',
    'project.classify',
    'project.final_decide',
    'project.publish',
    'project.assign_advisor',
    'project.approve_scope',
    'project.approve_payment_plan',
    'project.advisor.view_assigned',
    'project.advisor.recommend',
    // Seller-firm prospects: the sales caller's queue (seller_prospect_queue.ts).
    'seller_prospects.work',
];
exports.ROLE_TEMPLATES = [
    'super_admin',
    'operations_manager',
    'customer_support_agent',
    'provider_operations_agent',
    'emergency_dispatch_agent',
    'accounting_agent',
    'dispute_agent',
    'quality_control_agent',
    'read_only_auditor',
    'strategic_field_advisor',
    'seller_outreach_agent',
];
exports.STAFF_MANAGEMENT_PERMISSIONS = [
    'staff.read',
    'staff.create',
    'staff.update',
    'staff.permissions_manage',
    'staff.suspend',
    'staff.terminate',
    'staff.sessions_revoke',
];
const ROLE_DEFAULTS = {
    super_admin: [...exports.PERMISSION_SCOPES],
    operations_manager: [
        'crm.access',
        'dashboard.read',
        'customers.read',
        'customers.update_identity',
        'customers.suspend',
        'providers.read',
        'providers.review',
        'providers.approve',
        'providers.suspend',
        'providers.reactivate',
        'provider_map.read',
        'operational_location.read',
        'jobs.read',
        'jobs.assign',
        'jobs.correct',
        'jobs.force_closure',
        'emergency.read',
        'emergency.invite',
        'emergency.reassign',
        'payments.read_masked',
        'accounting.review',
        'vouchers.manage',
        'disputes.manage',
        'quality.manage',
        'market_locations.read',
        'market_locations.manage',
        'audit.read',
        'staff.read',
        'staff.update',
        'cases.read',
        'cases.create',
        'cases.assign',
        'cases.update',
        'cases.close',
        'cases.escalate',
        'cases.reopen',
        'tasks.read',
        'tasks.create',
        'tasks.assign',
        'tasks.complete',
        'followups.read',
        'followups.manage',
        'supervisor.read',
        'supervisor.manage',
        'schedule.read',
        'schedule.manage',
        'schedule.reschedule',
        'schedule.backup_activate',
        'provider_quality.read',
        'provider_quality.review',
        'provider_quality.restrict',
        'provider_quality.promote',
        'academy.manage',
        'academy.content.manage',
        'academy.assessment.manage',
        'academy.certifications.manage',
        'pricing.read',
        'pricing.manage',
        'pricing.outliers.review',
        'pricing.fixed_packages.manage',
        'campaigns.read',
        'campaigns.manage',
        'campaigns.approve',
        'referrals.read',
        'growth.analytics.read',
        'messaging.read',
        'messaging.manage',
        'messaging.send',
        'ai.copilot.use',
        'ai.moderation.review',
        'ai.risk.review',
        'ai.prompts.read',
        'ai.feedback.read',
        'pilot_readiness.read',
        'pilot_readiness.evaluate',
        'pilot_launch.approve',
        'pilot_monitoring.read',
        'project.read',
        'project.classify',
        'project.final_decide',
        'project.publish',
        'project.assign_advisor',
        'project.approve_scope',
        'project.approve_payment_plan',
    ],
    customer_support_agent: [
        'crm.access',
        'dashboard.read',
        'customers.read',
        'jobs.read',
        'cases.read',
        'cases.create',
        'cases.update',
        'tasks.read',
        'tasks.create',
        'tasks.complete',
        'followups.read',
        'followups.manage',
        'ai.copilot.use',
        'ai.feedback.read',
    ],
    provider_operations_agent: [
        'crm.access',
        'providers.read',
        'providers.review',
        'provider_map.read',
        'jobs.read',
        'schedule.read',
        'schedule.manage',
        'schedule.reschedule',
        'schedule.backup_activate',
        // Without these, this role — the one createProviderApplicationCase
        // (crm_workspace.ts) auto-assigns provider_onboarding cases to — could
        // be assigned a case but couldn't see it: CrmPermissionGuard.canReadCases
        // / canViewTasks require cases.read/tasks.read specifically, not just
        // crm.access (Kayıtlarım/Görevlerim tabs stay hidden without them).
        'cases.read',
        'cases.create',
        'cases.update',
        'tasks.read',
        'tasks.create',
        'tasks.complete',
    ],
    emergency_dispatch_agent: [
        'crm.access',
        'emergency.read',
        'emergency.invite',
        'provider_map.read',
        'operational_location.read',
    ],
    accounting_agent: [
        'crm.access',
        'payments.read_masked',
        'accounting.review',
        'vouchers.manage',
    ],
    dispute_agent: [
        'crm.access',
        'disputes.manage',
        'disputes.read',
        'disputes.triage',
        'disputes.evidence.review',
        'disputes.decide',
        'disputes.reopen',
        'damage.review',
        'correction.manage',
        'refunds.review',
        'release_hold.manage',
        'jobs.read',
        'audit.read',
        'cases.read',
        'cases.update',
        'cases.close',
        'cases.reopen',
        'tasks.read',
        'tasks.create',
        'tasks.complete',
    ],
    quality_control_agent: [
        'crm.access',
        'jobs.read',
        'quality.manage',
        'provider_quality.read',
        'provider_quality.review',
        'provider_quality.restrict',
        'provider_quality.promote',
        'academy.manage',
        'academy.certifications.manage',
        'cases.read',
        'cases.update',
        'tasks.read',
        'tasks.create',
        'tasks.complete',
    ],
    read_only_auditor: [
        'dashboard.read',
        'audit.read',
        'customers.read',
        'providers.read',
        'jobs.read',
        'payments.read_masked',
        'project.read',
    ],
    strategic_field_advisor: [
        'crm.access',
        'project.advisor.view_assigned',
        'project.advisor.recommend',
    ],
    // The sales caller who rings back the firms Elif found hot (owner, 2026-12-12).
    seller_outreach_agent: ['crm.access', 'seller_prospects.work'],
};
function permissionsMapFromScopes(scopes) {
    const map = {};
    for (const scope of exports.PERMISSION_SCOPES)
        map[scope] = false;
    for (const scope of scopes)
        map[scope] = true;
    return map;
}
function defaultPermissionsForRoleTemplate(template) {
    const key = String(template ?? '').trim();
    if (!(key in ROLE_DEFAULTS)) {
        return permissionsMapFromScopes(ROLE_DEFAULTS.customer_support_agent);
    }
    return permissionsMapFromScopes(ROLE_DEFAULTS[key]);
}
function mergePermissionOverrides(template, overrides) {
    const base = defaultPermissionsForRoleTemplate(template);
    if (!overrides || typeof overrides !== 'object')
        return base;
    const merged = { ...base };
    for (const scope of exports.PERMISSION_SCOPES) {
        if (overrides[scope] === true)
            merged[scope] = true;
        if (overrides[scope] === false)
            merged[scope] = false;
    }
    return merged;
}
/**
 * Permissions to store when an admin saves the permissions form.
 *
 * Same role: the stored overrides stay and the submitted switches apply on top.
 *
 * Role changed: start from the new role's defaults. The form always submits
 * every switch, so the old role's permissions used to ride along as
 * "overrides" and a role change changed nothing (2026-12-13: an account moved
 * to the seller caller role kept 83 manager permissions and still could not
 * open its own queue). Only a switch the admin actually flipped in this save -
 * one that differs from what was stored - carries over to the new role.
 */
function resolvePermissionsForUpdate(args) {
    const stored = args.stored && typeof args.stored === 'object' ? args.stored : {};
    const submitted = args.submitted && typeof args.submitted === 'object' ? args.submitted : {};
    const next = String(args.nextRoleTemplate ?? '').trim();
    if (next === String(args.currentRoleTemplate ?? '').trim()) {
        return mergePermissionOverrides(next, { ...stored, ...submitted });
    }
    const flipped = {};
    for (const scope of exports.PERMISSION_SCOPES) {
        const value = submitted[scope];
        if (typeof value !== 'boolean')
            continue;
        if (value !== (stored[scope] === true))
            flipped[scope] = value;
    }
    return mergePermissionOverrides(next, flipped);
}
function parseTruthy(value) {
    if (value === true || value === 1)
        return true;
    if (typeof value === 'string') {
        const n = value.trim().toLowerCase();
        return n === 'true' || n === '1';
    }
    return false;
}
function isStaffEmploymentActive(data) {
    const status = String(data.employmentStatus ?? data.status ?? 'active').trim().toLowerCase();
    if (status === 'suspended' || status === 'terminated')
        return false;
    if (status === 'invited')
        return parseTruthy(data.isActive) || parseTruthy(data.active);
    return status === 'active' || parseTruthy(data.isActive) || parseTruthy(data.active);
}
function sanitizeStaffProjection(id, data) {
    const permissions = mergePermissionOverrides(String(data.roleTemplate ?? data.role ?? 'customer_support_agent'), data.permissions);
    return {
        staffId: id,
        firstName: String(data.firstName ?? '').trim(),
        lastName: String(data.lastName ?? '').trim(),
        corporateEmail: String(data.corporateEmail ?? data.email ?? '').trim().toLowerCase(),
        roleTemplate: String(data.roleTemplate ?? data.role ?? 'customer_support_agent'),
        permissions,
        teamId: String(data.teamId ?? '').trim() || null,
        supervisorId: String(data.supervisorId ?? '').trim() || null,
        employmentStatus: String(data.employmentStatus ?? data.status ?? 'active'),
        isActive: isStaffEmploymentActive(data),
        permissionsVersion: Number(data.permissionsVersion ?? 0) || 0,
        sessionVersion: Number(data.sessionVersion ?? 0) || 0,
        createdAt: data.createdAt ?? null,
        createdBy: String(data.createdBy ?? '').trim() || null,
        updatedAt: data.updatedAt ?? null,
        lastLoginAt: data.lastLoginAt ?? null,
        suspendedAt: data.suspendedAt ?? null,
        terminatedAt: data.terminatedAt ?? null,
        environment: data.isTestData === true ? 'sandbox' : 'live',
        isTestData: data.isTestData === true,
        testRunId: String(data.testRunId ?? '').trim(),
        isProtectedSuperAdmin: data.isProtectedSuperAdmin === true || id === exports.PROTECTED_SUPER_ADMIN_UID,
        permissionSummary: exports.PERMISSION_SCOPES.filter((s) => permissions[s]).length,
        assignedWorkloadSummary: Number(data.assignedOpenTasks ?? 0) || 0,
        lastPermissionChangeAt: data.lastPermissionChangeAt ?? null,
    };
}
/**
 * Pure check: was the Firebase sign-in recent enough? `authTimeSeconds` is the
 * ID token's `auth_time` claim (when the user last actually authenticated, not
 * when the token was refreshed).
 */
function isRecentSignIn(authTimeSeconds, nowMs, maxAgeSeconds) {
    const authTime = Number(authTimeSeconds);
    if (!Number.isFinite(authTime) || authTime <= 0)
        return false;
    return nowMs - authTime * 1000 <= maxAgeSeconds * 1000;
}
/**
 * Step-up guard for irreversible staff actions (permanent deletion, purging
 * accounts): a stolen long-lived session is not enough, the operator must have
 * signed in within the last [maxAgeSeconds] (default 15 min). Complements - does
 * not replace - enabling multi-factor sign-in for the owner account.
 */
function assertRecentSignIn(request, maxAgeSeconds = 900) {
    if (!isRecentSignIn(request.auth?.token?.auth_time, Date.now(), maxAgeSeconds)) {
        throw new https_1.HttpsError('permission-denied', 'Güvenlik için bu işlemden önce yeniden giriş yapın (çıkış yapıp tekrar girin).', { reasonCode: 'recent_sign_in_required' });
    }
}
async function loadStaffContext(request) {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const snap = await db().collection('staff').doc(uid).get();
    if (!snap.exists)
        throw new https_1.HttpsError('permission-denied', 'Personel kaydı bulunamadı.');
    const data = snap.data() ?? {};
    if (!isStaffEmploymentActive(data)) {
        throw new https_1.HttpsError('permission-denied', 'Personel hesabı aktif değil.');
    }
    const tokenSession = Number(request.auth?.token?.sessionVersion ?? 0);
    const docSession = Number(data.sessionVersion ?? 0);
    if (docSession > 0 && tokenSession > 0 && tokenSession < docSession) {
        throw new https_1.HttpsError('permission-denied', 'Oturum geçersiz. Lütfen yeniden giriş yapın.');
    }
    const roleTemplate = String(data.roleTemplate ?? data.role ?? 'customer_support_agent');
    const permissions = mergePermissionOverrides(roleTemplate, data.permissions);
    const isProtected = data.isProtectedSuperAdmin === true || uid === exports.PROTECTED_SUPER_ADMIN_UID;
    if (isProtected) {
        for (const scope of exports.PERMISSION_SCOPES)
            permissions[scope] = true;
    }
    return {
        uid,
        email: String(data.corporateEmail ?? data.email ?? request.auth?.token?.email ?? '').toLowerCase(),
        staffId: uid,
        roleTemplate,
        employmentStatus: String(data.employmentStatus ?? data.status ?? 'active'),
        isProtectedSuperAdmin: isProtected,
        permissions,
        permissionsVersion: Number(data.permissionsVersion ?? 0) || 0,
        sessionVersion: docSession,
        environment: data.isTestData === true ? 'sandbox' : 'live',
        isTestData: data.isTestData === true,
        testRunId: String(data.testRunId ?? '').trim(),
        raw: data,
    };
}
function assertStaffPermission(ctx, permission) {
    if (!staffHasPermission(ctx, permission)) {
        throw new https_1.HttpsError('permission-denied', 'Bu işlem için yetkiniz yok.');
    }
}
function staffHasPermission(ctx, permission) {
    if (ctx.isProtectedSuperAdmin)
        return true;
    if (ctx.permissions[permission] === true)
        return true;
    if (permission.startsWith('provider_quality.') && ctx.permissions['quality.manage'] === true)
        return true;
    if (permission.startsWith('academy.') && ctx.permissions['quality.manage'] === true)
        return true;
    if (permission.startsWith('disputes.') && ctx.permissions['disputes.manage'] === true)
        return true;
    if (permission.startsWith('pricing.') && ctx.permissions['pricing.manage'] === true)
        return true;
    if (['campaigns.read', 'campaigns.approve', 'referrals.read', 'growth.analytics.read'].includes(permission)
        && ctx.permissions['campaigns.manage'] === true)
        return true;
    if (permission === 'messaging.read'
        && (ctx.permissions['messaging.manage'] === true || ctx.permissions['messaging.send'] === true))
        return true;
    if (permission.startsWith('ai.') && ctx.permissions['ai.prompts.manage'] === true)
        return true;
    if (permission.startsWith('pilot_') && ctx.permissions['pilot_launch.approve'] === true)
        return true;
    if (permission === 'pilot_monitoring.read' && ctx.permissions['pilot_readiness.read'] === true)
        return true;
    if (['damage.review', 'correction.manage', 'refunds.review', 'refunds.approve', 'compensation.review', 'compensation.approve', 'release_hold.manage', 'critical_incidents.manage', 'warranty.manage'].includes(permission)
        && ctx.permissions['disputes.manage'] === true)
        return true;
    if (permission === 'crm.access' && ctx.permissions['dashboard.read'] === true)
        return true;
    return false;
}
function assertStaffManagementPermission(ctx, permission) {
    assertStaffPermission(ctx, permission);
    if (!exports.STAFF_MANAGEMENT_PERMISSIONS.includes(permission))
        return;
    if (ctx.isProtectedSuperAdmin)
        return;
    if (ctx.permissions['staff.permissions_manage'] === true)
        return;
    throw new https_1.HttpsError('permission-denied', 'Personel yönetimi yetkisi gerekli.');
}
async function countActiveProtectedSuperAdmins(excludeUid) {
    const snap = await db().collection('staff')
        .where('employmentStatus', '==', 'active')
        .where('isProtectedSuperAdmin', '==', true)
        .get();
    return snap.docs.filter((d) => d.id !== excludeUid).length;
}
async function writeStaffAudit(entry) {
    const ref = db().collection('adminAuditEvents').doc();
    await ref.set({
        ...entry,
        targetType: entry.targetType ?? 'staff',
        serverTimestamp: admin.firestore.FieldValue.serverTimestamp(),
    });
    return ref.id;
}
async function revokeStaffRefreshTokens(uid) {
    await admin.auth().revokeRefreshTokens(uid);
}
async function bumpStaffSessionVersion(uid, current) {
    const next = (Number(current ?? 0) || 0) + 1;
    await db().collection('staff').doc(uid).set({
        sessionVersion: next,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
    return next;
}
