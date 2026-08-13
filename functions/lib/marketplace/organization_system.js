"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__organizationSystemTestHooks = exports.inviteOrganizationMember = exports.createOrganization = void 0;
/**
 * Corporate organization foundation — create org + first site tree.
 * Writes are Admin SDK only; clients read via Firestore rules.
 */
const node_crypto_1 = require("node:crypto");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const legal_acceptance_assert_1 = require("../legal/legal_acceptance_assert");
const organization_membership_1 = require("./organization_membership");
const market_location_management_1 = require("../admin/market_location_management");
const db = () => (0, admin_sdk_1.adminFirestore)();
const ORG_TYPES = new Set([
    'company',
    'facility',
    'public_institution',
    'other',
]);
function parseTruthy(value) {
    return value === true || value === 'true' || value === 1 || value === '1';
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
    return (snap.data() || {});
}
function ownerPermissions() {
    return (0, organization_membership_1.permissionsForRole)(organization_membership_1.ORG_ROLES.owner);
}
function defaultBudgetLimit() {
    return (0, organization_membership_1.defaultBudgetPolicy)();
}
function defaultApprovalRules() {
    return [
        {
            ruleId: 'mvp_always_approve',
            requiresApprover: true,
            minAmount: 0,
            allowedApproverRoles: [
                organization_membership_1.ORG_ROLES.approver,
                organization_membership_1.ORG_ROLES.admin,
                organization_membership_1.ORG_ROLES.owner,
            ],
        },
    ];
}
exports.createOrganization = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const user = await loadUser(uid);
    await (0, legal_acceptance_assert_1.assertLegalRequirements)({
        uid,
        actionKey: legal_acceptance_assert_1.LegalProtectedAction.corporateOnboard,
        isTestData: parseTruthy(user.isTestAccount) && parseTruthy(user.isSuperTestAccount),
        scope: {},
    });
    const idempotencyKey = String(request.data?.idempotencyKey ?? '').trim() || (0, organization_membership_1.mintHexId)('pai');
    if (!/^pai_[a-f0-9]{32}$/.test(idempotencyKey)) {
        throw new https_1.HttpsError('failed-precondition', 'İşlem kimliği doğrulanamadı.');
    }
    const organizationType = String(request.data?.organizationType ?? 'company')
        .trim();
    if (!ORG_TYPES.has(organizationType)) {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz kurum tipi');
    }
    const displayName = String(request.data?.displayName ?? '').trim();
    const legalName = String(request.data?.legalName ?? '').trim() || displayName;
    const taxNumber = String(request.data?.taxNumber ?? '').trim() || null;
    const taxOffice = String(request.data?.taxOffice ?? '').trim() || null;
    const invoiceEmail = String(request.data?.invoiceEmail ?? '').trim() || null;
    const invoiceAddress = String(request.data?.invoiceAddress ?? '').trim() || null;
    const branchName = String(request.data?.branchName ?? '').trim();
    const branchCity = String(request.data?.branchCity ?? '').trim() || null;
    const branchDistrict = String(request.data?.branchDistrict ?? '').trim() || null;
    const branchAddressLine = String(request.data?.branchAddressLine ?? '').trim() || null;
    const buildingName = String(request.data?.buildingName ?? '').trim() || null;
    const blockCode = String(request.data?.blockCode ?? '').trim() || null;
    const serviceLocationName = String(request.data?.serviceLocationName ?? '').trim();
    const serviceLocationFloor = String(request.data?.serviceLocationFloor ?? '').trim() || null;
    const serviceLocationUnit = String(request.data?.serviceLocationUnit ?? '').trim() || null;
    if (!displayName || !branchName || !serviceLocationName) {
        throw new https_1.HttpsError('invalid-argument', 'Kurum adı, şube/tesis ve hizmet konumu zorunlu');
    }
    const ownerName = String(user.publicDisplayName ??
        user.displayName ??
        user.legalFullName ??
        '').trim() || 'Yetkili Kullanıcı';
    const isTest = parseTruthy(user.isTestAccount) && parseTruthy(user.isSuperTestAccount);
    const testRunId = String(user.activeSuperTestRunId ?? '').trim() || null;
    const serviceCity = String(request.data?.serviceCity ?? branchCity ?? '').trim();
    const serviceDistrict = String(request.data?.serviceDistrict ?? branchDistrict ?? '').trim();
    if (serviceCity && serviceDistrict) {
        try {
            await (0, market_location_management_1.assertMarketLocationAllowed)({
                city: serviceCity,
                district: serviceDistrict,
                action: 'corporate_onboarding',
                environment: isTest ? 'sandbox' : 'live',
                testRunId: isTest ? testRunId ?? undefined : undefined,
            });
        }
        catch (error) {
            const message = error instanceof Error
                ? error.message
                : 'Kurumsal hizmetler bu bölgede henüz aktif değil.';
            throw new https_1.HttpsError('failed-precondition', message);
        }
    }
    const stableId = (prefix, suffix) => {
        const hash = (0, node_crypto_1.createHash)('sha256')
            .update(`${uid}|${idempotencyKey}|${suffix}`, 'utf8')
            .digest('hex')
            .slice(0, 32);
        return `${prefix}_${hash}`;
    };
    const orgRef = db()
        .collection('organizations')
        .doc(stableId('org', 'organization'));
    const memberRef = db()
        .collection('organizationMembers')
        .doc(`${uid}_${orgRef.id}`);
    const branchRef = db()
        .collection('organizationBranches')
        .doc(stableId('branch', 'branch'));
    const buildingRef = buildingName
        ? db()
            .collection('organizationBuildings')
            .doc(stableId('building', 'building'))
        : null;
    const locationRef = db()
        .collection('organizationServiceLocations')
        .doc(stableId('location', 'location'));
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    const existing = await orgRef.get();
    if (existing.exists) {
        return {
            ok: true,
            organizationId: orgRef.id,
            branchId: branchRef.id,
            buildingId: buildingRef?.id ?? null,
            serviceLocationId: locationRef.id,
            membershipId: memberRef.id,
            reused: true,
        };
    }
    const batch = db().batch();
    batch.set(orgRef, {
        organizationId: orgRef.id,
        displayName,
        name: displayName,
        legalName,
        organizationType,
        ownerUserId: uid,
        ownerId: uid,
        status: 'active',
        taxNumber,
        taxOffice,
        invoiceEmail,
        invoiceAddress,
        memberIds: [uid],
        primaryBranchId: branchRef.id,
        primaryServiceLocationId: locationRef.id,
        budgetLimit: defaultBudgetLimit(),
        budgetPolicy: (0, organization_membership_1.defaultBudgetPolicy)(),
        approvalPolicy: (0, organization_membership_1.defaultApprovalPolicy)(),
        approvalRules: defaultApprovalRules(),
        isTestData: isTest,
        testRunId,
        createdAt: now,
        updatedAt: now,
        idempotencyKey,
    });
    batch.set(memberRef, {
        membershipId: memberRef.id,
        organizationId: orgRef.id,
        orgId: orgRef.id,
        userId: uid,
        role: organization_membership_1.ORG_ROLES.owner,
        status: 'active',
        organizationName: displayName,
        orgName: displayName,
        displayName: ownerName,
        permissions: ownerPermissions(),
        actorKey: (0, organization_membership_1.actorKeyForRole)(organization_membership_1.ORG_ROLES.owner),
        isTestData: isTest,
        testRunId,
        createdAt: now,
        updatedAt: now,
    });
    batch.set(branchRef, {
        branchId: branchRef.id,
        organizationId: orgRef.id,
        displayName: branchName,
        name: branchName,
        city: branchCity,
        province: branchCity,
        district: branchDistrict,
        addressLine: branchAddressLine,
        status: 'active',
        isTestData: isTest,
        testRunId,
        createdAt: now,
        updatedAt: now,
    });
    if (buildingRef) {
        batch.set(buildingRef, {
            buildingId: buildingRef.id,
            organizationId: orgRef.id,
            branchId: branchRef.id,
            displayName: buildingName,
            name: buildingName,
            blockCode,
            status: 'active',
            isTestData: isTest,
            testRunId,
            createdAt: now,
            updatedAt: now,
        });
    }
    const fullAddress = [
        branchAddressLine,
        serviceLocationFloor ? `Kat ${serviceLocationFloor}` : null,
        serviceLocationUnit ? `Birim ${serviceLocationUnit}` : null,
        branchDistrict,
        branchCity,
    ]
        .filter(Boolean)
        .join(', ');
    batch.set(locationRef, {
        serviceLocationId: locationRef.id,
        organizationId: orgRef.id,
        branchId: branchRef.id,
        buildingId: buildingRef?.id ?? null,
        facilityId: buildingRef?.id ?? null,
        displayName: serviceLocationName,
        name: serviceLocationName,
        floor: serviceLocationFloor,
        unitLabel: serviceLocationUnit,
        city: branchCity,
        province: branchCity,
        district: branchDistrict,
        neighborhood: null,
        fullAddress: fullAddress || null,
        addressLine: branchAddressLine,
        addressNote: null,
        operatingStatus: 'active',
        allowedRequestCategories: [],
        status: 'active',
        isTestData: isTest,
        testRunId,
        createdAt: now,
        updatedAt: now,
    });
    await batch.commit();
    return {
        ok: true,
        organizationId: orgRef.id,
        branchId: branchRef.id,
        buildingId: buildingRef?.id ?? null,
        serviceLocationId: locationRef.id,
        membershipId: memberRef.id,
    };
});
const INVITABLE_ROLES = new Set([
    organization_membership_1.ORG_ROLES.admin,
    organization_membership_1.ORG_ROLES.requester,
    organization_membership_1.ORG_ROLES.approver,
    organization_membership_1.ORG_ROLES.finance,
    organization_membership_1.ORG_ROLES.viewer,
]);
/**
 * P1: real corporate team onboarding — until now the only way to become an
 * organization member was to be the user who called createOrganization (the
 * owner). Lets an existing owner/admin add another EXISTING Cleanza user
 * (looked up by their real Firebase Auth email) to the org with a role.
 * Does not create new accounts — the invited person must already have signed
 * up, matching how createOrganization only ever operates on the caller's own
 * real uid.
 */
exports.inviteOrganizationMember = (0, https_1.onCall)(async (request) => {
    const uid = await assertAuthed(request);
    const organizationId = String(request.data?.organizationId ?? '').trim();
    if (!organizationId) {
        throw new https_1.HttpsError('invalid-argument', 'organizationId gerekli');
    }
    const targetEmail = String(request.data?.email ?? '').trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@')) {
        throw new https_1.HttpsError('invalid-argument', 'Geçerli bir e-posta adresi gerekli');
    }
    const role = String(request.data?.role ?? '').trim();
    if (!INVITABLE_ROLES.has(role)) {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz rol. Geçerli roller: admin, requester, approver, finance, viewer');
    }
    const inviterSnap = await db()
        .collection('organizationMembers')
        .doc(`${uid}_${organizationId}`)
        .get();
    if (!inviterSnap.exists || String(inviterSnap.data()?.status ?? '') !== 'active') {
        throw new https_1.HttpsError('permission-denied', 'Bu kurumun üyesi değilsiniz');
    }
    const inviterPermissions = (0, organization_membership_1.permissionsForRole)(String(inviterSnap.data()?.role ?? organization_membership_1.ORG_ROLES.viewer));
    if (inviterPermissions.canManageMembers !== true) {
        throw new https_1.HttpsError('permission-denied', 'Üye ekleme yetkiniz yok');
    }
    let targetUid;
    let targetDisplayName;
    try {
        const targetUser = await (0, admin_sdk_1.adminAuth)().getUserByEmail(targetEmail);
        targetUid = targetUser.uid;
        targetDisplayName = targetUser.displayName ?? null;
    }
    catch {
        throw new https_1.HttpsError('not-found', 'Bu e-posta ile kayıtlı bir Cleanza hesabı bulunamadı. Kullanıcı önce uygulamaya kayıt olmalı.');
    }
    if (targetUid === uid) {
        throw new https_1.HttpsError('failed-precondition', 'Kendinizi davet edemezsiniz');
    }
    const memberRef = db()
        .collection('organizationMembers')
        .doc(`${targetUid}_${organizationId}`);
    const existing = await memberRef.get();
    if (existing.exists && String(existing.data()?.status ?? '') === 'active') {
        return {
            ok: true,
            membershipId: memberRef.id,
            role: String(existing.data()?.role ?? role),
            alreadyMember: true,
        };
    }
    const orgSnap = await db().collection('organizations').doc(organizationId).get();
    if (!orgSnap.exists)
        throw new https_1.HttpsError('not-found', 'Kurum bulunamadı');
    const org = (orgSnap.data() || {});
    const now = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
    await memberRef.set({
        membershipId: memberRef.id,
        organizationId,
        orgId: organizationId,
        userId: targetUid,
        role,
        status: 'active',
        organizationName: org.displayName ?? null,
        orgName: org.displayName ?? null,
        displayName: targetDisplayName ?? targetEmail,
        permissions: (0, organization_membership_1.permissionsForRole)(role),
        actorKey: (0, organization_membership_1.actorKeyForRole)(role),
        invitedBy: uid,
        isTestData: org.isTestData === true,
        testRunId: org.testRunId ?? null,
        createdAt: now,
        updatedAt: now,
    });
    await db().collection('organizationMemberInvites').add({
        organizationId,
        invitedBy: uid,
        targetUid,
        targetEmail,
        role,
        createdAt: now,
    });
    return { ok: true, membershipId: memberRef.id, role, alreadyMember: false };
});
/** Test hooks for unit verification without Firebase. */
exports.__organizationSystemTestHooks = {
    ORG_ROLES: organization_membership_1.ORG_ROLES,
    ORG_TYPES,
    ownerPermissions,
    defaultBudgetLimit,
    defaultApprovalRules,
};
