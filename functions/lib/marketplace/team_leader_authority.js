"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MEMBER_ROLE = void 0;
exports.resolveTeamLeaderId = resolveTeamLeaderId;
exports.leaderAuthorityPermissions = leaderAuthorityPermissions;
exports.memberOnlyPermissions = memberOnlyPermissions;
exports.teamLeaderNormalizationPatch = teamLeaderNormalizationPatch;
exports.assertTeamLeader = assertTeamLeader;
exports.isActiveTeamLeader = isActiveTeamLeader;
exports.transferTeamLeadershipAtomic = transferTeamLeadershipAtomic;
exports.parseTruthy = parseTruthy;
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-admin/firestore");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const db = () => (0, admin_sdk_1.adminFirestore)();
const MEMBER_ROLE = {
    owner: 'owner',
    manager: 'manager',
    leader: 'leader',
    member: 'member',
};
exports.MEMBER_ROLE = MEMBER_ROLE;
function parseTruthy(value) {
    if (value === true)
        return true;
    if (typeof value === 'string') {
        const n = value.trim().toLowerCase();
        return n === 'true' || n === '1';
    }
    return false;
}
function stringList(raw) {
    if (!Array.isArray(raw))
        return [];
    return raw.map((e) => String(e).trim()).filter(Boolean);
}
/** Resolve exactly one canonical teamLeaderId from a team document. */
function resolveTeamLeaderId(team) {
    if (!team)
        return null;
    const explicit = String(team.teamLeaderId ?? '').trim();
    if (explicit)
        return explicit;
    const leaderIds = stringList(team.leaderIds);
    if (leaderIds.length === 1)
        return leaderIds[0];
    if (leaderIds.length > 1) {
        const ownerId = String(team.ownerId ?? '').trim();
        if (ownerId && leaderIds.includes(ownerId))
            return ownerId;
        return leaderIds[0];
    }
    const ownerId = String(team.ownerId ?? '').trim();
    return ownerId || null;
}
function leaderAuthorityPermissions() {
    return {
        canManageOffers: true,
        canManageMembers: true,
        canViewFinancials: true,
        canReceiveAssignments: true,
    };
}
function memberOnlyPermissions() {
    return {
        canManageOffers: false,
        canManageMembers: false,
        canViewFinancials: false,
        canReceiveAssignments: true,
    };
}
/** Idempotent patch: set teamLeaderId + single leaderIds entry. */
function teamLeaderNormalizationPatch(team) {
    const resolved = resolveTeamLeaderId(team);
    if (!resolved)
        return null;
    const current = String(team.teamLeaderId ?? '').trim();
    const leaders = stringList(team.leaderIds);
    const needsLeaderId = current !== resolved;
    const needsLeaderIds = leaders.length !== 1 || (leaders.length > 0 && leaders[0] !== resolved);
    if (!needsLeaderId && !needsLeaderIds)
        return null;
    return {
        teamLeaderId: resolved,
        leaderIds: [resolved],
        managerIds: [],
    };
}
/**
 * Ensure teamLeaderId is present (writes if missing), then assert caller is that leader.
 * Legacy owner/manager membership still maps via resolveTeamLeaderId preference.
 */
async function assertTeamLeader(teamId, uid) {
    const teamRef = db().collection('teams').doc(teamId);
    const teamSnap = await teamRef.get();
    if (!teamSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ekip bulunamadı');
    let team = teamSnap.data();
    const patch = teamLeaderNormalizationPatch(team);
    if (patch) {
        await teamRef.set({ ...patch, updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp() }, { merge: true });
        team = { ...team, ...patch };
    }
    const leaderId = resolveTeamLeaderId(team);
    if (!leaderId) {
        throw new https_1.HttpsError('failed-precondition', 'Ekip lideri tanımlı değil');
    }
    const memberSnap = await teamRef.collection('members').doc(uid).get();
    if (!memberSnap.exists) {
        throw new https_1.HttpsError('permission-denied', 'Bu ekibe üye değilsiniz');
    }
    const member = memberSnap.data();
    if (String(member.membershipStatus ?? '') !== 'active' && leaderId !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Aktif üyelik gerekli');
    }
    if (leaderId !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Yalnızca ekip lideri yetkilidir');
    }
    return { team, member };
}
/** Soft check used where we only need boolean (no throw). */
async function isActiveTeamLeader(teamId, uid) {
    try {
        await assertTeamLeader(teamId, uid);
        return true;
    }
    catch {
        return false;
    }
}
async function transferTeamLeadershipAtomic(params) {
    const { teamId, actorUid, newLeaderId } = params;
    const next = String(newLeaderId).trim();
    if (!next)
        throw new https_1.HttpsError('invalid-argument', 'newLeaderId gerekli');
    const teamRef = db().collection('teams').doc(teamId);
    await db().runTransaction(async (tx) => {
        const teamSnap = await tx.get(teamRef);
        if (!teamSnap.exists)
            throw new https_1.HttpsError('not-found', 'Ekip bulunamadı');
        const team = teamSnap.data();
        const current = resolveTeamLeaderId(team);
        if (!current) {
            throw new https_1.HttpsError('failed-precondition', 'Ekip lideri tanımlı değil');
        }
        if (current !== actorUid) {
            throw new https_1.HttpsError('permission-denied', 'Yalnızca mevcut lider transfer edebilir');
        }
        if (next === current) {
            throw new https_1.HttpsError('already-exists', 'Lider zaten bu üye');
        }
        const nextMemberRef = teamRef.collection('members').doc(next);
        const nextMemberSnap = await tx.get(nextMemberRef);
        if (!nextMemberSnap.exists) {
            throw new https_1.HttpsError('failed-precondition', 'Yeni lider ekip üyesi değil');
        }
        const nextMember = nextMemberSnap.data();
        if (String(nextMember.membershipStatus ?? '') !== 'active') {
            throw new https_1.HttpsError('failed-precondition', 'Yeni lider aktif üye olmalıdır');
        }
        const prevMemberRef = teamRef.collection('members').doc(current);
        const now = firestore_1.FieldValue.serverTimestamp();
        const leaderPerms = leaderAuthorityPermissions();
        const memberPerms = memberOnlyPermissions();
        tx.set(teamRef, {
            teamLeaderId: next,
            leaderIds: [next],
            managerIds: [],
            // Keep ownerId for legacy read compatibility; do not treat as ops role.
            updatedAt: now,
        }, { merge: true });
        tx.set(nextMemberRef, {
            teamRole: MEMBER_ROLE.leader,
            ...leaderPerms,
            updatedAt: now,
        }, { merge: true });
        tx.set(prevMemberRef, {
            teamRole: MEMBER_ROLE.member,
            ...memberPerms,
            updatedAt: now,
        }, { merge: true });
    });
    return { teamLeaderId: next };
}
