"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ACTIVE_ASSIGNMENT_LOCK_MESSAGE = exports.UNRESOLVED_ASSIGNMENT_STATUSES = exports.MembershipAvailability = exports.MembershipRosterRole = exports.TeamRecruitmentStatus = exports.TEAM_MEMBERSHIP_LIMIT_MESSAGE = exports.MAX_PROVIDER_TEAM_MEMBERSHIPS = void 0;
exports.countProviderActiveTeamMemberships = countProviderActiveTeamMemberships;
exports.assertProviderCanAcceptAnotherMembership = assertProviderCanAcceptAnotherMembership;
exports.recruitmentAllowsRole = recruitmentAllowsRole;
exports.publicTeamProjection = publicTeamProjection;
exports.memberHasUnresolvedActiveAssignment = memberHasUnresolvedActiveAssignment;
exports.assertNoUnresolvedActiveAssignment = assertNoUnresolvedActiveAssignment;
exports.normalizeOfferedRosterRole = normalizeOfferedRosterRole;
/**
 * Provider team-membership helpers (Phase 07 professional network).
 * Membership cap is independent of team.capacity (concurrent project slots).
 */
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const db = () => (0, admin_sdk_1.adminFirestore)();
/** Max simultaneous active/reserve/leader memberships per Provider. */
exports.MAX_PROVIDER_TEAM_MEMBERSHIPS = 5;
exports.TEAM_MEMBERSHIP_LIMIT_MESSAGE = 'En fazla 5 ekipte aktif veya yedek üye olabilirsiniz.';
exports.TeamRecruitmentStatus = {
    recruitingActiveMembers: 'recruiting_active_members',
    recruitingReserveMembers: 'recruiting_reserve_members',
    recruitingBoth: 'recruiting_both',
    applicationsClosed: 'applications_closed',
};
exports.MembershipRosterRole = {
    leader: 'leader',
    activeMember: 'active_member',
    reserveMember: 'reserve_member',
};
exports.MembershipAvailability = {
    available: 'available',
    limited: 'limited',
    unavailable: 'unavailable',
};
const ACTIVE_MEMBERSHIP_STATUSES = new Set(['active', 'approved']);
/**
 * Count teams where the provider has an active membership
 * (leader, active_member, or reserve_member). Pending invites/requests do not count.
 */
async function countProviderActiveTeamMemberships(providerId) {
    const uid = String(providerId ?? '').trim();
    if (!uid)
        return 0;
    // Prefer memberIds array-contains for teams the user is listed on.
    const teamsSnap = await db()
        .collection('teams')
        .where('memberIds', 'array-contains', uid)
        .get();
    let count = 0;
    for (const teamDoc of teamsSnap.docs) {
        const memberSnap = await teamDoc.ref.collection('members').doc(uid).get();
        if (!memberSnap.exists)
            continue;
        const m = memberSnap.data();
        const status = String(m.membershipStatus ?? '').trim();
        if (!ACTIVE_MEMBERSHIP_STATUSES.has(status))
            continue;
        if (m.leftAt != null || m.endedAt != null)
            continue;
        count += 1;
    }
    return count;
}
async function assertProviderCanAcceptAnotherMembership(providerId) {
    const current = await countProviderActiveTeamMemberships(providerId);
    if (current >= exports.MAX_PROVIDER_TEAM_MEMBERSHIPS) {
        throw new https_1.HttpsError('resource-exhausted', exports.TEAM_MEMBERSHIP_LIMIT_MESSAGE);
    }
    return current;
}
function recruitmentAllowsRole(recruitmentStatus, requestedRole) {
    const status = String(recruitmentStatus || '').trim();
    const role = String(requestedRole || '').trim();
    if (status === exports.TeamRecruitmentStatus.applicationsClosed)
        return false;
    const wantsReserve = role === exports.MembershipRosterRole.reserveMember || role === 'reserve';
    const wantsActive = role === exports.MembershipRosterRole.activeMember ||
        role === exports.MembershipRosterRole.leader ||
        role === 'member' ||
        role === 'active';
    if (status === exports.TeamRecruitmentStatus.recruitingBoth)
        return true;
    if (status === exports.TeamRecruitmentStatus.recruitingActiveMembers) {
        return wantsActive && !wantsReserve;
    }
    if (status === exports.TeamRecruitmentStatus.recruitingReserveMembers) {
        return wantsReserve;
    }
    // Unknown → fail closed for requests
    return false;
}
function publicTeamProjection(team) {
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
        recruitmentStatus: team.recruitmentStatus ?? exports.TeamRecruitmentStatus.applicationsClosed,
        isActive: team.isActive === true,
        status: team.status ?? null,
        isTestData: team.isTestData === true,
        testRunId: team.testRunId ?? null,
    };
}
/** Assignment statuses that block leave / remove / demote. */
exports.UNRESOLVED_ASSIGNMENT_STATUSES = new Set([
    'assigned',
    'accepted',
    'in_progress',
]);
exports.ACTIVE_ASSIGNMENT_LOCK_MESSAGE = 'Aktif atama varken ekip üyeliği değiştirilemez. Önce yeniden atama veya kapatma gerekir.';
/**
 * True when the member has an unresolved assignment on any team project.
 */
async function memberHasUnresolvedActiveAssignment(teamId, memberId) {
    const tid = String(teamId ?? '').trim();
    const mid = String(memberId ?? '').trim();
    if (!tid || !mid)
        return false;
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
            if (exports.UNRESOLVED_ASSIGNMENT_STATUSES.has(st))
                return true;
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
        if (st === 'assigned' ||
            st === 'accepted' ||
            st === 'en_route' ||
            st === 'arrived' ||
            st === 'in_progress' ||
            st === 'work_in_progress') {
            return true;
        }
    }
    return false;
}
async function assertNoUnresolvedActiveAssignment(teamId, memberId) {
    if (await memberHasUnresolvedActiveAssignment(teamId, memberId)) {
        throw new https_1.HttpsError('failed-precondition', exports.ACTIVE_ASSIGNMENT_LOCK_MESSAGE);
    }
}
function normalizeOfferedRosterRole(raw) {
    const v = String(raw ?? '').trim();
    if (v === exports.MembershipRosterRole.reserveMember ||
        v === 'reserve' ||
        v === 'yedek') {
        return exports.MembershipRosterRole.reserveMember;
    }
    if (v === exports.MembershipRosterRole.leader || v === 'leader' || v === 'owner') {
        return exports.MembershipRosterRole.leader;
    }
    return exports.MembershipRosterRole.activeMember;
}
