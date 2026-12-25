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
exports.createProjectExecutionModelChangeRequest = exports.repairSubmittedTeamOfferCustomerVisibility = exports.repairActiveSuperTestPackageEligibility = exports.evaluateTeamPackageEligibility = exports.transferTeamLeadership = exports.ensureSuperTestTeam = exports.acceptTeamProjectOffer = exports.submitTeamProjectOffer = exports.publishTeamProjectPackage = exports.adminReviewTeam = exports.submitTeamForReview = exports.respondTeamInvitation = exports.inviteTeamMember = exports.createTeam = void 0;
exports.publishTeamPackageFromParent = publishTeamPackageFromParent;
/**
 * Team System Part 2 — registration, invitations, eligibility,
 * package publish, structured team offers, admin review, Super Test team.
 * Field execution / milestone payment = Part 3 (not here).
 */
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-admin/firestore");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const cleanza_pricing_1 = require("../pricing/cleanza_pricing");
const finance_config_1 = require("../pricing/finance_config");
const legal_acceptance_assert_1 = require("../legal/legal_acceptance_assert");
const phone_identity_registry_1 = require("../identity/phone_identity_registry");
const team_execution_1 = require("./team_execution");
const team_leader_authority_1 = require("./team_leader_authority");
const provider_team_membership_1 = require("./provider_team_membership");
const db = () => (0, admin_sdk_1.adminFirestore)();
const TEAM_STATUS = {
    draft: 'draft',
    pendingReview: 'pending_review',
    approved: 'approved',
    rejected: 'rejected',
    suspended: 'suspended',
    archived: 'archived',
};
const MEMBER_ROLE = {
    owner: 'owner',
    manager: 'manager',
    leader: 'leader',
    member: 'member',
};
const MEMBERSHIP = {
    invited: 'invited',
    pending: 'pending',
    active: 'active',
    left: 'left',
    removed: 'removed',
};
const INVITE_STATUS = {
    pending: 'pending',
    accepted: 'accepted',
    rejected: 'rejected',
    cancelled: 'cancelled',
    expired: 'expired',
};
const PACKAGE_STATUS = {
    draft: 'draft',
    waitingEligibleTeams: 'waiting_eligible_teams',
    openForTeamOffers: 'open_for_team_offers',
    offerSelected: 'offer_selected',
    cancelled: 'cancelled',
    expired: 'expired',
};
const OFFER_STATUS = {
    draft: 'draft',
    submitted: 'submitted',
    accepted: 'accepted',
    rejected: 'rejected',
    withdrawn: 'withdrawn',
    expired: 'expired',
};
const SUPER_TEST_TEAM_NAME = 'Cleanza Süper Test Ekibi';
const MIN_APPROVED_MEMBERS = 2;
/** Legacy Super Test team actor key (kept for older docs). */
const ACTOR_TEAM = 'supertest:team';
const ACTOR_CUSTOMER = 'supertest:customer';
const ACTOR_TEAM_OWNER = 'supertest:team_owner';
function parseTruthy(value) {
    if (value === true)
        return true;
    if (typeof value === 'string') {
        const n = value.trim().toLowerCase();
        return n === 'true' || n === '1';
    }
    return false;
}
function maskPhone(phone) {
    const p = String(phone ?? '').trim();
    if (p.length < 6)
        return p || null;
    return `${p.slice(0, 4)}****${p.slice(-2)}`;
}
async function assertAuthed(request) {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    return uid;
}
async function assertAdmin(request) {
    const uid = await assertAuthed(request);
    const adminDoc = await db().collection('admins').doc(uid).get();
    if (adminDoc.exists) {
        const data = adminDoc.data();
        const role = String(data.role ?? '').toLowerCase();
        if ((role === 'admin' || role === 'owner') && parseTruthy(data.isActive)) {
            return uid;
        }
    }
    const staffDoc = await db().collection('staff').doc(uid).get();
    if (staffDoc.exists) {
        const data = staffDoc.data();
        const role = String(data.role ?? '').toLowerCase();
        if ((role === 'admin' || role === 'owner' || role === 'super_admin') &&
            (parseTruthy(data.isActive) || parseTruthy(data.active) || data.status === 'active')) {
            return uid;
        }
    }
    throw new https_1.HttpsError('permission-denied', 'Bu işlem için yönetici yetkisi gerekli');
}
async function loadUser(uid) {
    const snap = await db().collection('users').doc(uid).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Kullanıcı bulunamadı');
    return snap.data();
}
function isApprovedActiveProvider(user) {
    if (parseTruthy(user.isSuspended) || user.status === 'suspended')
        return false;
    if (user.providerStatus === 'suspended' || user.providerStatus === 'rejected') {
        return false;
    }
    const approved = parseTruthy(user.isProviderApproved) ||
        user.providerStatus === 'approved' ||
        parseTruthy(user.isProvider);
    return approved && user.isActive !== false;
}
function rolePermissions(role) {
    switch (role) {
        case MEMBER_ROLE.owner:
        case MEMBER_ROLE.manager:
        case MEMBER_ROLE.leader:
            // Canonical: Team Leader is sole operational authority.
            // Legacy owner/manager roles map to the same permissions.
            return (0, team_leader_authority_1.leaderAuthorityPermissions)();
        default:
            return (0, team_leader_authority_1.memberOnlyPermissions)();
    }
}
function memberSpecialties(user) {
    const cats = new Set();
    const services = new Set();
    const pushList = (raw, target) => {
        if (!Array.isArray(raw))
            return;
        for (const item of raw) {
            const s = String(item ?? '').trim();
            if (s)
                target.add(s);
        }
    };
    pushList(user.categoryIds, cats);
    pushList(user.serviceCategories, cats);
    pushList(user.categories, cats);
    pushList(user.tradeIds, cats);
    pushList(user.serviceIds, services);
    pushList(user.services, services);
    const docs = user.providerDocuments;
    const documentsApproved = parseTruthy(user.documentsApproved) ||
        (docs != null &&
            typeof docs === 'object' &&
            parseTruthy(docs.documentsApproved)) ||
        parseTruthy(user.isProviderApproved);
    return {
        specialtyCategoryIds: Array.from(cats),
        specialtyServiceIds: Array.from(services),
        documentsApproved,
        trainingCompleted: parseTruthy(user.trainingCompleted),
    };
}
async function writeTeamAudit(teamId, actorUid, action, details = {}) {
    await db()
        .collection('teams')
        .doc(teamId)
        .collection('auditLogs')
        .add({
        action,
        actorUid,
        details,
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
}
async function createInAppOnlyNotification(params) {
    const ref = params.idempotencyKey
        ? db().collection('notifications').doc(params.idempotencyKey)
        : db().collection('notifications').doc();
    if (params.idempotencyKey) {
        const existing = await ref.get();
        if (existing.exists)
            return 'exists';
    }
    await ref.set({
        userId: params.userId,
        eventKey: 'jobStatusChanged',
        type: params.type,
        title: params.title,
        body: params.body,
        read: false,
        readAt: null,
        relatedJobId: params.relatedJobId ?? null,
        relatedOfferId: params.relatedOfferId ?? null,
        relatedTeamId: params.relatedTeamId ?? null,
        relatedInvitationId: params.relatedInvitationId ?? null,
        relatedPackageId: params.relatedPackageId ?? null,
        customerActorKey: params.customerActorKey ?? null,
        idempotencyKey: params.idempotencyKey ?? null,
        channelResults: {
            inApp: { enabled: true, status: 'created' },
            email: { enabled: false, status: 'skipped', reason: 'team_sprint_in_app_only' },
            sms: { enabled: false, status: 'skipped', reason: 'team_sprint_in_app_only' },
        },
        isTestData: params.isTestData === true,
        testRunId: params.testRunId ?? null,
        source: 'team_system',
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    }, { merge: false });
    return 'created';
}
/** Sync parent project + package after a team offer is submitted (idempotent). */
async function syncParentAfterTeamOfferSubmitted(params) {
    const repairedFields = [];
    const parentRef = db().collection('jobs').doc(params.parentJobId);
    const packageRef = db().collection('teamProjectPackages').doc(params.packageId);
    await db().runTransaction(async (tx) => {
        const [parentSnap, pkgSnap] = await Promise.all([
            tx.get(parentRef),
            tx.get(packageRef),
        ]);
        if (!parentSnap.exists) {
            throw new https_1.HttpsError('not-found', 'Proje bulunamadı');
        }
        if (!pkgSnap.exists) {
            throw new https_1.HttpsError('not-found', 'Paket bulunamadı');
        }
        const parent = parentSnap.data();
        const pkg = pkgSnap.data();
        const parentPatch = {
            customerExecutionModel: 'team',
            executionOwnerType: 'team',
            executionModelStatus: 'selected',
            customerActionRequired: true,
            customerActionType: 'review_team_offers',
            teamDelegationStatus: 'offers_received',
            status: 'team_offers_received',
            teamProjectPackageId: params.packageId,
            activeTeamPackageId: params.packageId,
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        };
        if (parseTruthy(params.isTestData) && params.customerActorKey) {
            parentPatch.customerActorKey = params.customerActorKey;
        }
        tx.update(parentRef, parentPatch);
        repairedFields.push('customerExecutionModel', 'executionOwnerType', 'executionModelStatus', 'customerActionRequired', 'customerActionType', 'teamDelegationStatus', 'status', 'activeTeamPackageId');
        // Keep package open and pointers consistent (offerCount aligned after tx).
        const alreadyCounted = String(pkg.lastSubmittedOfferId ?? '') === params.offerId ||
            parseTruthy(pkg[`offerCounted_${params.offerId}`]);
        const pkgPatch = {
            status: PACKAGE_STATUS.openForTeamOffers,
            projectId: String(pkg.projectId ?? params.parentJobId),
            parentJobId: String(pkg.parentJobId ?? params.parentJobId),
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            lastSubmittedOfferId: params.offerId,
            [`offerCounted_${params.offerId}`]: true,
        };
        if (params.incrementOfferCount && !alreadyCounted) {
            pkgPatch.offerCount = firestore_1.FieldValue.increment(1);
            repairedFields.push('offerCount');
        }
        tx.update(packageRef, pkgPatch);
        repairedFields.push('package.status');
        void parent;
    });
    // Absolute offerCount = submitted + accepted (never invent new offers).
    const submitted = await db()
        .collection('teamProjectOffers')
        .where('packageId', '==', params.packageId)
        .get();
    const counted = submitted.docs.filter((d) => {
        const st = String(d.data().status ?? '');
        return st === OFFER_STATUS.submitted || st === OFFER_STATUS.accepted;
    }).length;
    await packageRef.update({
        offerCount: counted,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    if (!repairedFields.includes('offerCount')) {
        repairedFields.push('offerCount');
    }
    let notification = 'skipped';
    if (params.customerId) {
        const idempotencyKey = `${params.parentJobId}_${params.packageId}_${params.offerId}_team_offer_submitted`;
        notification = await createInAppOnlyNotification({
            userId: params.customerId,
            title: 'Yeni ekip teklifi aldınız',
            body: 'Projeniz için bir ekip teklifi hazırlandı.',
            type: 'team_offer_received',
            relatedJobId: params.parentJobId,
            relatedOfferId: params.offerId,
            relatedTeamId: params.teamId,
            relatedPackageId: params.packageId,
            customerActorKey: params.customerActorKey,
            isTestData: params.isTestData,
            testRunId: params.testRunId,
            idempotencyKey,
        });
    }
    if (params.testRunId && params.isTestData) {
        await db()
            .collection('testRuns')
            .doc(params.testRunId)
            .set({
            currentExpectedRole: 'customer',
            currentExpectedAction: 'Ekip Teklifini İncele',
            expectedPersona: 'customer',
            expectedAction: 'Ekip Teklifini İncele',
            activeTeamOfferId: params.offerId,
            teamProjectPackageId: params.packageId,
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true });
    }
    return { notification, repairedFields };
}
function deriveCapabilitiesFromMembers(members) {
    const categoryIds = new Set();
    const serviceIds = new Set();
    for (const m of members) {
        if (String(m.membershipStatus) !== MEMBERSHIP.active)
            continue;
        if (!parseTruthy(m.documentsApproved) && !parseTruthy(m.isTestMember))
            continue;
        for (const c of Array.isArray(m.specialtyCategoryIds) ? m.specialtyCategoryIds : []) {
            const s = String(c).trim();
            if (s)
                categoryIds.add(s);
        }
        for (const s of Array.isArray(m.specialtyServiceIds) ? m.specialtyServiceIds : []) {
            const v = String(s).trim();
            if (v)
                serviceIds.add(v);
        }
    }
    const catList = Array.from(categoryIds);
    const svcList = Array.from(serviceIds);
    return {
        categoryIds: catList,
        categoryNames: catList,
        serviceIds: svcList,
        serviceNames: svcList,
    };
}
const service_catalog_id_resolver_1 = require("../services/service_catalog_id_resolver");
function tradeCovered(trade, caps, opts) {
    if (opts?.superTestFullCoverage)
        return true;
    const canonical = (0, service_catalog_id_resolver_1.resolveCanonicalServiceId)(trade);
    const needles = new Set([trade, canonical]
        .filter(Boolean)
        .map((v) => String(v).trim().toLowerCase()));
    const hit = (v) => {
        const n = v.trim().toLowerCase();
        const c = (0, service_catalog_id_resolver_1.resolveCanonicalServiceId)(v)?.toLowerCase();
        for (const needle of needles) {
            if (!needle)
                continue;
            if (n === needle || c === needle)
                return true;
            if (c && needles.has(c))
                return true;
        }
        return false;
    };
    return (caps.categoryIds.some(hit) ||
        caps.serviceIds.some(hit) ||
        caps.names.some(hit));
}
function evaluateTeamEligibility(params) {
    const { team, members, package: pkg, hasActiveOffer } = params;
    const reasons = [];
    const missingTrades = [];
    if (String(team.status) !== TEAM_STATUS.approved) {
        reasons.push('Ekip henüz onaylı değil.');
    }
    if (!parseTruthy(team.isActive))
        reasons.push('Ekip aktif değil.');
    if (!parseTruthy(team.documentsApproved)) {
        reasons.push('Ekip belgeleri onaylı değil.');
    }
    if (String(team.status) === TEAM_STATUS.suspended) {
        reasons.push('Ekip askıya alınmış.');
    }
    if (String(pkg.status) !== PACKAGE_STATUS.openForTeamOffers) {
        reasons.push('Proje paketi ekip tekliflerine açık değil.');
    }
    if (hasActiveOffer) {
        reasons.push('Bu paket için zaten aktif bir ekip teklifiniz var.');
    }
    const capacity = Number(team.capacity ?? 3);
    const activeCount = Number(team.activeProjectCount ?? 0);
    if (activeCount >= capacity) {
        reasons.push('Ekip kapasitesi bu proje için yetersiz.');
    }
    const pkgCity = String(pkg.city ?? '').trim().toLowerCase();
    const teamCity = String(team.city ?? '').trim().toLowerCase();
    if (pkgCity && teamCity && pkgCity !== teamCity) {
        reasons.push('Ekip hizmet şehri proje ile eşleşmiyor.');
    }
    const pkgDistrict = String(pkg.district ?? '').trim().toLowerCase();
    const districts = Array.isArray(team.districts)
        ? team.districts.map((d) => String(d).trim().toLowerCase())
        : [];
    if (pkgDistrict && districts.length > 0 && !districts.includes(pkgDistrict)) {
        reasons.push('Ekip hizmet ilçesi proje ile eşleşmiyor.');
    }
    const legacyRaw = (0, service_catalog_id_resolver_1.expandRequirementTokens)([
        ...(Array.isArray(pkg.requiredTrades) ? pkg.requiredTrades : []),
        ...(pkg.teamEligibilityRequirements
            ?.requiredTrades ?? []),
    ]);
    const wpSnap = Array.isArray(pkg.workPackageSnapshot)
        ? pkg.workPackageSnapshot
        : [];
    for (const row of wpSnap) {
        for (const key of [
            'requiredTrade',
            'requiredTradeName',
            'categoryId',
            'serviceId',
            'tradeId',
        ]) {
            const v = String(row[key] ?? '').trim();
            if (v)
                legacyRaw.push(v);
        }
    }
    const fromCanonicalFields = [
        ...(Array.isArray(pkg.requiredServiceIds) ? pkg.requiredServiceIds : []),
        ...(Array.isArray(pkg.requiredCategoryIds) ? pkg.requiredCategoryIds : []),
    ];
    const requiredCanonical = Array.from(new Set([
        ...(0, service_catalog_id_resolver_1.normalizeRequirementList)(legacyRaw),
        ...(0, service_catalog_id_resolver_1.normalizeRequirementList)(fromCanonicalFields),
    ]));
    const pkgRun = String(pkg.testRunId ?? '').trim();
    const activeRun = String(params.activeSuperTestRunId ?? '').trim();
    const testRunIdMatch = Boolean(pkgRun && activeRun && pkgRun === activeRun);
    const isReusableSuperTestTeam = parseTruthy(team.reusableSuperTestTeam) ||
        parseTruthy(team.isReusableSuperTestTeam) ||
        parseTruthy(team.isSuperTestTeam);
    const superTestCapabilityException = parseTruthy(team.isTestData) &&
        isReusableSuperTestTeam &&
        parseTruthy(pkg.isTestData) &&
        testRunIdMatch;
    const caps = {
        categoryIds: [],
        serviceIds: [],
        names: [],
    };
    if (superTestCapabilityException) {
        const all = (0, service_catalog_id_resolver_1.allTeamEligibleServiceIds)();
        caps.serviceIds.push(...all);
        caps.categoryIds.push(...all);
        caps.names.push(...all);
    }
    else {
        for (const m of members) {
            const active = String(m.membershipStatus) === MEMBERSHIP.active &&
                (parseTruthy(m.documentsApproved) || parseTruthy(team.isTestData));
            if (!active)
                continue;
            for (const c of Array.isArray(m.specialtyCategoryIds) ? m.specialtyCategoryIds : []) {
                caps.categoryIds.push(String(c));
                caps.names.push(String(c));
            }
            for (const s of Array.isArray(m.specialtyServiceIds) ? m.specialtyServiceIds : []) {
                caps.serviceIds.push(String(s));
                caps.names.push(String(s));
            }
        }
        for (const c of Array.isArray(team.categoryIds) ? team.categoryIds : []) {
            caps.categoryIds.push(String(c));
            caps.names.push(String(c));
        }
        for (const s of Array.isArray(team.serviceIds) ? team.serviceIds : []) {
            caps.serviceIds.push(String(s));
            caps.names.push(String(s));
        }
        for (const n of Array.isArray(team.categoryNames) ? team.categoryNames : []) {
            caps.names.push(String(n));
        }
        for (const n of Array.isArray(team.serviceNames) ? team.serviceNames : []) {
            caps.names.push(String(n));
        }
    }
    const teamPotential = (0, service_catalog_id_resolver_1.normalizeRequirementList)([
        ...caps.categoryIds,
        ...caps.serviceIds,
        ...caps.names,
    ]);
    for (const serviceId of requiredCanonical) {
        if (!tradeCovered(serviceId, caps, {
            superTestFullCoverage: superTestCapabilityException,
        })) {
            missingTrades.push(serviceId);
            reasons.push(`Bu proje için onaylı ${(0, service_catalog_id_resolver_1.displayNameTr)(serviceId)} uzmanı eksik.`);
        }
    }
    const eligible = reasons.length === 0 && missingTrades.length === 0;
    const diagnostics = {
        packageId: String(pkg.packageId ?? ''),
        teamId: String(team.teamId ?? ''),
        packageTestRunId: pkgRun || null,
        activeSuperTestRunId: activeRun || null,
        testRunIdMatch,
        canonicalRequiredCategoryIds: requiredCanonical,
        canonicalRequiredServiceIds: requiredCanonical,
        originalLegacyAliases: legacyRaw,
        normalizedAliases: legacyRaw.map((a) => `${a}→${(0, service_catalog_id_resolver_1.resolveCanonicalServiceId)(a) ?? 'unresolved'}`),
        teamPotentialCapabilities: teamPotential,
        teamAvailableCapabilities: teamPotential,
        missingCanonicalCapabilityIds: missingTrades,
        turkishMissingCapabilityNames: missingTrades.map(service_catalog_id_resolver_1.displayNameTr),
        superTestCapabilityExceptionApplied: superTestCapabilityException,
        eligible,
    };
    return {
        eligible,
        reasons,
        missingTrades,
        diagnostics,
    };
}
/** @deprecated Use assertTeamLeader — kept as alias for call sites. */
async function assertTeamManager(teamId, uid) {
    return (0, team_leader_authority_1.assertTeamLeader)(teamId, uid);
}
exports.createTeam = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const user = await loadUser(uid);
    if (!isApprovedActiveProvider(user)) {
        throw new https_1.HttpsError('failed-precondition', 'Yalnızca onaylı aktif ustalar ekip oluşturabilir');
    }
    await (0, provider_team_membership_1.assertProviderCanAcceptAnotherMembership)(uid);
    const isSuperTestActor = parseTruthy(user.isTestAccount) && parseTruthy(user.isSuperTestAccount);
    if (!isSuperTestActor) {
        await (0, legal_acceptance_assert_1.assertLegalRequirements)({
            uid,
            actionKey: legal_acceptance_assert_1.LegalProtectedAction.teamCreate,
            isTestData: false,
        });
    }
    const teamName = String(request.data?.teamName ?? '').trim();
    const teamSummary = String(request.data?.teamSummary ?? '').trim();
    const city = String(request.data?.city ?? '').trim();
    const province = String(request.data?.province ?? city).trim() || city;
    const districts = Array.isArray(request.data?.districts)
        ? request.data.districts.map((d) => String(d).trim()).filter(Boolean)
        : [];
    const teamLogoUrl = String(request.data?.teamLogoUrl ?? '').trim() || null;
    const recruitmentStatusRaw = String(request.data?.recruitmentStatus ?? provider_team_membership_1.TeamRecruitmentStatus.recruitingBoth).trim();
    const recruitmentStatus = Object.values(provider_team_membership_1.TeamRecruitmentStatus).includes(recruitmentStatusRaw)
        ? recruitmentStatusRaw
        : provider_team_membership_1.TeamRecruitmentStatus.recruitingBoth;
    if (!teamName || !teamSummary || !city || districts.length === 0) {
        throw new https_1.HttpsError('invalid-argument', 'Ekip adı, özet, şehir ve en az bir ilçe zorunlu');
    }
    const specs = memberSpecialties(user);
    const ownerName = String(user.publicDisplayName ?? user.displayName ?? user.legalFullName ?? '').trim() ||
        'Ekip Lideri';
    const teamRef = db().collection('teams').doc();
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const perms = rolePermissions(MEMBER_ROLE.leader);
    const isSuperTestCreator = parseTruthy(user.isTestAccount) && parseTruthy(user.isSuperTestAccount);
    const runId = String(user.activeSuperTestRunId ?? '').trim() || null;
    const batch = db().batch();
    batch.set(teamRef, {
        teamId: teamRef.id,
        teamName,
        teamLogoUrl,
        teamSummary,
        ownerId: uid, // legacy read compatibility
        teamLeaderId: uid,
        leaderProviderId: uid,
        ownerName,
        status: isSuperTestCreator ? TEAM_STATUS.approved : TEAM_STATUS.draft,
        city,
        province,
        districts,
        memberIds: [uid],
        approvedMemberIds: specs.documentsApproved || isSuperTestCreator ? [uid] : [],
        leaderIds: [uid],
        managerIds: [],
        reserveMemberIds: [],
        reserveMemberCount: 0,
        serviceIds: specs.specialtyServiceIds,
        serviceNames: specs.specialtyServiceIds,
        categoryIds: specs.specialtyCategoryIds,
        categoryNames: specs.specialtyCategoryIds,
        capacity: 5, // concurrent project slots — NOT membership cap
        maxProviderMembershipsNote: provider_team_membership_1.TEAM_MEMBERSHIP_LIMIT_MESSAGE,
        recruitmentStatus,
        activeProjectCount: 0,
        completedProjectCount: 0,
        averageRating: 0,
        teamRating: 0,
        providerRatingSeparate: true,
        badges: [],
        verifiedSkills: specs.specialtyServiceIds,
        // Future compensation compatibility (unused in Phase 07)
        compensationModelVersion: 1,
        leaderSharePercent: null,
        memberSharePercent: null,
        reserveReplacementCompensationEnabled: false,
        documentsApproved: isSuperTestCreator ? true : false,
        trainingCompleted: isSuperTestCreator ? true : false,
        isVerified: isSuperTestCreator ? true : false,
        isActive: isSuperTestCreator ? true : false,
        isTestData: isSuperTestCreator,
        testRunId: runId,
        createdAt: now,
        updatedAt: now,
        ...(isSuperTestCreator
            ? {
                approvedAt: now,
                approvedBy: 'system_super_test',
            }
            : {}),
    });
    batch.set(teamRef.collection('members').doc(uid), {
        userId: uid,
        providerId: uid,
        displayName: ownerName,
        profilePhotoUrl: user.profilePhotoUrl ?? user.photoUrl ?? null,
        emailSnapshot: String(user.email ?? '').trim().toLowerCase() || null,
        phoneMasked: maskPhone(String(user.phoneNumber ?? '')),
        teamRole: MEMBER_ROLE.leader,
        rosterRole: provider_team_membership_1.MembershipRosterRole.leader,
        membershipStatus: MEMBERSHIP.active,
        specialtyCategoryIds: specs.specialtyCategoryIds,
        specialtyServiceIds: specs.specialtyServiceIds,
        specialtyTradeId: specs.specialtyServiceIds[0] ?? null,
        availabilityStatus: provider_team_membership_1.MembershipAvailability.available,
        availableDistricts: districts,
        assignmentEligible: true,
        lastAvailabilityUpdate: now,
        qualificationStatus: specs.documentsApproved ? 'approved' : 'pending',
        documentsApproved: specs.documentsApproved,
        trainingCompleted: specs.trainingCompleted,
        ...perms,
        invitedAt: now,
        joinedAt: now,
        approvedAt: specs.documentsApproved ? now : null,
        leftAt: null,
        endedAt: null,
        createdAt: now,
        updatedAt: now,
    });
    await batch.commit();
    await writeTeamAudit(teamRef.id, uid, 'team_created', { teamName, recruitmentStatus });
    return { ok: true, teamId: teamRef.id, status: TEAM_STATUS.draft };
});
exports.inviteTeamMember = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamId = String(request.data?.teamId ?? '').trim();
    const offeredRaw = String(request.data?.offeredRole ??
        request.data?.requestedRole ??
        provider_team_membership_1.MembershipRosterRole.activeMember).trim();
    const offeredRosterRole = (0, provider_team_membership_1.normalizeOfferedRosterRole)(offeredRaw);
    // Legacy teamRole field for compatibility (never invite as leader via this path)
    const requestedRole = offeredRosterRole === provider_team_membership_1.MembershipRosterRole.reserveMember
        ? MEMBER_ROLE.member
        : MEMBER_ROLE.member;
    const invitedEmail = String(request.data?.invitedEmail ?? '').trim().toLowerCase();
    const invitedPhone = String(request.data?.invitedPhone ?? '').trim();
    let invitedUserId = String(request.data?.invitedUserId ?? '').trim();
    if (!teamId)
        throw new https_1.HttpsError('invalid-argument', 'teamId gerekli');
    if (offeredRaw === MEMBER_ROLE.leader ||
        offeredRaw === MEMBER_ROLE.owner ||
        offeredRosterRole === provider_team_membership_1.MembershipRosterRole.leader) {
        throw new https_1.HttpsError('invalid-argument', 'Yeni üyeler yalnızca aktif veya yedek üye olarak davet edilebilir. Liderlik transferi ayrıdır.');
    }
    const { team } = await assertTeamManager(teamId, uid);
    const inviter = await loadUser(uid);
    if (!invitedUserId) {
        if (invitedEmail) {
            try {
                const authUser = await (0, admin_sdk_1.adminAuth)().getUserByEmail(invitedEmail);
                invitedUserId = authUser.uid;
            }
            catch {
                throw new https_1.HttpsError('not-found', 'Kullanıcı bulunamadı veya davet gönderilemedi');
            }
        }
        else if (invitedPhone) {
            const phoneSnap = await db()
                .collection('users')
                .where('phoneNumber', '==', invitedPhone)
                .limit(5)
                .get();
            // The usta's own account, never their separate buyer account (same phone).
            const invited = phoneSnap.docs.find((doc) => !(0, phone_identity_registry_1.isSeparateBuyerUid)(doc.id));
            if (!invited) {
                throw new https_1.HttpsError('not-found', 'Kullanıcı bulunamadı veya davet gönderilemedi');
            }
            invitedUserId = invited.id;
        }
        else {
            throw new https_1.HttpsError('invalid-argument', 'E-posta veya telefon gerekli');
        }
    }
    if (invitedUserId === uid || invitedUserId === String(team.ownerId)) {
        throw new https_1.HttpsError('failed-precondition', 'Ekip sahibi yeniden davet edilemez');
    }
    const memberIds = Array.isArray(team.memberIds)
        ? team.memberIds.map((x) => String(x))
        : [];
    if (memberIds.includes(invitedUserId)) {
        throw new https_1.HttpsError('failed-precondition', 'Kullanıcı zaten ekip üyesi');
    }
    const invitee = await loadUser(invitedUserId);
    if (parseTruthy(invitee.isSuspended) ||
        invitee.status === 'suspended' ||
        invitee.providerStatus === 'suspended') {
        throw new https_1.HttpsError('failed-precondition', 'Askıya alınmış hesap davet edilemez');
    }
    const dup = await db()
        .collection('teamInvitations')
        .where('teamId', '==', teamId)
        .where('invitedUserId', '==', invitedUserId)
        .where('status', '==', INVITE_STATUS.pending)
        .limit(1)
        .get();
    if (!dup.empty) {
        throw new https_1.HttpsError('already-exists', 'Bu kullanıcı için aktif davet zaten var');
    }
    const inviteRef = db().collection('teamInvitations').doc();
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 14);
    const emailSnap = String(invitee.email ?? invitedEmail ?? '').trim().toLowerCase() || null;
    await inviteRef.set({
        invitationId: inviteRef.id,
        teamId,
        teamName: String(team.teamName ?? ''),
        invitedByUserId: uid,
        invitedByName: String(inviter.publicDisplayName ?? inviter.displayName ?? '').trim() || null,
        invitedUserId,
        invitedEmail: emailSnap,
        invitedPhoneMasked: maskPhone(String(invitee.phoneNumber ?? invitedPhone)),
        requestedRole,
        offeredRole: offeredRosterRole,
        status: INVITE_STATUS.pending,
        isTestData: parseTruthy(team.isTestData),
        testRunId: team.testRunId ?? null,
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        expiresAt,
        acceptedAt: null,
        rejectedAt: null,
        cancelledAt: null,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    await createInAppOnlyNotification({
        userId: invitedUserId,
        title: 'Ekip Daveti',
        body: `"${String(team.teamName)}" ekibine davet edildiniz. Ekip Davetlerim üzerinden yanıtlayabilirsiniz.`,
        type: 'team_invitation',
        relatedTeamId: teamId,
        relatedInvitationId: inviteRef.id,
        isTestData: parseTruthy(team.isTestData),
        testRunId: team.testRunId ? String(team.testRunId) : null,
    });
    await writeTeamAudit(teamId, uid, 'member_invited', {
        invitedUserId,
        requestedRole,
        offeredRole: offeredRosterRole,
        invitationId: inviteRef.id,
    });
    return { ok: true, invitationId: inviteRef.id, offeredRole: offeredRosterRole };
});
exports.respondTeamInvitation = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const invitationId = String(request.data?.invitationId ?? '').trim();
    const accept = request.data?.accept === true;
    if (!invitationId)
        throw new https_1.HttpsError('invalid-argument', 'invitationId gerekli');
    const inviteRef = db().collection('teamInvitations').doc(invitationId);
    const inviteSnap = await inviteRef.get();
    if (!inviteSnap.exists)
        throw new https_1.HttpsError('not-found', 'Davet bulunamadı');
    const invite = inviteSnap.data();
    if (String(invite.invitedUserId) !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu davet size ait değil');
    }
    if (String(invite.status) !== INVITE_STATUS.pending) {
        throw new https_1.HttpsError('failed-precondition', 'Davet artık yanıtlanamaz');
    }
    if (!accept) {
        await inviteRef.update({
            status: INVITE_STATUS.rejected,
            rejectedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
        return { ok: true, status: INVITE_STATUS.rejected };
    }
    const teamId = String(invite.teamId);
    const teamRef = db().collection('teams').doc(teamId);
    const teamSnap = await teamRef.get();
    if (!teamSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ekip bulunamadı');
    const team = teamSnap.data();
    await (0, provider_team_membership_1.assertProviderCanAcceptAnotherMembership)(uid);
    const user = await loadUser(uid);
    const isSuperTestActor = parseTruthy(user.isTestAccount) && parseTruthy(user.isSuperTestAccount);
    const teamIsIsolatedTest = parseTruthy(team.isTestData) &&
        String(team.testRunId ?? '').trim().length > 0;
    if (!isSuperTestActor && !teamIsIsolatedTest) {
        await (0, legal_acceptance_assert_1.assertLegalRequirements)({
            uid,
            actionKey: legal_acceptance_assert_1.LegalProtectedAction.teamMembershipJoin,
            isTestData: parseTruthy(team.isTestData),
            testRunId: team.testRunId ? String(team.testRunId) : undefined,
            scope: { teamId },
        });
    }
    const specs = memberSpecialties(user);
    const rosterRole = (0, provider_team_membership_1.normalizeOfferedRosterRole)(String(invite.offeredRole ?? invite.requestedRole ?? provider_team_membership_1.MembershipRosterRole.activeMember));
    const role = String(invite.requestedRole ?? MEMBER_ROLE.member);
    const perms = rolePermissions(rosterRole === provider_team_membership_1.MembershipRosterRole.leader ? MEMBER_ROLE.leader : MEMBER_ROLE.member);
    const displayName = String(user.publicDisplayName ?? user.displayName ?? '').trim() || 'Üye';
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const districts = Array.isArray(team.districts)
        ? team.districts.map(String)
        : [];
    const batch = db().batch();
    batch.set(teamRef.collection('members').doc(uid), {
        userId: uid,
        providerId: uid,
        displayName,
        profilePhotoUrl: user.profilePhotoUrl ?? user.photoUrl ?? null,
        emailSnapshot: String(user.email ?? '').trim().toLowerCase() || null,
        phoneMasked: maskPhone(String(user.phoneNumber ?? '')),
        teamRole: role,
        rosterRole,
        membershipStatus: MEMBERSHIP.active,
        specialtyCategoryIds: specs.specialtyCategoryIds,
        specialtyServiceIds: specs.specialtyServiceIds,
        specialtyTradeId: specs.specialtyServiceIds[0] ?? null,
        availabilityStatus: provider_team_membership_1.MembershipAvailability.available,
        availableDistricts: districts,
        assignmentEligible: rosterRole === provider_team_membership_1.MembershipRosterRole.activeMember ||
            rosterRole === provider_team_membership_1.MembershipRosterRole.leader,
        lastAvailabilityUpdate: now,
        qualificationStatus: specs.documentsApproved ? 'approved' : 'pending',
        documentsApproved: specs.documentsApproved,
        trainingCompleted: specs.trainingCompleted,
        ...perms,
        invitedAt: invite.createdAt ?? now,
        joinedAt: now,
        approvedAt: specs.documentsApproved ? now : null,
        leftAt: null,
        endedAt: null,
        createdAt: now,
        updatedAt: now,
    });
    const memberPatch = {
        memberIds: firestore_1.FieldValue.arrayUnion(uid),
        updatedAt: now,
    };
    if (specs.documentsApproved) {
        memberPatch.approvedMemberIds = firestore_1.FieldValue.arrayUnion(uid);
    }
    if (role === MEMBER_ROLE.leader) {
        memberPatch.leaderIds = firestore_1.FieldValue.arrayUnion(uid);
    }
    if (role === MEMBER_ROLE.manager) {
        memberPatch.managerIds = firestore_1.FieldValue.arrayUnion(uid);
    }
    if (rosterRole === provider_team_membership_1.MembershipRosterRole.reserveMember) {
        memberPatch.reserveMemberIds = firestore_1.FieldValue.arrayUnion(uid);
        memberPatch.reserveMemberCount = firestore_1.FieldValue.increment(1);
    }
    batch.update(teamRef, memberPatch);
    batch.update(inviteRef, {
        status: INVITE_STATUS.accepted,
        acceptedAt: now,
        updatedAt: now,
    });
    await batch.commit();
    const membersSnap = await teamRef.collection('members').get();
    const members = membersSnap.docs.map((d) => d.data());
    const caps = deriveCapabilitiesFromMembers(members);
    await teamRef.update({
        ...caps,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    await writeTeamAudit(teamId, uid, 'invitation_accepted', {
        role,
        rosterRole,
    });
    const ownerId = String(team.ownerId ?? '');
    if (ownerId) {
        await createInAppOnlyNotification({
            userId: ownerId,
            title: 'Ekip Üyesi Katıldı',
            body: `${displayName} ekibe katıldı.`,
            type: 'team_member_joined',
            relatedTeamId: teamId,
            isTestData: parseTruthy(team.isTestData),
            testRunId: team.testRunId ? String(team.testRunId) : null,
        });
    }
    return { ok: true, status: INVITE_STATUS.accepted, teamId, rosterRole };
});
exports.submitTeamForReview = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamId = String(request.data?.teamId ?? '').trim();
    if (!teamId)
        throw new https_1.HttpsError('invalid-argument', 'teamId gerekli');
    const teamSnap = await db().collection('teams').doc(teamId).get();
    if (!teamSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ekip bulunamadı');
    const team = teamSnap.data();
    if (String(team.ownerId) !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Yalnızca ekip sahibi başvurabilir');
    }
    if (String(team.status) !== TEAM_STATUS.draft &&
        String(team.status) !== TEAM_STATUS.rejected) {
        throw new https_1.HttpsError('failed-precondition', 'Bu durumda başvuru gönderilemez');
    }
    const membersSnap = await db()
        .collection('teams')
        .doc(teamId)
        .collection('members')
        .get();
    const members = membersSnap.docs.map((d) => d.data());
    const approvedActive = members.filter((m) => String(m.membershipStatus) === MEMBERSHIP.active &&
        parseTruthy(m.documentsApproved));
    if (approvedActive.length < MIN_APPROVED_MEMBERS) {
        throw new https_1.HttpsError('failed-precondition', `İnceleme için en az ${MIN_APPROVED_MEMBERS} onaylı aktif üye gerekli`);
    }
    const leaders = members.filter((m) => String(m.teamRole) === MEMBER_ROLE.leader ||
        String(m.teamRole) === MEMBER_ROLE.owner);
    if (leaders.length < 1) {
        throw new https_1.HttpsError('failed-precondition', 'En az bir ekip lideri gerekli');
    }
    if (!String(team.teamName ?? '').trim() || !String(team.teamSummary ?? '').trim()) {
        throw new https_1.HttpsError('failed-precondition', 'Ekip adı ve özet zorunlu');
    }
    if (!String(team.city ?? '').trim()) {
        throw new https_1.HttpsError('failed-precondition', 'Şehir zorunlu');
    }
    const districts = Array.isArray(team.districts) ? team.districts : [];
    if (districts.length === 0) {
        throw new https_1.HttpsError('failed-precondition', 'En az bir ilçe gerekli');
    }
    const caps = deriveCapabilitiesFromMembers(members);
    await db()
        .collection('teams')
        .doc(teamId)
        .update({
        status: TEAM_STATUS.pendingReview,
        submittedForReviewAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        ...caps,
    });
    await writeTeamAudit(teamId, uid, 'submitted_for_review', {});
    return {
        ok: true,
        status: TEAM_STATUS.pendingReview,
        message: 'Ekip başvurunuz Cleanza incelemesine gönderildi.',
    };
});
exports.adminReviewTeam = (0, https_1.onCall)(async (request) => {
    const adminUid = await assertAdmin(request);
    const teamId = String(request.data?.teamId ?? '').trim();
    const action = String(request.data?.action ?? '').trim();
    const reason = String(request.data?.reason ?? '').trim() || null;
    if (!teamId || !action) {
        throw new https_1.HttpsError('invalid-argument', 'teamId ve action gerekli');
    }
    const teamRef = db().collection('teams').doc(teamId);
    const teamSnap = await teamRef.get();
    if (!teamSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ekip bulunamadı');
    const team = teamSnap.data();
    const membersSnap = await teamRef.collection('members').get();
    const members = membersSnap.docs.map((d) => d.data());
    const patch = {
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    if (action === 'approve') {
        const approvedActive = members.filter((m) => String(m.membershipStatus) === MEMBERSHIP.active &&
            parseTruthy(m.documentsApproved));
        if (approvedActive.length < MIN_APPROVED_MEMBERS && !parseTruthy(team.isTestData)) {
            throw new https_1.HttpsError('failed-precondition', 'Onay için yeterli onaylı üye yok (bireysel üye onayları otomatik geçmez)');
        }
        const hasLeader = members.some((m) => String(m.teamRole) === MEMBER_ROLE.leader ||
            String(m.teamRole) === MEMBER_ROLE.owner);
        if (!hasLeader) {
            throw new https_1.HttpsError('failed-precondition', 'En az bir lider gerekli');
        }
        const caps = deriveCapabilitiesFromMembers(members);
        Object.assign(patch, caps, {
            status: TEAM_STATUS.approved,
            isActive: true,
            isVerified: true,
            trainingCompleted: true,
            documentsApproved: true,
            approvedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            approvedBy: adminUid,
            rejectedAt: null,
            suspendedAt: null,
            suspensionReason: null,
        });
    }
    else if (action === 'reject') {
        patch.status = TEAM_STATUS.rejected;
        patch.isActive = false;
        patch.rejectedAt = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
        patch.suspensionReason = reason;
    }
    else if (action === 'suspend') {
        patch.status = TEAM_STATUS.suspended;
        patch.isActive = false;
        patch.suspendedAt = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
        patch.suspensionReason = reason ?? 'Admin tarafından askıya alındı';
    }
    else if (action === 'activate') {
        if (String(team.status) === TEAM_STATUS.approved ||
            String(team.status) === TEAM_STATUS.suspended) {
            patch.status = TEAM_STATUS.approved;
            patch.isActive = true;
            patch.suspendedAt = null;
            patch.suspensionReason = null;
        }
        else {
            throw new https_1.HttpsError('failed-precondition', 'Yalnızca onaylı/askıdaki ekipler aktifleştirilebilir');
        }
    }
    else if (action === 'request_documents') {
        patch.documentsApproved = false;
        patch.adminDocumentRequest = {
            reason,
            requestedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            requestedBy: adminUid,
        };
    }
    else {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz action');
    }
    await teamRef.update(patch);
    await writeTeamAudit(teamId, adminUid, `admin_${action}`, { reason });
    const ownerId = String(team.ownerId ?? '');
    if (ownerId) {
        await createInAppOnlyNotification({
            userId: ownerId,
            title: 'Ekip İnceleme Sonucu',
            body: action === 'approve'
                ? 'Ekibiniz onaylandı.'
                : action === 'reject'
                    ? `Ekip başvurunuz reddedildi${reason ? `: ${reason}` : '.'}`
                    : `Ekip durumu güncellendi: ${action}`,
            type: 'team_admin_review',
            relatedTeamId: teamId,
        });
    }
    return { ok: true, teamId, action, status: patch.status ?? team.status };
});
exports.publishTeamProjectPackage = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const parentJobId = String(request.data?.parentJobId ?? '').trim();
    if (!parentJobId)
        throw new https_1.HttpsError('invalid-argument', 'parentJobId gerekli');
    const parentRef = db().collection('jobs').doc(parentJobId);
    const parentSnap = await parentRef.get();
    if (!parentSnap.exists)
        throw new https_1.HttpsError('not-found', 'Proje bulunamadı');
    const parent = parentSnap.data();
    const isCustomer = String(parent.customerId ?? '') === uid;
    const user = await loadUser(uid);
    const isAdminUser = user.role === 'admin' ||
        user.role === 'staff' ||
        parseTruthy(user.isSuperTestAccount);
    if (!isCustomer && !isAdminUser) {
        throw new https_1.HttpsError('permission-denied', 'Yetkisiz');
    }
    if (String(parent.customerExecutionModel) !== 'team') {
        throw new https_1.HttpsError('failed-precondition', 'Proje ekip modunda değil');
    }
    const embedded = (parent.teamProjectPackage ?? {});
    const requiredTradesRaw = Array.isArray(embedded.requiredTrades)
        ? embedded.requiredTrades.map((t) => String(t).trim()).filter(Boolean)
        : [];
    const requiredTrades = (0, service_catalog_id_resolver_1.normalizeRequirementList)(requiredTradesRaw);
    const canonicalTrades = requiredTrades.length > 0 ? requiredTrades : requiredTradesRaw;
    if (canonicalTrades.length === 0) {
        throw new https_1.HttpsError('failed-precondition', 'Gerekli meslekler eksik');
    }
    if (!embedded.workPlanSnapshot && !parent.discoveryReport?.workPlan) {
        throw new https_1.HttpsError('failed-precondition', 'İş planı eksik');
    }
    const existingId = String(parent.teamProjectPackageId ?? embedded.packageId ?? '').trim();
    const packageRef = existingId
        ? db().collection('teamProjectPackages').doc(existingId)
        : db().collection('teamProjectPackages').doc();
    const packageId = packageRef.id;
    const address = (parent.address ?? parent.location ?? {});
    const neighborhood = String(address.neighborhood ?? parent.neighborhood ?? '').trim() || null;
    const neighborhoodMasked = neighborhood
        ? `${neighborhood.slice(0, 2)}***`
        : null;
    const payload = {
        packageId,
        parentJobId,
        projectId: parentJobId,
        customerId: String(parent.customerId ?? ''),
        customerActorKey: parent.customerActorKey ?? null,
        testRunId: parent.testRunId ?? null,
        isTestData: parseTruthy(parent.isTestData),
        city: String(parent.city ?? address.city ?? '').trim() || null,
        district: String(parent.district ?? address.district ?? '').trim() || null,
        neighborhoodMasked,
        projectTitle: String(parent.title ?? parent.serviceName ?? parent.projectTitle ?? 'Proje').trim(),
        projectSummary: String(parent.description ?? parent.summary ?? '').trim() || null,
        workPlanSnapshot: embedded.workPlanSnapshot ??
            parent.discoveryReport?.workPlan ??
            null,
        requiredTrades: canonicalTrades,
        requiredTradeIds: canonicalTrades,
        requiredCategoryIds: (0, service_catalog_id_resolver_1.normalizeRequirementList)(Array.isArray(embedded.requiredCategoryIds)
            ? embedded.requiredCategoryIds
            : canonicalTrades),
        requiredServiceIds: (0, service_catalog_id_resolver_1.normalizeRequirementList)(Array.isArray(embedded.requiredServiceIds)
            ? embedded.requiredServiceIds
            : canonicalTrades),
        requiredTradeNames: canonicalTrades.map(service_catalog_id_resolver_1.displayNameTr),
        measurements: embedded.measurements ?? null,
        riskSummary: embedded.riskSummary ?? null,
        mediaRefs: embedded.mediaRefs ?? null,
        phaseCount: Number(embedded.phaseCount ?? 0),
        estimatedScope: embedded.estimatedScope ?? null,
        teamEligibilityRequirements: embedded.teamEligibilityRequirements ?? {
            requiredTrades: canonicalTrades,
            requiredServiceIds: canonicalTrades,
            requiredCategoryIds: canonicalTrades,
            requiredTradeNames: canonicalTrades.map(service_catalog_id_resolver_1.displayNameTr),
        },
        status: PACKAGE_STATUS.openForTeamOffers,
        offerCount: Number(embedded.offerCount ?? 0),
        customerExecutionModel: 'team',
        selectedOfferId: null,
        selectedTeamId: null,
        publishedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        createdAt: embedded.createdAt ?? (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    await packageRef.set(payload, { merge: true });
    await parentRef.update({
        teamProjectPackageId: packageId,
        activeTeamPackageId: packageId,
        teamProjectPackage: {
            ...embedded,
            packageId,
            status: PACKAGE_STATUS.openForTeamOffers,
            publishedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        },
        status: 'team_offer_waiting',
        customerActionRequired: false,
        customerActionType: null,
        teamDelegationStatus: 'waiting_team_offers',
        customerExecutionModel: 'team',
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    const testRunId = String(parent.testRunId ?? '').trim();
    if (testRunId && parseTruthy(parent.isTestData)) {
        await db()
            .collection('testRuns')
            .doc(testRunId)
            .set({
            teamProjectPackageId: packageId,
            currentExpectedRole: 'team_owner',
            currentExpectedAction: 'Ekip Proje Teklifi Gönder',
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true });
    }
    return { ok: true, packageId, status: PACKAGE_STATUS.openForTeamOffers };
});
exports.submitTeamProjectOffer = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const packageId = String(request.data?.packageId ?? '').trim();
    const teamId = String(request.data?.teamId ?? '').trim();
    const providerProjectPrice = Number(request.data?.providerProjectPrice ?? 0);
    const tradeBreakdown = Array.isArray(request.data?.workPackageBreakdown)
        ? request.data.workPackageBreakdown
        : Array.isArray(request.data?.tradeBreakdown)
            ? request.data.tradeBreakdown
            : [];
    const estimatedDurationDays = Number(request.data?.estimatedDurationDays ?? 0);
    const materialIncluded = request.data?.materialIncluded === true;
    const materialNotes = String(request.data?.materialNotes ?? '').trim() || null;
    const guaranteeDays = Number(request.data?.guaranteeDays ?? 0);
    const generalNote = String(request.data?.generalNote ?? '').trim() || null;
    const milestones = Array.isArray(request.data?.milestones)
        ? request.data.milestones
        : [];
    const proposedStartRaw = request.data?.proposedStartDate;
    if (!packageId || !teamId) {
        throw new https_1.HttpsError('invalid-argument', 'packageId ve teamId gerekli');
    }
    if (!Number.isFinite(providerProjectPrice) || providerProjectPrice <= 0) {
        throw new https_1.HttpsError('invalid-argument', 'Geçerli proje bedeli gerekli');
    }
    if (!Number.isFinite(estimatedDurationDays) || estimatedDurationDays <= 0) {
        throw new https_1.HttpsError('invalid-argument', 'Süre pozitif olmalı');
    }
    const { team, member } = await assertTeamManager(teamId, uid);
    const canOffer = parseTruthy(member.canManageOffers) ||
        String(member.teamRole) === MEMBER_ROLE.owner ||
        String(member.teamRole) === MEMBER_ROLE.manager;
    if (!canOffer) {
        throw new https_1.HttpsError('permission-denied', 'Teklif gönderme yetkiniz yok');
    }
    const packageRef = db().collection('teamProjectPackages').doc(packageId);
    const packageSnap = await packageRef.get();
    if (!packageSnap.exists)
        throw new https_1.HttpsError('not-found', 'Paket bulunamadı');
    const pkg = packageSnap.data();
    const membersSnap = await db()
        .collection('teams')
        .doc(teamId)
        .collection('members')
        .get();
    const members = membersSnap.docs.map((d) => d.data());
    const existingOffers = await db()
        .collection('teamProjectOffers')
        .where('packageId', '==', packageId)
        .where('teamId', '==', teamId)
        .limit(10)
        .get();
    const hasActive = existingOffers.docs.some((d) => {
        const st = String(d.data().status);
        return st === OFFER_STATUS.submitted || st === OFFER_STATUS.accepted;
    });
    const user = await loadUser(uid);
    const eligibility = evaluateTeamEligibility({
        team,
        members,
        package: pkg,
        hasActiveOffer: hasActive,
        activeSuperTestRunId: String(user.activeSuperTestRunId ?? '').trim() || null,
    });
    if (!eligibility.eligible) {
        throw new https_1.HttpsError('failed-precondition', eligibility.reasons[0] ?? 'Ekip uygun değil');
    }
    if (parseTruthy(user.isSuperTestAccount) && !parseTruthy(pkg.isTestData)) {
        throw new https_1.HttpsError('permission-denied', 'Süper Test istisnası gerçek paketlerde kullanılamaz');
    }
    if (parseTruthy(pkg.isTestData)) {
        const runId = String(pkg.testRunId ?? '').trim();
        const activeRun = String(user.activeSuperTestRunId ?? '').trim();
        if (!runId || (activeRun && runId !== activeRun)) {
            throw new https_1.HttpsError('permission-denied', 'Test paketi aktif testRunId ile eşleşmiyor');
        }
    }
    if (tradeBreakdown.length === 0) {
        throw new https_1.HttpsError('invalid-argument', 'İş paketi kırılımı gerekli');
    }
    const candidateRoster = Array.isArray(request.data?.candidateRoster)
        ? request.data.candidateRoster
        : [];
    if (candidateRoster.length === 0 && !parseTruthy(pkg.isTestData)) {
        throw new https_1.HttpsError('failed-precondition', 'Ekip teklifi aday kadro (candidateRoster) olmadan gönderilemez');
    }
    if (candidateRoster.length > 0) {
        const hasLeader = candidateRoster.some((row) => {
            const role = String(row.projectRole ?? row.membershipRole ?? '').toLowerCase();
            return role === 'leader' || role === 'team_leader' || row.isCriticalRole === true;
        });
        if (!hasLeader && !parseTruthy(pkg.isTestData)) {
            throw new https_1.HttpsError('failed-precondition', 'Aday kadroda ekip lideri bulunmalıdır');
        }
        for (const row of candidateRoster) {
            const mid = String(row.userId ?? '').trim();
            if (!mid) {
                throw new https_1.HttpsError('invalid-argument', 'Aday kadro userId eksik');
            }
            const m = members.find((x) => String(x.userId) === mid);
            if (!m || String(m.membershipStatus) !== MEMBERSHIP.active) {
                throw new https_1.HttpsError('failed-precondition', 'Aday kadro üyesi aktif ekip üyesi değil');
            }
            if (String(row.conflictStatus ?? '') === 'conflict') {
                throw new https_1.HttpsError('failed-precondition', 'Aday kadroda görev çakışması olan üye var');
            }
        }
    }
    const includedIds = Array.isArray(pkg.includedWorkPackageIds)
        ? pkg.includedWorkPackageIds.map((id) => String(id).trim()).filter(Boolean)
        : [];
    const wpSnap = Array.isArray(pkg.workPackageSnapshot)
        ? pkg.workPackageSnapshot
        : [];
    // Super Test / legacy: expand trade-only rows onto canonical work packages.
    if (includedIds.length > 0 &&
        tradeBreakdown.every((r) => !String(r.workPackageId ?? '').trim())) {
        if (parseTruthy(pkg.isTestData) || parseTruthy(team.isTestData)) {
            const total = providerProjectPrice;
            const n = includedIds.length;
            const per = n > 0 ? (0, cleanza_pricing_1.roundMoney)(total / n) : 0;
            let allocated = 0;
            for (let i = 0; i < includedIds.length; i++) {
                const snap = wpSnap.find((w) => String(w.workPackageId) === includedIds[i]);
                const isLast = i === includedIds.length - 1;
                const price = isLast ? (0, cleanza_pricing_1.roundMoney)(total - allocated) : per;
                allocated += price;
                tradeBreakdown[i] = {
                    ...(tradeBreakdown[i] ?? {}),
                    workPackageId: includedIds[i],
                    title: String(snap?.title ?? tradeBreakdown[i]?.title ?? `Paket ${i + 1}`),
                    providerPrice: price,
                    phaseId: snap?.phaseId ?? null,
                    categoryId: snap?.categoryId ?? null,
                    serviceId: snap?.serviceId ?? null,
                    scopeSummary: snap?.scopeSummary ?? null,
                };
            }
            // Drop extra legacy rows beyond package count.
            tradeBreakdown.length = includedIds.length;
        }
    }
    const breakdownWpIds = new Set();
    let breakdownSum = 0;
    for (const row of tradeBreakdown) {
        const price = Number(row.providerPrice ?? 0);
        if (!Number.isFinite(price) || price < 0) {
            throw new https_1.HttpsError('invalid-argument', 'Kırılım tutarları geçersiz');
        }
        breakdownSum += price;
        const wpId = String(row.workPackageId ?? '').trim();
        if (includedIds.length > 0) {
            if (!wpId || !includedIds.includes(wpId)) {
                throw new https_1.HttpsError('invalid-argument', 'Her kırılım satırı kanonik workPackageId içermelidir');
            }
            breakdownWpIds.add(wpId);
        }
        const title = String(row.title ?? '').trim();
        if (title && !parseTruthy(team.isTestData)) {
            const covered = tradeCovered(title, {
                categoryIds: team.categoryIds ?? [],
                serviceIds: team.serviceIds ?? [],
                names: [
                    ...(team.categoryNames ?? []),
                    ...(team.serviceNames ?? []),
                ],
            });
            if (!covered) {
                throw new https_1.HttpsError('failed-precondition', `Bu proje için ${title} uzmanı eksik.`);
            }
        }
        const assigned = Array.isArray(row.assignedQualifiedMemberIds)
            ? row.assignedQualifiedMemberIds.map((x) => String(x))
            : [];
        for (const mid of assigned) {
            const m = members.find((x) => String(x.userId) === mid);
            if (!m || String(m.membershipStatus) !== MEMBERSHIP.active) {
                throw new https_1.HttpsError('failed-precondition', 'Atanan üye aktif ve uygun değil');
            }
        }
    }
    if (includedIds.length > 0) {
        for (const id of includedIds) {
            if (!breakdownWpIds.has(id)) {
                throw new https_1.HttpsError('failed-precondition', 'Teklif tüm delege edilen iş paketlerini fiyatlandırmalıdır');
            }
        }
    }
    if (Math.abs((0, cleanza_pricing_1.roundMoney)(breakdownSum) - (0, cleanza_pricing_1.roundMoney)(providerProjectPrice)) > 0.05) {
        throw new https_1.HttpsError('failed-precondition', 'Kırılım toplamı proje bedeline eşit olmalı');
    }
    if (milestones.length > 0) {
        const pctSum = milestones.reduce((acc, m) => acc + Number(m.percentage ?? m.percent ?? 0), 0);
        if (pctSum > 0 && Math.abs(pctSum - 100) > 0.5) {
            throw new https_1.HttpsError('failed-precondition', 'Kilometre taşı yüzdeleri toplamı 100 olmalı');
        }
    }
    let proposedStartDate = null;
    if (proposedStartRaw) {
        proposedStartDate = new Date(String(proposedStartRaw));
        if (Number.isNaN(proposedStartDate.getTime())) {
            throw new https_1.HttpsError('invalid-argument', 'Başlangıç tarihi geçersiz');
        }
    }
    const finance = await (0, finance_config_1.readFinanceConfig)();
    const pricing = (0, cleanza_pricing_1.calculateCleanzaPricing)(providerProjectPrice, finance);
    // Prefer client-stable offerId so legal acceptances (pre-create) match assert.
    const clientOfferId = String(request.data?.offerId ?? request.data?.teamOfferId ?? '')
        .trim();
    const offerRef = clientOfferId
        ? db().collection('teamProjectOffers').doc(clientOfferId)
        : db().collection('teamProjectOffers').doc();
    if (clientOfferId) {
        const existingOffer = await offerRef.get();
        if (existingOffer.exists) {
            const existing = existingOffer.data();
            if (String(existing.packageId ?? '') === packageId &&
                String(existing.teamId ?? '') === teamId &&
                String(existing.createdByUserId ?? '') === uid) {
                return {
                    ok: true,
                    offerId: offerRef.id,
                    idempotent: true,
                };
            }
            throw new https_1.HttpsError('already-exists', 'Bu teklif kimliği başka bir kayıt için kullanılıyor.');
        }
    }
    const leaderIds = Array.isArray(team.leaderIds) ? team.leaderIds : [];
    const leaderId = leaderIds.length ? String(leaderIds[0]) : String(team.ownerId);
    const leaderMember = members.find((m) => String(m.userId) === leaderId);
    const parentJobIdForOffer = String(pkg.parentJobId ?? pkg.projectId ?? '');
    const projectIdForOffer = String(pkg.projectId ?? pkg.parentJobId ?? '');
    const customerIdForOffer = String(pkg.customerId ?? '');
    const isTestOffer = parseTruthy(pkg.isTestData);
    const customerActorKeyForOffer = isTestOffer
        ? String(pkg.customerActorKey ?? ACTOR_CUSTOMER)
        : String(pkg.customerActorKey ?? '').trim() || null;
    const offerDoc = {
        offerId: offerRef.id,
        packageId,
        projectId: projectIdForOffer,
        parentJobId: parentJobIdForOffer,
        teamId,
        teamNameSnapshot: String(team.teamName ?? ''),
        teamLogoSnapshot: team.teamLogoUrl ?? null,
        teamRatingSnapshot: Number(team.averageRating ?? 0),
        teamCompletedProjectCountSnapshot: Number(team.completedProjectCount ?? 0),
        teamLeaderSnapshot: leaderMember
            ? String(leaderMember.displayName ?? '')
            : String(team.ownerName ?? ''),
        customerId: customerIdForOffer,
        customerActorKey: customerActorKeyForOffer,
        teamActorKey: isTestOffer ? ACTOR_TEAM_OWNER : null,
        testRunId: pkg.testRunId ?? null,
        isTestData: isTestOffer,
        testActorKey: isTestOffer ? ACTOR_TEAM_OWNER : null,
        testActorPersona: isTestOffer ? 'team_owner' : null,
        delegationScopeType: pkg.delegationScopeType ?? 'entire_project',
        includedPhaseIds: Array.isArray(pkg.includedPhaseIds) ? pkg.includedPhaseIds : [],
        includedWorkPackageIds: Array.isArray(pkg.includedWorkPackageIds)
            ? pkg.includedWorkPackageIds
            : [],
        providerProjectPrice: pricing.providerAmount,
        cleanzaCommission: pricing.platformFeeNet,
        commissionVat: pricing.platformFeeVat,
        iyzicoFeeGross: pricing.iyzicoFeeGross,
        customerTotal: pricing.customerTotal,
        estimatedDurationDays,
        proposedStartDate,
        materialIncluded,
        materialNotes,
        guaranteeDays,
        generalNote,
        tradeBreakdown,
        workPackageBreakdown: tradeBreakdown,
        candidateRoster,
        candidateRosterStatus: candidateRoster.length > 0 ? 'submitted' : 'draft',
        candidateRosterValidatedAt: candidateRoster.length > 0 ? (0, admin_sdk_1.adminFieldValue)().serverTimestamp() : null,
        milestones,
        proposedMemberPlan: request.data?.proposedMemberPlan ?? null,
        status: OFFER_STATUS.submitted,
        createdByUserId: uid,
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        acceptedAt: null,
        rejectedAt: null,
        withdrawnAt: null,
        pricingVersion: pricing.pricingVersion,
        currency: pricing.currency,
    };
    // Pre-check duplicate before write (transaction cannot query freely).
    if (hasActive) {
        throw new https_1.HttpsError('already-exists', 'Bu paket için zaten teklif gönderildi');
    }
    await (0, legal_acceptance_assert_1.assertLegalRequirements)({
        uid,
        actionKey: legal_acceptance_assert_1.LegalProtectedAction.teamOfferSubmit,
        isTestData: isTestOffer,
        testRunId: pkg.testRunId ? String(pkg.testRunId) : undefined,
        scope: {
            teamId,
            teamOfferId: offerRef.id,
            jobId: parentJobIdForOffer || projectIdForOffer || null,
            parentJobId: parentJobIdForOffer || null,
        },
    });
    await db().runTransaction(async (tx) => {
        const freshPkg = await tx.get(packageRef);
        if (!freshPkg.exists)
            throw new https_1.HttpsError('not-found', 'Paket bulunamadı');
        const fresh = freshPkg.data();
        if (String(fresh.status) !== PACKAGE_STATUS.openForTeamOffers) {
            throw new https_1.HttpsError('failed-precondition', 'Paket teklife açık değil');
        }
        tx.set(offerRef, offerDoc);
        tx.update(packageRef, {
            offerCount: firestore_1.FieldValue.increment(1),
            lastSubmittedOfferId: offerRef.id,
            [`offerCounted_${offerRef.id}`]: true,
            projectId: String(fresh.projectId ?? projectIdForOffer),
            parentJobId: String(fresh.parentJobId ?? parentJobIdForOffer),
            status: PACKAGE_STATUS.openForTeamOffers,
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
    });
    await syncParentAfterTeamOfferSubmitted({
        parentJobId: parentJobIdForOffer,
        packageId,
        offerId: offerRef.id,
        teamId,
        customerId: customerIdForOffer,
        isTestData: isTestOffer,
        testRunId: pkg.testRunId ? String(pkg.testRunId) : null,
        customerActorKey: customerActorKeyForOffer,
        incrementOfferCount: false,
    });
    return {
        ok: true,
        offerId: offerRef.id,
        customerTotal: pricing.customerTotal,
        providerProjectPrice: pricing.providerAmount,
    };
});
exports.acceptTeamProjectOffer = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const offerId = String(request.data?.offerId ?? '').trim();
    if (!offerId)
        throw new https_1.HttpsError('invalid-argument', 'offerId gerekli');
    const offerRef = db().collection('teamProjectOffers').doc(offerId);
    const offerSnap = await offerRef.get();
    if (!offerSnap.exists)
        throw new https_1.HttpsError('not-found', 'Teklif bulunamadı');
    const offer = offerSnap.data();
    if (String(offer.customerId) !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu teklifi yalnızca müşteri kabul edebilir');
    }
    await (0, legal_acceptance_assert_1.assertLegalRequirements)({
        uid,
        actionKey: legal_acceptance_assert_1.LegalProtectedAction.customerTeamOfferAccept,
        isTestData: parseTruthy(offer.isTestData),
        testRunId: offer.testRunId ? String(offer.testRunId) : undefined,
        scope: {
            jobId: String(offer.parentJobId ?? '') || null,
            teamOfferId: offerId,
            teamId: String(offer.teamId ?? '') || null,
        },
    });
    const packageId = String(offer.packageId);
    const packageRef = db().collection('teamProjectPackages').doc(packageId);
    const packageSnap = await packageRef.get();
    if (!packageSnap.exists)
        throw new https_1.HttpsError('not-found', 'Paket bulunamadı');
    const pkg = packageSnap.data();
    const parentJobId = String(offer.parentJobId || pkg.parentJobId);
    const parentRef = db().collection('jobs').doc(parentJobId);
    const teamId = String(offer.teamId);
    const offerStatus = String(offer.status ?? '');
    // Idempotent: offer already accepted for this customer/package — do not
    // recreate teamProject / payment pointers; return current canonical state.
    if (offerStatus === OFFER_STATUS.accepted) {
        const parentSnap = await parentRef.get();
        const parent = (parentSnap.data() ?? {});
        const selectedOffer = String(pkg.selectedOfferId ?? '') === offerId ||
            String(parent.selectedTeamOfferId ?? '') === offerId;
        if (!selectedOffer) {
            throw new https_1.HttpsError('failed-precondition', 'Teklif kabul edilmiş ancak paket/proje seçimi uyuşmuyor');
        }
        let teamProjectId = null;
        try {
            teamProjectId = await (0, team_execution_1.createTeamProjectFromAcceptedOffer)({
                offerId,
                offer,
                pkg,
                parentJobId,
                teamId,
            });
        }
        catch (e) {
            console.error('TEAM_PROJECT_CREATE_FAILED_IDEMPOTENT', { offerId, error: e });
        }
        console.log('ACCEPT_TEAM_OFFER_IDEMPOTENT', {
            offerId,
            packageId,
            parentJobId,
            teamProjectId,
            uid,
        });
        return {
            ok: true,
            offerId,
            teamId,
            teamProjectId,
            status: String(parent.status ?? 'team_offer_accepted_payment_pending'),
            idempotent: true,
        };
    }
    if (offerStatus !== OFFER_STATUS.submitted) {
        throw new https_1.HttpsError('failed-precondition', `Teklif kabul edilemez durumda (${offerStatus || 'unknown'})`);
    }
    if (String(pkg.status) !== PACKAGE_STATUS.openForTeamOffers) {
        throw new https_1.HttpsError('failed-precondition', 'Paket artık açık değil');
    }
    const others = await db()
        .collection('teamProjectOffers')
        .where('packageId', '==', packageId)
        .where('status', '==', OFFER_STATUS.submitted)
        .get();
    const batch = db().batch();
    for (const doc of others.docs) {
        if (doc.id === offerId) {
            batch.update(doc.ref, {
                status: OFFER_STATUS.accepted,
                acceptedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            });
        }
        else {
            batch.update(doc.ref, {
                status: OFFER_STATUS.rejected,
                rejectedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            });
        }
    }
    batch.update(packageRef, {
        status: PACKAGE_STATUS.offerSelected,
        selectedOfferId: offerId,
        selectedTeamId: teamId,
        closedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    batch.update(parentRef, {
        projectId: parentJobId,
        customerExecutionModel: 'team',
        executionOwnerType: 'team',
        executionOwnerId: teamId,
        selectedTeamId: teamId,
        selectedTeamOfferId: offerId,
        teamDelegationStatus: 'offer_selected',
        status: 'team_offer_accepted_payment_pending',
        customerActionRequired: true,
        customerActionType: 'team_project_payment',
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    await batch.commit();
    let teamProjectId = null;
    try {
        teamProjectId = await (0, team_execution_1.createTeamProjectFromAcceptedOffer)({
            offerId,
            offer,
            pkg,
            parentJobId,
            teamId,
        });
    }
    catch (e) {
        console.error('TEAM_PROJECT_CREATE_FAILED', { offerId, error: e });
    }
    const teamSnap = await db().collection('teams').doc(teamId).get();
    const ownerId = String(teamSnap.data()?.ownerId ?? '');
    if (ownerId) {
        await createInAppOnlyNotification({
            userId: ownerId,
            title: 'Teklifiniz Kabul Edildi',
            body: 'Müşteri ekip teklifinizi seçti. Proje ödemesi bekleniyor.',
            type: 'team_offer_accepted',
            relatedJobId: parentJobId,
            relatedOfferId: offerId,
            relatedTeamId: teamId,
            isTestData: parseTruthy(offer.isTestData),
            testRunId: offer.testRunId ? String(offer.testRunId) : null,
        });
    }
    await createInAppOnlyNotification({
        userId: uid,
        title: 'Proje ödemesi bekleniyor',
        body: 'Seçtiğiniz ekip için proje ödemesini tamamlayın.',
        type: 'team_project_payment_pending',
        relatedJobId: parentJobId,
        relatedTeamId: teamId,
        isTestData: parseTruthy(offer.isTestData),
        testRunId: offer.testRunId ? String(offer.testRunId) : null,
    });
    const testRunId = String(offer.testRunId ?? pkg.testRunId ?? '').trim();
    if (testRunId && parseTruthy(offer.isTestData)) {
        await db()
            .collection('testRuns')
            .doc(testRunId)
            .set({
            currentExpectedRole: 'customer',
            currentExpectedAction: 'Proje Ödemesini Yap',
            selectedTeamOfferId: offerId,
            teamProjectId,
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true });
    }
    return {
        ok: true,
        offerId,
        teamId,
        teamProjectId,
        status: 'team_offer_accepted_payment_pending',
        idempotent: false,
    };
});
exports.ensureSuperTestTeam = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const user = await loadUser(uid);
    if (!parseTruthy(user.isTestAccount) || !parseTruthy(user.isSuperTestAccount)) {
        throw new https_1.HttpsError('permission-denied', 'Yalnızca Süper Test hesabı');
    }
    const existing = await db()
        .collection('teams')
        .where('ownerId', '==', uid)
        .where('isTestData', '==', true)
        .where('teamName', '==', SUPER_TEST_TEAM_NAME)
        .limit(1)
        .get();
    const specs = memberSpecialties(user);
    const catalogCoverage = (0, service_catalog_id_resolver_1.allTeamEligibleServiceIds)();
    const specialtyServiceIds = Array.from(new Set([...catalogCoverage, ...specs.specialtyServiceIds]));
    const specialtyCategoryIds = Array.from(new Set([...catalogCoverage, ...specs.specialtyCategoryIds]));
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const runId = String(user.activeSuperTestRunId ?? '').trim() || null;
    const perms = rolePermissions(MEMBER_ROLE.leader);
    const teamRef = existing.empty
        ? db().collection('teams').doc()
        : existing.docs[0].ref;
    const existingData = existing.empty
        ? {}
        : existing.docs[0].data();
    const leaderId = (0, team_leader_authority_1.resolveTeamLeaderId)({ ...existingData, ownerId: uid, leaderIds: [uid] }) ||
        uid;
    const teamPayload = {
        teamId: teamRef.id,
        teamName: SUPER_TEST_TEAM_NAME,
        teamLogoUrl: null,
        teamSummary: 'Süper Test için onaylı çok meslekli Cleanza test ekibi. Gerçek projelere kapalıdır.',
        ownerId: uid, // legacy read compatibility
        teamLeaderId: leaderId,
        leaderProviderId: leaderId,
        ownerName: String(user.publicDisplayName ?? 'Cleanza Süper Test'),
        status: TEAM_STATUS.approved,
        city: String(user.serviceCity ?? user.city ?? 'İzmir'),
        province: String(user.serviceCity ?? user.city ?? 'İzmir'),
        districts: Array.isArray(user.serviceDistricts) && user.serviceDistricts.length
            ? user.serviceDistricts
            : ['Konak'],
        memberIds: [uid],
        approvedMemberIds: [uid],
        leaderIds: [leaderId],
        managerIds: [],
        reserveMemberIds: [],
        reserveMemberCount: 0,
        serviceIds: specialtyServiceIds,
        serviceNames: specialtyServiceIds.map(service_catalog_id_resolver_1.displayNameTr),
        categoryIds: specialtyCategoryIds,
        categoryNames: specialtyCategoryIds.map(service_catalog_id_resolver_1.displayNameTr),
        capacity: 50,
        recruitmentStatus: provider_team_membership_1.TeamRecruitmentStatus.recruitingBoth,
        activeProjectCount: 0,
        completedProjectCount: Number(user.completedProjectCount ?? 12),
        averageRating: Number(user.averageRating ?? 4.9),
        teamRating: Number(user.averageRating ?? 4.9),
        providerRatingSeparate: true,
        badges: [],
        verifiedSkills: specialtyServiceIds,
        compensationModelVersion: 1,
        leaderSharePercent: null,
        memberSharePercent: null,
        reserveReplacementCompensationEnabled: false,
        documentsApproved: true,
        trainingCompleted: true,
        isVerified: true,
        isActive: true,
        isTestData: true,
        isSuperTestTeam: true,
        testRunId: runId,
        reusableSuperTestTeam: true,
        updatedAt: now,
        approvedAt: now,
        approvedBy: 'system_super_test',
    };
    if (existing.empty) {
        await teamRef.set({ ...teamPayload, createdAt: now });
    }
    else {
        const norm = (0, team_leader_authority_1.teamLeaderNormalizationPatch)({
            ...existingData,
            ...teamPayload,
        });
        await teamRef.set({ ...teamPayload, ...(norm ?? {}) }, { merge: true });
    }
    await teamRef.collection('members').doc(uid).set({
        userId: uid,
        providerId: uid,
        displayName: String(user.publicDisplayName ?? 'Cleanza Süper Test'),
        profilePhotoUrl: user.profilePhotoUrl ?? null,
        emailSnapshot: String(user.email ?? '').toLowerCase(),
        phoneMasked: maskPhone(String(user.phoneNumber ?? '')),
        teamRole: MEMBER_ROLE.leader,
        rosterRole: provider_team_membership_1.MembershipRosterRole.leader,
        membershipStatus: MEMBERSHIP.active,
        specialtyCategoryIds,
        specialtyServiceIds,
        specialtyTradeId: specialtyServiceIds[0] ?? null,
        availabilityStatus: provider_team_membership_1.MembershipAvailability.available,
        availableDistricts: Array.isArray(user.serviceDistricts) && user.serviceDistricts.length
            ? user.serviceDistricts
            : ['Konak'],
        assignmentEligible: true,
        lastAvailabilityUpdate: now,
        qualificationStatus: 'approved',
        documentsApproved: true,
        trainingCompleted: true,
        isTestMember: true,
        ...perms,
        joinedAt: now,
        approvedAt: now,
        updatedAt: now,
        createdAt: now,
    }, { merge: true });
    await db()
        .collection('users')
        .doc(uid)
        .set({
        activeSuperTestTeamId: teamRef.id,
        availableTestPersonas: firestore_1.FieldValue.arrayUnion('team_leader', 'team_member'),
        updatedAt: now,
    }, { merge: true });
    return {
        ok: true,
        teamId: teamRef.id,
        teamName: SUPER_TEST_TEAM_NAME,
        serviceIds: specialtyServiceIds,
        teamLeaderId: leaderId,
    };
});
exports.transferTeamLeadership = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamId = String(request.data?.teamId ?? '').trim();
    const newLeaderId = String(request.data?.newLeaderId ?? '').trim();
    if (!teamId || !newLeaderId) {
        throw new https_1.HttpsError('invalid-argument', 'teamId ve newLeaderId gerekli');
    }
    const actor = await loadUser(uid);
    const isSuperTestActor = parseTruthy(actor.isTestAccount) && parseTruthy(actor.isSuperTestAccount);
    if (!isSuperTestActor) {
        await (0, legal_acceptance_assert_1.assertLegalRequirements)({
            uid: newLeaderId,
            actionKey: legal_acceptance_assert_1.LegalProtectedAction.teamLeadershipTransfer,
            isTestData: false,
            scope: { teamId },
        });
    }
    const result = await (0, team_leader_authority_1.transferTeamLeadershipAtomic)({
        teamId,
        actorUid: uid,
        newLeaderId,
    });
    return { ok: true, ...result };
});
exports.evaluateTeamPackageEligibility = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const teamId = String(request.data?.teamId ?? '').trim();
    const packageId = String(request.data?.packageId ?? '').trim();
    if (!teamId || !packageId) {
        throw new https_1.HttpsError('invalid-argument', 'teamId ve packageId gerekli');
    }
    const teamSnap = await db().collection('teams').doc(teamId).get();
    if (!teamSnap.exists)
        throw new https_1.HttpsError('not-found', 'Ekip bulunamadı');
    const team = teamSnap.data();
    const memberIds = Array.isArray(team.memberIds) ? team.memberIds.map(String) : [];
    if (!memberIds.includes(uid) && String(team.ownerId) !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Yetkisiz');
    }
    const pkgSnap = await db().collection('teamProjectPackages').doc(packageId).get();
    if (!pkgSnap.exists)
        throw new https_1.HttpsError('not-found', 'Paket bulunamadı');
    const pkg = pkgSnap.data();
    const membersSnap = await db()
        .collection('teams')
        .doc(teamId)
        .collection('members')
        .get();
    const members = membersSnap.docs.map((d) => d.data());
    const offers = await db()
        .collection('teamProjectOffers')
        .where('packageId', '==', packageId)
        .where('teamId', '==', teamId)
        .where('status', '==', OFFER_STATUS.submitted)
        .limit(1)
        .get();
    const user = await loadUser(uid);
    return evaluateTeamEligibility({
        team,
        members,
        package: pkg,
        hasActiveOffer: !offers.empty,
        activeSuperTestRunId: String(user.activeSuperTestRunId ?? '').trim() || null,
    });
});
/**
 * Normalize active Super Test package requirement IDs without recreating the package.
 * Only mutates packages where isTestData && testRunId == activeSuperTestRunId.
 */
exports.repairActiveSuperTestPackageEligibility = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const user = await loadUser(uid);
    if (!parseTruthy(user.isTestAccount) || !parseTruthy(user.isSuperTestAccount)) {
        throw new https_1.HttpsError('permission-denied', 'Yalnızca Süper Test hesabı');
    }
    const activeRun = String(user.activeSuperTestRunId ?? '').trim();
    if (!activeRun) {
        throw new https_1.HttpsError('failed-precondition', 'activeSuperTestRunId eksik');
    }
    let packageId = String(request.data?.packageId ?? user.activeTeamPackageId ?? '').trim();
    if (!packageId) {
        const open = await db()
            .collection('teamProjectPackages')
            .where('isTestData', '==', true)
            .where('testRunId', '==', activeRun)
            .where('status', '==', PACKAGE_STATUS.openForTeamOffers)
            .limit(1)
            .get();
        if (open.empty) {
            throw new https_1.HttpsError('not-found', 'Aktif test paketi bulunamadı');
        }
        packageId = open.docs[0].id;
    }
    const pkgRef = db().collection('teamProjectPackages').doc(packageId);
    const pkgSnap = await pkgRef.get();
    if (!pkgSnap.exists)
        throw new https_1.HttpsError('not-found', 'Paket bulunamadı');
    const pkg = pkgSnap.data();
    if (!parseTruthy(pkg.isTestData)) {
        throw new https_1.HttpsError('permission-denied', 'Gerçek paketler onarılamaz');
    }
    if (String(pkg.testRunId ?? '').trim() !== activeRun) {
        throw new https_1.HttpsError('permission-denied', 'Paket testRunId aktif koşu ile eşleşmiyor');
    }
    const legacyRaw = (0, service_catalog_id_resolver_1.expandRequirementTokens)([
        ...(Array.isArray(pkg.requiredTrades) ? pkg.requiredTrades : []),
        ...(pkg.teamEligibilityRequirements
            ?.requiredTrades ?? []),
    ]);
    const wpSnap = Array.isArray(pkg.workPackageSnapshot)
        ? pkg.workPackageSnapshot
        : [];
    for (const row of wpSnap) {
        for (const key of ['requiredTrade', 'categoryId', 'serviceId', 'tradeId']) {
            const v = String(row[key] ?? '').trim();
            if (v)
                legacyRaw.push(v);
        }
    }
    const canonical = Array.from(new Set([
        ...(0, service_catalog_id_resolver_1.normalizeRequirementList)(legacyRaw),
        ...(0, service_catalog_id_resolver_1.normalizeRequirementList)((Array.isArray(pkg.requiredServiceIds) ? pkg.requiredServiceIds : [])),
        ...(0, service_catalog_id_resolver_1.normalizeRequirementList)((Array.isArray(pkg.requiredCategoryIds) ? pkg.requiredCategoryIds : [])),
    ]));
    const tradeNames = canonical.map(service_catalog_id_resolver_1.displayNameTr);
    const repairedSnapshot = wpSnap.map((row) => {
        const raw = String(row.serviceId ?? row.categoryId ?? row.requiredTrade ?? row.tradeId ?? '').trim();
        const serviceId = (0, service_catalog_id_resolver_1.resolveCanonicalServiceId)(raw) ??
            (0, service_catalog_id_resolver_1.resolveCanonicalServiceId)(String(row.requiredTradeName ?? ''));
        if (!serviceId) {
            return {
                ...row,
                migrationReviewRequired: String(row.requiredTrade ?? '').includes('demolition_removal') ||
                    parseTruthy(row.migrationReviewRequired),
            };
        }
        const titleTr = (0, service_catalog_id_resolver_1.displayNameTr)(serviceId);
        const existingTitle = String(row.title ?? '').trim();
        const looksRaw = existingTitle.includes('_') ||
            /demolition|debris|electrical|plumbing|waterproofing|tile_ceramic|screed|rough_plaster|painting|post_construction/i.test(existingTitle);
        return {
            ...row,
            serviceId,
            categoryId: serviceId,
            requiredTrade: serviceId,
            requiredTradeName: titleTr,
            title: looksRaw || !existingTitle ? titleTr : existingTitle,
            titleSnapshot: looksRaw || !existingTitle ? titleTr : existingTitle,
        };
    });
    const prevStatus = String(pkg.status ?? '');
    await pkgRef.set({
        requiredTrades: canonical,
        requiredTradeIds: canonical,
        requiredServiceIds: canonical,
        requiredCategoryIds: canonical,
        requiredTradeNames: tradeNames,
        workPackageSnapshot: repairedSnapshot,
        teamEligibilityRequirements: {
            ...(pkg.teamEligibilityRequirements ?? {}),
            requiredTrades: canonical,
            requiredServiceIds: canonical,
            requiredCategoryIds: canonical,
            requiredTradeNames: tradeNames,
        },
        status: prevStatus || PACKAGE_STATUS.openForTeamOffers,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        eligibilityNormalizedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    }, { merge: true });
    // Refresh reusable Super Test team catalog coverage inline.
    const existingTeam = await db()
        .collection('teams')
        .where('ownerId', '==', uid)
        .where('isTestData', '==', true)
        .where('teamName', '==', SUPER_TEST_TEAM_NAME)
        .limit(1)
        .get();
    let teamId = String(user.activeSuperTestTeamId ?? '').trim();
    if (!existingTeam.empty) {
        teamId = existingTeam.docs[0].id;
        const coverage = (0, service_catalog_id_resolver_1.allTeamEligibleServiceIds)();
        await existingTeam.docs[0].ref.set({
            serviceIds: coverage,
            categoryIds: coverage,
            serviceNames: coverage.map(service_catalog_id_resolver_1.displayNameTr),
            categoryNames: coverage.map(service_catalog_id_resolver_1.displayNameTr),
            reusableSuperTestTeam: true,
            isSuperTestTeam: true,
            isActive: true,
            status: TEAM_STATUS.approved,
            documentsApproved: true,
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true });
        await existingTeam.docs[0].ref.collection('members').doc(uid).set({
            specialtyServiceIds: coverage,
            specialtyCategoryIds: coverage,
            membershipStatus: MEMBERSHIP.active,
            documentsApproved: true,
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true });
    }
    let eligibility = null;
    if (teamId) {
        const teamSnap = await db().collection('teams').doc(teamId).get();
        const membersSnap = await db()
            .collection('teams')
            .doc(teamId)
            .collection('members')
            .get();
        if (teamSnap.exists) {
            const refreshed = await pkgRef.get();
            eligibility = evaluateTeamEligibility({
                team: teamSnap.data(),
                members: membersSnap.docs.map((d) => d.data()),
                package: refreshed.data(),
                hasActiveOffer: false,
                activeSuperTestRunId: activeRun,
            });
        }
    }
    return {
        ok: true,
        packageId,
        projectId: pkg.projectId ?? pkg.parentJobId ?? null,
        testRunId: activeRun,
        status: prevStatus,
        originalLegacyAliases: legacyRaw,
        canonicalRequiredServiceIds: canonical,
        requiredTradeNames: tradeNames,
        eligibility,
    };
});
/** Used by selectCustomerExecutionModel to open package collection doc. */
async function publishTeamPackageFromParent(parentJobId, parent, embedded) {
    const packageRef = db().collection('teamProjectPackages').doc();
    const address = (parent.address ?? parent.location ?? {});
    let requiredTradesRaw = Array.isArray(embedded.requiredTrades)
        ? embedded.requiredTrades.map((t) => String(t).trim()).filter(Boolean)
        : [];
    // Prefer canonical service ids; if derivation collapsed to placeholders, rebuild
    // from child work packages / discovery report trade keys.
    let requiredTradesNorm = (0, service_catalog_id_resolver_1.normalizeRequirementList)(requiredTradesRaw);
    if (requiredTradesNorm.length === 0) {
        const { loadCanonicalWorkPackages, requiredTradesFromWorkPackages, } = await Promise.resolve().then(() => __importStar(require('./project_team_integration')));
        const children = await loadCanonicalWorkPackages(parentJobId);
        requiredTradesRaw = requiredTradesFromWorkPackages(children);
        requiredTradesNorm = (0, service_catalog_id_resolver_1.normalizeRequirementList)(requiredTradesRaw);
    }
    if (requiredTradesNorm.length === 0) {
        const report = (parent.discoveryReport ?? {});
        const fromReport = [
            ...(Array.isArray(report.requiredTradeKeys)
                ? report.requiredTradeKeys
                : []),
            ...(Array.isArray(report.requiredTrades)
                ? report.requiredTrades
                : []),
            ...(Array.isArray(report.tradeKeys) ? report.tradeKeys : []),
        ]
            .map((t) => {
            if (typeof t === 'string')
                return t.trim();
            if (t && typeof t === 'object') {
                return String(t.tradeKey ??
                    t.tradeId ??
                    '').trim();
            }
            return '';
        })
            .filter(Boolean);
        requiredTradesRaw = fromReport;
        requiredTradesNorm = (0, service_catalog_id_resolver_1.normalizeRequirementList)(requiredTradesRaw);
    }
    const canonicalTrades = requiredTradesNorm.length > 0 ? requiredTradesNorm : requiredTradesRaw;
    if (canonicalTrades.length === 0) {
        throw new https_1.HttpsError('failed-precondition', 'Gerekli meslekler eksik');
    }
    const includedWorkPackageIds = Array.isArray(embedded.includedWorkPackageIds)
        ? embedded.includedWorkPackageIds.map((id) => String(id).trim()).filter(Boolean)
        : [];
    if (includedWorkPackageIds.length === 0) {
        throw new https_1.HttpsError('failed-precondition', 'Ekip paketi kanonik iş paketi ID’leri olmadan açılamaz');
    }
    const neighborhood = String(address.neighborhood ?? parent.neighborhood ?? '').trim();
    const projectTitle = String(parent.projectTitle ?? parent.title ?? parent.serviceName ?? 'Proje').trim();
    await packageRef.set({
        packageId: packageRef.id,
        projectId: parentJobId,
        parentJobId,
        discoveryReportId: embedded.discoveryReportId ?? parent.discoveryReportId ?? parentJobId,
        customerId: String(parent.customerId ?? ''),
        customerActorKey: parent.customerActorKey ?? null,
        testRunId: parent.testRunId ?? null,
        isTestData: parseTruthy(parent.isTestData),
        city: String(parent.city ?? address.city ?? '').trim() || null,
        district: String(parent.district ?? address.district ?? '').trim() || null,
        neighborhoodMasked: neighborhood ? `${neighborhood.slice(0, 2)}***` : null,
        projectTitle,
        projectSummary: String(parent.description ?? parent.projectSummary ?? '').trim() || null,
        workPlanSnapshot: embedded.workPlanSnapshot ?? null,
        workPackageSnapshot: embedded.workPackageSnapshot ?? null,
        phaseSnapshot: embedded.phaseSnapshot ?? null,
        dependencySnapshot: embedded.dependencySnapshot ?? null,
        measurementSnapshot: embedded.measurements ?? null,
        riskSnapshot: embedded.riskSummary ?? null,
        delegationScopeType: embedded.delegationScopeType ?? 'entire_project',
        includedPhaseIds: Array.isArray(embedded.teamDelegationScope)
            ? []
            : Array.isArray(embedded.teamDelegationScope?.includedPhaseIds)
                ? embedded.teamDelegationScope.includedPhaseIds
                : phaseIdsFromSnapshot(embedded.phaseSnapshot),
        includedWorkPackageIds,
        requiredTrades: canonicalTrades,
        requiredTradeIds: canonicalTrades,
        requiredCategoryIds: canonicalTrades,
        requiredServiceIds: Array.isArray(embedded.requiredServiceIds)
            ? (0, service_catalog_id_resolver_1.normalizeRequirementList)(embedded.requiredServiceIds)
            : canonicalTrades,
        requiredTradeNames: canonicalTrades.map(service_catalog_id_resolver_1.displayNameTr),
        measurements: embedded.measurements ?? null,
        riskSummary: embedded.riskSummary ?? null,
        mediaRefs: embedded.mediaRefs ?? null,
        phaseCount: Number(embedded.phaseCount ?? 0),
        estimatedScope: null,
        estimatedDuration: parent.estimatedDuration ?? null,
        teamEligibilityRequirements: embedded.teamEligibilityRequirements ?? {
            requiredTrades: canonicalTrades,
            requiredServiceIds: canonicalTrades,
            requiredCategoryIds: canonicalTrades,
            requiredTradeNames: canonicalTrades.map(service_catalog_id_resolver_1.displayNameTr),
            workPackageIds: includedWorkPackageIds,
        },
        status: PACKAGE_STATUS.openForTeamOffers,
        offerCount: 0,
        selectedOfferId: null,
        selectedTeamId: null,
        customerExecutionModel: 'team',
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        publishedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        closedAt: null,
    });
    return packageRef.id;
}
function phaseIdsFromSnapshot(snapshot) {
    if (!Array.isArray(snapshot))
        return [];
    return snapshot
        .map((row) => String(row.phaseId ?? '').trim())
        .filter(Boolean);
}
/**
 * Test-only: repair an already-submitted team offer so the customer can see it.
 * Does not create a new offer or change prices.
 */
exports.repairSubmittedTeamOfferCustomerVisibility = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const userSnap = await db().collection('users').doc(uid).get();
    const user = userSnap.data();
    if (!parseTruthy(user?.isTestAccount) || !parseTruthy(user?.isSuperTestAccount)) {
        throw new https_1.HttpsError('permission-denied', 'Bu onarım yalnızca Süper Test hesabı için kullanılabilir');
    }
    const activeRunId = String(request.data?.testRunId ??
        user?.activeSuperTestRunId ??
        '').trim();
    if (!activeRunId) {
        throw new https_1.HttpsError('failed-precondition', 'activeSuperTestRunId gerekli');
    }
    let offerId = String(request.data?.offerId ?? '').trim();
    let packageId = String(request.data?.packageId ?? '').trim();
    let projectId = String(request.data?.projectId ?? '').trim();
    let offerSnap = offerId
        ? await db().collection('teamProjectOffers').doc(offerId).get()
        : null;
    if (!offerSnap?.exists) {
        // Prefer submitted; also allow premature-accepted Super Test offers so we
        // can restore customer review without creating a new offer.
        let q = db()
            .collection('teamProjectOffers')
            .where('testRunId', '==', activeRunId)
            .where('isTestData', '==', true)
            .limit(30);
        if (packageId) {
            q = db()
                .collection('teamProjectOffers')
                .where('packageId', '==', packageId)
                .limit(20);
        }
        const found = await q.get();
        if (found.empty) {
            throw new https_1.HttpsError('not-found', 'Gönderilmiş Süper Test ekip teklifi bulunamadı');
        }
        const candidates = found.docs.filter((d) => {
            const data = d.data();
            if (String(data.testRunId ?? '') !== activeRunId)
                return false;
            if (!parseTruthy(data.isTestData))
                return false;
            if (packageId && String(data.packageId) !== packageId)
                return false;
            if (projectId) {
                const pid = String(data.projectId ?? data.parentJobId ?? '');
                if (pid && pid !== projectId)
                    return false;
            }
            const st = String(data.status ?? '');
            return st === OFFER_STATUS.submitted || st === OFFER_STATUS.accepted;
        });
        if (candidates.length === 0) {
            throw new https_1.HttpsError('not-found', 'Gönderilmiş Süper Test ekip teklifi bulunamadı');
        }
        const match = candidates.find((d) => String(d.data().status) === OFFER_STATUS.submitted) ??
            candidates[0];
        offerSnap = match;
        offerId = match.id;
    }
    const offer = offerSnap.data();
    if (!parseTruthy(offer.isTestData)) {
        throw new https_1.HttpsError('permission-denied', 'Yalnızca test teklifleri onarılabilir');
    }
    if (String(offer.testRunId ?? '').trim() !== activeRunId) {
        throw new https_1.HttpsError('failed-precondition', 'Teklif aktif Super Test koşusu ile eşleşmiyor');
    }
    packageId = String(offer.packageId ?? packageId).trim();
    projectId = String(offer.projectId ?? offer.parentJobId ?? projectId).trim();
    if (!packageId || !projectId) {
        throw new https_1.HttpsError('failed-precondition', 'Teklifte packageId/projectId eksik');
    }
    const [pkgSnap, projectSnap] = await Promise.all([
        db().collection('teamProjectPackages').doc(packageId).get(),
        db().collection('jobs').doc(projectId).get(),
    ]);
    if (!pkgSnap.exists || !projectSnap.exists) {
        throw new https_1.HttpsError('not-found', 'Paket veya proje bulunamadı');
    }
    const pkg = pkgSnap.data();
    const project = projectSnap.data();
    if (!parseTruthy(pkg.isTestData) || !parseTruthy(project.isTestData)) {
        throw new https_1.HttpsError('permission-denied', 'Yalnızca test proje/paket onarılabilir');
    }
    if (String(pkg.testRunId ?? '').trim() !== activeRunId ||
        String(project.testRunId ?? '').trim() !== activeRunId) {
        throw new https_1.HttpsError('failed-precondition', 'Proje/paket aktif Super Test koşusu ile eşleşmiyor');
    }
    const customerId = String(offer.customerId || pkg.customerId || project.customerId || uid).trim();
    const teamId = String(offer.teamId ?? '').trim();
    const repairedOfferFields = [];
    const offerPatch = {
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    if (String(offer.projectId ?? '') !== projectId) {
        offerPatch.projectId = projectId;
        repairedOfferFields.push('projectId');
    }
    if (String(offer.parentJobId ?? '') !== projectId) {
        offerPatch.parentJobId = projectId;
        repairedOfferFields.push('parentJobId');
    }
    if (String(offer.packageId ?? '') !== packageId) {
        offerPatch.packageId = packageId;
        repairedOfferFields.push('packageId');
    }
    if (String(offer.customerId ?? '') !== customerId) {
        offerPatch.customerId = customerId;
        repairedOfferFields.push('customerId');
    }
    if (String(offer.customerActorKey ?? '') !== ACTOR_CUSTOMER) {
        offerPatch.customerActorKey = ACTOR_CUSTOMER;
        repairedOfferFields.push('customerActorKey');
    }
    if (String(offer.teamActorKey ?? '') !== ACTOR_TEAM_OWNER &&
        String(offer.testActorKey ?? '') !== ACTOR_TEAM_OWNER) {
        offerPatch.teamActorKey = ACTOR_TEAM_OWNER;
        offerPatch.testActorKey = ACTOR_TEAM_OWNER;
        offerPatch.testActorPersona = 'team_owner';
        repairedOfferFields.push('teamActorKey');
    }
    if (String(offer.status) !== OFFER_STATUS.submitted) {
        offerPatch.status = OFFER_STATUS.submitted;
        repairedOfferFields.push('status');
    }
    // Clear premature accept timestamps so the offer is selectable again.
    if (offer.acceptedAt != null) {
        offerPatch.acceptedAt = (0, admin_sdk_1.adminFieldValue)().delete();
        repairedOfferFields.push('acceptedAt');
    }
    if (String(offer.testRunId ?? '') !== activeRunId) {
        offerPatch.testRunId = activeRunId;
        repairedOfferFields.push('testRunId');
    }
    offerPatch.isTestData = true;
    if (Object.keys(offerPatch).length > 1) {
        await db().collection('teamProjectOffers').doc(offerId).update(offerPatch);
    }
    // Clear premature accept/payment pointers on package + parent so Aktif İşim
    // returns to "Ekip Tekliflerini İncele" (no new offer/project/payment).
    const clearSelectionFields = [];
    const pkgClear = {
        status: PACKAGE_STATUS.openForTeamOffers,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    if (pkg.selectedOfferId != null && String(pkg.selectedOfferId) !== '') {
        pkgClear.selectedOfferId = (0, admin_sdk_1.adminFieldValue)().delete();
        clearSelectionFields.push('package.selectedOfferId');
    }
    if (pkg.selectedTeamId != null && String(pkg.selectedTeamId) !== '') {
        pkgClear.selectedTeamId = (0, admin_sdk_1.adminFieldValue)().delete();
        clearSelectionFields.push('package.selectedTeamId');
    }
    if (pkg.closedAt != null) {
        pkgClear.closedAt = (0, admin_sdk_1.adminFieldValue)().delete();
        clearSelectionFields.push('package.closedAt');
    }
    await db().collection('teamProjectPackages').doc(packageId).update(pkgClear);
    const parentClear = {
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    for (const key of [
        'selectedTeamOfferId',
        'selectedTeamId',
        'selectedTeamProjectId',
        'teamProjectId',
    ]) {
        if (project[key] != null && String(project[key]) !== '') {
            parentClear[key] = (0, admin_sdk_1.adminFieldValue)().delete();
            clearSelectionFields.push(`job.${key}`);
        }
    }
    const paySt = String(project.paymentStatus ?? '').trim();
    if (paySt === 'mock_paid' ||
        paySt === 'paid' ||
        paySt === 'pending' ||
        paySt === 'payment_pending') {
        // Only clear unpaid/mock-test payment markers — never invent a new payment.
        parentClear.paymentStatus = (0, admin_sdk_1.adminFieldValue)().delete();
        clearSelectionFields.push('job.paymentStatus');
    }
    if (Object.keys(parentClear).length > 1) {
        await db().collection('jobs').doc(projectId).update(parentClear);
    }
    const sync = await syncParentAfterTeamOfferSubmitted({
        parentJobId: projectId,
        packageId,
        offerId,
        teamId,
        customerId,
        isTestData: true,
        testRunId: activeRunId,
        customerActorKey: ACTOR_CUSTOMER,
        // Count only if this offer was never counted.
        incrementOfferCount: true,
    });
    const visible = await db()
        .collection('teamProjectOffers')
        .where('customerId', '==', customerId)
        .where('packageId', '==', packageId)
        .get();
    const customerQueryCount = visible.docs.filter((d) => {
        const data = d.data();
        return (String(data.status ?? '') === OFFER_STATUS.submitted &&
            String(data.testRunId ?? '') === activeRunId);
    }).length;
    return {
        ok: true,
        offerId,
        projectId,
        packageId,
        customerId,
        repairedFields: [
            ...repairedOfferFields,
            ...clearSelectionFields,
            ...sync.repairedFields,
        ],
        finalProjectAction: 'review_team_offers',
        finalCustomerAction: 'Ekip Teklifini İncele',
        customerQueryResultCount: customerQueryCount,
        notificationResult: sync.notification,
    };
});
/**
 * Customer requests switching away from team execution.
 * Does not silently rewrite customerExecutionModel.
 */
exports.createProjectExecutionModelChangeRequest = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const projectId = String(request.data?.projectId ?? '').trim();
    const requested = String(request.data?.requestedExecutionModel ?? '').trim();
    const reason = String(request.data?.reason ?? '').trim();
    if (!projectId)
        throw new https_1.HttpsError('invalid-argument', 'projectId gerekli');
    if (requested !== 'step_by_step') {
        throw new https_1.HttpsError('invalid-argument', 'requestedExecutionModel geçersiz');
    }
    if (reason.length < 20) {
        throw new https_1.HttpsError('invalid-argument', 'Açıklama en az 20 karakter olmalıdır');
    }
    const projectRef = db().collection('jobs').doc(projectId);
    const projectSnap = await projectRef.get();
    if (!projectSnap.exists)
        throw new https_1.HttpsError('not-found', 'Proje bulunamadı');
    const project = projectSnap.data();
    if (String(project.customerId ?? '') !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu projenin müşterisi değilsiniz');
    }
    const current = String(project.customerExecutionModel ?? '').trim() || 'team';
    if (current !== 'team') {
        throw new https_1.HttpsError('failed-precondition', 'Yalnızca ekip yönteminden değişiklik talebi oluşturulabilir');
    }
    const packageId = String(project.activeTeamPackageId ?? project.teamProjectPackageId ?? '').trim();
    const offersSnap = packageId
        ? await db()
            .collection('teamProjectOffers')
            .where('packageId', '==', packageId)
            .get()
        : null;
    const offerDocs = offersSnap?.docs ?? [];
    const existingTeamOfferIds = offerDocs.map((d) => d.id);
    const accepted = offerDocs.find((d) => String(d.data().status) === OFFER_STATUS.accepted);
    const paymentDone = String(project.paymentStatus ?? '').toLowerCase().includes('paid') ||
        String(project.paymentStatus ?? '') === 'odeme_alindi' ||
        parseTruthy(project.teamProjectPaymentReceived);
    const executionStarted = String(project.selectedTeamProjectId ?? '').trim().length > 0 ||
        String(project.status ?? '').includes('planning') ||
        String(project.status ?? '').includes('in_progress') ||
        String(project.teamDelegationStatus ?? '').includes('assignment');
    let status = 'pending';
    if (accepted || paymentDone || executionStarted) {
        status = 'review_required';
    }
    const ref = db().collection('projectExecutionModelChangeRequests').doc();
    const isTest = parseTruthy(project.isTestData);
    await ref.set({
        requestId: ref.id,
        projectId,
        customerId: uid,
        customerActorKey: project.customerActorKey ?? null,
        currentExecutionModel: current,
        requestedExecutionModel: requested,
        reason,
        status,
        existingTeamOfferIds,
        existingAcceptedOfferId: accepted?.id ?? null,
        paymentStatus: project.paymentStatus ?? null,
        packageId: packageId || null,
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        reviewedAt: null,
        approvedAt: null,
        rejectedAt: null,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        isTestData: isTest,
        testRunId: project.testRunId ?? null,
    });
    // Never silently rewrite customerExecutionModel. Offers stay as-is until
    // an approved apply step closes them as closed_due_to_execution_model_change.
    await projectRef.update({
        pendingExecutionModelChangeRequestId: ref.id,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    return {
        ok: true,
        requestId: ref.id,
        status,
        existingTeamOfferIds,
        modelChanged: false,
    };
});
