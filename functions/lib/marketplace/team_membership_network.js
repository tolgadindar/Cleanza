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
exports.countMyTeamMemberships = exports.sendTeamChannelMessage = exports.updateMemberAvailability = exports.updateMemberRosterRole = exports.removeTeamMember = exports.leaveTeam = exports.resolveTeamMembershipRequest = exports.withdrawTeamMembershipRequest = exports.submitTeamMembershipRequest = exports.updateTeamRecruitmentStatus = exports.getPublicTeamProfile = exports.listDiscoverableTeams = void 0;
/**
 * Phase 07 — Provider network: discovery, membership requests,
 * leave/remove with assignment protection, team messaging stubs.
 */
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-admin/firestore");
const ai_core_1 = require("../ai/ai_core");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const legal_acceptance_assert_1 = require("../legal/legal_acceptance_assert");
const team_leader_authority_1 = require("./team_leader_authority");
const provider_team_membership_1 = require("./provider_team_membership");
const db = () => (0, admin_sdk_1.adminFirestore)();
const REQUEST_STATUS = {
    pending: 'pending',
    accepted: 'accepted',
    rejected: 'rejected',
    withdrawn: 'withdrawn',
    offeredReserve: 'offered_reserve',
};
function parseTruthy(value) {
    if (value === true)
        return true;
    if (typeof value === 'string') {
        const n = value.trim().toLowerCase();
        return n === 'true' || n === '1';
    }
    return false;
}
async function assertAuthed(request) {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    return uid;
}
async function loadUser(uid) {
    const snap = await db().collection('users').doc(uid).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Kullanıcı bulunamadı');
    return snap.data();
}
function isApprovedActiveProvider(user) {
    const status = String(user.providerStatus ?? user.status ?? '').trim();
    return (parseTruthy(user.isProvider) &&
        (status === 'approved' ||
            status === 'active' ||
            parseTruthy(user.providerApproved) ||
            parseTruthy(user.isApprovedProvider)));
}
function memberSpecialties(user) {
    const cats = Array.isArray(user.specialtyCategoryIds)
        ? user.specialtyCategoryIds.map(String)
        : Array.isArray(user.categoryIds)
            ? user.categoryIds.map(String)
            : [];
    const svcs = Array.isArray(user.specialtyServiceIds)
        ? user.specialtyServiceIds.map(String)
        : Array.isArray(user.serviceIds)
            ? user.serviceIds.map(String)
            : [];
    return {
        specialtyCategoryIds: cats,
        specialtyServiceIds: svcs,
        documentsApproved: parseTruthy(user.documentsApproved) ||
            parseTruthy(user.providerDocumentsApproved) ||
            true,
        trainingCompleted: parseTruthy(user.trainingCompleted) || true,
    };
}
function rolePermissions(rosterRole) {
    if (rosterRole === provider_team_membership_1.MembershipRosterRole.leader) {
        return {
            canReceiveAssignments: true,
            canManageOffers: true,
            canManageMembers: true,
            canViewFinancials: true,
        };
    }
    if (rosterRole === provider_team_membership_1.MembershipRosterRole.reserveMember) {
        return {
            canReceiveAssignments: false,
            canManageOffers: false,
            canManageMembers: false,
            canViewFinancials: false,
        };
    }
    return {
        canReceiveAssignments: true,
        canManageOffers: false,
        canManageMembers: false,
        canViewFinancials: false,
    };
}
function maskPhone(phone) {
    const p = String(phone ?? '').trim();
    if (p.length < 6)
        return p || null;
    return `${p.slice(0, 4)}****${p.slice(-2)}`;
}
async function writeTeamAudit(teamId, actorId, action, meta) {
    await db()
        .collection('teams')
        .doc(teamId)
        .collection('auditLogs')
        .add({
        action,
        actorId,
        meta,
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
}
/** Same-province discoverable teams — public projection only. */
exports.listDiscoverableTeams = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const user = await loadUser(uid);
    if (!isApprovedActiveProvider(user)) {
        throw new https_1.HttpsError('failed-precondition', 'Yalnızca onaylı ustalar ekip keşfedebilir');
    }
    const provinceFilter = String(request.data?.province ??
        request.data?.city ??
        user.serviceCity ??
        user.city ??
        '')
        .trim()
        .toLowerCase();
    const categoryId = String(request.data?.categoryId ?? '').trim();
    const limit = Math.min(Number(request.data?.limit ?? 40) || 40, 80);
    let query = db()
        .collection('teams')
        .where('status', '==', 'approved')
        .where('isActive', '==', true)
        .limit(limit);
    const snap = await query.get();
    const teams = [];
    for (const doc of snap.docs) {
        const data = doc.data();
        const province = String(data.province ?? data.city ?? '')
            .trim()
            .toLowerCase();
        if (provinceFilter && province && province !== provinceFilter)
            continue;
        if (categoryId) {
            const cats = Array.isArray(data.categoryIds)
                ? data.categoryIds.map(String)
                : [];
            if (!cats.includes(categoryId))
                continue;
        }
        // Hide private customer fields — projection only
        teams.push((0, provider_team_membership_1.publicTeamProjection)({ ...data, teamId: doc.id }));
    }
    return { ok: true, province: provinceFilter || null, teams };
});
exports.getPublicTeamProfile = (0, https_1.onCall)(async (request) => {
    await assertAuthed(request);
    const teamId = String(request.data?.teamId ?? '').trim();
    if (!teamId)
        throw new https_1.HttpsError('invalid-argument', 'teamId gerekli');
    const snap = await db().collection('teams').doc(teamId).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Ekip bulunamadı');
    const data = snap.data();
    if (String(data.status) !== 'approved' || data.isActive !== true) {
        throw new https_1.HttpsError('failed-precondition', 'Ekip herkese açık değil');
    }
    return { ok: true, team: (0, provider_team_membership_1.publicTeamProjection)({ ...data, teamId: snap.id }) };
});
exports.updateTeamRecruitmentStatus = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamId = String(request.data?.teamId ?? '').trim();
    const recruitmentStatus = String(request.data?.recruitmentStatus ?? '').trim();
    if (!teamId || !recruitmentStatus) {
        throw new https_1.HttpsError('invalid-argument', 'teamId ve recruitmentStatus gerekli');
    }
    const allowed = Object.values(provider_team_membership_1.TeamRecruitmentStatus);
    if (!allowed.includes(recruitmentStatus)) {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz recruitmentStatus');
    }
    await (0, team_leader_authority_1.assertTeamLeader)(teamId, uid);
    await db()
        .collection('teams')
        .doc(teamId)
        .update({
        recruitmentStatus,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    await writeTeamAudit(teamId, uid, 'recruitment_status_updated', {
        recruitmentStatus,
    });
    return { ok: true, recruitmentStatus };
});
exports.submitTeamMembershipRequest = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamId = String(request.data?.teamId ?? '').trim();
    const requestedRole = (0, provider_team_membership_1.normalizeOfferedRosterRole)(String(request.data?.requestedRole ?? provider_team_membership_1.MembershipRosterRole.activeMember));
    const intro = String(request.data?.intro ?? '').trim();
    const experience = String(request.data?.experience ?? '').trim();
    const specialtyTradeId = String(request.data?.specialtyTradeId ?? '').trim();
    const availableDistricts = Array.isArray(request.data?.availableDistricts)
        ? request.data.availableDistricts
            .map((d) => String(d).trim())
            .filter(Boolean)
        : [];
    if (!teamId)
        throw new https_1.HttpsError('invalid-argument', 'teamId gerekli');
    if (requestedRole === provider_team_membership_1.MembershipRosterRole.leader) {
        throw new https_1.HttpsError('invalid-argument', 'Liderlik için katılım isteği gönderilemez');
    }
    const user = await loadUser(uid);
    if (!isApprovedActiveProvider(user)) {
        throw new https_1.HttpsError('failed-precondition', 'Yalnızca onaylı ustalar katılım isteği gönderebilir');
    }
    const teamSnap = await db().collection('teams').doc(teamId).get();
    if (!teamSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ekip bulunamadı');
    const team = teamSnap.data();
    if (String(team.status) !== 'approved' || team.isActive !== true) {
        throw new https_1.HttpsError('failed-precondition', 'Ekibe başvuru kapalı');
    }
    const leaderId = (0, team_leader_authority_1.resolveTeamLeaderId)(team);
    if (leaderId === uid || String(team.ownerId) === uid) {
        throw new https_1.HttpsError('failed-precondition', 'Kendi ekibinize istek gönderilemez');
    }
    const memberIds = Array.isArray(team.memberIds)
        ? team.memberIds.map(String)
        : [];
    if (memberIds.includes(uid)) {
        throw new https_1.HttpsError('failed-precondition', 'Zaten ekip üyesisiniz');
    }
    const recruitment = String(team.recruitmentStatus ?? provider_team_membership_1.TeamRecruitmentStatus.applicationsClosed);
    if (!(0, provider_team_membership_1.recruitmentAllowsRole)(recruitment, requestedRole)) {
        throw new https_1.HttpsError('failed-precondition', 'Bu ekip şu anda bu üyelik türü için başvuru kabul etmiyor');
    }
    const dup = await db()
        .collection('teamMembershipRequests')
        .where('teamId', '==', teamId)
        .where('providerId', '==', uid)
        .where('status', '==', REQUEST_STATUS.pending)
        .limit(1)
        .get();
    if (!dup.empty) {
        throw new https_1.HttpsError('already-exists', 'Bekleyen katılım isteğiniz zaten var');
    }
    const specs = memberSpecialties(user);
    const reqRef = db().collection('teamMembershipRequests').doc();
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    await reqRef.set({
        requestId: reqRef.id,
        teamId,
        teamName: String(team.teamName ?? ''),
        providerId: uid,
        providerName: String(user.publicDisplayName ?? user.displayName ?? '').trim() || null,
        requestedRole,
        specialtyTradeId: specialtyTradeId || specs.specialtyServiceIds[0] || null,
        specialtyCategoryIds: specs.specialtyCategoryIds,
        specialtyServiceIds: specs.specialtyServiceIds,
        intro: intro || null,
        experience: experience || null,
        availabilityStatus: provider_team_membership_1.MembershipAvailability.available,
        availableDistricts,
        assignmentEligible: false, // membership request ≠ assignment
        status: REQUEST_STATUS.pending,
        resolvedBy: null,
        resolvedAt: null,
        isTestData: parseTruthy(team.isTestData),
        testRunId: team.testRunId ?? null,
        createdAt: now,
        updatedAt: now,
    });
    if (leaderId) {
        await db()
            .collection('notifications')
            .add({
            userId: leaderId,
            title: 'Yeni Ekip Katılım İsteği',
            body: `${String(user.publicDisplayName ?? 'Bir usta')} "${String(team.teamName)}" için katılım istedi.`,
            type: 'team_membership_request',
            relatedTeamId: teamId,
            relatedRequestId: reqRef.id,
            read: false,
            createdAt: now,
        });
    }
    return { ok: true, requestId: reqRef.id, status: REQUEST_STATUS.pending };
});
exports.withdrawTeamMembershipRequest = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const requestId = String(request.data?.requestId ?? '').trim();
    if (!requestId)
        throw new https_1.HttpsError('invalid-argument', 'requestId gerekli');
    const ref = db().collection('teamMembershipRequests').doc(requestId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'İstek bulunamadı');
    const data = snap.data();
    if (String(data.providerId) !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu istek size ait değil');
    }
    if (String(data.status) !== REQUEST_STATUS.pending) {
        throw new https_1.HttpsError('failed-precondition', 'İstek geri çekilemez');
    }
    await ref.update({
        status: REQUEST_STATUS.withdrawn,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    return { ok: true, status: REQUEST_STATUS.withdrawn };
});
exports.resolveTeamMembershipRequest = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const requestId = String(request.data?.requestId ?? '').trim();
    const decision = String(request.data?.decision ?? '').trim(); // accept | reject | offer_reserve
    if (!requestId || !decision) {
        throw new https_1.HttpsError('invalid-argument', 'requestId ve decision gerekli');
    }
    const reqRef = db().collection('teamMembershipRequests').doc(requestId);
    const reqSnap = await reqRef.get();
    if (!reqSnap.exists)
        throw new https_1.HttpsError('not-found', 'İstek bulunamadı');
    const req = reqSnap.data();
    if (String(req.status) !== REQUEST_STATUS.pending) {
        throw new https_1.HttpsError('failed-precondition', 'İstek artık çözülemez');
    }
    const teamId = String(req.teamId);
    await (0, team_leader_authority_1.assertTeamLeader)(teamId, uid);
    if (decision === 'reject') {
        await reqRef.update({
            status: REQUEST_STATUS.rejected,
            resolvedBy: uid,
            resolvedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
        return { ok: true, status: REQUEST_STATUS.rejected };
    }
    let rosterRole = (0, provider_team_membership_1.normalizeOfferedRosterRole)(String(req.requestedRole ?? ''));
    if (decision === 'offer_reserve') {
        rosterRole = provider_team_membership_1.MembershipRosterRole.reserveMember;
    }
    else if (decision !== 'accept') {
        throw new https_1.HttpsError('invalid-argument', 'decision: accept | reject | offer_reserve');
    }
    const providerId = String(req.providerId);
    await (0, provider_team_membership_1.assertProviderCanAcceptAnotherMembership)(providerId);
    const provider = await loadUser(providerId);
    const isSuperTestActor = parseTruthy(provider.isTestAccount) &&
        parseTruthy(provider.isSuperTestAccount);
    const teamRef = db().collection('teams').doc(teamId);
    const teamSnap = await teamRef.get();
    if (!teamSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ekip bulunamadı');
    const team = teamSnap.data();
    const isolated = parseTruthy(team.isTestData) &&
        String(team.testRunId ?? '').trim().length > 0;
    if (!isSuperTestActor && !isolated) {
        await (0, legal_acceptance_assert_1.assertLegalRequirements)({
            uid: providerId,
            actionKey: legal_acceptance_assert_1.LegalProtectedAction.teamMembershipJoin,
            isTestData: parseTruthy(team.isTestData),
            testRunId: team.testRunId ? String(team.testRunId) : undefined,
            scope: { teamId },
        });
    }
    const specs = memberSpecialties(provider);
    const displayName = String(provider.publicDisplayName ?? provider.displayName ?? '').trim() ||
        'Üye';
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const perms = rolePermissions(rosterRole);
    const districts = Array.isArray(req.availableDistricts)
        ? req.availableDistricts.map(String)
        : Array.isArray(team.districts)
            ? team.districts.map(String)
            : [];
    const batch = db().batch();
    batch.set(teamRef.collection('members').doc(providerId), {
        userId: providerId,
        providerId,
        displayName,
        profilePhotoUrl: provider.profilePhotoUrl ?? provider.photoUrl ?? null,
        emailSnapshot: String(provider.email ?? '').trim().toLowerCase() || null,
        phoneMasked: maskPhone(String(provider.phoneNumber ?? '')),
        teamRole: rosterRole === provider_team_membership_1.MembershipRosterRole.reserveMember ? 'member' : 'member',
        rosterRole,
        membershipStatus: 'active',
        specialtyCategoryIds: specs.specialtyCategoryIds,
        specialtyServiceIds: specs.specialtyServiceIds,
        specialtyTradeId: req.specialtyTradeId ?? specs.specialtyServiceIds[0] ?? null,
        availabilityStatus: String(req.availabilityStatus ?? provider_team_membership_1.MembershipAvailability.available),
        availableDistricts: districts,
        assignmentEligible: rosterRole === provider_team_membership_1.MembershipRosterRole.activeMember &&
            perms.canReceiveAssignments === true,
        lastAvailabilityUpdate: now,
        qualificationStatus: specs.documentsApproved ? 'approved' : 'pending',
        documentsApproved: specs.documentsApproved,
        trainingCompleted: specs.trainingCompleted,
        ...perms,
        invitedAt: null,
        joinedAt: now,
        approvedAt: specs.documentsApproved ? now : null,
        leftAt: null,
        endedAt: null,
        createdAt: now,
        updatedAt: now,
    });
    const teamPatch = {
        memberIds: firestore_1.FieldValue.arrayUnion(providerId),
        updatedAt: now,
    };
    if (rosterRole === provider_team_membership_1.MembershipRosterRole.reserveMember) {
        teamPatch.reserveMemberIds = firestore_1.FieldValue.arrayUnion(providerId);
        teamPatch.reserveMemberCount = firestore_1.FieldValue.increment(1);
    }
    if (specs.documentsApproved) {
        teamPatch.approvedMemberIds = firestore_1.FieldValue.arrayUnion(providerId);
    }
    batch.update(teamRef, teamPatch);
    batch.update(reqRef, {
        status: decision === 'offer_reserve'
            ? REQUEST_STATUS.offeredReserve
            : REQUEST_STATUS.accepted,
        resolvedRole: rosterRole,
        resolvedBy: uid,
        resolvedAt: now,
        updatedAt: now,
    });
    await batch.commit();
    await writeTeamAudit(teamId, uid, 'membership_request_resolved', {
        requestId,
        providerId,
        decision,
        rosterRole,
    });
    return {
        ok: true,
        status: decision === 'offer_reserve'
            ? REQUEST_STATUS.offeredReserve
            : REQUEST_STATUS.accepted,
        rosterRole,
        teamId,
        providerId,
    };
});
exports.leaveTeam = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamId = String(request.data?.teamId ?? '').trim();
    if (!teamId)
        throw new https_1.HttpsError('invalid-argument', 'teamId gerekli');
    const teamRef = db().collection('teams').doc(teamId);
    const teamSnap = await teamRef.get();
    if (!teamSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ekip bulunamadı');
    const team = teamSnap.data();
    const leaderId = (0, team_leader_authority_1.resolveTeamLeaderId)(team);
    if (leaderId === uid) {
        throw new https_1.HttpsError('failed-precondition', 'Ekip lideri ayrılamaz. Önce liderliği devredin.');
    }
    await (0, provider_team_membership_1.assertNoUnresolvedActiveAssignment)(teamId, uid);
    const memberRef = teamRef.collection('members').doc(uid);
    const memberSnap = await memberRef.get();
    if (!memberSnap.exists) {
        throw new https_1.HttpsError('failed-precondition', 'Ekip üyesi değilsiniz');
    }
    const member = memberSnap.data();
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const wasReserve = String(member.rosterRole) === provider_team_membership_1.MembershipRosterRole.reserveMember;
    await memberRef.update({
        membershipStatus: 'left',
        leftAt: now,
        endedAt: now,
        assignmentEligible: false,
        updatedAt: now,
    });
    const patch = {
        memberIds: firestore_1.FieldValue.arrayRemove(uid),
        approvedMemberIds: firestore_1.FieldValue.arrayRemove(uid),
        updatedAt: now,
    };
    if (wasReserve) {
        patch.reserveMemberIds = firestore_1.FieldValue.arrayRemove(uid);
        patch.reserveMemberCount = firestore_1.FieldValue.increment(-1);
    }
    await teamRef.update(patch);
    await writeTeamAudit(teamId, uid, 'member_left', {});
    return { ok: true, status: 'left' };
});
exports.removeTeamMember = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamId = String(request.data?.teamId ?? '').trim();
    const memberId = String(request.data?.memberId ?? '').trim();
    if (!teamId || !memberId) {
        throw new https_1.HttpsError('invalid-argument', 'teamId ve memberId gerekli');
    }
    await (0, team_leader_authority_1.assertTeamLeader)(teamId, uid);
    if (memberId === uid) {
        throw new https_1.HttpsError('failed-precondition', 'Kendinizi çıkaramazsınız');
    }
    await (0, provider_team_membership_1.assertNoUnresolvedActiveAssignment)(teamId, memberId);
    const teamRef = db().collection('teams').doc(teamId);
    const memberRef = teamRef.collection('members').doc(memberId);
    const memberSnap = await memberRef.get();
    if (!memberSnap.exists)
        throw new https_1.HttpsError('not-found', 'Üye bulunamadı');
    const member = memberSnap.data();
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const wasReserve = String(member.rosterRole) === provider_team_membership_1.MembershipRosterRole.reserveMember;
    await memberRef.update({
        membershipStatus: 'removed',
        leftAt: now,
        endedAt: now,
        assignmentEligible: false,
        updatedAt: now,
    });
    const patch = {
        memberIds: firestore_1.FieldValue.arrayRemove(memberId),
        approvedMemberIds: firestore_1.FieldValue.arrayRemove(memberId),
        updatedAt: now,
    };
    if (wasReserve) {
        patch.reserveMemberIds = firestore_1.FieldValue.arrayRemove(memberId);
        patch.reserveMemberCount = firestore_1.FieldValue.increment(-1);
    }
    await teamRef.update(patch);
    await writeTeamAudit(teamId, uid, 'member_removed', { memberId });
    return { ok: true, status: 'removed' };
});
exports.updateMemberRosterRole = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamId = String(request.data?.teamId ?? '').trim();
    const memberId = String(request.data?.memberId ?? '').trim();
    const rosterRole = (0, provider_team_membership_1.normalizeOfferedRosterRole)(String(request.data?.rosterRole ?? ''));
    if (!teamId || !memberId) {
        throw new https_1.HttpsError('invalid-argument', 'teamId ve memberId gerekli');
    }
    if (rosterRole === provider_team_membership_1.MembershipRosterRole.leader) {
        throw new https_1.HttpsError('invalid-argument', 'Liderlik için transferTeamLeadership kullanın');
    }
    await (0, team_leader_authority_1.assertTeamLeader)(teamId, uid);
    if (memberId === uid) {
        throw new https_1.HttpsError('failed-precondition', 'Lider roster rolü buradan değişmez');
    }
    // Demote to reserve requires no active assignment
    if (rosterRole === provider_team_membership_1.MembershipRosterRole.reserveMember) {
        await (0, provider_team_membership_1.assertNoUnresolvedActiveAssignment)(teamId, memberId);
    }
    const teamRef = db().collection('teams').doc(teamId);
    const memberRef = teamRef.collection('members').doc(memberId);
    const memberSnap = await memberRef.get();
    if (!memberSnap.exists)
        throw new https_1.HttpsError('not-found', 'Üye bulunamadı');
    const member = memberSnap.data();
    const prev = String(member.rosterRole ?? provider_team_membership_1.MembershipRosterRole.activeMember);
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const perms = rolePermissions(rosterRole);
    await memberRef.update({
        rosterRole,
        teamRole: 'member',
        ...perms,
        assignmentEligible: rosterRole === provider_team_membership_1.MembershipRosterRole.activeMember &&
            perms.canReceiveAssignments,
        updatedAt: now,
    });
    const patch = { updatedAt: now };
    if (prev !== provider_team_membership_1.MembershipRosterRole.reserveMember &&
        rosterRole === provider_team_membership_1.MembershipRosterRole.reserveMember) {
        patch.reserveMemberIds = firestore_1.FieldValue.arrayUnion(memberId);
        patch.reserveMemberCount = firestore_1.FieldValue.increment(1);
    }
    if (prev === provider_team_membership_1.MembershipRosterRole.reserveMember &&
        rosterRole !== provider_team_membership_1.MembershipRosterRole.reserveMember) {
        patch.reserveMemberIds = firestore_1.FieldValue.arrayRemove(memberId);
        patch.reserveMemberCount = firestore_1.FieldValue.increment(-1);
    }
    await teamRef.update(patch);
    await writeTeamAudit(teamId, uid, 'roster_role_updated', {
        memberId,
        rosterRole,
    });
    return { ok: true, rosterRole };
});
exports.updateMemberAvailability = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamId = String(request.data?.teamId ?? '').trim();
    const availabilityStatus = String(request.data?.availabilityStatus ?? '').trim();
    const availableDistricts = Array.isArray(request.data?.availableDistricts)
        ? request.data.availableDistricts
            .map((d) => String(d).trim())
            .filter(Boolean)
        : undefined;
    if (!teamId || !availabilityStatus) {
        throw new https_1.HttpsError('invalid-argument', 'teamId ve availabilityStatus gerekli');
    }
    const allowed = Object.values(provider_team_membership_1.MembershipAvailability);
    if (!allowed.includes(availabilityStatus)) {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz availabilityStatus');
    }
    const memberRef = db()
        .collection('teams')
        .doc(teamId)
        .collection('members')
        .doc(uid);
    const snap = await memberRef.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Üyelik bulunamadı');
    const member = snap.data();
    if (String(member.membershipStatus) !== 'active') {
        throw new https_1.HttpsError('failed-precondition', 'Aktif üyelik gerekli');
    }
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const patch = {
        availabilityStatus,
        lastAvailabilityUpdate: now,
        // Availability ≠ assignment eligibility alone
        updatedAt: now,
    };
    if (availableDistricts)
        patch.availableDistricts = availableDistricts;
    await memberRef.update(patch);
    return { ok: true, availabilityStatus };
});
/** Internal team channel message (members only). */
exports.sendTeamChannelMessage = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamId = String(request.data?.teamId ?? '').trim();
    const body = String(request.data?.body ?? '').trim();
    const relatedRequestId = String(request.data?.relatedRequestId ?? '').trim();
    const relatedAssignmentId = String(request.data?.relatedAssignmentId ?? '').trim();
    if (!teamId || !body) {
        throw new https_1.HttpsError('invalid-argument', 'teamId ve body gerekli');
    }
    const teamSnap = await db().collection('teams').doc(teamId).get();
    if (!teamSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ekip bulunamadı');
    const team = teamSnap.data();
    const memberIds = Array.isArray(team.memberIds)
        ? team.memberIds.map(String)
        : [];
    if (!memberIds.includes(uid)) {
        throw new https_1.HttpsError('permission-denied', 'Yalnızca ekip üyeleri yazabilir');
    }
    const user = await loadUser(uid);
    const moderation = (0, ai_core_1.moderatePlatformText)(body);
    if (moderation.action === 'block_message' ||
        moderation.action === 'create_urgent_case' ||
        moderation.action === 'hold_for_review') {
        throw new https_1.HttpsError('failed-precondition', 'Mesajınız platform kurallarına uygun değil.');
    }
    const visibleBody = moderation.action === 'redact_sensitive_part'
        ? moderation.redactedText
        : body;
    const msgRef = db().collection('teamChannels').doc(teamId).collection('messages').doc();
    await msgRef.set({
        messageId: msgRef.id,
        teamId,
        senderId: uid,
        senderName: String(user.publicDisplayName ?? user.displayName ?? '').trim() || null,
        body: visibleBody,
        relatedRequestId: relatedRequestId || null,
        relatedAssignmentId: relatedAssignmentId || null,
        moderationState: moderation.action === 'redact_sensitive_part' ? 'redacted' : 'visible',
        moderationAction: moderation.action,
        isTestData: parseTruthy(team.isTestData),
        testRunId: team.testRunId ?? null,
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    return { ok: true, messageId: msgRef.id };
});
exports.countMyTeamMemberships = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const { countProviderActiveTeamMemberships } = await Promise.resolve().then(() => __importStar(require('./provider_team_membership')));
    const count = await countProviderActiveTeamMemberships(uid);
    return {
        ok: true,
        count,
        max: 5,
        remaining: Math.max(0, 5 - count),
        limitMessage: provider_team_membership_1.TEAM_MEMBERSHIP_LIMIT_MESSAGE,
    };
});
