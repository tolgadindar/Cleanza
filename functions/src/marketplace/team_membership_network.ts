/**
 * Phase 07 — Provider network: discovery, membership requests,
 * leave/remove with assignment protection, team messaging stubs.
 */
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';

import { moderatePlatformText } from '../ai/ai_core';
import { adminFirestore, adminFieldValue } from '../test_accounts/admin_sdk';
import {
  assertLegalRequirements,
  LegalProtectedAction,
} from '../legal/legal_acceptance_assert';
import { assertTeamLeader, resolveTeamLeaderId } from './team_leader_authority';
import {
  assertNoUnresolvedActiveAssignment,
  assertProviderCanAcceptAnotherMembership,
  MembershipAvailability,
  MembershipRosterRole,
  normalizeOfferedRosterRole,
  publicTeamProjection,
  recruitmentAllowsRole,
  TEAM_MEMBERSHIP_LIMIT_MESSAGE,
  TeamRecruitmentStatus,
} from './provider_team_membership';

const db = () => adminFirestore();

const REQUEST_STATUS = {
  pending: 'pending',
  accepted: 'accepted',
  rejected: 'rejected',
  withdrawn: 'withdrawn',
  offeredReserve: 'offered_reserve',
} as const;

function parseTruthy(value: unknown): boolean {
  if (value === true) return true;
  if (typeof value === 'string') {
    const n = value.trim().toLowerCase();
    return n === 'true' || n === '1';
  }
  return false;
}

async function assertAuthed(request: CallableRequest): Promise<string> {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli');
  return uid;
}

async function loadUser(uid: string): Promise<Record<string, unknown>> {
  const snap = await db().collection('users').doc(uid).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Kullanıcı bulunamadı');
  return snap.data() as Record<string, unknown>;
}

function isApprovedActiveProvider(user: Record<string, unknown>): boolean {
  const status = String(user.providerStatus ?? user.status ?? '').trim();
  return (
    parseTruthy(user.isProvider) &&
    (status === 'approved' ||
      status === 'active' ||
      parseTruthy(user.providerApproved) ||
      parseTruthy(user.isApprovedProvider))
  );
}

function memberSpecialties(user: Record<string, unknown>): {
  specialtyCategoryIds: string[];
  specialtyServiceIds: string[];
  documentsApproved: boolean;
  trainingCompleted: boolean;
} {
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
    documentsApproved:
      parseTruthy(user.documentsApproved) ||
      parseTruthy(user.providerDocumentsApproved) ||
      true,
    trainingCompleted: parseTruthy(user.trainingCompleted) || true,
  };
}

function rolePermissions(rosterRole: string): Record<string, boolean> {
  if (rosterRole === MembershipRosterRole.leader) {
    return {
      canReceiveAssignments: true,
      canManageOffers: true,
      canManageMembers: true,
      canViewFinancials: true,
    };
  }
  if (rosterRole === MembershipRosterRole.reserveMember) {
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

function maskPhone(phone: string | undefined | null): string | null {
  const p = String(phone ?? '').trim();
  if (p.length < 6) return p || null;
  return `${p.slice(0, 4)}****${p.slice(-2)}`;
}

async function writeTeamAudit(
  teamId: string,
  actorId: string,
  action: string,
  meta: Record<string, unknown>,
): Promise<void> {
  await db()
    .collection('teams')
    .doc(teamId)
    .collection('auditLogs')
    .add({
      action,
      actorId,
      meta,
      createdAt: adminFieldValue().serverTimestamp(),
    });
}

/** Same-province discoverable teams — public projection only. */
export const listDiscoverableTeams = onCall(async (request) => {
  const uid = await assertAuthed(request);
  const user = await loadUser(uid);
  if (!isApprovedActiveProvider(user)) {
    throw new HttpsError(
      'failed-precondition',
      'Yalnızca onaylı ustalar ekip keşfedebilir',
    );
  }

  const provinceFilter = String(
    request.data?.province ??
      request.data?.city ??
      user.serviceCity ??
      user.city ??
      '',
  )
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
  const teams: Record<string, unknown>[] = [];
  for (const doc of snap.docs) {
    const data = doc.data() as Record<string, unknown>;
    const province = String(data.province ?? data.city ?? '')
      .trim()
      .toLowerCase();
    if (provinceFilter && province && province !== provinceFilter) continue;
    if (categoryId) {
      const cats = Array.isArray(data.categoryIds)
        ? data.categoryIds.map(String)
        : [];
      if (!cats.includes(categoryId)) continue;
    }
    // Hide private customer fields — projection only
    teams.push(publicTeamProjection({ ...data, teamId: doc.id }));
  }

  return { ok: true, province: provinceFilter || null, teams };
});

export const getPublicTeamProfile = onCall(async (request) => {
  await assertAuthed(request);
  const teamId = String(request.data?.teamId ?? '').trim();
  if (!teamId) throw new HttpsError('invalid-argument', 'teamId gerekli');

  const snap = await db().collection('teams').doc(teamId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Ekip bulunamadı');
  const data = snap.data() as Record<string, unknown>;
  if (String(data.status) !== 'approved' || data.isActive !== true) {
    throw new HttpsError('failed-precondition', 'Ekip herkese açık değil');
  }
  return { ok: true, team: publicTeamProjection({ ...data, teamId: snap.id }) };
});

export const updateTeamRecruitmentStatus = onCall(async (request) => {
  const uid = await assertAuthed(request);
  const teamId = String(request.data?.teamId ?? '').trim();
  const recruitmentStatus = String(request.data?.recruitmentStatus ?? '').trim();
  if (!teamId || !recruitmentStatus) {
    throw new HttpsError('invalid-argument', 'teamId ve recruitmentStatus gerekli');
  }
  const allowed = Object.values(TeamRecruitmentStatus);
  if (!allowed.includes(recruitmentStatus as (typeof allowed)[number])) {
    throw new HttpsError('invalid-argument', 'Geçersiz recruitmentStatus');
  }
  await assertTeamLeader(teamId, uid);
  await db()
    .collection('teams')
    .doc(teamId)
    .update({
      recruitmentStatus,
      updatedAt: adminFieldValue().serverTimestamp(),
    });
  await writeTeamAudit(teamId, uid, 'recruitment_status_updated', {
    recruitmentStatus,
  });
  return { ok: true, recruitmentStatus };
});

export const submitTeamMembershipRequest = onCall(async (request) => {
  const uid = await assertAuthed(request);
  const teamId = String(request.data?.teamId ?? '').trim();
  const requestedRole = normalizeOfferedRosterRole(
    String(request.data?.requestedRole ?? MembershipRosterRole.activeMember),
  );
  const intro = String(request.data?.intro ?? '').trim();
  const experience = String(request.data?.experience ?? '').trim();
  const specialtyTradeId = String(request.data?.specialtyTradeId ?? '').trim();
  const availableDistricts = Array.isArray(request.data?.availableDistricts)
    ? (request.data.availableDistricts as unknown[])
        .map((d) => String(d).trim())
        .filter(Boolean)
    : [];

  if (!teamId) throw new HttpsError('invalid-argument', 'teamId gerekli');
  if (requestedRole === MembershipRosterRole.leader) {
    throw new HttpsError(
      'invalid-argument',
      'Liderlik için katılım isteği gönderilemez',
    );
  }

  const user = await loadUser(uid);
  if (!isApprovedActiveProvider(user)) {
    throw new HttpsError(
      'failed-precondition',
      'Yalnızca onaylı ustalar katılım isteği gönderebilir',
    );
  }

  const teamSnap = await db().collection('teams').doc(teamId).get();
  if (!teamSnap.exists) throw new HttpsError('not-found', 'Ekip bulunamadı');
  const team = teamSnap.data() as Record<string, unknown>;
  if (String(team.status) !== 'approved' || team.isActive !== true) {
    throw new HttpsError('failed-precondition', 'Ekibe başvuru kapalı');
  }

  const leaderId = resolveTeamLeaderId(team);
  if (leaderId === uid || String(team.ownerId) === uid) {
    throw new HttpsError('failed-precondition', 'Kendi ekibinize istek gönderilemez');
  }

  const memberIds = Array.isArray(team.memberIds)
    ? team.memberIds.map(String)
    : [];
  if (memberIds.includes(uid)) {
    throw new HttpsError('failed-precondition', 'Zaten ekip üyesisiniz');
  }

  const recruitment = String(
    team.recruitmentStatus ?? TeamRecruitmentStatus.applicationsClosed,
  );
  if (!recruitmentAllowsRole(recruitment, requestedRole)) {
    throw new HttpsError(
      'failed-precondition',
      'Bu ekip şu anda bu üyelik türü için başvuru kabul etmiyor',
    );
  }

  const dup = await db()
    .collection('teamMembershipRequests')
    .where('teamId', '==', teamId)
    .where('providerId', '==', uid)
    .where('status', '==', REQUEST_STATUS.pending)
    .limit(1)
    .get();
  if (!dup.empty) {
    throw new HttpsError('already-exists', 'Bekleyen katılım isteğiniz zaten var');
  }

  const specs = memberSpecialties(user);
  const reqRef = db().collection('teamMembershipRequests').doc();
  const now = adminFieldValue().serverTimestamp();
  await reqRef.set({
    requestId: reqRef.id,
    teamId,
    teamName: String(team.teamName ?? ''),
    providerId: uid,
    providerName:
      String(user.publicDisplayName ?? user.displayName ?? '').trim() || null,
    requestedRole,
    specialtyTradeId: specialtyTradeId || specs.specialtyServiceIds[0] || null,
    specialtyCategoryIds: specs.specialtyCategoryIds,
    specialtyServiceIds: specs.specialtyServiceIds,
    intro: intro || null,
    experience: experience || null,
    availabilityStatus: MembershipAvailability.available,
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

export const withdrawTeamMembershipRequest = onCall(async (request) => {
  const uid = await assertAuthed(request);
  const requestId = String(request.data?.requestId ?? '').trim();
  if (!requestId) throw new HttpsError('invalid-argument', 'requestId gerekli');

  const ref = db().collection('teamMembershipRequests').doc(requestId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'İstek bulunamadı');
  const data = snap.data() as Record<string, unknown>;
  if (String(data.providerId) !== uid) {
    throw new HttpsError('permission-denied', 'Bu istek size ait değil');
  }
  if (String(data.status) !== REQUEST_STATUS.pending) {
    throw new HttpsError('failed-precondition', 'İstek geri çekilemez');
  }
  await ref.update({
    status: REQUEST_STATUS.withdrawn,
    updatedAt: adminFieldValue().serverTimestamp(),
  });
  return { ok: true, status: REQUEST_STATUS.withdrawn };
});

export const resolveTeamMembershipRequest = onCall(async (request) => {
  const uid = await assertAuthed(request);
  const requestId = String(request.data?.requestId ?? '').trim();
  const decision = String(request.data?.decision ?? '').trim(); // accept | reject | offer_reserve
  if (!requestId || !decision) {
    throw new HttpsError('invalid-argument', 'requestId ve decision gerekli');
  }

  const reqRef = db().collection('teamMembershipRequests').doc(requestId);
  const reqSnap = await reqRef.get();
  if (!reqSnap.exists) throw new HttpsError('not-found', 'İstek bulunamadı');
  const req = reqSnap.data() as Record<string, unknown>;
  if (String(req.status) !== REQUEST_STATUS.pending) {
    throw new HttpsError('failed-precondition', 'İstek artık çözülemez');
  }

  const teamId = String(req.teamId);
  await assertTeamLeader(teamId, uid);

  if (decision === 'reject') {
    await reqRef.update({
      status: REQUEST_STATUS.rejected,
      resolvedBy: uid,
      resolvedAt: adminFieldValue().serverTimestamp(),
      updatedAt: adminFieldValue().serverTimestamp(),
    });
    return { ok: true, status: REQUEST_STATUS.rejected };
  }

  let rosterRole = normalizeOfferedRosterRole(String(req.requestedRole ?? ''));
  if (decision === 'offer_reserve') {
    rosterRole = MembershipRosterRole.reserveMember;
  } else if (decision !== 'accept') {
    throw new HttpsError(
      'invalid-argument',
      'decision: accept | reject | offer_reserve',
    );
  }

  const providerId = String(req.providerId);
  await assertProviderCanAcceptAnotherMembership(providerId);

  const provider = await loadUser(providerId);
  const isSuperTestActor =
    parseTruthy(provider.isTestAccount) &&
    parseTruthy(provider.isSuperTestAccount);

  const teamRef = db().collection('teams').doc(teamId);
  const teamSnap = await teamRef.get();
  if (!teamSnap.exists) throw new HttpsError('not-found', 'Ekip bulunamadı');
  const team = teamSnap.data() as Record<string, unknown>;
  const isolated =
    parseTruthy(team.isTestData) &&
    String(team.testRunId ?? '').trim().length > 0;
  if (!isSuperTestActor && !isolated) {
    await assertLegalRequirements({
      uid: providerId,
      actionKey: LegalProtectedAction.teamMembershipJoin,
      isTestData: parseTruthy(team.isTestData),
      testRunId: team.testRunId ? String(team.testRunId) : undefined,
      scope: { teamId },
    });
  }
  const specs = memberSpecialties(provider);
  const displayName =
    String(provider.publicDisplayName ?? provider.displayName ?? '').trim() ||
    'Üye';
  const now = adminFieldValue().serverTimestamp();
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
    teamRole: rosterRole === MembershipRosterRole.reserveMember ? 'member' : 'member',
    rosterRole,
    membershipStatus: 'active',
    specialtyCategoryIds: specs.specialtyCategoryIds,
    specialtyServiceIds: specs.specialtyServiceIds,
    specialtyTradeId:
      req.specialtyTradeId ?? specs.specialtyServiceIds[0] ?? null,
    availabilityStatus:
      String(req.availabilityStatus ?? MembershipAvailability.available),
    availableDistricts: districts,
    assignmentEligible:
      rosterRole === MembershipRosterRole.activeMember &&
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

  const teamPatch: Record<string, unknown> = {
    memberIds: FieldValue.arrayUnion(providerId),
    updatedAt: now,
  };
  if (rosterRole === MembershipRosterRole.reserveMember) {
    teamPatch.reserveMemberIds = FieldValue.arrayUnion(providerId);
    teamPatch.reserveMemberCount = FieldValue.increment(1);
  }
  if (specs.documentsApproved) {
    teamPatch.approvedMemberIds = FieldValue.arrayUnion(providerId);
  }
  batch.update(teamRef, teamPatch);
  batch.update(reqRef, {
    status:
      decision === 'offer_reserve'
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
    status:
      decision === 'offer_reserve'
        ? REQUEST_STATUS.offeredReserve
        : REQUEST_STATUS.accepted,
    rosterRole,
    teamId,
    providerId,
  };
});

export const leaveTeam = onCall(async (request) => {
  const uid = await assertAuthed(request);
  const teamId = String(request.data?.teamId ?? '').trim();
  if (!teamId) throw new HttpsError('invalid-argument', 'teamId gerekli');

  const teamRef = db().collection('teams').doc(teamId);
  const teamSnap = await teamRef.get();
  if (!teamSnap.exists) throw new HttpsError('not-found', 'Ekip bulunamadı');
  const team = teamSnap.data() as Record<string, unknown>;
  const leaderId = resolveTeamLeaderId(team);
  if (leaderId === uid) {
    throw new HttpsError(
      'failed-precondition',
      'Ekip lideri ayrılamaz. Önce liderliği devredin.',
    );
  }

  await assertNoUnresolvedActiveAssignment(teamId, uid);

  const memberRef = teamRef.collection('members').doc(uid);
  const memberSnap = await memberRef.get();
  if (!memberSnap.exists) {
    throw new HttpsError('failed-precondition', 'Ekip üyesi değilsiniz');
  }
  const member = memberSnap.data() as Record<string, unknown>;
  const now = adminFieldValue().serverTimestamp();
  const wasReserve =
    String(member.rosterRole) === MembershipRosterRole.reserveMember;

  await memberRef.update({
    membershipStatus: 'left',
    leftAt: now,
    endedAt: now,
    assignmentEligible: false,
    updatedAt: now,
  });
  const patch: Record<string, unknown> = {
    memberIds: FieldValue.arrayRemove(uid),
    approvedMemberIds: FieldValue.arrayRemove(uid),
    updatedAt: now,
  };
  if (wasReserve) {
    patch.reserveMemberIds = FieldValue.arrayRemove(uid);
    patch.reserveMemberCount = FieldValue.increment(-1);
  }
  await teamRef.update(patch);
  await writeTeamAudit(teamId, uid, 'member_left', {});
  return { ok: true, status: 'left' };
});

export const removeTeamMember = onCall(async (request) => {
  const uid = await assertAuthed(request);
  const teamId = String(request.data?.teamId ?? '').trim();
  const memberId = String(request.data?.memberId ?? '').trim();
  if (!teamId || !memberId) {
    throw new HttpsError('invalid-argument', 'teamId ve memberId gerekli');
  }
  await assertTeamLeader(teamId, uid);
  if (memberId === uid) {
    throw new HttpsError('failed-precondition', 'Kendinizi çıkaramazsınız');
  }

  await assertNoUnresolvedActiveAssignment(teamId, memberId);

  const teamRef = db().collection('teams').doc(teamId);
  const memberRef = teamRef.collection('members').doc(memberId);
  const memberSnap = await memberRef.get();
  if (!memberSnap.exists) throw new HttpsError('not-found', 'Üye bulunamadı');
  const member = memberSnap.data() as Record<string, unknown>;
  const now = adminFieldValue().serverTimestamp();
  const wasReserve =
    String(member.rosterRole) === MembershipRosterRole.reserveMember;

  await memberRef.update({
    membershipStatus: 'removed',
    leftAt: now,
    endedAt: now,
    assignmentEligible: false,
    updatedAt: now,
  });
  const patch: Record<string, unknown> = {
    memberIds: FieldValue.arrayRemove(memberId),
    approvedMemberIds: FieldValue.arrayRemove(memberId),
    updatedAt: now,
  };
  if (wasReserve) {
    patch.reserveMemberIds = FieldValue.arrayRemove(memberId);
    patch.reserveMemberCount = FieldValue.increment(-1);
  }
  await teamRef.update(patch);
  await writeTeamAudit(teamId, uid, 'member_removed', { memberId });
  return { ok: true, status: 'removed' };
});

export const updateMemberRosterRole = onCall(async (request) => {
  const uid = await assertAuthed(request);
  const teamId = String(request.data?.teamId ?? '').trim();
  const memberId = String(request.data?.memberId ?? '').trim();
  const rosterRole = normalizeOfferedRosterRole(
    String(request.data?.rosterRole ?? ''),
  );
  if (!teamId || !memberId) {
    throw new HttpsError('invalid-argument', 'teamId ve memberId gerekli');
  }
  if (rosterRole === MembershipRosterRole.leader) {
    throw new HttpsError(
      'invalid-argument',
      'Liderlik için transferTeamLeadership kullanın',
    );
  }
  await assertTeamLeader(teamId, uid);
  if (memberId === uid) {
    throw new HttpsError('failed-precondition', 'Lider roster rolü buradan değişmez');
  }

  // Demote to reserve requires no active assignment
  if (rosterRole === MembershipRosterRole.reserveMember) {
    await assertNoUnresolvedActiveAssignment(teamId, memberId);
  }

  const teamRef = db().collection('teams').doc(teamId);
  const memberRef = teamRef.collection('members').doc(memberId);
  const memberSnap = await memberRef.get();
  if (!memberSnap.exists) throw new HttpsError('not-found', 'Üye bulunamadı');
  const member = memberSnap.data() as Record<string, unknown>;
  const prev = String(member.rosterRole ?? MembershipRosterRole.activeMember);
  const now = adminFieldValue().serverTimestamp();
  const perms = rolePermissions(rosterRole);

  await memberRef.update({
    rosterRole,
    teamRole: 'member',
    ...perms,
    assignmentEligible:
      rosterRole === MembershipRosterRole.activeMember &&
      perms.canReceiveAssignments,
    updatedAt: now,
  });

  const patch: Record<string, unknown> = { updatedAt: now };
  if (
    prev !== MembershipRosterRole.reserveMember &&
    rosterRole === MembershipRosterRole.reserveMember
  ) {
    patch.reserveMemberIds = FieldValue.arrayUnion(memberId);
    patch.reserveMemberCount = FieldValue.increment(1);
  }
  if (
    prev === MembershipRosterRole.reserveMember &&
    rosterRole !== MembershipRosterRole.reserveMember
  ) {
    patch.reserveMemberIds = FieldValue.arrayRemove(memberId);
    patch.reserveMemberCount = FieldValue.increment(-1);
  }
  await teamRef.update(patch);
  await writeTeamAudit(teamId, uid, 'roster_role_updated', {
    memberId,
    rosterRole,
  });
  return { ok: true, rosterRole };
});

export const updateMemberAvailability = onCall(async (request) => {
  const uid = await assertAuthed(request);
  const teamId = String(request.data?.teamId ?? '').trim();
  const availabilityStatus = String(
    request.data?.availabilityStatus ?? '',
  ).trim();
  const availableDistricts = Array.isArray(request.data?.availableDistricts)
    ? (request.data.availableDistricts as unknown[])
        .map((d) => String(d).trim())
        .filter(Boolean)
    : undefined;
  if (!teamId || !availabilityStatus) {
    throw new HttpsError(
      'invalid-argument',
      'teamId ve availabilityStatus gerekli',
    );
  }
  const allowed = Object.values(MembershipAvailability);
  if (!allowed.includes(availabilityStatus as (typeof allowed)[number])) {
    throw new HttpsError('invalid-argument', 'Geçersiz availabilityStatus');
  }

  const memberRef = db()
    .collection('teams')
    .doc(teamId)
    .collection('members')
    .doc(uid);
  const snap = await memberRef.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Üyelik bulunamadı');
  const member = snap.data() as Record<string, unknown>;
  if (String(member.membershipStatus) !== 'active') {
    throw new HttpsError('failed-precondition', 'Aktif üyelik gerekli');
  }

  const now = adminFieldValue().serverTimestamp();
  const patch: Record<string, unknown> = {
    availabilityStatus,
    lastAvailabilityUpdate: now,
    // Availability ≠ assignment eligibility alone
    updatedAt: now,
  };
  if (availableDistricts) patch.availableDistricts = availableDistricts;
  await memberRef.update(patch);
  return { ok: true, availabilityStatus };
});

/** Internal team channel message (members only). */
export const sendTeamChannelMessage = onCall(async (request) => {
  const uid = await assertAuthed(request);
  const teamId = String(request.data?.teamId ?? '').trim();
  const body = String(request.data?.body ?? '').trim();
  const relatedRequestId = String(request.data?.relatedRequestId ?? '').trim();
  const relatedAssignmentId = String(
    request.data?.relatedAssignmentId ?? '',
  ).trim();
  if (!teamId || !body) {
    throw new HttpsError('invalid-argument', 'teamId ve body gerekli');
  }

  const teamSnap = await db().collection('teams').doc(teamId).get();
  if (!teamSnap.exists) throw new HttpsError('not-found', 'Ekip bulunamadı');
  const team = teamSnap.data() as Record<string, unknown>;
  const memberIds = Array.isArray(team.memberIds)
    ? team.memberIds.map(String)
    : [];
  if (!memberIds.includes(uid)) {
    throw new HttpsError('permission-denied', 'Yalnızca ekip üyeleri yazabilir');
  }

  const user = await loadUser(uid);
  const moderation = moderatePlatformText(body);
  if (
    moderation.action === 'block_message' ||
    moderation.action === 'create_urgent_case' ||
    moderation.action === 'hold_for_review'
  ) {
    throw new HttpsError(
      'failed-precondition',
      'Mesajınız platform kurallarına uygun değil.',
    );
  }
  const visibleBody =
    moderation.action === 'redact_sensitive_part'
      ? moderation.redactedText
      : body;
  const msgRef = db().collection('teamChannels').doc(teamId).collection('messages').doc();
  await msgRef.set({
    messageId: msgRef.id,
    teamId,
    senderId: uid,
    senderName:
      String(user.publicDisplayName ?? user.displayName ?? '').trim() || null,
    body: visibleBody,
    relatedRequestId: relatedRequestId || null,
    relatedAssignmentId: relatedAssignmentId || null,
    moderationState:
      moderation.action === 'redact_sensitive_part' ? 'redacted' : 'visible',
    moderationAction: moderation.action,
    isTestData: parseTruthy(team.isTestData),
    testRunId: team.testRunId ?? null,
    createdAt: adminFieldValue().serverTimestamp(),
  });
  return { ok: true, messageId: msgRef.id };
});

export const countMyTeamMemberships = onCall(async (request) => {
  const uid = await assertAuthed(request);
  const { countProviderActiveTeamMemberships } = await import(
    './provider_team_membership'
  );
  const count = await countProviderActiveTeamMemberships(uid);
  return {
    ok: true,
    count,
    max: 5,
    remaining: Math.max(0, 5 - count),
    limitMessage: TEAM_MEMBERSHIP_LIMIT_MESSAGE,
  };
});
