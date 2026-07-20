"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assignTeamProjectMember = void 0;
/**
 * Minimal team assignment callable (Law 12 + Law 10).
 *
 * Full team_execution surface requires project_team_integration + expanded
 * legal matrix; those land in a later slice. This module provides the
 * assignment write path Flutter already calls.
 */
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-admin/firestore");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const team_leader_authority_1 = require("./team_leader_authority");
const db = () => (0, admin_sdk_1.adminFirestore)();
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
async function unlockCanonicalServiceLocation(params) {
    const jobId = params.jobId.trim();
    if (!jobId)
        return;
    const jobRef = db().collection('jobs').doc(jobId);
    const snap = await jobRef.get();
    if (!snap.exists)
        return;
    const patch = {
        addressLocked: false,
        fullAddressHidden: false,
        addressHiddenUntilPayment: false,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    if (params.viewerUid) {
        patch.addressViewerUids = firestore_1.FieldValue.arrayUnion(params.viewerUid);
        patch.assignedTeamMemberId = params.viewerUid;
    }
    await jobRef.set(patch, { merge: true });
}
/**
 * Leader assigns one active member to one work package.
 * Membership alone is insufficient — this write is the assignment authority.
 */
exports.assignTeamProjectMember = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamProjectId = String(request.data?.teamProjectId ?? '').trim();
    const milestoneId = String(request.data?.milestoneId ?? '').trim();
    const memberId = String(request.data?.memberId ?? '').trim();
    const categoryId = String(request.data?.categoryId ?? '').trim() || null;
    const serviceId = String(request.data?.serviceId ?? '').trim() || null;
    let workPackageId = String(request.data?.workPackageId ?? request.data?.workItemId ?? '').trim();
    if (!teamProjectId || !milestoneId || !memberId) {
        throw new https_1.HttpsError('invalid-argument', 'teamProjectId, milestoneId, memberId gerekli');
    }
    const projectRef = db().collection('teamProjects').doc(teamProjectId);
    const projectSnap = await projectRef.get();
    if (!projectSnap.exists)
        throw new https_1.HttpsError('not-found', 'Proje bulunamadı');
    const project = projectSnap.data();
    const teamId = String(project.teamId ?? '').trim();
    const parentJobId = String(project.parentJobId ?? project.projectId ?? '').trim();
    if (!teamId)
        throw new https_1.HttpsError('failed-precondition', 'Proje ekibi eksik');
    await (0, team_leader_authority_1.assertTeamLeader)(teamId, uid);
    const targetSnap = await db()
        .collection('teams')
        .doc(teamId)
        .collection('members')
        .doc(memberId)
        .get();
    if (!targetSnap.exists) {
        throw new https_1.HttpsError('failed-precondition', 'Üye bu ekibe ait değil');
    }
    const target = targetSnap.data();
    if (String(target.membershipStatus ?? '') !== 'active') {
        throw new https_1.HttpsError('failed-precondition', 'Üye aktif değil');
    }
    const msRef = projectRef.collection('milestones').doc(milestoneId);
    const msSnap = await msRef.get();
    if (!msSnap.exists)
        throw new https_1.HttpsError('not-found', 'Aşama bulunamadı');
    const ms = msSnap.data();
    const st = String(ms.status ?? '');
    if (st === 'completed' || st === 'released' || st === 'cancelled') {
        throw new https_1.HttpsError('failed-precondition', 'Bu aşamaya atama yapılamaz');
    }
    const milestoneWpIds = Array.isArray(ms.includedWorkPackageIds)
        ? ms.includedWorkPackageIds.map(String).map((s) => s.trim()).filter(Boolean)
        : Array.isArray(ms.includedWorkItemIds)
            ? ms.includedWorkItemIds.map(String).map((s) => s.trim()).filter(Boolean)
            : [];
    if (!workPackageId && milestoneWpIds.length === 1) {
        workPackageId = milestoneWpIds[0];
    }
    if (!workPackageId) {
        throw new https_1.HttpsError('invalid-argument', 'workPackageId gerekli (kanonik iş paketi)');
    }
    if (milestoneWpIds.length > 0 && !milestoneWpIds.includes(workPackageId)) {
        throw new https_1.HttpsError('failed-precondition', 'İş paketi bu kilometre taşı kapsamında değil');
    }
    const wpSnap = await db().collection('jobs').doc(workPackageId).get();
    if (!wpSnap.exists) {
        throw new https_1.HttpsError('not-found', 'Kanonik iş paketi bulunamadı');
    }
    const wp = (wpSnap.data() ?? {});
    const wpParent = String(wp.parentDiscoveryJobId ?? wp.parentJobId ?? wp.projectId ?? '').trim();
    if (parentJobId && wpParent && wpParent !== parentJobId) {
        throw new https_1.HttpsError('failed-precondition', 'İş paketi bu projeye ait değil');
    }
    // Idempotent: same member + same work package.
    const existingAssign = await projectRef
        .collection('assignments')
        .where('workPackageId', '==', workPackageId)
        .where('memberId', '==', memberId)
        .limit(5)
        .get();
    const activeExisting = existingAssign.docs.find((d) => {
        const status = String(d.data().assignmentStatus ?? '');
        return status !== 'cancelled' && status !== 'replaced' && status !== 'rejected';
    });
    const paid = String(project.paymentStatus) === 'mock_paid' ||
        String(project.status) === 'planning_assignments' ||
        String(project.status) === 'ready_to_start' ||
        String(project.status) === 'in_progress' ||
        parseTruthy(project.isMockPayment);
    if (activeExisting) {
        if (paid) {
            await unlockCanonicalServiceLocation({
                jobId: workPackageId,
                viewerUid: memberId,
                customerId: String(project.customerId ?? ''),
                isTestData: parseTruthy(project.isTestData),
                testRunId: project.testRunId ? String(project.testRunId) : null,
            });
            if (parentJobId) {
                await unlockCanonicalServiceLocation({
                    jobId: parentJobId,
                    viewerUid: memberId,
                    customerId: String(project.customerId ?? ''),
                    isTestData: parseTruthy(project.isTestData),
                    testRunId: project.testRunId ? String(project.testRunId) : null,
                });
            }
        }
        return {
            ok: true,
            assignmentId: activeExisting.id,
            workPackageId,
            idempotent: true,
        };
    }
    const otherOnWp = await projectRef
        .collection('assignments')
        .where('workPackageId', '==', workPackageId)
        .limit(10)
        .get();
    const conflicting = otherOnWp.docs.find((d) => {
        const data = d.data();
        const status = String(data.assignmentStatus ?? '');
        if (status === 'cancelled' || status === 'replaced' || status === 'rejected') {
            return false;
        }
        return String(data.memberId ?? '') !== memberId;
    });
    if (conflicting) {
        if (parseTruthy(project.isTestData) &&
            (request.data?.forceReassign === true ||
                request.data?.replaceExisting === true)) {
            await conflicting.ref.set({
                assignmentStatus: 'replaced',
                replacedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
                replacedByUserId: uid,
                replacedWithMemberId: memberId,
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            }, { merge: true });
        }
        else {
            throw new https_1.HttpsError('already-exists', 'Bu iş paketine zaten başka bir üye atanmış');
        }
    }
    const assignmentRef = projectRef.collection('assignments').doc();
    await assignmentRef.set({
        assignmentId: assignmentRef.id,
        projectId: parentJobId,
        teamProjectId,
        milestoneId,
        workPackageId,
        workItemId: workPackageId,
        teamId,
        memberId,
        memberNameSnapshot: String(target.displayName ?? ''),
        memberRole: String(target.teamRole ?? 'member'),
        categoryId,
        serviceId,
        assignmentStatus: 'assigned',
        assignedByUserId: uid,
        acceptedAt: null,
        enRouteAt: null,
        arrivedAt: null,
        startedAt: null,
        completedAt: null,
        leaderApprovedAt: null,
        customerApprovedAt: null,
        isTestData: parseTruthy(project.isTestData),
        testRunId: project.testRunId ?? null,
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    await db()
        .collection('jobs')
        .doc(workPackageId)
        .set({
        assignedTeamMemberId: memberId,
        assignedTeamId: teamId,
        teamProjectId,
        executionOwnerType: 'team',
        status: 'assigned',
        ...(paid
            ? {
                paymentStatus: 'mock_paid',
                isMockPayment: true,
                paymentProvider: 'mock',
            }
            : {}),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    }, { merge: true });
    if (paid) {
        await unlockCanonicalServiceLocation({
            jobId: workPackageId,
            viewerUid: memberId,
            customerId: String(project.customerId ?? ''),
            isTestData: parseTruthy(project.isTestData),
            testRunId: project.testRunId ? String(project.testRunId) : null,
        });
        if (parentJobId) {
            await unlockCanonicalServiceLocation({
                jobId: parentJobId,
                viewerUid: memberId,
                customerId: String(project.customerId ?? ''),
                isTestData: parseTruthy(project.isTestData),
                testRunId: project.testRunId ? String(project.testRunId) : null,
            });
        }
    }
    return {
        ok: true,
        assignmentId: assignmentRef.id,
        workPackageId,
        idempotent: false,
    };
});
