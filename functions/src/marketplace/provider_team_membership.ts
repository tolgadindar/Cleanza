/**
 * Provider team-membership helpers (Phase 07 professional network).
 * Membership cap is independent of team.capacity (concurrent project slots).
 */
import { HttpsError } from 'firebase-functions/v2/https';

import { adminFirestore } from '../test_accounts/admin_sdk';

const db = () => adminFirestore();

/** Max simultaneous active/reserve/leader memberships per Provider. */
export const MAX_PROVIDER_TEAM_MEMBERSHIPS = 5;

export const TEAM_MEMBERSHIP_LIMIT_MESSAGE =
  'En fazla 5 ekipte aktif veya yedek üye olabilirsiniz.';

export const TeamRecruitmentStatus = {
  recruitingActiveMembers: 'recruiting_active_members',
  recruitingReserveMembers: 'recruiting_reserve_members',
  recruitingBoth: 'recruiting_both',
  applicationsClosed: 'applications_closed',
} as const;

export const MembershipRosterRole = {
  leader: 'leader',
  activeMember: 'active_member',
  reserveMember: 'reserve_member',
} as const;

export const MembershipAvailability = {
  available: 'available',
  limited: 'limited',
  unavailable: 'unavailable',
} as const;

const ACTIVE_MEMBERSHIP_STATUSES = new Set(['active', 'approved']);

/**
 * Count teams where the provider has an active membership
 * (leader, active_member, or reserve_member). Pending invites/requests do not count.
 */
export async function countProviderActiveTeamMemberships(
  providerId: string,
): Promise<number> {
  const uid = String(providerId ?? '').trim();
  if (!uid) return 0;

  // Prefer memberIds array-contains for teams the user is listed on.
  const teamsSnap = await db()
    .collection('teams')
    .where('memberIds', 'array-contains', uid)
    .get();

  let count = 0;
  for (const teamDoc of teamsSnap.docs) {
    const memberSnap = await teamDoc.ref.collection('members').doc(uid).get();
    if (!memberSnap.exists) continue;
    const m = memberSnap.data() as Record<string, unknown>;
    const status = String(m.membershipStatus ?? '').trim();
    if (!ACTIVE_MEMBERSHIP_STATUSES.has(status)) continue;
    if (m.leftAt != null || m.endedAt != null) continue;
    count += 1;
  }
  return count;
}

export async function assertProviderCanAcceptAnotherMembership(
  providerId: string,
): Promise<number> {
  const current = await countProviderActiveTeamMemberships(providerId);
  if (current >= MAX_PROVIDER_TEAM_MEMBERSHIPS) {
    throw new HttpsError(
      'resource-exhausted',
      TEAM_MEMBERSHIP_LIMIT_MESSAGE,
    );
  }
  return current;
}

export function recruitmentAllowsRole(
  recruitmentStatus: string,
  requestedRole: string,
): boolean {
  const status = String(recruitmentStatus || '').trim();
  const role = String(requestedRole || '').trim();
  if (status === TeamRecruitmentStatus.applicationsClosed) return false;
  const wantsReserve =
    role === MembershipRosterRole.reserveMember || role === 'reserve';
  const wantsActive =
    role === MembershipRosterRole.activeMember ||
    role === MembershipRosterRole.leader ||
    role === 'member' ||
    role === 'active';
  if (status === TeamRecruitmentStatus.recruitingBoth) return true;
  if (status === TeamRecruitmentStatus.recruitingActiveMembers) {
    return wantsActive && !wantsReserve;
  }
  if (status === TeamRecruitmentStatus.recruitingReserveMembers) {
    return wantsReserve;
  }
  // Unknown → fail closed for requests
  return false;
}

export function publicTeamProjection(
  team: Record<string, unknown>,
): Record<string, unknown> {
  return {
    teamId: team.teamId ?? null,
    teamName: team.teamName ?? null,
    teamLogoUrl: team.teamLogoUrl ?? null,
    teamSummary: team.teamSummary ?? null,
    city: team.city ?? team.province ?? null,
    province: team.province ?? team.city ?? null,
    districts: team.districts ?? [],
    categoryIds: team.categoryIds ?? [],
    categoryNames: team.categoryNames ?? [],
    serviceIds: team.serviceIds ?? [],
    serviceNames: team.serviceNames ?? [],
    leaderProviderId: team.leaderProviderId ?? team.teamLeaderId ?? team.ownerId,
    memberCount: Array.isArray(team.memberIds) ? team.memberIds.length : 0,
    reserveMemberCount: Number(team.reserveMemberCount ?? 0),
    completedProjectCount: Number(team.completedProjectCount ?? 0),
    averageRating: Number(team.averageRating ?? 0),
    teamRating: Number(team.teamRating ?? team.averageRating ?? 0),
    badges: team.badges ?? [],
    verifiedSkills: team.verifiedSkills ?? [],
    recruitmentStatus:
      team.recruitmentStatus ?? TeamRecruitmentStatus.applicationsClosed,
    isActive: team.isActive === true,
    status: team.status ?? null,
    isTestData: team.isTestData === true,
    testRunId: team.testRunId ?? null,
  };
}

/** Assignment statuses that block leave / remove / demote. */
export const UNRESOLVED_ASSIGNMENT_STATUSES = new Set([
  'assigned',
  'accepted',
  'in_progress',
]);

export const ACTIVE_ASSIGNMENT_LOCK_MESSAGE =
  'Aktif atama varken ekip üyeliği değiştirilemez. Önce yeniden atama veya kapatma gerekir.';

/**
 * True when the member has an unresolved assignment on any team project.
 */
export async function memberHasUnresolvedActiveAssignment(
  teamId: string,
  memberId: string,
): Promise<boolean> {
  const tid = String(teamId ?? '').trim();
  const mid = String(memberId ?? '').trim();
  if (!tid || !mid) return false;

  const projects = await db()
    .collection('teamProjects')
    .where('teamId', '==', tid)
    .limit(80)
    .get();

  for (const projectDoc of projects.docs) {
    const assigns = await projectDoc.ref
      .collection('assignments')
      .where('memberId', '==', mid)
      .limit(20)
      .get();
    for (const a of assigns.docs) {
      const st = String(a.data().assignmentStatus ?? '').trim();
      if (UNRESOLVED_ASSIGNMENT_STATUSES.has(st)) return true;
    }
  }

  // Also check jobs granted via assignedTeamMemberId still in flight.
  const jobs = await db()
    .collection('jobs')
    .where('assignedTeamId', '==', tid)
    .where('assignedTeamMemberId', '==', mid)
    .limit(40)
    .get();
  for (const j of jobs.docs) {
    const st = String(j.data().status ?? '').trim().toLowerCase();
    if (
      st === 'assigned' ||
      st === 'accepted' ||
      st === 'en_route' ||
      st === 'arrived' ||
      st === 'in_progress' ||
      st === 'work_in_progress'
    ) {
      return true;
    }
  }
  return false;
}

export async function assertNoUnresolvedActiveAssignment(
  teamId: string,
  memberId: string,
): Promise<void> {
  if (await memberHasUnresolvedActiveAssignment(teamId, memberId)) {
    throw new HttpsError(
      'failed-precondition',
      ACTIVE_ASSIGNMENT_LOCK_MESSAGE,
    );
  }
}

export function normalizeOfferedRosterRole(raw: string): string {
  const v = String(raw ?? '').trim();
  if (
    v === MembershipRosterRole.reserveMember ||
    v === 'reserve' ||
    v === 'yedek'
  ) {
    return MembershipRosterRole.reserveMember;
  }
  if (v === MembershipRosterRole.leader || v === 'leader' || v === 'owner') {
    return MembershipRosterRole.leader;
  }
  return MembershipRosterRole.activeMember;
}
