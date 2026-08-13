/**
 * Shared organization membership + permission resolution (Phase 08).
 * Supports primary `{uid}_{orgId}` and Super Test role stamps `{uid}_{orgId}_{role}`.
 */
import { HttpsError } from 'firebase-functions/v2/https';
import { createHash, randomBytes } from 'node:crypto';

import { adminFirestore } from '../test_accounts/admin_sdk';

const db = () => adminFirestore();

export const ORG_ROLES = {
  owner: 'organization_owner',
  admin: 'organization_admin',
  requester: 'requester',
  approver: 'approver',
  finance: 'finance',
  viewer: 'viewer',
} as const;

export type OrgRole = (typeof ORG_ROLES)[keyof typeof ORG_ROLES];

export function permissionsForRole(role: string): Record<string, unknown> {
  switch (role) {
    case ORG_ROLES.owner:
      return {
        role: ORG_ROLES.owner,
        canManageOrganization: true,
        canManageMembers: true,
        canManageLocations: true,
        canCreateRequests: true,
        canApproveRequests: true,
        canAcceptOffers: true,
        canManageBudget: true,
        canViewReports: true,
        allowedLocationIds: [] as string[],
      };
    case ORG_ROLES.admin:
      return {
        role: ORG_ROLES.admin,
        canManageOrganization: true,
        canManageMembers: true,
        canManageLocations: true,
        canCreateRequests: true,
        canApproveRequests: true,
        canAcceptOffers: true,
        canManageBudget: false,
        canViewReports: true,
        allowedLocationIds: [] as string[],
      };
    case ORG_ROLES.requester:
      return {
        role: ORG_ROLES.requester,
        canManageOrganization: false,
        canManageMembers: false,
        canManageLocations: false,
        canCreateRequests: true,
        canApproveRequests: false,
        canAcceptOffers: true,
        canManageBudget: false,
        canViewReports: true,
        allowedLocationIds: [] as string[],
      };
    case ORG_ROLES.approver:
      return {
        role: ORG_ROLES.approver,
        canManageOrganization: false,
        canManageMembers: false,
        canManageLocations: false,
        canCreateRequests: false,
        canApproveRequests: true,
        canAcceptOffers: false,
        canManageBudget: false,
        canViewReports: true,
        allowedLocationIds: [] as string[],
      };
    case ORG_ROLES.finance:
      return {
        role: ORG_ROLES.finance,
        canManageOrganization: false,
        canManageMembers: false,
        canManageLocations: false,
        canCreateRequests: false,
        canApproveRequests: false,
        canAcceptOffers: false,
        canManageBudget: true,
        canViewReports: true,
        allowedLocationIds: [] as string[],
      };
    case ORG_ROLES.viewer:
    default:
      return {
        role: ORG_ROLES.viewer,
        canManageOrganization: false,
        canManageMembers: false,
        canManageLocations: false,
        canCreateRequests: false,
        canApproveRequests: false,
        canAcceptOffers: false,
        canManageBudget: false,
        canViewReports: true,
        allowedLocationIds: [] as string[],
      };
  }
}

export function mintHexId(prefix: string, bytes = 16): string {
  return `${prefix}_${randomBytes(bytes).toString('hex')}`;
}

export function stableHexId(
  prefix: string,
  parts: string[],
  bytes = 16,
): string {
  const hash = createHash('sha256')
    .update(parts.join('|'), 'utf8')
    .digest('hex')
    .slice(0, bytes * 2);
  return `${prefix}_${hash}`;
}

const ROLE_PRIORITY: OrgRole[] = [
  ORG_ROLES.owner,
  ORG_ROLES.admin,
  ORG_ROLES.finance,
  ORG_ROLES.approver,
  ORG_ROLES.requester,
  ORG_ROLES.viewer,
];

export async function resolveOrgMembership(
  uid: string,
  organizationId: string,
  options?: {
    preferredRoles?: string[];
    actorKey?: string;
    actingRole?: string;
  },
): Promise<Record<string, unknown>> {
  const preferred =
    options?.preferredRoles ??
    (options?.actingRole ? [options.actingRole] : undefined) ??
    ROLE_PRIORITY;

  const candidates: Array<Record<string, unknown>> = [];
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

  const active = candidates.filter(
    (c) => String(c.status ?? 'active') === 'active',
  );
  if (active.length === 0) {
    throw new HttpsError('permission-denied', 'Kurum üyeliği bulunamadı');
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
    if (hit) return hydratePermissions(hit);
  }
  return hydratePermissions(active[0]);
}

function hydratePermissions(
  membership: Record<string, unknown>,
): Record<string, unknown> {
  const role = String(membership.role ?? ORG_ROLES.viewer);
  const base = permissionsForRole(role);
  const existing = (membership.permissions || {}) as Record<string, unknown>;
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

export function membershipCanCreate(m: Record<string, unknown>): boolean {
  const perms = (m.permissions || {}) as Record<string, unknown>;
  return perms.canCreateRequests === true;
}

export function membershipCanApprove(m: Record<string, unknown>): boolean {
  const perms = (m.permissions || {}) as Record<string, unknown>;
  const role = String(m.role ?? '');
  // Finance must NOT approve merely by finance membership.
  if (role === ORG_ROLES.finance) return false;
  return (
    perms.canApproveRequests === true ||
    role === ORG_ROLES.owner ||
    role === ORG_ROLES.admin ||
    role === ORG_ROLES.approver
  );
}

export function membershipCanAcceptOffer(
  m: Record<string, unknown>,
): boolean {
  const perms = (m.permissions || {}) as Record<string, unknown>;
  const role = String(m.role ?? '');
  if (role === ORG_ROLES.viewer || role === ORG_ROLES.finance) return false;
  return (
    perms.canAcceptOffers === true ||
    perms.canCreateRequests === true ||
    role === ORG_ROLES.owner ||
    role === ORG_ROLES.admin
  );
}

export function membershipCanFinance(m: Record<string, unknown>): boolean {
  const perms = (m.permissions || {}) as Record<string, unknown>;
  const role = String(m.role ?? '');
  return (
    perms.canManageBudget === true ||
    role === ORG_ROLES.finance ||
    role === ORG_ROLES.owner
  );
}

export function defaultApprovalPolicy(): Record<string, unknown> {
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

export function defaultBudgetPolicy(): Record<string, unknown> {
  return {
    currency: 'TRY',
    monthlyLimit: 500000,
    perRequestLimit: 100000,
    locationBudgets: {} as Record<string, number>,
    categoryBudgets: {} as Record<string, number>,
  };
}

/**
 * P1: corporate SLA policy — how long a corporate request may sit unanswered
 * before it's flagged as an SLA breach for ops to act on. Enforced by the
 * checkCorporateSlaBreaches scheduled function (corporate_sla_monitor.ts),
 * not the dead lib/services/sla_service.dart client stub.
 */
export function defaultSlaPolicy(): Record<string, unknown> {
  return {
    leadResponseMinutes: 30,
    providerAcceptTimeoutMinutes: 60,
  };
}

export function actorKeyForRole(role: string): string {
  switch (role) {
    case ORG_ROLES.owner:
    case ORG_ROLES.admin:
      return 'supertest:corporate_admin';
    case ORG_ROLES.approver:
      return 'supertest:corporate_approver';
    case ORG_ROLES.finance:
      return 'supertest:corporate_finance';
    case ORG_ROLES.viewer:
      return 'supertest:corporate_viewer';
    case ORG_ROLES.requester:
    default:
      return 'supertest:corporate_requester';
  }
}
