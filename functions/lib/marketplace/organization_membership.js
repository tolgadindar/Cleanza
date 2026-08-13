"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ORG_ROLES = void 0;
exports.permissionsForRole = permissionsForRole;
exports.mintHexId = mintHexId;
exports.stableHexId = stableHexId;
exports.resolveOrgMembership = resolveOrgMembership;
exports.membershipCanCreate = membershipCanCreate;
exports.membershipCanApprove = membershipCanApprove;
exports.membershipCanAcceptOffer = membershipCanAcceptOffer;
exports.membershipCanFinance = membershipCanFinance;
exports.defaultApprovalPolicy = defaultApprovalPolicy;
exports.defaultBudgetPolicy = defaultBudgetPolicy;
exports.defaultSlaPolicy = defaultSlaPolicy;
exports.actorKeyForRole = actorKeyForRole;
/**
 * Shared organization membership + permission resolution (Phase 08).
 * Supports primary `{uid}_{orgId}` and Super Test role stamps `{uid}_{orgId}_{role}`.
 */
const https_1 = require("firebase-functions/v2/https");
const node_crypto_1 = require("node:crypto");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.ORG_ROLES = {
    owner: 'organization_owner',
    admin: 'organization_admin',
    requester: 'requester',
    approver: 'approver',
    finance: 'finance',
    viewer: 'viewer',
};
function permissionsForRole(role) {
    switch (role) {
        case exports.ORG_ROLES.owner:
            return {
                role: exports.ORG_ROLES.owner,
                canManageOrganization: true,
                canManageMembers: true,
                canManageLocations: true,
                canCreateRequests: true,
                canApproveRequests: true,
                canAcceptOffers: true,
                canManageBudget: true,
                canViewReports: true,
                allowedLocationIds: [],
            };
        case exports.ORG_ROLES.admin:
            return {
                role: exports.ORG_ROLES.admin,
                canManageOrganization: true,
                canManageMembers: true,
                canManageLocations: true,
                canCreateRequests: true,
                canApproveRequests: true,
                canAcceptOffers: true,
                canManageBudget: false,
                canViewReports: true,
                allowedLocationIds: [],
            };
        case exports.ORG_ROLES.requester:
            return {
                role: exports.ORG_ROLES.requester,
                canManageOrganization: false,
                canManageMembers: false,
                canManageLocations: false,
                canCreateRequests: true,
                canApproveRequests: false,
                canAcceptOffers: true,
                canManageBudget: false,
                canViewReports: true,
                allowedLocationIds: [],
            };
        case exports.ORG_ROLES.approver:
            return {
                role: exports.ORG_ROLES.approver,
                canManageOrganization: false,
                canManageMembers: false,
                canManageLocations: false,
                canCreateRequests: false,
                canApproveRequests: true,
                canAcceptOffers: false,
                canManageBudget: false,
                canViewReports: true,
                allowedLocationIds: [],
            };
        case exports.ORG_ROLES.finance:
            return {
                role: exports.ORG_ROLES.finance,
                canManageOrganization: false,
                canManageMembers: false,
                canManageLocations: false,
                canCreateRequests: false,
                canApproveRequests: false,
                canAcceptOffers: false,
                canManageBudget: true,
                canViewReports: true,
                allowedLocationIds: [],
            };
        case exports.ORG_ROLES.viewer:
        default:
            return {
                role: exports.ORG_ROLES.viewer,
                canManageOrganization: false,
                canManageMembers: false,
                canManageLocations: false,
                canCreateRequests: false,
                canApproveRequests: false,
                canAcceptOffers: false,
                canManageBudget: false,
                canViewReports: true,
                allowedLocationIds: [],
            };
    }
}
function mintHexId(prefix, bytes = 16) {
    return `${prefix}_${(0, node_crypto_1.randomBytes)(bytes).toString('hex')}`;
}
function stableHexId(prefix, parts, bytes = 16) {
    const hash = (0, node_crypto_1.createHash)('sha256')
        .update(parts.join('|'), 'utf8')
        .digest('hex')
        .slice(0, bytes * 2);
    return `${prefix}_${hash}`;
}
const ROLE_PRIORITY = [
    exports.ORG_ROLES.owner,
    exports.ORG_ROLES.admin,
    exports.ORG_ROLES.finance,
    exports.ORG_ROLES.approver,
    exports.ORG_ROLES.requester,
    exports.ORG_ROLES.viewer,
];
async function resolveOrgMembership(uid, organizationId, options) {
    const preferred = options?.preferredRoles ??
        (options?.actingRole ? [options.actingRole] : undefined) ??
        ROLE_PRIORITY;
    const candidates = [];
    const primary = await db()
        .collection('organizationMembers')
        .doc(`${uid}_${organizationId}`)
        .get();
    if (primary.exists) {
        candidates.push({ id: primary.id, ...(primary.data() || {}) });
    }
    for (const role of ROLE_PRIORITY) {
        const snap = await db()
            .collection('organizationMembers')
            .doc(`${uid}_${organizationId}_${role}`)
            .get();
        if (snap.exists) {
            candidates.push({ id: snap.id, ...(snap.data() || {}) });
        }
    }
    const active = candidates.filter((c) => String(c.status ?? 'active') === 'active');
    if (active.length === 0) {
        throw new https_1.HttpsError('permission-denied', 'Kurum üyeliği bulunamadı');
    }
    const actorKey = String(options?.actorKey ?? '').trim();
    if (actorKey) {
        const byActor = active.find((c) => String(c.actorKey ?? '') === actorKey);
        if (byActor) {
            return hydratePermissions(byActor);
        }
    }
    for (const role of preferred) {
        const hit = active.find((c) => String(c.role ?? '') === role);
        if (hit)
            return hydratePermissions(hit);
    }
    return hydratePermissions(active[0]);
}
function hydratePermissions(membership) {
    const role = String(membership.role ?? exports.ORG_ROLES.viewer);
    const base = permissionsForRole(role);
    const existing = (membership.permissions || {});
    return {
        ...membership,
        role,
        permissions: {
            ...base,
            ...existing,
            role,
        },
    };
}
function membershipCanCreate(m) {
    const perms = (m.permissions || {});
    return perms.canCreateRequests === true;
}
function membershipCanApprove(m) {
    const perms = (m.permissions || {});
    const role = String(m.role ?? '');
    // Finance must NOT approve merely by finance membership.
    if (role === exports.ORG_ROLES.finance)
        return false;
    return (perms.canApproveRequests === true ||
        role === exports.ORG_ROLES.owner ||
        role === exports.ORG_ROLES.admin ||
        role === exports.ORG_ROLES.approver);
}
function membershipCanAcceptOffer(m) {
    const perms = (m.permissions || {});
    const role = String(m.role ?? '');
    if (role === exports.ORG_ROLES.viewer || role === exports.ORG_ROLES.finance)
        return false;
    return (perms.canAcceptOffers === true ||
        perms.canCreateRequests === true ||
        role === exports.ORG_ROLES.owner ||
        role === exports.ORG_ROLES.admin);
}
function membershipCanFinance(m) {
    const perms = (m.permissions || {});
    const role = String(m.role ?? '');
    return (perms.canManageBudget === true ||
        role === exports.ORG_ROLES.finance ||
        role === exports.ORG_ROLES.owner);
}
function defaultApprovalPolicy() {
    return {
        approvalRequired: true,
        approvalThreshold: null,
        locationBudgetEnabled: true,
        categoryBudgetEnabled: true,
        periodBudgetEnabled: true,
        requiredApproverCount: 1,
        requesterSelfApprovalAllowed: false,
        financeAuthorizationRequired: true,
    };
}
function defaultBudgetPolicy() {
    return {
        currency: 'TRY',
        monthlyLimit: 500000,
        perRequestLimit: 100000,
        locationBudgets: {},
        categoryBudgets: {},
    };
}
/**
 * P1: corporate SLA policy — how long a corporate request may sit unanswered
 * before it's flagged as an SLA breach for ops to act on. Enforced by the
 * checkCorporateSlaBreaches scheduled function (corporate_sla_monitor.ts),
 * not the dead lib/services/sla_service.dart client stub.
 */
function defaultSlaPolicy() {
    return {
        leadResponseMinutes: 30,
        providerAcceptTimeoutMinutes: 60,
    };
}
function actorKeyForRole(role) {
    switch (role) {
        case exports.ORG_ROLES.owner:
        case exports.ORG_ROLES.admin:
            return 'supertest:corporate_admin';
        case exports.ORG_ROLES.approver:
            return 'supertest:corporate_approver';
        case exports.ORG_ROLES.finance:
            return 'supertest:corporate_finance';
        case exports.ORG_ROLES.viewer:
            return 'supertest:corporate_viewer';
        case exports.ORG_ROLES.requester:
        default:
            return 'supertest:corporate_requester';
    }
}
