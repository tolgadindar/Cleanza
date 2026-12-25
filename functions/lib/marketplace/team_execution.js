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
exports.diagnoseTeamFlow = exports.submitTeamProjectRating = exports.finalizeTeamProject = exports.createTeamProjectIssue = exports.customerApproveTeamMilestone = exports.resendTeamMilestoneOtp = exports.leaderReviewTeamAssignment = exports.createTeamProjectEvidence = exports.updateTeamAssignmentFieldStatus = exports.assignTeamProjectMember = exports.markTeamProjectMockPayment = exports.__serviceLocationTestHooks = void 0;
exports.createTeamProjectFromAcceptedOffer = createTeamProjectFromAcceptedOffer;
/**
 * Team System Part 3 — payment, milestones, assignments, evidence,
 * leader/customer approval, OTP, mock release, completion, ratings.
 */
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-admin/firestore");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const legal_acceptance_assert_1 = require("../legal/legal_acceptance_assert");
const team_leader_authority_1 = require("./team_leader_authority");
const provider_team_membership_1 = require("./provider_team_membership");
const job_otp_delivery_1 = require("./job_otp_delivery");
const notification_secrets_1 = require("../notifications/notification_secrets");
const db = () => (0, admin_sdk_1.adminFirestore)();
const TEST_OTP = '123456';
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
/** Super Test isolation: deny when actor active run or claimed run ≠ project testRunId. */
async function assertTeamProjectTestRunBoundary(uid, project, requestTestRunId) {
    if (!parseTruthy(project.isTestData))
        return;
    const projectRun = String(project.testRunId ?? '').trim();
    if (!projectRun)
        return;
    const claimed = String(requestTestRunId ?? '').trim();
    if (claimed && claimed !== projectRun) {
        throw new https_1.HttpsError('failed-precondition', 'Bu test kaydı aktif test çalıştırmasına ait değil.', { code: 'TEST_RUN_MISMATCH' });
    }
    const user = await loadUser(uid);
    const active = String(user.activeSuperTestRunId ?? user.activeTestRunId ?? '').trim();
    if (!active || active === projectRun)
        return;
    throw new https_1.HttpsError('failed-precondition', 'Bu test kaydı aktif test çalıştırmasına ait değil.', { code: 'TEST_RUN_MISMATCH' });
}
async function createInApp(params) {
    await db()
        .collection('notifications')
        .add({
        userId: params.userId,
        eventKey: 'jobStatusChanged',
        type: params.type,
        title: params.title,
        body: params.body,
        read: false,
        relatedJobId: params.relatedJobId ?? null,
        relatedTeamProjectId: params.relatedTeamProjectId ?? null,
        channelResults: {
            inApp: { enabled: true, status: 'created' },
            email: { enabled: false, status: 'skipped' },
            sms: { enabled: false, status: 'skipped' },
        },
        isTestData: params.isTestData === true,
        testRunId: params.testRunId ?? null,
        source: 'team_execution',
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
}
async function writeAudit(teamProjectId, actorUid, action, details = {}) {
    await db()
        .collection('teamProjects')
        .doc(teamProjectId)
        .collection('auditLogs')
        .add({
        action,
        actorUid,
        details,
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
}
/** Synthetic Super Test address — not a real residence. */
const SUPER_TEST_SYNTHETIC_LOCATION = {
    fullAddress: 'Süper Test Mahallesi, Temizlik Sokak No:1 Daire:2',
    city: 'İzmir',
    district: 'Konak',
    neighborhood: 'Alsancak',
    street: 'Temizlik Sokak',
    buildingNo: '1',
    apartment: '2',
    addressNote: 'Cleanza Süper Test sentetik adresi — gerçek konut değildir.',
    coordinates: { lat: 38.4341, lng: 27.1428 },
};
/**
 * Canonical service-location unlock on jobs/{jobId}.
 * Full address stays in private/customer; public doc gets locality + grants.
 */
async function unlockCanonicalServiceLocation(params) {
    const jobId = params.jobId.trim();
    if (!jobId)
        return;
    const jobRef = db().collection('jobs').doc(jobId);
    const snap = await jobRef.get();
    if (!snap.exists)
        return;
    const job = (snap.data() ?? {});
    const privateRef = jobRef.collection('private').doc('customer');
    const privateSnap = await privateRef.get();
    const privateData = (privateSnap.data() ?? {});
    const existingFull = String(privateData.fullAddress ?? job.fullAddress ?? '').trim();
    const patch = {
        addressLocked: false,
        fullAddressHidden: false,
        addressHiddenUntilPayment: false,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    if (params.viewerUid) {
        patch.addressViewerUids = firestore_1.FieldValue.arrayUnion(params.viewerUid);
    }
    const needSynthetic = params.ensureSyntheticSuperTestAddress === true &&
        params.isTestData === true &&
        !existingFull;
    if (needSynthetic) {
        const loc = SUPER_TEST_SYNTHETIC_LOCATION;
        patch.city = loc.city;
        patch.district = loc.district;
        patch.neighborhood = loc.neighborhood;
        patch.publicLocationText = `${loc.neighborhood}, ${loc.district}, ${loc.city}`;
        patch.hasPrivateCustomerData = true;
        if (params.testRunId)
            patch.testRunId = params.testRunId;
        patch.isTestData = true;
        await privateRef.set({
            customerId: params.customerId ?? String(job.customerId ?? ''),
            userId: params.customerId ?? String(job.customerId ?? ''),
            fullAddress: loc.fullAddress,
            street: loc.street,
            buildingNo: loc.buildingNo,
            apartment: loc.apartment,
            addressNote: loc.addressNote,
            coordinates: loc.coordinates,
            city: loc.city,
            district: loc.district,
            neighborhood: loc.neighborhood,
            isTestData: true,
            testRunId: params.testRunId ?? null,
            addressSource: 'super_test_synthetic',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true });
    }
    else if (existingFull) {
        // Mirror locality for UI if public locality missing.
        if (!String(job.city ?? '').trim() && privateData.city) {
            patch.city = privateData.city;
        }
        if (!String(job.district ?? '').trim() && privateData.district) {
            patch.district = privateData.district;
        }
        if (!String(job.neighborhood ?? '').trim() && privateData.neighborhood) {
            patch.neighborhood = privateData.neighborhood;
        }
    }
    await jobRef.set(patch, { merge: true });
}
async function revokeServiceLocationViewer(jobId, viewerUid) {
    if (!jobId.trim() || !viewerUid.trim())
        return;
    await db()
        .collection('jobs')
        .doc(jobId)
        .set({
        addressViewerUids: firestore_1.FieldValue.arrayRemove(viewerUid),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    }, { merge: true });
}
/** Exported for unit tests / future cancel-assignment revocation. */
exports.__serviceLocationTestHooks = {
    unlockCanonicalServiceLocation,
    revokeServiceLocationViewer,
    SUPER_TEST_SYNTHETIC_LOCATION,
};
/** Called from acceptTeamProjectOffer — idempotent. */
async function createTeamProjectFromAcceptedOffer(params) {
    const existing = await db()
        .collection('teamProjects')
        .where('selectedTeamOfferId', '==', params.offerId)
        .limit(1)
        .get();
    if (!existing.empty)
        return existing.docs[0].id;
    const { stampTeamOwnershipOnWorkPackages } = await Promise.resolve().then(() => __importStar(require('./project_team_integration')));
    const includedWorkPackageIds = Array.isArray(params.offer.includedWorkPackageIds)
        ? params.offer.includedWorkPackageIds.map(String)
        : Array.isArray(params.pkg.includedWorkPackageIds)
            ? params.pkg.includedWorkPackageIds.map(String)
            : [];
    const includedPhaseIds = Array.isArray(params.offer.includedPhaseIds)
        ? params.offer.includedPhaseIds.map(String)
        : Array.isArray(params.pkg.includedPhaseIds)
            ? params.pkg.includedPhaseIds.map(String)
            : [];
    const teamSnap = await db().collection('teams').doc(params.teamId).get();
    const team = (teamSnap.data() ?? {});
    const ref = db().collection('teamProjects').doc();
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    await ref.set({
        teamProjectId: ref.id,
        projectId: params.parentJobId,
        parentJobId: params.parentJobId,
        packageId: String(params.offer.packageId ?? params.pkg.packageId ?? ''),
        selectedTeamOfferId: params.offerId,
        customerId: String(params.offer.customerId ?? ''),
        customerActorKey: params.pkg.customerActorKey ?? null,
        teamId: params.teamId,
        teamNameSnapshot: String(team.teamName ?? params.offer.teamNameSnapshot ?? ''),
        teamLeaderIds: Array.isArray(team.leaderIds) ? team.leaderIds : [params.teamId],
        projectTitle: String(params.pkg.projectTitle ?? 'Ekip Projesi'),
        projectSummary: params.pkg.projectSummary ?? null,
        workPlanSnapshot: params.pkg.workPlanSnapshot ?? null,
        workPackageSnapshot: params.pkg.workPackageSnapshot ?? null,
        includedWorkPackageIds,
        includedPhaseIds,
        delegationScopeType: params.pkg.delegationScopeType ?? 'entire_project',
        requiredTrades: Array.isArray(params.pkg.requiredTrades)
            ? params.pkg.requiredTrades
            : [],
        status: 'payment_pending',
        paymentStatus: 'pending',
        milestoneStatus: null,
        currentMilestoneIndex: 0,
        progressPercent: 0,
        customerTotal: Number(params.offer.customerTotal ?? 0),
        providerProjectPrice: Number(params.offer.providerProjectPrice ?? 0),
        cleanzaCommission: Number(params.offer.cleanzaCommission ?? 0),
        commissionVat: Number(params.offer.commissionVat ?? 0),
        iyzicoFeeGross: Number(params.offer.iyzicoFeeGross ?? 0),
        isTestData: parseTruthy(params.offer.isTestData),
        testRunId: params.offer.testRunId ?? null,
        isMockPayment: false,
        paymentProvider: null,
        startedAt: null,
        estimatedCompletionAt: null,
        completedAt: null,
        cancelledAt: null,
        paidAt: null,
        createdAt: now,
        updatedAt: now,
    });
    await db()
        .collection('jobs')
        .doc(params.parentJobId)
        .set({
        projectId: params.parentJobId,
        selectedTeamProjectId: ref.id,
        teamProjectId: ref.id,
        executionOwnerType: 'team',
        executionOwnerId: params.teamId,
        teamDelegationStatus: 'offer_selected',
        updatedAt: now,
    }, { merge: true });
    if (includedWorkPackageIds.length > 0) {
        await stampTeamOwnershipOnWorkPackages({
            parentJobId: params.parentJobId,
            teamId: params.teamId,
            teamProjectId: ref.id,
            includedWorkPackageIds,
        });
    }
    return ref.id;
}
async function generateMilestonesForProject(teamProjectId, project, offer) {
    const existing = await db()
        .collection('teamProjects')
        .doc(teamProjectId)
        .collection('milestones')
        .limit(1)
        .get();
    if (!existing.empty)
        return;
    const { loadCanonicalWorkPackages, groupWorkPackagesIntoMilestonePlan, } = await Promise.resolve().then(() => __importStar(require('./project_team_integration')));
    const parentJobId = String(project.parentJobId ?? project.projectId ?? '');
    const children = parentJobId
        ? await loadCanonicalWorkPackages(parentJobId)
        : [];
    const includedIds = Array.isArray(project.includedWorkPackageIds)
        ? project.includedWorkPackageIds.map(String)
        : children.map((c) => c.id);
    const scopedChildren = children.filter((c) => includedIds.includes(c.id));
    let plan = [];
    const rawMs = offer.milestones;
    if (Array.isArray(rawMs) && rawMs.length > 0) {
        plan = rawMs.map((m, i) => {
            const row = m;
            const wpIds = Array.isArray(row.includedWorkPackageIds)
                ? row.includedWorkPackageIds.map(String)
                : [];
            return {
                title: String(row.title ?? 'Aşama'),
                percentage: Number(row.percentage ?? row.percent ?? 0),
                description: String(row.description ?? ''),
                canStartInParallel: row.canStartInParallel === true,
                requiredCategoryIds: Array.isArray(row.requiredCategoryIds)
                    ? row.requiredCategoryIds.map(String)
                    : [],
                includedWorkPackageIds: wpIds,
                phaseIndex: Number(row.phaseIndex ?? i),
            };
        });
    }
    const pctOk = plan.length > 0 &&
        Math.abs(plan.reduce((a, p) => a + Number(p.percentage ?? 0), 0) - 100) <
            0.51;
    const allHaveWp = plan.length > 0 &&
        plan.every((p) => Array.isArray(p.includedWorkPackageIds) &&
            p.includedWorkPackageIds.length > 0);
    if (!pctOk || !allHaveWp) {
        plan = groupWorkPackagesIntoMilestonePlan(scopedChildren).map((g) => ({
            title: g.title,
            percentage: g.percentage,
            description: g.title,
            canStartInParallel: g.canStartInParallel,
            requiredCategoryIds: g.requiredCategoryIds,
            includedWorkPackageIds: g.includedWorkPackageIds,
            phaseIndex: g.phaseIndex,
        }));
    }
    const providerTotal = Number(project.providerProjectPrice ?? 0);
    const customerTotal = Number(project.customerTotal ?? 0);
    const batch = db().batch();
    const ids = [];
    for (let i = 0; i < plan.length; i++) {
        const ref = db()
            .collection('teamProjects')
            .doc(teamProjectId)
            .collection('milestones')
            .doc();
        ids.push(ref.id);
    }
    let providerAllocated = 0;
    let customerAllocated = 0;
    for (let i = 0; i < plan.length; i++) {
        const p = plan[i];
        const isLast = i === plan.length - 1;
        const providerAmount = isLast
            ? (0, cleanza_pricing_1.roundMoney)(providerTotal - providerAllocated)
            : (0, cleanza_pricing_1.roundMoney)((providerTotal * p.percentage) / 100);
        const customerAmount = isLast
            ? (0, cleanza_pricing_1.roundMoney)(customerTotal - customerAllocated)
            : (0, cleanza_pricing_1.roundMoney)((customerTotal * p.percentage) / 100);
        providerAllocated += providerAmount;
        customerAllocated += customerAmount;
        const deps = i === 0 || p.canStartInParallel ? [] : [ids[i - 1]];
        const status = i === 0 ? 'waiting_assignment' : 'waiting_dependency';
        const wpIds = Array.isArray(p.includedWorkPackageIds)
            ? p.includedWorkPackageIds
            : [];
        batch.set(db()
            .collection('teamProjects')
            .doc(teamProjectId)
            .collection('milestones')
            .doc(ids[i]), {
            milestoneId: ids[i],
            projectId: parentJobId,
            teamProjectId,
            title: p.title,
            description: p.description ?? p.title,
            phaseIndex: Number(p.phaseIndex ?? i),
            sequenceIndex: i,
            phaseIds: [`phase_${p.phaseIndex ?? i}`],
            dependencyMilestoneIds: deps,
            canStartInParallel: p.canStartInParallel === true,
            includedWorkPackageIds: wpIds,
            includedWorkItemIds: wpIds,
            requiredCategoryIds: p.requiredCategoryIds ?? [],
            assignedMemberIds: [],
            assignedLeaderId: Array.isArray(project.teamLeaderIds)
                ? project.teamLeaderIds[0] ?? null
                : null,
            providerAmount,
            customerAmount,
            percentage: p.percentage,
            status,
            paymentReleaseStatus: 'pending',
            customerApprovalStatus: 'pending',
            otpRequired: true,
            otpVerifiedAt: null,
            startedAt: null,
            completedAt: null,
            approvedAt: null,
            releasedAt: null,
            createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
    }
    batch.update(db().collection('teamProjects').doc(teamProjectId), {
        milestoneStatus: 'generated',
        currentMilestoneIndex: 0,
        includedWorkPackageIds: includedIds,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    await batch.commit();
}
exports.markTeamProjectMockPayment = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamProjectId = String(request.data?.teamProjectId ?? '').trim();
    if (!teamProjectId)
        throw new https_1.HttpsError('invalid-argument', 'teamProjectId gerekli');
    const ref = db().collection('teamProjects').doc(teamProjectId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Ekip projesi bulunamadı');
    const project = snap.data();
    const user = await loadUser(uid);
    // Strict Super Test / test-data gates — never call real payment providers.
    if (!parseTruthy(user.isTestAccount) || !parseTruthy(user.isSuperTestAccount)) {
        throw new https_1.HttpsError('permission-denied', 'Mock ödeme yalnızca Süper Test hesabı ile yapılabilir');
    }
    if (!parseTruthy(project.isTestData)) {
        throw new https_1.HttpsError('failed-precondition', 'Mock ödeme yalnızca test verisi için kullanılabilir');
    }
    const customerId = String(project.customerId ?? '').trim();
    if (customerId && customerId !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Yetkisiz');
    }
    const offerId = String(project.selectedTeamOfferId ?? '').trim();
    if (!offerId) {
        throw new https_1.HttpsError('failed-precondition', 'Seçili teklif bulunamadı');
    }
    const offerSnap = await db().collection('teamProjectOffers').doc(offerId).get();
    if (!offerSnap.exists) {
        throw new https_1.HttpsError('not-found', 'Ekip teklifi bulunamadı');
    }
    const offer = (offerSnap.data() ?? {});
    if (!parseTruthy(offer.isTestData)) {
        throw new https_1.HttpsError('failed-precondition', 'Mock ödeme yalnızca test teklifi için kullanılabilir');
    }
    const projectRun = String(project.testRunId ?? '').trim();
    const offerRun = String(offer.testRunId ?? '').trim();
    const activeRun = String(user.activeSuperTestRunId ?? '').trim();
    if (!projectRun || !offerRun || !activeRun) {
        throw new https_1.HttpsError('failed-precondition', 'Aktif Super Test koşusu gerekli');
    }
    if (projectRun !== activeRun || offerRun !== activeRun) {
        throw new https_1.HttpsError('failed-precondition', 'testRunId aktif Super Test koşusu ile eşleşmiyor');
    }
    const customerActor = String(project.customerActorKey ?? offer.customerActorKey ?? '').trim();
    if (customerActor && customerActor !== 'supertest:customer') {
        throw new https_1.HttpsError('failed-precondition', 'Müşteri aktör anahtarı geçersiz');
    }
    const parentJobId = String(project.parentJobId ?? project.projectId ?? '').trim();
    const alreadyPaid = String(project.status) === 'planning_assignments' ||
        String(project.status) === 'payment_received' ||
        String(project.paymentStatus) === 'mock_paid' ||
        parseTruthy(project.isMockPayment);
    // Legal gate (fail-closed). Idempotent already-paid path still re-asserts so
    // silent bypass of missing acceptances is impossible.
    await (0, legal_acceptance_assert_1.assertLegalRequirements)({
        uid,
        actionKey: legal_acceptance_assert_1.LegalProtectedAction.customerTeamPaymentInitiate,
        isTestData: true,
        testRunId: activeRun,
        scope: {
            jobId: parentJobId || null,
            teamProjectId,
            paymentId: teamProjectId,
            teamOfferId: offerId,
        },
    });
    if (alreadyPaid) {
        if (parentJobId) {
            await db()
                .collection('jobs')
                .doc(parentJobId)
                .set({
                teamProjectId,
                selectedTeamProjectId: teamProjectId,
                paymentStatus: 'mock_paid',
                isMockPayment: true,
                paymentProvider: 'mock',
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            }, { merge: true });
            await unlockCanonicalServiceLocation({
                jobId: parentJobId,
                ensureSyntheticSuperTestAddress: true,
                customerId: customerId || undefined,
                isTestData: true,
                testRunId: projectRun,
            });
            const included = Array.isArray(project.includedWorkPackageIds)
                ? project.includedWorkPackageIds.map(String)
                : [];
            for (const wpId of included) {
                await db()
                    .collection('jobs')
                    .doc(wpId)
                    .set({
                    paymentStatus: 'mock_paid',
                    isMockPayment: true,
                    paymentProvider: 'mock',
                    updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
                }, { merge: true });
                await unlockCanonicalServiceLocation({
                    jobId: wpId,
                    ensureSyntheticSuperTestAddress: false,
                    isTestData: true,
                    testRunId: projectRun,
                });
            }
        }
        return {
            ok: true,
            teamProjectId,
            status: String(project.status),
            idempotent: true,
            paymentProvider: 'mock',
        };
    }
    if (String(project.status) !== 'payment_pending') {
        throw new https_1.HttpsError('failed-precondition', 'Proje ödeme bekleyen durumda değil');
    }
    await ref.update({
        paymentStatus: 'mock_paid',
        paymentProvider: 'mock',
        isMockPayment: true,
        status: 'planning_assignments',
        paidAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        startedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    if (parentJobId) {
        await db()
            .collection('jobs')
            .doc(parentJobId)
            .set({
            status: 'team_project_planning',
            paymentStatus: 'mock_paid',
            isMockPayment: true,
            paymentProvider: 'mock',
            teamProjectId,
            selectedTeamProjectId: teamProjectId,
            customerActionRequired: false,
            customerActionType: null,
            teamDelegationStatus: 'active',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true });
        await unlockCanonicalServiceLocation({
            jobId: parentJobId,
            ensureSyntheticSuperTestAddress: true,
            customerId: customerId || undefined,
            isTestData: true,
            testRunId: projectRun,
        });
        const included = Array.isArray(project.includedWorkPackageIds)
            ? project.includedWorkPackageIds.map(String)
            : [];
        for (const wpId of included) {
            await db()
                .collection('jobs')
                .doc(wpId)
                .set({
                paymentStatus: 'mock_paid',
                isMockPayment: true,
                paymentProvider: 'mock',
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            }, { merge: true });
            await unlockCanonicalServiceLocation({
                jobId: wpId,
                ensureSyntheticSuperTestAddress: false,
                isTestData: true,
                testRunId: projectRun,
            });
        }
    }
    await generateMilestonesForProject(teamProjectId, project, offer);
    // Increment team active projects
    await db()
        .collection('teams')
        .doc(String(project.teamId))
        .set({
        activeProjectCount: firestore_1.FieldValue.increment(1),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    }, { merge: true });
    await createInApp({
        userId: String(project.customerId),
        title: 'Proje ödemesi tamamlandı',
        body: 'Ekip projenizi planlıyor. Üye atamaları yapılacak.',
        type: 'team_project_paid',
        relatedJobId: parentJobId,
        relatedTeamProjectId: teamProjectId,
        isTestData: true,
        testRunId: project.testRunId ? String(project.testRunId) : null,
    });
    const teamSnap = await db().collection('teams').doc(String(project.teamId)).get();
    const ownerId = String(teamSnap.data()?.ownerId ?? '');
    if (ownerId) {
        await createInApp({
            userId: ownerId,
            title: 'Proje ödemesi tamamlandı',
            body: 'Üye atamaları bekleniyor.',
            type: 'team_project_paid_team',
            relatedTeamProjectId: teamProjectId,
            isTestData: true,
            testRunId: project.testRunId ? String(project.testRunId) : null,
        });
    }
    const testRunId = String(project.testRunId ?? '').trim();
    if (testRunId) {
        await db()
            .collection('testRuns')
            .doc(testRunId)
            .set({
            teamProjectId,
            currentExpectedRole: 'team_owner',
            currentExpectedAction: 'Ekip Üyelerini Ata',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true });
    }
    await writeAudit(teamProjectId, uid, 'mock_payment_received', {
        paymentProvider: 'mock',
        isMockPayment: true,
    });
    return {
        ok: true,
        teamProjectId,
        status: 'planning_assignments',
        idempotent: false,
        paymentProvider: 'mock',
    };
});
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
    const teamId = String(project.teamId);
    const parentJobId = String(project.parentJobId ?? project.projectId ?? '');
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
    if (String(target.membershipStatus) !== 'active') {
        throw new https_1.HttpsError('failed-precondition', 'Üye aktif değil');
    }
    const rosterRole = String(target.rosterRole ?? provider_team_membership_1.MembershipRosterRole.activeMember).trim();
    if (rosterRole === provider_team_membership_1.MembershipRosterRole.reserveMember || rosterRole === 'reserve') {
        throw new https_1.HttpsError('failed-precondition', 'Yedek üyeler doğrudan atanamaz. Önce aktif üyeliğe yükseltin veya yeniden atama yapın.');
    }
    if (target.assignmentEligible === false) {
        throw new https_1.HttpsError('failed-precondition', 'Üye atama için uygun değil (üyelik atama anlamına gelmez)');
    }
    if (!parseTruthy(target.documentsApproved) && !parseTruthy(project.isTestData)) {
        throw new https_1.HttpsError('failed-precondition', 'Üye onaylı değil');
    }
    const msRef = projectRef.collection('milestones').doc(milestoneId);
    const msSnap = await msRef.get();
    if (!msSnap.exists)
        throw new https_1.HttpsError('not-found', 'Aşama bulunamadı');
    const ms = msSnap.data();
    const st = String(ms.status);
    if (st === 'completed' || st === 'released' || st === 'cancelled') {
        throw new https_1.HttpsError('failed-precondition', 'Bu aşamaya atama yapılamaz');
    }
    let milestoneWpIds = Array.isArray(ms.includedWorkPackageIds)
        ? ms.includedWorkPackageIds.map(String).map((s) => s.trim()).filter(Boolean)
        : Array.isArray(ms.includedWorkItemIds)
            ? ms.includedWorkItemIds.map(String).map((s) => s.trim()).filter(Boolean)
            : [];
    // In-place repair: backfill canonical WP IDs without creating packages.
    if (milestoneWpIds.length === 0 && parentJobId) {
        const { loadCanonicalWorkPackages, groupWorkPackagesIntoMilestonePlan, } = await Promise.resolve().then(() => __importStar(require('./project_team_integration')));
        const children = await loadCanonicalWorkPackages(parentJobId);
        const includedIds = Array.isArray(project.includedWorkPackageIds)
            ? project.includedWorkPackageIds.map(String)
            : children.map((c) => c.id);
        const scoped = children.filter((c) => includedIds.includes(c.id));
        const plan = groupWorkPackagesIntoMilestonePlan(scoped);
        const seq = Number(ms.sequenceIndex ?? 0);
        const phaseIdx = Number(ms.phaseIndex ?? seq);
        const fromSeq = plan[seq]?.includedWorkPackageIds ?? [];
        const fromPhase = plan.find((p) => Number(p.phaseIndex) === phaseIdx)?.includedWorkPackageIds ??
            [];
        const repaired = (fromSeq.length > 0 ? fromSeq : fromPhase).map(String);
        if (repaired.length > 0) {
            milestoneWpIds = repaired;
            await msRef.update({
                includedWorkPackageIds: repaired,
                includedWorkItemIds: repaired,
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            });
        }
    }
    if (!workPackageId && milestoneWpIds.length === 1) {
        workPackageId = milestoneWpIds[0];
    }
    if (!workPackageId) {
        if (milestoneWpIds.length > 1) {
            throw new https_1.HttpsError('failed-precondition', 'Bu aşamada birden fazla iş paketi var. Sayfayı yenileyip paketi seçerek atayın.');
        }
        throw new https_1.HttpsError('invalid-argument', 'workPackageId gerekli (kanonik iş paketi)');
    }
    if (milestoneWpIds.length > 0 && !milestoneWpIds.includes(workPackageId)) {
        throw new https_1.HttpsError('failed-precondition', 'İş paketi bu kilometre taşı kapsamında değil');
    }
    // Canonical work package must belong to this project.
    const wpSnap = await db().collection('jobs').doc(workPackageId).get();
    if (!wpSnap.exists) {
        throw new https_1.HttpsError('not-found', 'Kanonik iş paketi bulunamadı');
    }
    const wp = (wpSnap.data() ?? {});
    const wpParent = String(wp.parentDiscoveryJobId ?? wp.parentJobId ?? wp.projectId ?? '').trim();
    if (parentJobId && wpParent && wpParent !== parentJobId) {
        throw new https_1.HttpsError('failed-precondition', 'İş paketi bu projeye ait değil');
    }
    if (parseTruthy(project.isTestData)) {
        if (!parseTruthy(wp.isTestData)) {
            throw new https_1.HttpsError('failed-precondition', 'Test projesi için iş paketi test verisi olmalı');
        }
        const projectRun = String(project.testRunId ?? '').trim();
        const wpRun = String(wp.testRunId ?? '').trim();
        if (projectRun && wpRun && projectRun !== wpRun) {
            throw new https_1.HttpsError('failed-precondition', 'İş paketi testRunId proje ile eşleşmiyor');
        }
    }
    // Idempotent: same member + same work package → return existing assignment.
    const existingAssign = await projectRef
        .collection('assignments')
        .where('workPackageId', '==', workPackageId)
        .where('memberId', '==', memberId)
        .limit(5)
        .get();
    const activeExisting = existingAssign.docs.find((d) => {
        const st = String(d.data().assignmentStatus ?? '');
        return st !== 'cancelled' && st !== 'replaced' && st !== 'rejected';
    });
    if (activeExisting) {
        const paidExisting = String(project.paymentStatus) === 'mock_paid' ||
            String(project.status) === 'planning_assignments' ||
            String(project.status) === 'ready_to_start' ||
            String(project.status) === 'in_progress' ||
            parseTruthy(project.isMockPayment);
        if (paidExisting) {
            await unlockCanonicalServiceLocation({
                jobId: workPackageId,
                viewerUid: memberId,
                ensureSyntheticSuperTestAddress: false,
                customerId: String(project.customerId ?? ''),
                isTestData: parseTruthy(project.isTestData),
                testRunId: project.testRunId ? String(project.testRunId) : null,
            });
            if (parentJobId) {
                await unlockCanonicalServiceLocation({
                    jobId: parentJobId,
                    viewerUid: memberId,
                    ensureSyntheticSuperTestAddress: parseTruthy(project.isTestData),
                    customerId: String(project.customerId ?? ''),
                    isTestData: parseTruthy(project.isTestData),
                    testRunId: project.testRunId ? String(project.testRunId) : null,
                });
            }
        }
        if (parseTruthy(project.isTestData)) {
            const runId = project.testRunId ? String(project.testRunId) : null;
            await db()
                .collection('users')
                .doc(memberId)
                .set({
                isTestAccount: true,
                isSuperTestAccount: true,
                isTestData: true,
                ...(runId
                    ? { testRunId: runId, activeSuperTestRunId: runId }
                    : {}),
                activeTestPersona: 'team_member',
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            }, { merge: true });
        }
        return {
            ok: true,
            assignmentId: activeExisting.id,
            workPackageId,
            idempotent: true,
        };
    }
    // One active assignment per work package (no duplicate roster links).
    const otherOnWp = await projectRef
        .collection('assignments')
        .where('workPackageId', '==', workPackageId)
        .limit(10)
        .get();
    const conflicting = otherOnWp.docs.find((d) => {
        const data = d.data();
        const st = String(data.assignmentStatus ?? '');
        if (st === 'cancelled' || st === 'replaced' || st === 'rejected')
            return false;
        return String(data.memberId ?? '') !== memberId;
    });
    if (conflicting) {
        // Phase 10 Super Test: allow forced reassignment for live quality gates.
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
        ...(String(project.paymentStatus ?? '') === 'mock_paid' ||
            parseTruthy(project.isMockPayment)
            ? {
                paymentStatus: 'mock_paid',
                isMockPayment: true,
                paymentProvider: 'mock',
            }
            : {}),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    }, { merge: true });
    // Grant address access only after payment + canonical assignment.
    const paid = String(project.paymentStatus) === 'mock_paid' ||
        String(project.status) === 'planning_assignments' ||
        String(project.status) === 'ready_to_start' ||
        String(project.status) === 'in_progress' ||
        parseTruthy(project.isMockPayment);
    if (paid) {
        await unlockCanonicalServiceLocation({
            jobId: workPackageId,
            viewerUid: memberId,
            ensureSyntheticSuperTestAddress: false,
            customerId: String(project.customerId ?? ''),
            isTestData: parseTruthy(project.isTestData),
            testRunId: project.testRunId ? String(project.testRunId) : null,
        });
        if (parentJobId) {
            await unlockCanonicalServiceLocation({
                jobId: parentJobId,
                viewerUid: memberId,
                ensureSyntheticSuperTestAddress: parseTruthy(project.isTestData),
                customerId: String(project.customerId ?? ''),
                isTestData: parseTruthy(project.isTestData),
                testRunId: project.testRunId ? String(project.testRunId) : null,
            });
        }
    }
    await msRef.update({
        assignedMemberIds: firestore_1.FieldValue.arrayUnion(memberId),
        status: String(ms.status) === 'waiting_dependency'
            ? 'waiting_dependency'
            : 'ready_to_start',
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    // If all milestones have at least one assignee → ready_to_start project
    const allMs = await projectRef.collection('milestones').get();
    const allAssigned = allMs.docs.every((d) => {
        const data = d.data();
        const members = Array.isArray(data.assignedMemberIds) ? data.assignedMemberIds : [];
        return members.length > 0 || String(data.status) === 'waiting_dependency';
    });
    if (allAssigned) {
        const first = allMs.docs
            .map((d) => d.data())
            .sort((a, b) => Number(a.sequenceIndex) - Number(b.sequenceIndex))[0];
        await projectRef.update({
            status: 'ready_to_start',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
        if (first && Array.isArray(first.assignedMemberIds) && first.assignedMemberIds.length) {
            await projectRef
                .collection('milestones')
                .doc(String(first.milestoneId))
                .update({
                status: 'ready_to_start',
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            });
        }
    }
    await createInApp({
        userId: memberId,
        title: 'Yeni görev atandı',
        body: `${String(ms.title)} aşaması için görev atandı.`,
        type: 'team_assignment',
        relatedTeamProjectId: teamProjectId,
        isTestData: parseTruthy(project.isTestData),
        testRunId: project.testRunId ? String(project.testRunId) : null,
    });
    await writeAudit(teamProjectId, uid, 'member_assigned', {
        milestoneId,
        memberId,
        workPackageId,
    });
    // Super Test: align assigned member flags with active run so legal/OTP gates
    // work for ephemeral team members without a parallel seed account.
    if (parseTruthy(project.isTestData)) {
        const runId = project.testRunId ? String(project.testRunId) : null;
        await db()
            .collection('users')
            .doc(memberId)
            .set({
            isTestAccount: true,
            isSuperTestAccount: true,
            isTestData: true,
            ...(runId
                ? { testRunId: runId, activeSuperTestRunId: runId }
                : {}),
            activeTestPersona: 'team_member',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true });
    }
    return { ok: true, assignmentId: assignmentRef.id, workPackageId, idempotent: false };
});
const FIELD_ACTIONS = [
    'accept',
    'en_route',
    'arrived',
    'start',
    'complete',
];
exports.updateTeamAssignmentFieldStatus = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamProjectId = String(request.data?.teamProjectId ?? '').trim();
    const assignmentId = String(request.data?.assignmentId ?? '').trim();
    const action = String(request.data?.action ?? '').trim();
    if (!teamProjectId || !assignmentId || !FIELD_ACTIONS.includes(action)) {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz parametre');
    }
    const aRef = db()
        .collection('teamProjects')
        .doc(teamProjectId)
        .collection('assignments')
        .doc(assignmentId);
    const aSnap = await aRef.get();
    if (!aSnap.exists)
        throw new https_1.HttpsError('not-found', 'Atama bulunamadı');
    const a = aSnap.data();
    if (String(a.memberId) !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu görev size ait değil');
    }
    const projectSnapEarly = await db()
        .collection('teamProjects')
        .doc(teamProjectId)
        .get();
    if (!projectSnapEarly.exists) {
        throw new https_1.HttpsError('not-found', 'Proje bulunamadı');
    }
    await assertTeamProjectTestRunBoundary(uid, projectSnapEarly.data(), request.data?.testRunId);
    const st = String(a.assignmentStatus ?? '');
    const has = (field) => a[field] != null;
    const accepted = has('acceptedAt') ||
        st === 'accepted' ||
        st === 'in_progress' ||
        st === 'completed';
    const enRoute = has('enRouteAt');
    const arrived = has('arrivedAt');
    const started = has('startedAt');
    const completed = has('completedAt') || st === 'completed';
    // Evidence counts for complete gate.
    let hasBefore = false;
    let hasAfter = false;
    if (action === 'complete' || action === 'start') {
        const ev = await db()
            .collection('teamProjects')
            .doc(teamProjectId)
            .collection('evidence')
            .where('assignmentId', '==', assignmentId)
            .get();
        for (const d of ev.docs) {
            const stage = String(d.data().evidenceStage ?? '');
            if (stage === 'before')
                hasBefore = true;
            if (stage === 'after')
                hasAfter = true;
        }
    }
    const expected = (() => {
        if (!accepted)
            return 'accept';
        if (!enRoute)
            return 'en_route';
        if (!arrived)
            return 'arrived';
        if (!started)
            return 'start';
        // before/after evidence are separate callable; complete only after both
        if (!hasBefore || !hasAfter)
            return null;
        if (!completed)
            return 'complete';
        return null;
    })();
    // Idempotent: same action already applied.
    const already = (action === 'accept' && accepted) ||
        (action === 'en_route' && enRoute) ||
        (action === 'arrived' && arrived) ||
        (action === 'start' && started) ||
        (action === 'complete' && completed);
    if (already) {
        return { ok: true, action, idempotent: true };
    }
    if (action === 'complete' && (!hasBefore || !hasAfter)) {
        throw new https_1.HttpsError('failed-precondition', 'Önce başlangıç ve bitiriş kanıtlarını yükleyin');
    }
    if (expected != null && action !== expected) {
        throw new https_1.HttpsError('failed-precondition', `Sıra dışı adım. Beklenen: ${expected}`);
    }
    if (expected == null && action !== 'complete') {
        throw new https_1.HttpsError('failed-precondition', 'Bu adım şu an uygulanamaz');
    }
    if (action === 'accept') {
        const projectSnap = await db()
            .collection('teamProjects')
            .doc(teamProjectId)
            .get();
        if (!projectSnap.exists) {
            throw new https_1.HttpsError('not-found', 'Proje bulunamadı');
        }
        const project = projectSnap.data();
        await (0, legal_acceptance_assert_1.assertLegalRequirements)({
            uid,
            actionKey: legal_acceptance_assert_1.LegalProtectedAction.teamAssignmentAccept,
            isTestData: parseTruthy(project.isTestData),
            testRunId: project.testRunId ? String(project.testRunId) : undefined,
            scope: {
                teamId: String(project.teamId ?? '') || null,
                assignmentId,
                teamProjectId,
            },
        });
    }
    const patch = {
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    switch (action) {
        case 'accept':
            patch.assignmentStatus = 'accepted';
            patch.acceptedAt = now;
            break;
        case 'en_route':
            patch.assignmentStatus = 'in_progress';
            patch.enRouteAt = now;
            break;
        case 'arrived':
            patch.arrivedAt = now;
            break;
        case 'start':
            patch.assignmentStatus = 'in_progress';
            patch.startedAt = now;
            break;
        case 'complete':
            patch.assignmentStatus = 'completed';
            patch.completedAt = now;
            break;
    }
    await aRef.update(patch);
    // Sync canonical work package status.
    const projectSnapForSync = await db()
        .collection('teamProjects')
        .doc(teamProjectId)
        .get();
    const projectForSync = (projectSnapForSync.data() ?? {});
    const { syncCanonicalWorkPackageFromAssignment } = await Promise.resolve().then(() => __importStar(require('./project_team_integration')));
    const wpStatus = action === 'start' || action === 'en_route' || action === 'arrived'
        ? 'in_progress'
        : action === 'complete'
            ? 'waiting_customer_otp'
            : action === 'accept'
                ? 'assigned'
                : null;
    if (wpStatus) {
        await syncCanonicalWorkPackageFromAssignment({
            workPackageId: String(a.workPackageId ?? a.workItemId ?? ''),
            parentJobId: String(projectForSync.parentJobId ?? projectForSync.projectId ?? ''),
            teamProjectId,
            teamId: String(projectForSync.teamId ?? a.teamId ?? ''),
            status: wpStatus,
            extra: action === 'start'
                ? { startedAt: now }
                : action === 'complete'
                    ? { completedAt: now }
                    : {},
        });
    }
    if (action === 'start') {
        const msId = String(a.milestoneId);
        await db()
            .collection('teamProjects')
            .doc(teamProjectId)
            .collection('milestones')
            .doc(msId)
            .set({
            status: 'in_progress',
            startedAt: now,
            updatedAt: now,
        }, { merge: true });
        await db()
            .collection('teamProjects')
            .doc(teamProjectId)
            .set({
            status: 'in_progress',
            updatedAt: now,
        }, { merge: true });
    }
    await writeAudit(teamProjectId, uid, `assignment_${action}`, { assignmentId });
    return { ok: true, action, idempotent: false };
});
exports.createTeamProjectEvidence = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamProjectId = String(request.data?.teamProjectId ?? '').trim();
    const milestoneId = String(request.data?.milestoneId ?? '').trim();
    const assignmentId = String(request.data?.assignmentId ?? '').trim() || null;
    const evidenceStage = String(request.data?.evidenceStage ?? 'before').trim();
    const evidenceType = String(request.data?.evidenceType ?? 'photo').trim();
    const storagePath = String(request.data?.storagePath ?? '').trim() || null;
    const downloadUrl = String(request.data?.downloadUrl ?? '').trim() || null;
    const isLiveCapture = request.data?.isLiveCapture === true;
    const isTestMedia = request.data?.isTestMedia === true;
    const note = String(request.data?.note ?? '').trim() || null;
    if (!teamProjectId || !milestoneId) {
        throw new https_1.HttpsError('invalid-argument', 'teamProjectId ve milestoneId gerekli');
    }
    const projectSnap = await db().collection('teamProjects').doc(teamProjectId).get();
    if (!projectSnap.exists)
        throw new https_1.HttpsError('not-found', 'Proje bulunamadı');
    const project = projectSnap.data();
    await assertTeamProjectTestRunBoundary(uid, project, request.data?.testRunId);
    if (isTestMedia && !parseTruthy(project.isTestData)) {
        throw new https_1.HttpsError('permission-denied', 'Test medyası yalnızca test projelerinde');
    }
    if (assignmentId) {
        const aSnap = await db()
            .collection('teamProjects')
            .doc(teamProjectId)
            .collection('assignments')
            .doc(assignmentId)
            .get();
        if (!aSnap.exists)
            throw new https_1.HttpsError('not-found', 'Atama bulunamadı');
        const a = aSnap.data();
        if (String(a.memberId) !== uid) {
            throw new https_1.HttpsError('permission-denied', 'Bu görev size ait değil');
        }
        if (a.startedAt == null && String(a.assignmentStatus) !== 'completed') {
            throw new https_1.HttpsError('failed-precondition', 'Kanıt yüklemeden önce işe başlamalısınız');
        }
        const existing = await db()
            .collection('teamProjects')
            .doc(teamProjectId)
            .collection('evidence')
            .where('assignmentId', '==', assignmentId)
            .get();
        let hasBefore = false;
        let hasAfter = false;
        for (const d of existing.docs) {
            const stage = String(d.data().evidenceStage ?? '');
            if (stage === 'before')
                hasBefore = true;
            if (stage === 'after')
                hasAfter = true;
        }
        if (evidenceStage === 'before' && hasBefore) {
            return { ok: true, evidenceId: existing.docs[0].id, idempotent: true };
        }
        if (evidenceStage === 'after') {
            if (!hasBefore) {
                throw new https_1.HttpsError('failed-precondition', 'Önce başlangıç kanıtını yükleyin');
            }
            if (hasAfter) {
                return { ok: true, evidenceId: existing.docs[0].id, idempotent: true };
            }
        }
        if (evidenceStage === 'before' && a.startedAt == null) {
            throw new https_1.HttpsError('failed-precondition', 'Kanıt yüklemeden önce işe başlamalısınız');
        }
    }
    const ref = db()
        .collection('teamProjects')
        .doc(teamProjectId)
        .collection('evidence')
        .doc();
    await ref.set({
        evidenceId: ref.id,
        projectId: String(project.parentJobId ?? project.projectId ?? ''),
        teamProjectId,
        milestoneId,
        workPackageId: request.data?.workPackageId ?? request.data?.workItemId ?? null,
        workItemId: request.data?.workItemId ?? request.data?.workPackageId ?? null,
        assignmentId,
        capturedByUserId: uid,
        capturedByMemberId: uid,
        evidenceType,
        evidenceStage,
        storagePath,
        downloadUrl: downloadUrl ?? (isTestMedia ? `test://media/${ref.id}` : null),
        isLiveCapture: isLiveCapture || !isTestMedia,
        isTestMedia,
        note,
        capturedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        isTestData: parseTruthy(project.isTestData),
        testRunId: project.testRunId ?? null,
    });
    return { ok: true, evidenceId: ref.id, idempotent: false };
});
exports.leaderReviewTeamAssignment = (0, https_1.onCall)({ secrets: [...notification_secrets_1.NOTIFICATION_SMS_SECRETS] }, async (request) => {
    const uid = await assertAuthed(request);
    const teamProjectId = String(request.data?.teamProjectId ?? '').trim();
    const assignmentId = String(request.data?.assignmentId ?? '').trim();
    const approve = request.data?.approve === true;
    const reason = String(request.data?.reason ?? '').trim() || null;
    const reviewNotes = String(request.data?.reviewNotes ?? '').trim() || null;
    const customerVerbalApprovalConfirmed = request.data?.customerVerbalApprovalConfirmed === true;
    const isLeaderSelfReview = request.data?.isLeaderSelfReview === true;
    const qualityChecklistRaw = request.data?.qualityChecklist;
    if (!teamProjectId || !assignmentId) {
        throw new https_1.HttpsError('invalid-argument', 'Eksik parametre');
    }
    const projectRef = db().collection('teamProjects').doc(teamProjectId);
    const projectSnap = await projectRef.get();
    if (!projectSnap.exists)
        throw new https_1.HttpsError('not-found', 'Proje bulunamadı');
    const project = projectSnap.data();
    const teamId = String(project.teamId);
    await assertTeamProjectTestRunBoundary(uid, project, request.data?.testRunId);
    await (0, team_leader_authority_1.assertTeamLeader)(teamId, uid);
    const teamSnap = await db().collection('teams').doc(teamId).get();
    const team = (teamSnap.data() ?? {});
    const teamLeaderId = (0, team_leader_authority_1.resolveTeamLeaderId)(team) ?? uid;
    const aRef = projectRef.collection('assignments').doc(assignmentId);
    const aSnap = await aRef.get();
    if (!aSnap.exists)
        throw new https_1.HttpsError('not-found', 'Atama bulunamadı');
    const a = aSnap.data();
    // Idempotent approve: already approved.
    if (approve && a.leaderApprovedAt != null) {
        return {
            ok: true,
            approve: true,
            idempotent: true,
            milestoneReady: true,
        };
    }
    if (String(a.assignmentStatus) !== 'completed') {
        throw new https_1.HttpsError('failed-precondition', 'Üye görevi henüz tamamlamadı');
    }
    const milestoneId = String(a.milestoneId);
    const assignedWorkerId = String(a.memberId ?? '');
    const selfReview = isLeaderSelfReview || (assignedWorkerId !== '' && assignedWorkerId === uid);
    if (!approve) {
        if (!reason) {
            throw new https_1.HttpsError('invalid-argument', 'Düzeltme nedeni zorunludur');
        }
        await aRef.update({
            assignmentStatus: 'in_progress',
            correctionReason: reason,
            correctionRequestedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            correctionRequestedBy: uid,
            completedAt: null,
            leaderApprovedAt: null,
            customerVerbalApprovalConfirmed: false,
            customerVerbalApprovalConfirmedAt: null,
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
        await projectRef.update({
            status: 'correction_required',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
        await projectRef.collection('milestones').doc(milestoneId).set({
            status: 'correction_required',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true });
        await createInApp({
            userId: assignedWorkerId,
            title: 'Düzeltme talebi geldi',
            body: reason,
            type: 'team_correction',
            relatedTeamProjectId: teamProjectId,
            isTestData: parseTruthy(project.isTestData),
            testRunId: project.testRunId ? String(project.testRunId) : null,
        });
        await writeAudit(teamProjectId, uid, 'leader_requested_correction', {
            assignmentId,
            reason,
        });
        return { ok: true, approve: false };
    }
    if (!customerVerbalApprovalConfirmed) {
        throw new https_1.HttpsError('failed-precondition', 'Müşteri sözlü onayı teyidi zorunludur');
    }
    // Evidence check: need before + after
    const evidence = await projectRef
        .collection('evidence')
        .where('milestoneId', '==', milestoneId)
        .get();
    const stages = new Set(evidence.docs.map((d) => String(d.data().evidenceStage)));
    if (!stages.has('before') || !stages.has('after')) {
        throw new https_1.HttpsError('failed-precondition', 'İş öncesi ve sonrası kanıt gerekli');
    }
    const evidenceIds = evidence.docs.map((d) => d.id);
    // Quality checklist: if provided, all required items must pass.
    let qualityChecklist = null;
    if (qualityChecklistRaw && typeof qualityChecklistRaw === 'object') {
        qualityChecklist = qualityChecklistRaw;
        for (const [key, val] of Object.entries(qualityChecklist)) {
            if (!val || typeof val !== 'object')
                continue;
            const item = val;
            if (item.required === false)
                continue;
            if (item.passed !== true) {
                throw new https_1.HttpsError('failed-precondition', `Kalite kontrolü başarısız: ${key}`);
            }
        }
    }
    else {
        throw new https_1.HttpsError('failed-precondition', 'Zorunlu kalite kontrolleri tamamlanmalı');
    }
    await (0, legal_acceptance_assert_1.assertLegalRequirements)({
        uid,
        actionKey: legal_acceptance_assert_1.LegalProtectedAction.teamLeaderReview,
        isTestData: parseTruthy(project.isTestData),
        testRunId: project.testRunId ? String(project.testRunId) : undefined,
        scope: {
            teamProjectId,
            assignmentId,
            milestoneId,
        },
    });
    await aRef.update({
        leaderApprovedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        leaderId: teamLeaderId,
        teamId,
        projectId: String(project.parentJobId ?? project.projectId ?? ''),
        workPackageId: String(a.workPackageId ?? a.workItemId ?? ''),
        assignedWorkerId,
        customerVerbalApprovalConfirmed: true,
        customerVerbalApprovalConfirmedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        qualityChecklist,
        evidenceRefs: evidenceIds,
        reviewNotes,
        isLeaderSelfReview: selfReview,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        ...(parseTruthy(project.isTestData)
            ? {
                isTestData: true,
                testRunId: project.testRunId ? String(project.testRunId) : null,
            }
            : {}),
    });
    const assignments = await projectRef
        .collection('assignments')
        .where('milestoneId', '==', milestoneId)
        .get();
    const allLeaderOk = assignments.docs.every((d) => {
        const data = d.data();
        const st = String(data.assignmentStatus ?? '');
        // Historical replaced/cancelled roster links must not block milestone OTP.
        if (st === 'cancelled' || st === 'replaced' || st === 'rejected') {
            return true;
        }
        if (d.id === assignmentId)
            return true;
        return st === 'completed' && data.leaderApprovedAt != null;
    });
    if (allLeaderOk) {
        const milestoneRef = projectRef.collection('milestones').doc(milestoneId);
        if (!parseTruthy(project.isTestData)) {
            const otp = await (0, job_otp_delivery_1.generateAndSendJobOtp)({
                scopeId: `${teamProjectId}_${milestoneId}`,
                customerId: String(project.customerId),
                message: (code) => `Cleanza asama onay kodunuz: ${code}. Asamayi onaylamak icin bu kodu girin.`,
            });
            await (0, job_otp_delivery_1.otpStateRef)(milestoneRef).set((0, job_otp_delivery_1.issuedOtpState)(otp), { merge: true });
        }
        await milestoneRef.update({
            status: 'waiting_customer_approval',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            otpCodeHash: (0, admin_sdk_1.adminFieldValue)().delete(),
        });
        await projectRef.update({
            status: 'milestone_customer_approval',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
        await db()
            .collection('jobs')
            .doc(String(project.parentJobId))
            .set({
            customerActionRequired: true,
            customerActionType: 'team_milestone_approval',
            activeTeamMilestoneId: milestoneId,
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true });
        await createInApp({
            userId: String(project.customerId),
            title: 'Aşama onayınızı bekliyor',
            body: 'Ekip lideri çalışmayı onayladı. OTP ile onaylayabilirsiniz.',
            type: 'team_milestone_approval',
            relatedTeamProjectId: teamProjectId,
            relatedJobId: String(project.parentJobId),
            isTestData: parseTruthy(project.isTestData),
            testRunId: project.testRunId ? String(project.testRunId) : null,
        });
        const testRunId = String(project.testRunId ?? '').trim();
        if (testRunId) {
            await db()
                .collection('testRuns')
                .doc(testRunId)
                .set({
                currentExpectedRole: 'customer',
                currentExpectedAction: 'OTP Gir / Aşamayı Onayla',
                activeTeamMilestoneId: milestoneId,
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            }, { merge: true });
        }
    }
    await writeAudit(teamProjectId, uid, 'leader_approved_assignment', {
        assignmentId,
        selfReview,
    });
    return { ok: true, approve: true, milestoneReady: allLeaderOk, idempotent: false };
});
const MILESTONE_OTP_RESEND_COOLDOWN_MS = 60 * 1000;
/** Re-sends a team milestone's OTP. Real (non-test) projects only. */
exports.resendTeamMilestoneOtp = (0, https_1.onCall)({ secrets: [...notification_secrets_1.NOTIFICATION_SMS_SECRETS] }, async (request) => {
    const uid = await assertAuthed(request);
    const teamProjectId = String(request.data?.teamProjectId ?? '').trim();
    const milestoneId = String(request.data?.milestoneId ?? '').trim();
    if (!teamProjectId || !milestoneId) {
        throw new https_1.HttpsError('invalid-argument', 'Eksik parametre');
    }
    const projectRef = db().collection('teamProjects').doc(teamProjectId);
    const projectSnap = await projectRef.get();
    if (!projectSnap.exists)
        throw new https_1.HttpsError('not-found', 'Proje bulunamadı');
    const project = projectSnap.data();
    if (String(project.customerId) !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Yalnızca müşteri kod isteyebilir');
    }
    if (parseTruthy(project.isTestData)) {
        throw new https_1.HttpsError('failed-precondition', 'Test projelerinde sabit kod kullanılır.');
    }
    const msRef = projectRef.collection('milestones').doc(milestoneId);
    const msSnap = await msRef.get();
    if (!msSnap.exists)
        throw new https_1.HttpsError('not-found', 'Aşama bulunamadı');
    const ms = msSnap.data();
    if (String(ms.status) !== 'waiting_customer_approval') {
        throw new https_1.HttpsError('failed-precondition', 'Aşama onay bekleyen durumda değil');
    }
    const otpState = (await (0, job_otp_delivery_1.otpStateRef)(msRef).get()).data() ?? {};
    const lastSentAtMs = otpState.otpLastSentAt?.toMillis?.() ?? 0;
    if (Date.now() - lastSentAtMs < MILESTONE_OTP_RESEND_COOLDOWN_MS) {
        throw new https_1.HttpsError('resource-exhausted', 'Lütfen tekrar göndermeden önce biraz bekleyin.');
    }
    const otp = await (0, job_otp_delivery_1.generateAndSendJobOtp)({
        scopeId: `${teamProjectId}_${milestoneId}`,
        customerId: uid,
        message: (code) => `Cleanza asama onay kodunuz: ${code}. Asamayi onaylamak icin bu kodu girin.`,
    });
    await (0, job_otp_delivery_1.otpStateRef)(msRef).set((0, job_otp_delivery_1.issuedOtpState)(otp), { merge: true });
    await msRef.update({
        otpCodeHash: (0, admin_sdk_1.adminFieldValue)().delete(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    return { ok: true, sendStatus: otp.sendStatus };
});
exports.customerApproveTeamMilestone = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamProjectId = String(request.data?.teamProjectId ?? '').trim();
    const milestoneId = String(request.data?.milestoneId ?? '').trim();
    const otp = String(request.data?.otp ?? '').trim();
    if (!teamProjectId || !milestoneId) {
        throw new https_1.HttpsError('invalid-argument', 'Eksik parametre');
    }
    const projectRef = db().collection('teamProjects').doc(teamProjectId);
    const projectSnap = await projectRef.get();
    if (!projectSnap.exists)
        throw new https_1.HttpsError('not-found', 'Proje bulunamadı');
    const project = projectSnap.data();
    if (String(project.customerId) !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Yalnızca müşteri onaylayabilir');
    }
    await assertTeamProjectTestRunBoundary(uid, project, request.data?.testRunId);
    const msRef = projectRef.collection('milestones').doc(milestoneId);
    const msSnap = await msRef.get();
    if (!msSnap.exists)
        throw new https_1.HttpsError('not-found', 'Aşama bulunamadı');
    const ms = msSnap.data();
    if (String(ms.status) !== 'waiting_customer_approval') {
        throw new https_1.HttpsError('failed-precondition', 'Aşama onay bekleyen durumda değil');
    }
    // Open critical issues block
    const issues = await db()
        .collection('teamProjectIssues')
        .where('teamProjectId', '==', teamProjectId)
        .where('status', 'in', ['open', 'correction_in_progress', 'admin_review'])
        .limit(5)
        .get();
    const critical = issues.docs.find((d) => {
        const p = String(d.data().priority ?? '');
        return p === 'critical' || p === 'high';
    });
    if (critical) {
        throw new https_1.HttpsError('failed-precondition', 'Açık düzeltme talebi bulunuyor');
    }
    if (ms.otpRequired !== false) {
        // Test projects keep the fixed code; real projects verify against the
        // SMS-delivered code's hash (see leaderReviewTeamAssignment, which stores
        // it server-only the moment the milestone becomes waiting_customer_approval).
        // Previously both branches of the isTestData ternary resolved to the
        // same fixed test code, so real customers were being gated by it too.
        if (parseTruthy(project.isTestData)) {
            if (otp !== TEST_OTP) {
                throw new https_1.HttpsError('invalid-argument', 'OTP kodu hatalı.');
            }
        }
        else {
            const verdict = await (0, job_otp_delivery_1.verifyStoredOtp)({
                ownerRef: msRef,
                scopeId: `${teamProjectId}_${milestoneId}`,
                code: otp,
            });
            if (verdict.outcome === 'locked') {
                throw new https_1.HttpsError('resource-exhausted', 'Onay kodu deneme limiti aşıldı. Destek ile iletişime geçin.');
            }
            if (verdict.outcome !== 'sms') {
                throw new https_1.HttpsError('invalid-argument', 'OTP kodu hatalı.');
            }
        }
    }
    const releaseKey = `${teamProjectId}_${milestoneId}_mock_release`;
    const releaseRef = db().collection('accountingEntries').doc(releaseKey);
    const existingRelease = await releaseRef.get();
    if (existingRelease.exists) {
        throw new https_1.HttpsError('already-exists', 'Bu aşama zaten serbest bırakıldı');
    }
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    await msRef.update({
        status: 'released',
        customerApprovalStatus: 'approved',
        otpVerifiedAt: now,
        approvedAt: now,
        paymentReleaseStatus: parseTruthy(project.isMockPayment)
            ? 'mock_released'
            : 'released_pending',
        releasedAt: now,
        completedAt: now,
        updatedAt: now,
    });
    await releaseRef.set({
        entryId: releaseKey,
        entityType: 'team_milestone_release',
        teamProjectId,
        milestoneId,
        parentJobId: project.parentJobId,
        teamId: project.teamId,
        providerAmount: Number(ms.providerAmount ?? 0),
        customerAmount: Number(ms.customerAmount ?? 0),
        cleanzaCommission: (0, cleanza_pricing_1.roundMoney)((Number(ms.providerAmount ?? 0) /
            Math.max(Number(project.providerProjectPrice ?? 1), 1)) *
            Number(project.cleanzaCommission ?? 0)),
        commissionVat: (0, cleanza_pricing_1.roundMoney)((Number(ms.providerAmount ?? 0) /
            Math.max(Number(project.providerProjectPrice ?? 1), 1)) *
            Number(project.commissionVat ?? 0)),
        paymentProvider: project.paymentProvider ?? 'mock',
        paymentState: project.paymentStatus,
        releaseState: parseTruthy(project.isMockPayment) ? 'mock_released' : 'pending',
        isMockPayment: parseTruthy(project.isMockPayment),
        isTestData: parseTruthy(project.isTestData),
        testRunId: project.testRunId ?? null,
        idempotencyKey: releaseKey,
        createdAt: now,
        updatedAt: now,
    });
    // Unlock dependents
    const allMs = await projectRef.collection('milestones').get();
    const completedIds = new Set();
    for (const d of allMs.docs) {
        const st = String(d.data().status);
        if (st === 'released' || st === 'completed' || st === 'approved') {
            completedIds.add(d.id);
        }
    }
    completedIds.add(milestoneId);
    const batch = db().batch();
    let unlocked = 0;
    for (const d of allMs.docs) {
        if (d.id === milestoneId)
            continue;
        const data = d.data();
        if (String(data.status) !== 'waiting_dependency')
            continue;
        const deps = Array.isArray(data.dependencyMilestoneIds)
            ? data.dependencyMilestoneIds.map(String)
            : [];
        const ok = deps.every((id) => completedIds.has(id));
        if (ok) {
            const hasMembers = Array.isArray(data.assignedMemberIds) && data.assignedMemberIds.length > 0;
            batch.update(d.ref, {
                status: hasMembers ? 'ready_to_start' : 'waiting_assignment',
                updatedAt: now,
            });
            unlocked += 1;
        }
    }
    const total = allMs.size;
    const doneCount = completedIds.size;
    const progress = total > 0 ? (0, cleanza_pricing_1.roundMoney)((doneCount / total) * 100) : 0;
    const allDone = doneCount >= total;
    batch.update(projectRef, {
        progressPercent: progress,
        currentMilestoneIndex: Math.min(doneCount, Math.max(total - 1, 0)),
        status: allDone ? 'final_customer_approval' : 'in_progress',
        updatedAt: now,
    });
    await batch.commit();
    await db()
        .collection('jobs')
        .doc(String(project.parentJobId))
        .set({
        customerActionRequired: allDone,
        customerActionType: allDone ? 'team_final_approval' : null,
        updatedAt: now,
    }, { merge: true });
    const teamSnap = await db().collection('teams').doc(String(project.teamId)).get();
    const ownerId = String(teamSnap.data()?.ownerId ?? '');
    if (ownerId) {
        await createInApp({
            userId: ownerId,
            title: allDone ? 'Final teslim onayınızı bekliyor' : 'Müşteri aşamayı onayladı',
            body: allDone
                ? 'Tüm aşamalar tamamlandı. Final onay bekleniyor.'
                : `Sıradaki aşama açıldı (${unlocked} kilit açıldı).`,
            type: 'team_milestone_customer_approved',
            relatedTeamProjectId: teamProjectId,
            isTestData: parseTruthy(project.isTestData),
            testRunId: project.testRunId ? String(project.testRunId) : null,
        });
    }
    const testRunId = String(project.testRunId ?? '').trim();
    if (testRunId) {
        await db()
            .collection('testRuns')
            .doc(testRunId)
            .set({
            currentExpectedRole: allDone ? 'customer' : 'team_member',
            currentExpectedAction: allDone
                ? 'Final Teslimi Onayla'
                : 'Sıradaki Aşama Görevini Tamamla',
            updatedAt: now,
        }, { merge: true });
    }
    await writeAudit(teamProjectId, uid, 'customer_approved_milestone', {
        milestoneId,
        unlocked,
    });
    // Phase 10: revoke operational address for assigned member + leader; one final delivery.
    const assignmentsForMs = await projectRef
        .collection('assignments')
        .where('milestoneId', '==', milestoneId)
        .get();
    const workPackageIds = new Set();
    const revokeUids = new Set();
    for (const d of assignmentsForMs.docs) {
        const data = d.data();
        const wp = String(data.workPackageId ?? data.workItemId ?? '').trim();
        if (wp)
            workPackageIds.add(wp);
        const mid = String(data.memberId ?? '').trim();
        if (mid)
            revokeUids.add(mid);
    }
    const teamSnapForRevoke = await db()
        .collection('teams')
        .doc(String(project.teamId))
        .get();
    const teamForRevoke = (teamSnapForRevoke.data() ?? {});
    const leaderUid = String(teamForRevoke.teamLeaderId ?? teamForRevoke.ownerId ?? '').trim();
    if (leaderUid)
        revokeUids.add(leaderUid);
    let finalDeliveryId = null;
    for (const wpId of workPackageIds) {
        for (const viewer of revokeUids) {
            await revokeServiceLocationViewer(wpId, viewer);
        }
        await db()
            .collection('jobs')
            .doc(wpId)
            .set({
            addressLocked: true,
            fullAddressHidden: true,
            operationalAddressRevoked: true,
            operationalAddressRevokedAt: now,
            status: 'completed',
            completedAt: now,
            updatedAt: now,
        }, { merge: true });
        finalDeliveryId = `fd_team_${teamProjectId}_${milestoneId}`;
        const fdRef = db().collection('finalDeliveries').doc(finalDeliveryId);
        const fdSnap = await fdRef.get();
        if (!fdSnap.exists) {
            await fdRef.set({
                finalDeliveryId,
                jobId: wpId,
                teamProjectId,
                milestoneId,
                customerId: String(project.customerId ?? ''),
                providerId: Array.from(revokeUids)[0] || null,
                progressPercent: 100,
                completedAt: now,
                createdAt: now,
                otpConfirmedBy: uid,
                actorUid: uid,
                isTestData: parseTruthy(project.isTestData),
                testRunId: project.testRunId ?? null,
                immutable: true,
            });
        }
    }
    return {
        ok: true,
        progressPercent: progress,
        allDone,
        unlocked,
        finalDeliveryId,
        addressRevokedUids: Array.from(revokeUids),
    };
});
exports.createTeamProjectIssue = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamProjectId = String(request.data?.teamProjectId ?? '').trim();
    const type = String(request.data?.type ?? 'correction').trim();
    const description = String(request.data?.description ?? '').trim();
    const milestoneId = String(request.data?.milestoneId ?? '').trim() || null;
    const priority = String(request.data?.priority ?? 'normal').trim();
    if (!teamProjectId || !description) {
        throw new https_1.HttpsError('invalid-argument', 'Açıklama gerekli');
    }
    const projectSnap = await db().collection('teamProjects').doc(teamProjectId).get();
    if (!projectSnap.exists)
        throw new https_1.HttpsError('not-found', 'Proje bulunamadı');
    const project = projectSnap.data();
    if (String(project.customerId) !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Yalnızca müşteri sorun bildirebilir');
    }
    const ref = db().collection('teamProjectIssues').doc();
    await ref.set({
        issueId: ref.id,
        teamProjectId,
        milestoneId,
        customerId: uid,
        teamId: project.teamId,
        type,
        description,
        mediaRefs: request.data?.mediaRefs ?? [],
        status: 'open',
        priority,
        assignedAdminId: null,
        assignedControlOperatorId: null,
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        resolvedAt: null,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        isTestData: parseTruthy(project.isTestData),
        testRunId: project.testRunId ?? null,
    });
    if (priority === 'critical' || priority === 'high') {
        await db()
            .collection('teamProjects')
            .doc(teamProjectId)
            .update({
            status: 'correction_required',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
    }
    return { ok: true, issueId: ref.id };
});
exports.finalizeTeamProject = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamProjectId = String(request.data?.teamProjectId ?? '').trim();
    if (!teamProjectId)
        throw new https_1.HttpsError('invalid-argument', 'teamProjectId gerekli');
    const projectRef = db().collection('teamProjects').doc(teamProjectId);
    const projectSnap = await projectRef.get();
    if (!projectSnap.exists)
        throw new https_1.HttpsError('not-found', 'Proje bulunamadı');
    const project = projectSnap.data();
    if (String(project.customerId) !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Yalnızca müşteri final onay verebilir');
    }
    const milestones = await projectRef.collection('milestones').get();
    for (const d of milestones.docs) {
        const st = String(d.data().status);
        if (st !== 'released' && st !== 'completed' && st !== 'approved') {
            throw new https_1.HttpsError('failed-precondition', 'Tüm aşamalar tamamlanmadan proje kapatılamaz');
        }
    }
    const openIssues = await db()
        .collection('teamProjectIssues')
        .where('teamProjectId', '==', teamProjectId)
        .where('status', 'in', ['open', 'correction_in_progress', 'admin_review'])
        .limit(1)
        .get();
    if (!openIssues.empty) {
        throw new https_1.HttpsError('failed-precondition', 'Açık sorun kaydı bulunuyor');
    }
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const parentJobId = String(project.parentJobId ?? project.projectId ?? '');
    const { progressFromCanonicalWorkPackages, markIncludedWorkPackagesCompleted, } = await Promise.resolve().then(() => __importStar(require('./project_team_integration')));
    // Final completion requires canonical work packages.
    const progress = parentJobId
        ? await progressFromCanonicalWorkPackages(parentJobId)
        : { completed: 0, total: 0, percent: 0 };
    const included = Array.isArray(project.includedWorkPackageIds)
        ? project.includedWorkPackageIds.map(String)
        : [];
    if (included.length > 0 && progress.completed < included.length) {
        // Auto-mark included packages complete only when all milestones released
        // and customer is finalizing — keeps team + canonical in sync.
        await markIncludedWorkPackagesCompleted(included);
    }
    const finalProgress = parentJobId
        ? await progressFromCanonicalWorkPackages(parentJobId)
        : { completed: 1, total: 1, percent: 100 };
    await projectRef.update({
        status: 'completed',
        progressPercent: finalProgress.percent,
        completedWorkPackageCount: finalProgress.completed,
        totalRequiredWorkPackageCount: finalProgress.total,
        completedAt: now,
        updatedAt: now,
    });
    await db()
        .collection('jobs')
        .doc(parentJobId)
        .set({
        status: 'project_completed',
        progressPercent: finalProgress.percent,
        completedWorkPackageCount: finalProgress.completed,
        totalRequiredWorkPackageCount: finalProgress.total,
        customerActionRequired: false,
        customerActionType: null,
        hasActiveCustomerFlow: false,
        completedAt: now,
        updatedAt: now,
    }, { merge: true });
    const packageId = String(project.packageId ?? '');
    if (packageId) {
        await db()
            .collection('teamProjectPackages')
            .doc(packageId)
            .set({ status: 'completed', updatedAt: now }, { merge: true });
    }
    await db()
        .collection('teams')
        .doc(String(project.teamId))
        .set({
        completedProjectCount: firestore_1.FieldValue.increment(1),
        activeProjectCount: firestore_1.FieldValue.increment(-1),
        updatedAt: now,
    }, { merge: true });
    await createInApp({
        userId: String(project.customerId),
        title: 'Projeniz tamamlandı',
        body: 'Final teslim onaylandı. Değerlendirme yapabilirsiniz.',
        type: 'team_project_completed',
        relatedTeamProjectId: teamProjectId,
        relatedJobId: String(project.parentJobId),
        isTestData: parseTruthy(project.isTestData),
        testRunId: project.testRunId ? String(project.testRunId) : null,
    });
    const testRunId = String(project.testRunId ?? '').trim();
    if (testRunId) {
        await db()
            .collection('testRuns')
            .doc(testRunId)
            .set({
            currentExpectedRole: 'customer',
            currentExpectedAction: 'Ekibi Değerlendir',
            currentStepId: 'team_project_completed',
            updatedAt: now,
        }, { merge: true });
    }
    await writeAudit(teamProjectId, uid, 'project_completed', {});
    return { ok: true, status: 'completed' };
});
exports.submitTeamProjectRating = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamProjectId = String(request.data?.teamProjectId ?? '').trim();
    const overall = Number(request.data?.overall ?? 0);
    if (!teamProjectId || overall < 1 || overall > 5) {
        throw new https_1.HttpsError('invalid-argument', 'Geçerli puan gerekli');
    }
    const projectSnap = await db().collection('teamProjects').doc(teamProjectId).get();
    if (!projectSnap.exists)
        throw new https_1.HttpsError('not-found', 'Proje bulunamadı');
    const project = projectSnap.data();
    if (String(project.customerId) !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Yetkisiz');
    }
    if (String(project.status) !== 'completed') {
        throw new https_1.HttpsError('failed-precondition', 'Proje tamamlanmadan puanlanamaz');
    }
    const ratingId = `${teamProjectId}_${uid}`;
    const ratingRef = db().collection('teamProjectRatings').doc(ratingId);
    if ((await ratingRef.get()).exists) {
        throw new https_1.HttpsError('already-exists', 'Bu proje için zaten değerlendirme var');
    }
    await ratingRef.set({
        ratingId,
        teamProjectId,
        teamId: project.teamId,
        teamLeaderId: project.teamLeaderId ??
            project.acceptedByTeamLeaderId ??
            null,
        customerId: uid,
        // Team-level rating only — do not auto-copy to provider profiles
        scope: 'team',
        overall,
        communication: Number(request.data?.communication ?? overall),
        punctuality: Number(request.data?.punctuality ?? overall),
        quality: Number(request.data?.quality ?? overall),
        cleanliness: Number(request.data?.cleanliness ?? overall),
        projectManagement: Number(request.data?.projectManagement ?? overall),
        writtenReview: String(request.data?.writtenReview ?? '').trim() || null,
        // Optional per-assignment contributions (canonical review rules only)
        memberContributions: Array.isArray(request.data?.memberContributions)
            ? request.data.memberContributions
            : [],
        isTestData: parseTruthy(project.isTestData),
        testRunId: project.testRunId ?? null,
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    // Aggregate TEAM rating only (provider individual ratings stay separate)
    const ratings = await db()
        .collection('teamProjectRatings')
        .where('teamId', '==', String(project.teamId))
        .limit(200)
        .get();
    let sum = 0;
    for (const d of ratings.docs)
        sum += Number(d.data().overall ?? 0);
    const avg = ratings.size > 0 ? (0, cleanza_pricing_1.roundMoney)(sum / ratings.size) : overall;
    await db()
        .collection('teams')
        .doc(String(project.teamId))
        .set({
        averageRating: avg,
        teamRating: avg,
        providerRatingSeparate: true,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    }, { merge: true });
    return { ok: true, averageRating: avg, teamRating: avg, scope: 'team' };
});
exports.diagnoseTeamFlow = (0, https_1.onCall)(async (request) => {
    await assertAuthed(request);
    const testRunId = String(request.data?.testRunId ?? '').trim();
    const parentJobId = String(request.data?.parentJobId ?? '').trim();
    let reason = 'Akış durumu belirlenemedi.';
    let expectedRole = 'customer';
    let expectedAction = 'Durumu Yenile';
    let parent = null;
    if (parentJobId) {
        const snap = await db().collection('jobs').doc(parentJobId).get();
        parent = snap.exists ? snap.data() : null;
    }
    else if (testRunId) {
        const snap = await db()
            .collection('jobs')
            .where('testRunId', '==', testRunId)
            .where('isTestData', '==', true)
            .limit(20)
            .get();
        for (const d of snap.docs) {
            const data = d.data();
            if (!data.parentDiscoveryJobId) {
                parent = { ...data, id: d.id };
                break;
            }
        }
    }
    if (!parent) {
        return { ok: true, reason: 'Müşteri henüz keşif projesi oluşturmadı.', expectedRole, expectedAction };
    }
    const exec = String(parent.customerExecutionModel ?? '');
    const status = String(parent.status ?? '');
    if (exec !== 'team' && status !== 'team_offer_waiting' && !status.includes('team')) {
        if (status === 'execution_model_selection_pending' || !exec) {
            reason = 'Müşteri Ekibe Devret seçeneğini seçmedi.';
            expectedAction = 'Ekibe Devret';
            return { ok: true, reason, expectedRole: 'customer', expectedAction, parentJobId: parent.id };
        }
    }
    const packageId = String(parent.teamProjectPackageId ?? '').trim();
    if (!packageId && exec === 'team') {
        reason = 'Ekip proje paketi oluşturulmadı.';
        return { ok: true, reason, expectedRole: 'customer', expectedAction: 'Durumu Yenile' };
    }
    let pkg = null;
    if (packageId) {
        const p = await db().collection('teamProjectPackages').doc(packageId).get();
        pkg = p.exists ? p.data() : null;
    }
    if (pkg && String(pkg.status) === 'open_for_team_offers') {
        const offers = await db()
            .collection('teamProjectOffers')
            .where('packageId', '==', packageId)
            .limit(5)
            .get();
        if (offers.empty) {
            reason = 'Ekip teklifi gönderilmedi.';
            return {
                ok: true,
                reason,
                expectedRole: 'team_owner',
                expectedAction: 'Ekip Proje Teklifi Gönder',
                expectedPersona: 'team_owner',
            };
        }
    }
    if (status === 'team_offer_waiting' ||
        status === 'team_offers_received' ||
        String(parent.customerActionType ?? '') === 'review_team_offers' ||
        (pkg && String(pkg.status) === 'open_for_team_offers')) {
        const submitted = await db()
            .collection('teamProjectOffers')
            .where('packageId', '==', packageId)
            .where('status', '==', 'submitted')
            .limit(1)
            .get();
        if (!submitted.empty) {
            reason = 'Müşterinin ekip teklifini incelemesi bekleniyor.';
            return {
                ok: true,
                reason,
                expectedRole: 'customer',
                expectedAction: 'Ekip Teklifini İncele',
                expectedPersona: 'customer',
                offerId: submitted.docs[0].id,
                packageId,
                parentJobId: String(parent.id ?? parentJobId),
            };
        }
    }
    const teamProjectId = String(parent.selectedTeamProjectId ?? '').trim();
    if (status === 'team_offer_accepted_payment_pending' || !teamProjectId) {
        if (status === 'team_offer_accepted_payment_pending') {
            reason = 'Proje ödemesi yapılmadı.';
            return {
                ok: true,
                reason,
                expectedRole: 'customer',
                expectedAction: 'Proje Ödemesini Yap',
            };
        }
    }
    if (teamProjectId) {
        const tp = await db().collection('teamProjects').doc(teamProjectId).get();
        if (tp.exists) {
            const project = tp.data();
            const pst = String(project.status);
            if (pst === 'payment_pending') {
                reason = 'Proje ödemesi yapılmadı.';
                return { ok: true, reason, expectedRole: 'customer', expectedAction: 'Proje Ödemesini Yap' };
            }
            const ms = await tp.ref.collection('milestones').limit(1).get();
            if (ms.empty) {
                reason = 'Milestone oluşturulmadı.';
                return { ok: true, reason, expectedRole: 'team_owner', expectedAction: 'Durumu Yenile' };
            }
            if (pst === 'planning_assignments') {
                reason = 'Ekip üyeleri atanmadı.';
                return { ok: true, reason, expectedRole: 'team_owner', expectedAction: 'Ekip Üyelerini Ata' };
            }
            if (pst === 'milestone_customer_approval') {
                reason = 'Müşteri aşama onayı bekleniyor.';
                return { ok: true, reason, expectedRole: 'customer', expectedAction: 'OTP Gir' };
            }
            if (pst === 'correction_required') {
                reason = 'Açık düzeltme talebi bulunuyor.';
                return { ok: true, reason, expectedRole: 'team_member', expectedAction: 'Düzeltmeyi Tamamla' };
            }
            if (pst === 'final_customer_approval') {
                reason = 'Final teslim onayı bekleniyor.';
                return { ok: true, reason, expectedRole: 'customer', expectedAction: 'Final Teslimi Onayla' };
            }
            if (pst === 'in_progress' || pst === 'ready_to_start') {
                reason = 'Ekip lideri onayı bekleniyor.';
                return {
                    ok: true,
                    reason,
                    expectedRole: 'team_leader',
                    expectedAction: 'Görev / Kanıt Onayla',
                };
            }
        }
    }
    return { ok: true, reason, expectedRole, expectedAction };
});
