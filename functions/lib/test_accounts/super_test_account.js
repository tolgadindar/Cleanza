"use strict";
/**
 * Süper test hesabı — tek UID, çoklu persona (Auth switch yok).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.diagnoseSuperTestRun = exports.clearOwnTestAccountFlag = exports.removeLegacyTestAccounts = exports.cleanAllTestData = exports.cleanupSuperTestData = exports.resetSuperTestRun = exports.startSuperTestRun = exports.repairSuperTestRun = exports.repairSuperTestPrimaryCategory = exports.ensureSuperTestAccount = exports.createOrRepairSuperTestAccount = exports.SUPER_TEST_PRIMARY_CATEGORY_REPAIR_TARGET_UID = exports.SUPER_TEST_CANONICAL_PRIMARY_CATEGORY = void 0;
exports.planSuperTestPrimaryCategoryRepair = planSuperTestPrimaryCategoryRepair;
exports.seedSuperTestAccountCore = seedSuperTestAccountCore;
const https_1 = require("firebase-functions/v2/https");
const panel_admin_auth_1 = require("./panel_admin_auth");
const admin_sdk_1 = require("./admin_sdk");
const customer_active_flow_1 = require("../marketplace/customer_active_flow");
const staff_permissions_1 = require("../admin/staff_permissions");
const SUPER_EMAIL = 'cleanza.supertest@cleanza.com.tr';
const SUPER_PASSWORD = 'CleanzaTest123!';
const SUPER_PHONE = '+905550000199';
const CREATED_FOR = 'cleanza_super_test';
const SUPER_ORG_DISPLAY_NAME = 'Cleanza Süper Test Kurumu';
const SUPER_ORG_DOC_ID = 'cleanza_super_test_org';
exports.SUPER_TEST_CANONICAL_PRIMARY_CATEGORY = 'elektrik';
exports.SUPER_TEST_PRIMARY_CATEGORY_REPAIR_TARGET_UID = 'VjOazWgiUbXWSvNXZRiLdr8gZIG2';
const TEST_EMAILS = [
    SUPER_EMAIL,
    'customer.test@cleanza.com.tr',
    'provider.test@cleanza.com.tr',
    'discovery.test@cleanza.com.tr',
];
const db = () => (0, admin_sdk_1.adminFirestore)();
const APPROVED = {
    providerStatus: 'approved',
    status: 'approved',
    reviewStatus: 'approved',
    providerTier: 'approved',
    isProviderApproved: true,
    isActive: true,
    isProvider: true,
    canBid: true,
    canSubmitOffers: true,
    canSubmitNormalOffers: true,
    canPerformImplementationJobs: true,
    canReceiveJobs: true,
    canReceiveScheduledJobs: true,
    canDoDiscovery: true,
    canProposeDiscovery: true,
    canHandleDiscovery: true,
    canSubmitDiscoveryRequests: true,
    canPerformDiscovery: true,
    canSubmitDiscoveryOffers: true,
    interviewCompleted: true,
    interviewApproved: true,
    documentsUploaded: true,
    documentsApproved: true,
    isDiscoveryOperator: true,
    isDiscoveryProvider: true,
    isGlobalTestServiceCoverage: true,
    isGlobalTestLocationCoverage: true,
};
/**
 * Pure guard/patch planner shared by bootstrap, the one-account repair callable,
 * and focused tests. It never includes activeSuperTestRunId in its patch.
 */
function planSuperTestPrimaryCategoryRepair(account, canonicalCategoryIds = [
    exports.SUPER_TEST_CANONICAL_PRIMARY_CATEGORY,
]) {
    const isolated = account.isTestAccount === true &&
        account.isSuperTestAccount === true &&
        account.isTestData === true;
    if (!isolated) {
        return {
            eligible: false,
            changeRequired: false,
            primaryCategory: null,
            reason: 'not_isolated_super_test',
            patch: {},
        };
    }
    if (account.isProduction === true) {
        return {
            eligible: false,
            changeRequired: false,
            primaryCategory: null,
            reason: 'production_marker',
            patch: {},
        };
    }
    const approvedProvider = account.isProvider === true &&
        account.providerStatus === 'approved' &&
        account.isProviderApproved === true;
    if (!approvedProvider) {
        return {
            eligible: false,
            changeRequired: false,
            primaryCategory: null,
            reason: 'not_approved_provider',
            patch: {},
        };
    }
    const allowed = new Set(canonicalCategoryIds
        .map((value) => String(value).trim())
        .filter((value) => value.length > 0));
    allowed.add(exports.SUPER_TEST_CANONICAL_PRIMARY_CATEGORY);
    const existing = String(account.primaryCategory ?? '').trim();
    if (existing && allowed.has(existing)) {
        return {
            eligible: true,
            changeRequired: false,
            primaryCategory: existing,
            reason: 'eligible_existing_valid',
            patch: {},
        };
    }
    return {
        eligible: true,
        changeRequired: true,
        primaryCategory: exports.SUPER_TEST_CANONICAL_PRIMARY_CATEGORY,
        reason: 'eligible_missing_or_invalid',
        patch: { primaryCategory: exports.SUPER_TEST_CANONICAL_PRIMARY_CATEGORY },
    };
}
const SCENARIO_NAMES = {
    normal_job: 'Normal Elektrik İşi',
    discovery_sequential_project: 'Keşifli Tadilat — Sıralı',
    discovery_parallel_project: 'Keşifli Tadilat — Paralel',
    customer_cancel_before_payment: 'Müşteri İptal Akışı',
    provider_otp_completion: 'OTP Tamamlama Akışı',
};
function parseTruthy(value) {
    if (value === true || value === 1)
        return true;
    if (typeof value === 'string') {
        const n = value.trim().toLowerCase();
        return n === 'true' || n === '1';
    }
    return false;
}
async function assertSuperTestOrAdmin(request) {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const email = String(request.auth?.token?.email ?? '')
        .trim()
        .toLowerCase();
    if (email === SUPER_EMAIL) {
        const snap = await db().collection('users').doc(uid).get();
        const data = (snap.data() ?? {});
        if (parseTruthy(data.isSuperTestAccount) || parseTruthy(data.isTestAccount)) {
            return { uid, email };
        }
    }
    try {
        await (0, panel_admin_auth_1.assertPanelAdmin)(request);
        return { uid, email };
    }
    catch {
        if (email && panel_admin_auth_1.PANEL_ADMIN_EMAILS.has(email))
            return { uid, email };
        throw new https_1.HttpsError('permission-denied', 'Süper test veya admin yetkisi gerekli');
    }
}
async function loadCatalogCoverage() {
    const serviceIds = new Set();
    const serviceNames = new Set();
    const categoryIds = new Set();
    const categoryNames = new Set();
    const addDoc = (id, data) => {
        if (data.active === false)
            return;
        const name = String(data.name ?? data.title ?? data.label ?? data.categoryName ?? '').trim();
        if (id) {
            serviceIds.add(id);
            categoryIds.add(id);
        }
        if (name) {
            serviceNames.add(name);
            categoryNames.add(name);
        }
        for (const key of ['serviceId', 'categoryId', 'slug']) {
            const v = data[key];
            if (typeof v === 'string' && v.trim()) {
                serviceIds.add(v.trim());
                categoryIds.add(v.trim());
            }
        }
    };
    for (const col of ['serviceTypes', 'categories', 'services']) {
        try {
            const snap = await db().collection(col).get();
            for (const doc of snap.docs) {
                addDoc(doc.id, doc.data());
            }
        }
        catch (e) {
            console.warn('SUPER_TEST_CATALOG_READ_FAILED', col, e);
        }
    }
    // Katalog boşsa bilinen aktif hizmetler (fallback).
    if (serviceIds.size === 0) {
        const fallback = [
            ['elektrik', 'Elektrik'],
            ['su-tesisati', 'Su Tesisatı'],
            ['boya-badana', 'Boya Badana'],
            ['tadilat', 'Tadilat'],
            ['fayans-seramik', 'Fayans / Seramik'],
            ['zemin-parke', 'Zemin / Parke'],
            ['montaj', 'Montaj'],
            ['temizlik', 'Temizlik'],
            ['hali-yikama', 'Halı Yıkama'],
            ['koltuk-yikama', 'Koltuk Yıkama'],
            ['yatak-yikama', 'Yatak Yıkama'],
            ['perde-yikama', 'Perde Yıkama'],
            ['pest_control', 'İlaçlama / Haşere'],
            ['cockroach_and_ant', 'Hamamböceği / karınca'],
            ['bedbug', 'Tahta kurusu'],
            ['flea_and_tick', 'Pire ve kene'],
            ['mosquito_and_fly', 'Sivrisinek / sinek'],
            ['rodent_control', 'Kemirgen'],
            ['periodic_maintenance', 'Periyodik Bakım'],
            ['klima', 'Klima'],
            ['beyaz-esya', 'Beyaz Eşya'],
            ['moloz-nakliye', 'Moloz / Nakliye'],
        ];
        for (const [id, name] of fallback) {
            serviceIds.add(id);
            categoryIds.add(id);
            serviceNames.add(name);
            categoryNames.add(name);
        }
    }
    return {
        serviceIds: [...serviceIds],
        serviceNames: [...serviceNames],
        categoryIds: [...categoryIds],
        categoryNames: [...categoryNames],
    };
}
async function seedSuperTestAccountCore() {
    (0, admin_sdk_1.ensureAdminApp)();
    const authResult = await ensureAuthUserDetailed();
    const uid = authResult.uid;
    const catalog = await loadCatalogCoverage();
    const ts = (0, admin_sdk_1.adminTimestamp)().now();
    const fv = (0, admin_sdk_1.adminFieldValue)();
    const userRef = db().collection('users').doc(uid);
    const existingUser = await userRef.get();
    const existingUserData = (existingUser.data() ?? {});
    const preservedActiveSuperTestRunId = String(existingUserData.activeSuperTestRunId ?? '').trim();
    const userPayload = {
        uid,
        email: SUPER_EMAIL,
        displayName: 'Cleanza Süper Test',
        firstName: 'Cleanza',
        lastName: 'Süper Test',
        publicDisplayName: 'Cleanza Süper Test',
        phoneNumber: SUPER_PHONE,
        phoneVerified: true,
        phoneVerificationRequired: false,
        profileCompleted: true,
        userType: 'customer',
        isCustomer: true,
        isTestAccount: true,
        isSuperTestAccount: true,
        isTestData: true,
        createdFor: CREATED_FOR,
        roles: [
            'customer',
            'corporate_requester',
            'provider',
            'provider_normal',
            'discovery_operator',
            'licensed_pest_control',
            'authorized_periodic_control_specialist',
            'team_owner',
            'team_leader',
            'team_member',
        ],
        availableTestPersonas: [
            'customer',
            'corporate_requester',
            'provider_normal',
            'provider_badged',
            'provider_emergency',
            'provider_pest_control',
            'provider_periodic_specialist',
            'discovery_operator',
            'team_owner',
            'team_manager',
            'team_leader',
            'team_member',
        ],
        activeTestPersona: 'customer',
        primaryRole: 'customer',
        providerRole: 'normal',
        hasActiveCustomerFlow: false,
        activeCustomerJobId: null,
        activeCustomerProjectId: null,
        activeSuperTestOrganizationId: SUPER_ORG_DOC_ID,
        providerVerification: {
            hasApplicationPermit: true,
            applicationPermit: true,
            permitExpiryDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365).toISOString(),
            responsibleManager: 'Süper Test Sorumlu Müdür',
            applicatorIdentity: 'Süper Test Uygulayıcı',
            productAuthorizationRecords: ['test-ürün-1', 'test-ürün-2'],
            permittedServiceScope: ['pest_control', ...catalog.serviceIds],
            approvedDocumentIds: [
                'pest_application_permit',
                'ilaclama_yetki_belgesi',
                'biyosidal_uygulama_belgesi',
            ],
            specialistCapabilityIds: ['authorized_periodic_control_specialist'],
            isTestData: true,
            testCredentialOnly: true,
        },
        ...APPROVED,
        ...catalog,
        serviceCategories: catalog.categoryNames,
        categories: catalog.categoryNames,
        services: catalog.serviceNames,
        city: 'İzmir',
        district: 'Konak',
        neighborhood: 'Akıncı',
        serviceCity: 'İzmir',
        serviceDistricts: ['Konak'],
        serviceNeighborhoods: ['Akıncı'],
        serviceAreas: [
            { city: 'İzmir', district: 'Konak', neighborhood: 'Akıncı' },
            { city: 'İzmir', district: 'Konak' },
            { city: 'İzmir' },
        ],
        profilePhotoUrl: null,
        operatorSummary: 'Cleanza saha keşif standartlarına göre çalışan onaylı operatör. Tadilat ve elektrik keşiflerinde deneyimli.',
        discoveryOperatorApprovedAt: ts,
        discoveryOperatorStartedAt: (0, admin_sdk_1.adminTimestamp)().fromDate(new Date(Date.now() - 1000 * 60 * 60 * 24 * 420)),
        completedDiscoveryCount: 47,
        averageDiscoveryRating: 4.8,
        trainingCompleted: true,
        isVerifiedDiscoveryOperator: true,
        languages: ['Türkçe'],
        districts: ['Konak', 'Bornova', 'Karşıyaka'],
        providerDocuments: {
            documentsUploaded: true,
            documentsApproved: true,
            identityDocumentConfirmed: true,
            qualificationDocumentConfirmed: true,
            portfolioPhotosConfirmed: true,
            pest_application_permit: true,
            ilaclama_yetki_belgesi: true,
            biyosidal_uygulama_belgesi: true,
        },
        updatedAt: fv.serverTimestamp(),
    };
    const primaryCategoryPlan = planSuperTestPrimaryCategoryRepair({ ...existingUserData, ...userPayload }, catalog.categoryIds);
    if (primaryCategoryPlan.changeRequired) {
        Object.assign(userPayload, primaryCategoryPlan.patch);
    }
    if (!existingUser.exists) {
        userPayload.createdAt = ts;
    }
    await userRef.set(userPayload, { merge: true });
    const providerPayload = {
        uid,
        email: SUPER_EMAIL,
        displayName: 'Cleanza Süper Test',
        publicDisplayName: 'Cleanza Süper Test',
        status: 'approved',
        providerStatus: 'approved',
        isActive: true,
        isProviderApproved: true,
        documentsApproved: true,
        interviewApproved: true,
        providerRole: 'normal',
        primaryRole: 'provider_normal',
        roles: ['provider', 'provider_normal', 'discovery_operator'],
        isDiscoveryOperator: true,
        isDiscoveryProvider: true,
        canReceiveJobs: true,
        canSubmitOffers: true,
        canSubmitDiscoveryRequests: true,
        canPerformDiscovery: true,
        canSubmitNormalOffers: true,
        canSubmitDiscoveryOffers: true,
        canPerformImplementationJobs: true,
        canDoDiscovery: true,
        isGlobalTestServiceCoverage: true,
        isGlobalTestLocationCoverage: true,
        isTestAccount: true,
        isSuperTestAccount: true,
        isTestData: true,
        createdFor: CREATED_FOR,
        ...catalog,
        serviceCategories: catalog.categoryNames,
        categories: catalog.categoryNames,
        services: catalog.serviceNames,
        city: 'İzmir',
        district: 'Konak',
        neighborhood: 'Akıncı',
        serviceCity: 'İzmir',
        serviceDistricts: ['Konak'],
        serviceNeighborhoods: ['Akıncı'],
        serviceAreas: [
            { city: 'İzmir', district: 'Konak', neighborhood: 'Akıncı' },
            { city: 'İzmir', district: 'Konak' },
            { city: 'İzmir' },
        ],
        activeJobId: null,
        isLockedByActiveJob: false,
        activeDiscoveryJobId: null,
        isLockedByDiscoveryJob: false,
        lockReason: null,
        providerDocuments: {
            documentsUploaded: true,
            documentsApproved: true,
            identityDocumentConfirmed: true,
            qualificationDocumentConfirmed: true,
            portfolioPhotosConfirmed: true,
        },
        updatedAt: fv.serverTimestamp(),
    };
    const providerRef = db().collection('providers').doc(uid);
    const existingProvider = await providerRef.get();
    if (!existingProvider.exists) {
        providerPayload.createdAt = ts;
    }
    await providerRef.set(providerPayload, { merge: true });
    await ensureSuperTestCorporateOrg(uid, preservedActiveSuperTestRunId);
    await ensureSuperTestRegulatedCredentials(uid, preservedActiveSuperTestRunId);
    // Team is ensured via ensureSuperTestTeam callable / client repair; mark pointer.
    await userRef.set({
        superTestTeamSeedRequired: true,
        updatedAt: fv.serverTimestamp(),
    }, { merge: true });
    const userReady = (await userRef.get()).exists;
    const providerReady = (await providerRef.get()).exists;
    console.log('SUPER_TEST_ACCOUNT_SEEDED', {
        uid,
        authCreated: authResult.created,
        services: catalog.serviceIds.length,
        categories: catalog.categoryIds.length,
        organizationId: SUPER_ORG_DOC_ID,
    });
    return {
        uid,
        email: SUPER_EMAIL,
        authCreated: authResult.created,
        authRepaired: !authResult.created,
        userDocumentReady: userReady,
        providerDocumentReady: providerReady,
        categoryCount: catalog.categoryIds.length,
        serviceCount: catalog.serviceIds.length,
        organizationId: SUPER_ORG_DOC_ID,
    };
}
async function ensureSuperTestCorporateOrg(uid, testRunId) {
    const orgRef = db().collection('organizations').doc(SUPER_ORG_DOC_ID);
    const existing = await orgRef.get();
    const fv = (0, admin_sdk_1.adminFieldValue)();
    const now = fv.serverTimestamp();
    const runId = testRunId.trim() || null;
    const memberRef = db().collection('organizationMembers').doc(`${uid}_${SUPER_ORG_DOC_ID}`);
    const branchRef = db().collection('organizationBranches').doc(`${SUPER_ORG_DOC_ID}_hq`);
    const buildingRef = db().collection('organizationBuildings').doc(`${SUPER_ORG_DOC_ID}_b1`);
    const locationRef = db()
        .collection('organizationServiceLocations')
        .doc(`${SUPER_ORG_DOC_ID}_loc1`);
    const location2Ref = db()
        .collection('organizationServiceLocations')
        .doc(`${SUPER_ORG_DOC_ID}_loc2`);
    const batch = db().batch();
    batch.set(orgRef, {
        organizationId: SUPER_ORG_DOC_ID,
        displayName: SUPER_ORG_DISPLAY_NAME,
        name: SUPER_ORG_DISPLAY_NAME,
        legalName: SUPER_ORG_DISPLAY_NAME,
        organizationType: 'company',
        ownerUserId: uid,
        ownerId: uid,
        status: 'active',
        taxNumber: '0000000000',
        taxOffice: 'Süper Test',
        invoiceEmail: SUPER_EMAIL,
        invoiceAddress: 'Cleanza Süper Test — sentetik adres',
        memberIds: [uid],
        primaryBranchId: branchRef.id,
        primaryServiceLocationId: locationRef.id,
        budgetLimit: {
            currency: 'TRY',
            monthlyLimit: 500000,
            perRequestLimit: 100000,
            requireApprovalAbove: 0,
        },
        budgetPolicy: {
            currency: 'TRY',
            monthlyLimit: 500000,
            perRequestLimit: 100000,
            locationBudgets: {},
            categoryBudgets: {},
        },
        approvalPolicy: {
            approvalRequired: true,
            approvalThreshold: null,
            locationBudgetEnabled: true,
            categoryBudgetEnabled: true,
            periodBudgetEnabled: true,
            requiredApproverCount: 1,
            requesterSelfApprovalAllowed: false,
            financeAuthorizationRequired: true,
        },
        approvalRules: [
            {
                ruleId: 'super_test_always_approve',
                requiresApprover: true,
                minAmount: 0,
                allowedApproverRoles: [
                    'approver',
                    'organization_admin',
                    'organization_owner',
                ],
            },
        ],
        supportsBranches: true,
        supportsFacilities: true,
        supportsOneTimeRequests: true,
        supportsDiscovery: true,
        supportsProjects: true,
        supportsPestControlPlans: true,
        supportsRecurringMaintenancePlans: true,
        isTestData: true,
        testOnly: true,
        createdFor: CREATED_FOR,
        testRunId: runId,
        updatedAt: now,
        ...(existing.exists ? {} : { createdAt: now }),
    }, { merge: true });
    batch.set(memberRef, {
        membershipId: memberRef.id,
        organizationId: SUPER_ORG_DOC_ID,
        orgId: SUPER_ORG_DOC_ID,
        userId: uid,
        role: 'organization_owner',
        status: 'active',
        organizationName: SUPER_ORG_DISPLAY_NAME,
        orgName: SUPER_ORG_DISPLAY_NAME,
        displayName: 'Cleanza Süper Test',
        permissions: {
            role: 'organization_owner',
            canManageOrganization: true,
            canManageMembers: true,
            canManageLocations: true,
            canCreateRequests: true,
            canApproveRequests: true,
            canAcceptOffers: true,
            canManageBudget: true,
            canViewReports: true,
            allowedLocationIds: [],
        },
        actorKey: 'supertest:corporate_admin',
        isTestData: true,
        testOnly: true,
        testRunId: runId,
        updatedAt: now,
        ...(existing.exists ? {} : { createdAt: now }),
    }, { merge: true });
    batch.set(branchRef, {
        branchId: branchRef.id,
        organizationId: SUPER_ORG_DOC_ID,
        displayName: 'Merkez Tesis',
        name: 'Merkez Tesis',
        city: 'İzmir',
        district: 'Konak',
        addressLine: 'Süper Test Merkez',
        status: 'active',
        isTestData: true,
        testRunId: runId,
        updatedAt: now,
        ...(existing.exists ? {} : { createdAt: now }),
    }, { merge: true });
    batch.set(buildingRef, {
        buildingId: buildingRef.id,
        organizationId: SUPER_ORG_DOC_ID,
        branchId: branchRef.id,
        displayName: 'A Blok',
        name: 'A Blok',
        blockCode: 'A',
        status: 'active',
        isTestData: true,
        testRunId: runId,
        updatedAt: now,
        ...(existing.exists ? {} : { createdAt: now }),
    }, { merge: true });
    batch.set(locationRef, {
        serviceLocationId: locationRef.id,
        organizationId: SUPER_ORG_DOC_ID,
        branchId: branchRef.id,
        buildingId: buildingRef.id,
        displayName: 'Kat 1 — Ofis',
        name: 'Kat 1 — Ofis',
        floor: '1',
        unitLabel: '101',
        city: 'İzmir',
        province: 'İzmir',
        district: 'Konak',
        neighborhood: 'Alsancak',
        fullAddress: 'Süper Test Merkez, Kat 1 No 101, Alsancak, Konak, İzmir',
        addressNote: 'Resepsiyon üzerinden giriş',
        addressLine: 'Süper Test Merkez Kat 1',
        operatingStatus: 'active',
        allowedRequestCategories: ['elektrik', 'tesisat', 'temizlik'],
        status: 'active',
        isTestData: true,
        testRunId: runId,
        updatedAt: now,
        ...(existing.exists ? {} : { createdAt: now }),
    }, { merge: true });
    batch.set(location2Ref, {
        serviceLocationId: location2Ref.id,
        organizationId: SUPER_ORG_DOC_ID,
        branchId: branchRef.id,
        buildingId: buildingRef.id,
        displayName: 'Kat 2 — Depo',
        name: 'Kat 2 — Depo',
        floor: '2',
        unitLabel: '201',
        city: 'Ankara',
        province: 'Ankara',
        district: 'Çankaya',
        neighborhood: 'Kızılay',
        fullAddress: 'Süper Test Depo, Kat 2 No 201, Kızılay, Çankaya, Ankara',
        addressNote: 'Depo giriş kapısı B',
        addressLine: 'Süper Test Depo Kat 2',
        operatingStatus: 'active',
        allowedRequestCategories: ['elektrik', 'temizlik'],
        status: 'active',
        isTestData: true,
        testRunId: runId,
        updatedAt: now,
        ...(existing.exists ? {} : { createdAt: now }),
    }, { merge: true });
    // Secondary memberships for multi-role Super Test personas (same UID).
    const roleDefs = [
        {
            role: 'requester',
            actorKey: 'supertest:corporate_requester',
            permissions: {
                role: 'requester',
                canManageOrganization: false,
                canManageMembers: false,
                canManageLocations: false,
                canCreateRequests: true,
                canApproveRequests: false,
                canAcceptOffers: true,
                canManageBudget: false,
                canViewReports: true,
                allowedLocationIds: [],
            },
        },
        {
            role: 'approver',
            actorKey: 'supertest:corporate_approver',
            permissions: {
                role: 'approver',
                canManageOrganization: false,
                canManageMembers: false,
                canManageLocations: false,
                canCreateRequests: false,
                canApproveRequests: true,
                canAcceptOffers: false,
                canManageBudget: false,
                canViewReports: true,
                allowedLocationIds: [],
            },
        },
        {
            role: 'finance',
            actorKey: 'supertest:corporate_finance',
            permissions: {
                role: 'finance',
                canManageOrganization: false,
                canManageMembers: false,
                canManageLocations: false,
                canCreateRequests: false,
                canApproveRequests: false,
                canAcceptOffers: false,
                canManageBudget: true,
                canViewReports: true,
                allowedLocationIds: [],
            },
        },
        {
            role: 'organization_admin',
            actorKey: 'supertest:corporate_admin',
            permissions: {
                role: 'organization_admin',
                canManageOrganization: true,
                canManageMembers: true,
                canManageLocations: true,
                canCreateRequests: true,
                canApproveRequests: true,
                canAcceptOffers: true,
                canManageBudget: false,
                canViewReports: true,
                allowedLocationIds: [],
            },
        },
        {
            role: 'viewer',
            actorKey: 'supertest:corporate_viewer',
            permissions: {
                role: 'viewer',
                canManageOrganization: false,
                canManageMembers: false,
                canManageLocations: false,
                canCreateRequests: false,
                canApproveRequests: false,
                canAcceptOffers: false,
                canManageBudget: false,
                canViewReports: true,
                allowedLocationIds: [],
            },
        },
    ];
    for (const def of roleDefs) {
        const roleRef = db()
            .collection('organizationMembers')
            .doc(`${uid}_${SUPER_ORG_DOC_ID}_${def.role}`);
        batch.set(roleRef, {
            membershipId: roleRef.id,
            organizationId: SUPER_ORG_DOC_ID,
            orgId: SUPER_ORG_DOC_ID,
            userId: uid,
            role: def.role,
            status: 'active',
            organizationName: SUPER_ORG_DISPLAY_NAME,
            displayName: `Süper Test — ${def.role}`,
            permissions: def.permissions,
            isTestData: true,
            testOnly: true,
            testRunId: runId,
            actorKey: def.actorKey,
            updatedAt: now,
        }, { merge: true });
    }
    await batch.commit();
    console.log('SUPER_TEST_CORPORATE_ORG_READY', { organizationId: SUPER_ORG_DOC_ID, uid });
}
async function ensureSuperTestRegulatedCredentials(uid, testRunId) {
    const fv = (0, admin_sdk_1.adminFieldValue)();
    const runId = testRunId.trim() || null;
    const pestRef = db().collection('pestControlVerifications').doc(uid);
    await pestRef.set({
        providerId: uid,
        hasApplicationPermit: true,
        permitExpiryDate: (0, admin_sdk_1.adminTimestamp)().fromDate(new Date(Date.now() + 1000 * 60 * 60 * 24 * 365)),
        responsibleManager: 'Süper Test Sorumlu Müdür',
        applicatorIdentity: 'Süper Test Uygulayıcı',
        productAuthorizationRecords: ['test-ürün-1', 'test-ürün-2'],
        permittedServiceScope: [
            'pest_control',
            'cockroach_and_ant',
            'bedbug',
            'flea_and_tick',
            'mosquito_and_fly',
            'rodent_control',
            'moth_and_storage_pests',
            'general_pest_inspection',
            'building_common_area_pest_control',
            'recurring_pest_control_plan',
        ],
        approvedDocumentIds: [
            'pest_application_permit',
            'ilaclama_yetki_belgesi',
            'biyosidal_uygulama_belgesi',
        ],
        status: 'approved',
        isTestData: true,
        testOnly: true,
        testCredentialOnly: true,
        testRunId: runId,
        createdFor: CREATED_FOR,
        updatedAt: fv.serverTimestamp(),
    }, { merge: true });
    const specialistRef = db()
        .collection('providerCapabilities')
        .doc(`${uid}_authorized_periodic_control_specialist`);
    await specialistRef.set({
        capabilityId: 'authorized_periodic_control_specialist',
        providerId: uid,
        categoryId: 'periodic_maintenance',
        serviceId: 'periodic_maintenance',
        status: 'approved',
        level: 'specialist',
        isTestData: true,
        testOnly: true,
        testCredentialOnly: true,
        testRunId: runId,
        createdFor: CREATED_FOR,
        updatedAt: fv.serverTimestamp(),
    }, { merge: true });
}
async function ensureAuthUserDetailed() {
    const auth = (0, admin_sdk_1.adminAuth)();
    try {
        const existing = await auth.getUserByEmail(SUPER_EMAIL);
        await auth.updateUser(existing.uid, {
            password: SUPER_PASSWORD,
            displayName: 'Cleanza Süper Test',
            emailVerified: true,
            disabled: false,
        });
        console.log('SUPER_TEST_AUTH_REPAIRED uid=%s', existing.uid);
        return { uid: existing.uid, created: false };
    }
    catch (e) {
        if (e?.code !== 'auth/user-not-found')
            throw e;
    }
    const created = await auth.createUser({
        email: SUPER_EMAIL,
        password: SUPER_PASSWORD,
        displayName: 'Cleanza Süper Test',
        emailVerified: true,
        disabled: false,
    });
    console.log('SUPER_TEST_AUTH_CREATED uid=%s', created.uid);
    return { uid: created.uid, created: true };
}
/** Admin CRM — süper test hesabını oluştur / onar. */
exports.createOrRepairSuperTestAccount = (0, https_1.onCall)(async (request) => {
    await (0, panel_admin_auth_1.assertPanelAdmin)(request);
    const result = await seedSuperTestAccountCore();
    return {
        success: true,
        ...result,
    };
});
exports.ensureSuperTestAccount = (0, https_1.onCall)(async (request) => {
    await assertSuperTestOrAdmin(request);
    const result = await seedSuperTestAccountCore();
    return { ok: true, success: true, ...result };
});
/**
 * Phase 11 verification-blocker repair. This callable is deliberately pinned
 * to the confirmed Super Test UID and active run. Dry-run is the default.
 */
exports.repairSuperTestPrimaryCategory = (0, https_1.onCall)(async (request) => {
    await assertSuperTestOrAdmin(request);
    const targetUid = String(request.data?.targetUid ?? '').trim();
    const expectedRunId = String(request.data?.expectedActiveSuperTestRunId ?? '').trim();
    const dryRun = request.data?.dryRun !== false;
    if (targetUid !== exports.SUPER_TEST_PRIMARY_CATEGORY_REPAIR_TARGET_UID) {
        throw new https_1.HttpsError('invalid-argument', 'Bu onarım yalnızca tanımlı Süper Test hesabı için kullanılabilir.');
    }
    if (!expectedRunId) {
        throw new https_1.HttpsError('invalid-argument', 'Beklenen aktif Süper Test run kimliği zorunludur.');
    }
    const userRef = db().collection('users').doc(targetUid);
    const userSnap = await userRef.get();
    if (!userSnap.exists) {
        throw new https_1.HttpsError('not-found', 'Süper Test hesabı bulunamadı.');
    }
    const account = (userSnap.data() ?? {});
    const actualRunId = String(account.activeSuperTestRunId ?? '').trim();
    if (actualRunId !== expectedRunId) {
        throw new https_1.HttpsError('failed-precondition', 'Aktif Süper Test run kimliği beklenen değerle eşleşmiyor.');
    }
    const catalog = await loadCatalogCoverage();
    const plan = planSuperTestPrimaryCategoryRepair(account, catalog.categoryIds);
    if (!plan.eligible) {
        throw new https_1.HttpsError('failed-precondition', 'Hesap yalıtılmış ve onaylı bir Süper Test sağlayıcısı değil.');
    }
    if (!dryRun && plan.changeRequired) {
        await userRef.update({
            ...plan.patch,
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        });
    }
    return {
        ok: true,
        dryRun,
        targetUid,
        activeSuperTestRunId: actualRunId,
        eligible: plan.eligible,
        changeRequired: plan.changeRequired,
        changed: !dryRun && plan.changeRequired,
        primaryCategory: plan.primaryCategory,
        reason: plan.reason,
    };
});
/** Repair active run + seed without minting a new testRunId / parent job. */
exports.repairSuperTestRun = (0, https_1.onCall)(async (request) => {
    const { uid } = await assertSuperTestOrAdmin(request);
    const seed = await seedSuperTestAccountCore();
    const userSnap = await db().collection('users').doc(uid).get();
    const user = (userSnap.data() ?? {});
    const runId = String(request.data?.testRunId ?? user.activeSuperTestRunId ?? '').trim();
    const repaired = ['seedSuperTestAccountCore'];
    const skipped = [];
    const created = [];
    await ensureSuperTestCorporateOrg(uid, runId);
    repaired.push('ensureSuperTestCorporateOrg');
    await ensureSuperTestRegulatedCredentials(uid, runId);
    repaired.push('ensureSuperTestRegulatedCredentials');
    let jobsRepaired = 0;
    if (runId) {
        const jobs = await db()
            .collection('jobs')
            .where('testRunId', '==', runId)
            .get();
        const batch = db().batch();
        for (const doc of jobs.docs) {
            const d = doc.data();
            const patch = {};
            if (d.isTestData !== true)
                patch.isTestData = true;
            if (!String(d.testRunId ?? '').trim())
                patch.testRunId = runId;
            if (!String(d.requesterActorKey ?? '').trim() && d.customerId === uid) {
                patch.requesterActorKey = 'supertest:customer';
                patch.customerActorKey = 'supertest:customer';
            }
            if (!String(d.customerActorKey ?? '').trim() && d.customerId === uid) {
                patch.customerActorKey = 'supertest:customer';
            }
            const needsDiscovery = d.requiresDiscovery === true ||
                d.discoveryRequired === true ||
                String(d.status ?? '').includes('discovery');
            if (needsDiscovery) {
                if (d.visibleToDiscoveryOperators !== true) {
                    patch.visibleToDiscoveryOperators = true;
                }
                if (d.visibleToDiscoveryProviders !== true) {
                    patch.visibleToDiscoveryProviders = true;
                }
                // Canonicalize open discovery parent status so customer can select an
                // operator (selectDiscoveryOperator requires discovery_request_open).
                const st = String(d.status ?? '').trim();
                const selected = String(d.selectedDiscoveryOperatorId ?? d.assignedDiscoveryOperatorId ?? '').trim();
                if (!selected &&
                    (st === 'discovery_required' ||
                        st === 'waiting_operator_requests' ||
                        st === 'operator_requests_received' ||
                        st === 'open')) {
                    patch.status = 'discovery_request_open';
                    if (!String(d.discoveryStatus ?? '').trim() ||
                        String(d.discoveryStatus) === 'pending' ||
                        String(d.discoveryStatus) === 'discovery_required') {
                        patch.discoveryStatus = 'waiting_operator_requests';
                    }
                }
            }
            if (Object.keys(patch).length) {
                patch.updatedAt = (0, admin_sdk_1.adminFieldValue)().serverTimestamp();
                batch.set(doc.ref, patch, { merge: true });
                jobsRepaired += 1;
            }
        }
        if (jobsRepaired > 0) {
            await batch.commit();
            repaired.push(`jobsMetadata:${jobsRepaired}`);
        }
        else {
            skipped.push('jobsMetadata:none');
        }
        const runRef = db().collection('testRuns').doc(runId);
        const runSnap = await runRef.get();
        if (runSnap.exists) {
            await runRef.set({
                status: 'active',
                isTestData: true,
                isSuperTestRun: true,
                superTestUid: uid,
                updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
            }, { merge: true });
            repaired.push('testRunDoc');
        }
        else {
            skipped.push('testRunDoc:missing');
        }
        await db().collection('users').doc(uid).set({
            activeSuperTestRunId: runId,
            isTestAccount: true,
            isSuperTestAccount: true,
            updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        }, { merge: true });
        repaired.push('userActiveRunPointer');
        // seedSuperTestAccountCore clears customer flow locks. Re-link the open
        // Super Test customer job so Aktif İşim / resolver see the same subject.
        // Prefer the most advanced / newest open job (not an arbitrary first hit).
        const openCustomerJobs = jobs.docs
            .filter((doc) => {
            const d = doc.data();
            if (d.customerId !== uid)
                return false;
            if (d.isTestData !== true)
                return false;
            const st = String(d.status ?? '').toLowerCase();
            if (!st || st === 'cancelled' || st === 'completed' || st === 'closed') {
                return false;
            }
            return true;
        })
            .sort((a, b) => {
            const da = a.data();
            const db_ = b.data();
            const score = (d) => {
                let s = 0;
                const st = String(d.status ?? '');
                const ds = String(d.discoveryStatus ?? '');
                if (d.assignedDiscoveryOperatorId)
                    s += 400;
                if (d.selectedDiscoveryOperatorId)
                    s += 300;
                if (st === 'discovery_payment_pending')
                    s += 250;
                if (ds === 'operator_requests_received')
                    s += 200;
                if (typeof d.discoveryRequestCount === 'number') {
                    s += Math.min(50, Number(d.discoveryRequestCount) * 10);
                }
                const updated = d.updatedAt;
                if (updated && typeof updated.toMillis === 'function') {
                    s += Math.floor(updated.toMillis() / 1e10);
                }
                return s;
            };
            return score(db_) - score(da);
        });
        const openCustomerJob = openCustomerJobs[0];
        if (openCustomerJob) {
            const d = openCustomerJob.data();
            const isDiscovery = d.requiresDiscovery === true ||
                d.discoveryRequired === true ||
                String(d.status ?? '').includes('discovery');
            await (0, customer_active_flow_1.setCustomerActiveFlow)({
                customerId: uid,
                jobId: openCustomerJob.id,
                projectId: openCustomerJob.id,
                flowType: isDiscovery ? 'discovery_request' : 'normal_job',
            });
            repaired.push('restoreCustomerActiveFlow');
        }
        else {
            skipped.push('restoreCustomerActiveFlow:none');
        }
        // Canonical work-package order repair lives in discovery_workplan, which is
        // excluded from this worktree's TypeScript build. Skip without failing repair.
        skipped.push('canonicalOrder:skipped_phase2_build');
    }
    else {
        skipped.push('activeRun:missing — start a run first');
    }
    return {
        ok: true,
        success: true,
        uid,
        testRunId: runId || null,
        created,
        repaired,
        skipped,
        reused: true,
        organizationId: seed.organizationId,
        message: runId
            ? 'Aktif test çalıştırması onarıldı (yeni run oluşturulmadı).'
            : 'Aktif testRunId yok — Yeni Test Çalıştırması Başlat gerekir.',
    };
});
async function clearLocks(uid) {
    await (0, customer_active_flow_1.releaseCustomerActiveFlow)(uid);
    const unlock = {
        activeCustomerJobId: (0, admin_sdk_1.adminFieldValue)().delete(),
        activeCustomerProjectId: (0, admin_sdk_1.adminFieldValue)().delete(),
        hasActiveCustomerFlow: false,
        activeJobId: (0, admin_sdk_1.adminFieldValue)().delete(),
        isLockedByActiveJob: false,
        activeDiscoveryJobId: (0, admin_sdk_1.adminFieldValue)().delete(),
        isLockedByDiscoveryJob: false,
        lockReason: (0, admin_sdk_1.adminFieldValue)().delete(),
        activeSuperTestRunId: (0, admin_sdk_1.adminFieldValue)().delete(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    await db().collection('users').doc(uid).set(unlock, { merge: true });
    await db().collection('providers').doc(uid).set(unlock, { merge: true });
}
async function createParentJob(args) {
    const isDiscovery = args.scenarioType === 'discovery_sequential_project' ||
        args.scenarioType === 'discovery_parallel_project' ||
        args.scenarioType === 'customer_cancel_before_payment';
    const ref = db().collection('jobs').doc();
    const base = {
        id: ref.id,
        customerId: args.uid,
        customerName: String(args.user.publicDisplayName ?? 'Süper Test Müşteri'),
        title: isDiscovery ? 'Süper Test — Keşifli Tadilat' : 'Süper Test — Normal Elektrik',
        description: 'Basit Akış Testi senaryosu.',
        category: isDiscovery ? 'Komple Tadilat' : 'Elektrik',
        categoryName: isDiscovery ? 'Komple Tadilat' : 'Elektrik',
        serviceName: isDiscovery ? 'Komple Tadilat' : 'Elektrik',
        serviceType: isDiscovery ? 'Komple Tadilat' : 'Elektrik',
        city: String(args.user.city ?? 'İzmir'),
        district: String(args.user.district ?? 'Konak'),
        neighborhood: String(args.user.neighborhood ?? 'Akıncı'),
        isTestData: true,
        testRunId: args.testRunId,
        createdFor: CREATED_FOR,
        createdByTestPersona: 'customer',
        customerActorKey: 'supertest:customer',
        providerActorKey: 'supertest:provider',
        discoveryActorKey: 'supertest:discovery_operator',
        isMockPayment: true,
        paymentProvider: 'mock',
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        lastStatusAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    };
    if (isDiscovery) {
        Object.assign(base, {
            requiresDiscovery: true,
            discoveryRequired: true,
            status: 'discovery_request_open',
            offerStatus: 'discovery_request',
            discoveryStatus: 'request_open',
            visibleToDiscoveryOperators: true,
            visibleToDiscoveryProviders: true,
            visibleToNormalProviders: false,
        });
    }
    else {
        Object.assign(base, {
            requiresDiscovery: false,
            status: 'ready_for_offers',
            offerStatus: 'waiting_offers',
            visibleToNormalProviders: true,
            visibleToDiscoveryOperators: false,
            visibleToDiscoveryProviders: false,
        });
    }
    await ref.set(base);
    await (0, customer_active_flow_1.setCustomerActiveFlow)({
        customerId: args.uid,
        jobId: ref.id,
        projectId: ref.id,
        flowType: isDiscovery ? 'discovery_request' : 'normal_job',
    });
    return ref.id;
}
exports.startSuperTestRun = (0, https_1.onCall)(async (request) => {
    const { uid } = await assertSuperTestOrAdmin(request);
    const scenarioType = String(request.data?.scenarioType ?? '').trim();
    if (!SCENARIO_NAMES[scenarioType]) {
        throw new https_1.HttpsError('invalid-argument', 'Geçersiz senaryo');
    }
    // Önce süper hesabı güncel katalog ile onar.
    await seedSuperTestAccountCore();
    await clearLocks(uid);
    // Önceki aktif süper test run varsa sıfırla.
    const userSnap = await db().collection('users').doc(uid).get();
    const user = (userSnap.data() ?? {});
    const prevRun = String(user.activeSuperTestRunId ?? '').trim();
    if (prevRun) {
        await deleteTestRunEntities(prevRun);
    }
    const testRunRef = db().collection('testRuns').doc();
    const testRunId = testRunRef.id;
    const parentJobId = await createParentJob({
        scenarioType,
        testRunId,
        uid,
        user,
    });
    const isDiscovery = scenarioType.startsWith('discovery') || scenarioType.includes('cancel');
    const currentStepId = isDiscovery ? 'customer_job_created' : 'normal_job_created';
    const currentExpectedRole = isDiscovery ? 'discovery_operator' : 'provider';
    const currentExpectedAction = isDiscovery ? 'Kabul İsteği Gönder' : 'Teklif Gönder';
    await testRunRef.set({
        testRunId,
        scenarioType,
        scenarioName: SCENARIO_NAMES[scenarioType],
        status: 'active',
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        customerId: uid,
        discoveryOperatorId: uid,
        providerIds: [uid],
        parentJobId,
        childJobIds: [],
        currentStepId,
        currentExpectedRole,
        currentExpectedAction,
        isCompleted: false,
        hasError: false,
        errors: [],
        warnings: [],
        eventLog: [
            {
                role: 'Sistem',
                action: 'Süper test başlatıldı',
                entity: testRunId,
                result: 'success',
                at: new Date().toISOString(),
                detail: SCENARIO_NAMES[scenarioType],
            },
        ],
        createdEntityIds: [parentJobId],
        isTestData: true,
        isSuperTestRun: true,
        superTestUid: uid,
    });
    await db().collection('users').doc(uid).set({
        activeSuperTestRunId: testRunId,
        activeSuperTestScenario: scenarioType,
        activeSuperTestStep: currentStepId,
        activeSuperTestParentJobId: parentJobId,
        activeTestPersona: 'customer',
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    }, { merge: true });
    return {
        ok: true,
        testRunId,
        parentJobId,
        scenarioType,
        scenarioName: SCENARIO_NAMES[scenarioType],
        currentStepId,
        currentExpectedRole,
        currentExpectedAction,
    };
});
async function deleteTestRunEntities(testRunId) {
    const deleted = [];
    const jobs = await db().collection('jobs').where('testRunId', '==', testRunId).get();
    for (const doc of jobs.docs) {
        const data = doc.data();
        if (data.isTestData !== true && !data.testRunId)
            continue;
        const reqs = await doc.ref.collection('discoveryOperatorRequests').get();
        for (const r of reqs.docs) {
            await r.ref.delete();
            deleted.push(r.ref.path);
        }
        await doc.ref.delete();
        deleted.push(doc.ref.path);
    }
    for (const col of ['offers', 'notifications', 'tasks', 'accountingEntries', 'auditLogs']) {
        try {
            const snap = await db().collection(col).where('testRunId', '==', testRunId).get();
            for (const doc of snap.docs) {
                const data = doc.data();
                if (data.isTestData !== true && !data.testRunId)
                    continue;
                await doc.ref.delete();
                deleted.push(doc.ref.path);
            }
        }
        catch (e) {
            console.warn('SUPER_TEST_CLEANUP_COL_FAILED', col, e);
        }
    }
    const runRef = db().collection('testRuns').doc(testRunId);
    if ((await runRef.get()).exists) {
        await runRef.delete();
        deleted.push(runRef.path);
    }
    return deleted;
}
exports.resetSuperTestRun = (0, https_1.onCall)(async (request) => {
    const { uid } = await assertSuperTestOrAdmin(request);
    const testRunId = String(request.data?.testRunId ?? '').trim();
    if (!testRunId)
        throw new https_1.HttpsError('invalid-argument', 'testRunId gerekli');
    const deleted = await deleteTestRunEntities(testRunId);
    await clearLocks(uid);
    await db().collection('users').doc(uid).set({
        activeSuperTestRunId: (0, admin_sdk_1.adminFieldValue)().delete(),
        activeSuperTestScenario: (0, admin_sdk_1.adminFieldValue)().delete(),
        activeSuperTestStep: (0, admin_sdk_1.adminFieldValue)().delete(),
        activeSuperTestParentJobId: (0, admin_sdk_1.adminFieldValue)().delete(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    }, { merge: true });
    return { ok: true, deleted };
});
function isTestDoc(data) {
    if (data.isTestData === true)
        return true;
    if (data.testRunId)
        return true;
    const email = String(data.createdByUserEmail ?? data.customerEmail ?? data.email ?? '')
        .trim()
        .toLowerCase();
    if (TEST_EMAILS.includes(email))
        return true;
    if (data.createdFor === CREATED_FOR || data.createdFor === 'cleanza_simple_test')
        return true;
    return false;
}
exports.cleanupSuperTestData = (0, https_1.onCall)(async (request) => {
    await (0, panel_admin_auth_1.assertPanelAdmin)(request);
    return cleanAllTestDataCore(request.auth.uid);
});
/** Admin CRM alias — aynı temizlik. */
exports.cleanAllTestData = (0, https_1.onCall)(async (request) => {
    await (0, panel_admin_auth_1.assertPanelAdmin)(request);
    return cleanAllTestDataCore(request.auth.uid);
});
async function cleanAllTestDataCore(callerUid) {
    const deleted = [];
    const summary = {
        jobs: 0,
        childJobs: 0,
        offers: 0,
        requests: 0,
        notifications: 0,
        testRuns: 0,
        teams: 0,
        teamInvitations: 0,
        teamPackages: 0,
        teamOffers: 0,
        skipped: 0,
    };
    const jobSnap = await db().collection('jobs').limit(800).get();
    for (const doc of jobSnap.docs) {
        const data = doc.data();
        if (!isTestDoc(data)) {
            summary.skipped += 1;
            continue;
        }
        const reqs = await doc.ref.collection('discoveryOperatorRequests').get();
        for (const r of reqs.docs) {
            await r.ref.delete();
            deleted.push(r.ref.path);
            summary.requests += 1;
        }
        const isChild = !!data.parentDiscoveryJobId || !!data.parentJobId;
        await doc.ref.delete();
        deleted.push(doc.ref.path);
        if (isChild)
            summary.childJobs += 1;
        else
            summary.jobs += 1;
    }
    for (const col of [
        'offers',
        'notifications',
        'tasks',
        'testRuns',
        'accountingEntries',
        'teamInvitations',
        'teamProjectPackages',
        'teamProjectOffers',
        'teamProjectIssues',
        'teamProjectRatings',
    ]) {
        try {
            const snap = await db().collection(col).limit(800).get();
            for (const doc of snap.docs) {
                const data = doc.data();
                if (!isTestDoc(data) && col !== 'testRuns') {
                    summary.skipped += 1;
                    continue;
                }
                if (col === 'testRuns' && data.isTestData !== true && data.isSuperTestRun !== true) {
                    summary.skipped += 1;
                    continue;
                }
                await doc.ref.delete();
                deleted.push(doc.ref.path);
                if (col === 'offers')
                    summary.offers += 1;
                if (col === 'notifications')
                    summary.notifications += 1;
                if (col === 'testRuns')
                    summary.testRuns += 1;
                if (col === 'teamInvitations')
                    summary.teamInvitations += 1;
                if (col === 'teamProjectPackages')
                    summary.teamPackages += 1;
                if (col === 'teamProjectOffers')
                    summary.teamOffers += 1;
            }
        }
        catch (e) {
            console.warn('SUPER_TEST_FULL_CLEANUP_FAILED', col, e);
        }
    }
    try {
        const tpSnap = await db()
            .collection('teamProjects')
            .where('isTestData', '==', true)
            .limit(200)
            .get();
        for (const doc of tpSnap.docs) {
            for (const sub of ['milestones', 'assignments', 'evidence', 'auditLogs']) {
                const subSnap = await doc.ref.collection(sub).get();
                for (const s of subSnap.docs) {
                    await s.ref.delete();
                    deleted.push(s.ref.path);
                }
            }
            await doc.ref.delete();
            deleted.push(doc.ref.path);
        }
    }
    catch (e) {
        console.warn('SUPER_TEST_TEAM_PROJECT_CLEANUP_FAILED', e);
    }
    // Test teams except reusable Super Test team.
    try {
        const teamSnap = await db().collection('teams').where('isTestData', '==', true).limit(200).get();
        for (const doc of teamSnap.docs) {
            const data = doc.data();
            if (data.reusableSuperTestTeam === true || data.isSuperTestTeam === true) {
                summary.skipped += 1;
                continue;
            }
            const members = await doc.ref.collection('members').get();
            for (const m of members.docs) {
                await m.ref.delete();
                deleted.push(m.ref.path);
            }
            const audits = await doc.ref.collection('auditLogs').get();
            for (const a of audits.docs) {
                await a.ref.delete();
                deleted.push(a.ref.path);
            }
            await doc.ref.delete();
            deleted.push(doc.ref.path);
            summary.teams += 1;
        }
    }
    catch (e) {
        console.warn('SUPER_TEST_TEAM_CLEANUP_FAILED', e);
    }
    for (const email of TEST_EMAILS) {
        try {
            const authUser = await (0, admin_sdk_1.adminAuth)().getUserByEmail(email);
            await clearLocks(authUser.uid);
            await resetSuperTestPersonaState(authUser.uid);
        }
        catch {
            // yoksa atla
        }
    }
    await clearLocks(callerUid);
    return {
        ok: true,
        success: true,
        deletedCount: deleted.length,
        summary,
        deleted: deleted.slice(0, 80),
    };
}
async function resetSuperTestPersonaState(uid) {
    await db().collection('users').doc(uid).set({
        activeTestPersona: 'customer',
        activeSuperTestRunId: null,
        activeSuperTestScenario: null,
        activeSuperTestStep: null,
        activeSuperTestParentJobId: null,
        superTestState: {
            customer: { activeJobId: null, activeProjectId: null, hasActiveFlow: false },
            provider: { activeJobId: null, isLocked: false },
            discoveryOperator: { activeJobId: null, isLocked: false },
        },
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    }, { merge: true });
}
const LEGACY_TEST_EMAILS = [
    'customer.test@cleanza.com.tr',
    'provider.test@cleanza.com.tr',
    'discovery.test@cleanza.com.tr',
];
const PROTECTED_EMAILS = new Set([
    SUPER_EMAIL,
    'tolgaadindaar3535@gmail.com',
    'cleanza.app@gmail.com',
]);
/** Eski bireysel test hesaplarını kaldırır; süper test ve gerçek admin korunur. */
exports.removeLegacyTestAccounts = (0, https_1.onCall)(async (request) => {
    await (0, panel_admin_auth_1.assertPanelAdmin)(request);
    const removed = [];
    const skipped = [];
    const candidates = new Set([...LEGACY_TEST_EMAILS]);
    // isTestAccount && !isSuperTestAccount kullanıcıları tara (limitli).
    try {
        const snap = await db()
            .collection('users')
            .where('isTestAccount', '==', true)
            .limit(100)
            .get();
        for (const doc of snap.docs) {
            const data = doc.data();
            if (data.isSuperTestAccount === true)
                continue;
            const email = String(data.email ?? '').trim().toLowerCase();
            if (email)
                candidates.add(email);
        }
    }
    catch (e) {
        console.warn('LEGACY_TEST_SCAN_FAILED', e);
    }
    for (const email of candidates) {
        if (PROTECTED_EMAILS.has(email)) {
            skipped.push(`${email}:protected`);
            continue;
        }
        try {
            const authUser = await (0, admin_sdk_1.adminAuth)().getUserByEmail(email);
            const uid = authUser.uid;
            const userSnap = await db().collection('users').doc(uid).get();
            const userData = (userSnap.data() ?? {});
            if (userData.isSuperTestAccount === true) {
                skipped.push(`${email}:super_test`);
                continue;
            }
            if (userData.isTestAccount !== true && !LEGACY_TEST_EMAILS.includes(email)) {
                skipped.push(`${email}:not_marked_test`);
                continue;
            }
            // Staff/admin koruması
            const staffSnap = await db().collection('staff').doc(uid).get();
            if (staffSnap.exists) {
                const role = String(staffSnap.data().role ?? '');
                if (role === 'admin' || role === 'owner') {
                    skipped.push(`${email}:staff_admin`);
                    continue;
                }
            }
            await db().collection('users').doc(uid).delete().catch(() => undefined);
            await db().collection('providers').doc(uid).delete().catch(() => undefined);
            await db().collection('staff').doc(uid).delete().catch(() => undefined);
            await db().collection('admins').doc(uid).delete().catch(() => undefined);
            await (0, admin_sdk_1.adminAuth)().deleteUser(uid);
            removed.push(email);
            console.log('LEGACY_TEST_ACCOUNT_REMOVED', { email, uid });
        }
        catch (e) {
            if (e?.code === 'auth/user-not-found') {
                skipped.push(`${email}:auth_missing`);
            }
            else {
                skipped.push(`${email}:error`);
                console.warn('LEGACY_TEST_REMOVE_FAILED', email, e);
            }
        }
    }
    return {
        ok: true,
        success: true,
        removedCount: removed.length,
        removed,
        skipped,
    };
});
/**
 * Sahibinin kendi hesabını (yalnızca PROTECTED_SUPER_ADMIN_UID) müşteri
 * tarafında kalıcı olarak canlı (live) davranacak şekilde test işaretlerinden
 * çıkarır. Bu, staff/{uid}.environment'ı (CRM login ortamı, zaten 'live')
 * ETKİLEMEZ — sadece users/{uid} üzerindeki isTestAccount/isSuperTestAccount/
 * testRunId/activeSuperTestRunId alanlarını temizler, ki
 * resolveCustomerJobCreateSandboxContext bu hesabı artık sandbox'a değil
 * canlıya yönlendirsin. Kasıtlı olarak dar kapsamlı: hedef uid parametresi
 * YOK, yalnızca çağıranın kendi hesabını değiştirebilir — bu bir genel
 * "kullanıcı düzenle" aracı değildir.
 */
exports.clearOwnTestAccountFlag = (0, https_1.onCall)(async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    if (uid !== staff_permissions_1.PROTECTED_SUPER_ADMIN_UID) {
        throw new https_1.HttpsError('permission-denied', 'Bu işlem yalnızca korumalı sahip hesabı için kullanılabilir.');
    }
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    await db().collection('users').doc(uid).set({
        isTestAccount: FieldValue.delete(),
        isSuperTestAccount: FieldValue.delete(),
        testRunId: FieldValue.delete(),
        activeSuperTestRunId: FieldValue.delete(),
    }, { merge: true });
    return { ok: true };
});
const PLAIN_REASONS = {
    customer_job_created: 'Keşif operatörü henüz kabul isteği göndermedi.',
    operator_request_sent: 'Müşteri keşif operatörünü seçmedi.',
    operator_selected: 'Keşif ödemesi yapılmadı.',
    discovery_paid: 'Keşif formu veya aktif görev başlatılmadı.',
    discovery_in_progress: 'Keşif formunda zorunlu alanlar veya Riskli Alan fotoğrafı eksik olabilir.',
    report_submitted: 'Müşteri ilk iş kartını onaylamadı.',
    first_child_published: 'Normal usta teklif vermedi.',
    offer_accepted_paid: 'İş ödemesi yapılmadı veya usta işe başlamadı.',
    provider_active: 'OTP onayı bekleniyor.',
    next_child_ready: 'Sıradaki iş müşteri onayı bekliyor.',
    normal_job_created: 'Normal usta teklif vermedi.',
};
exports.diagnoseSuperTestRun = (0, https_1.onCall)(async (request) => {
    await assertSuperTestOrAdmin(request);
    const testRunId = String(request.data?.testRunId ?? '').trim();
    if (!testRunId)
        throw new https_1.HttpsError('invalid-argument', 'testRunId gerekli');
    const runSnap = await db().collection('testRuns').doc(testRunId).get();
    if (!runSnap.exists)
        throw new https_1.HttpsError('not-found', 'Test bulunamadı');
    const run = runSnap.data();
    const step = String(run.currentStepId ?? '');
    const parentJobId = String(run.parentJobId ?? '');
    let job = null;
    if (parentJobId) {
        const j = await db().collection('jobs').doc(parentJobId).get();
        job = j.exists ? j.data() : null;
    }
    const childrenSnap = parentJobId
        ? await db().collection('jobs').where('parentDiscoveryJobId', '==', parentJobId).get()
        : null;
    const children = (childrenSnap?.docs ?? []).map((d) => ({
        id: d.id,
        ...d.data(),
    }));
    const eligibleChildren = children.filter((c) => {
        const st = String(c.status ?? '');
        return (c.visibleToNormalProviders === true &&
            c.customerApprovedForPublishing === true &&
            (st === 'ready_for_offers' || st === 'open' || st === 'waiting_offers') &&
            String(c.offerStatus ?? '') === 'waiting_offers');
    });
    let primaryReason = PLAIN_REASONS[step] ??
        `Beklenen işlem: ${run.currentExpectedAction ?? '—'} (${run.currentExpectedRole ?? '—'})`;
    let expectedRole = String(run.currentExpectedRole ?? '');
    let expectedAction = String(run.currentExpectedAction ?? '');
    if (job) {
        const status = String(job.status ?? '');
        const hasReport = job.discoveryReport != null;
        const execModel = String(job.customerExecutionModel ?? '').trim();
        const actionType = String(job.customerActionType ?? '').trim();
        if (step === 'operator_request_sent' && status === 'discovery_request_open') {
            primaryReason = 'Müşteri keşif operatörünü seçmedi.';
            expectedRole = 'customer';
            expectedAction = 'Operatör Seç';
        }
        else if (step === 'customer_job_created') {
            const reqs = await db()
                .collection('jobs')
                .doc(parentJobId)
                .collection('discoveryOperatorRequests')
                .limit(1)
                .get();
            if (reqs.empty) {
                primaryReason = 'Keşif operatörü henüz kabul isteği göndermedi.';
                expectedRole = 'discovery_operator';
                expectedAction = 'Kabul İsteği Gönder';
            }
        }
        else if (hasReport && children.length === 0) {
            primaryReason = 'Keşif raporu var ancak iş planı oluşmamış.';
            expectedRole = 'customer';
            expectedAction = 'Takılmış İş Planını Onar';
        }
        else if (hasReport && children.length > 0 && !execModel) {
            primaryReason = 'Müşteri çalışma modelini seçmemiş.';
            expectedRole = 'customer';
            expectedAction = 'Çalışma Modelini Seç';
        }
        else if (execModel === 'step_by_step' &&
            (status === 'workplan_waiting_first_job_approval' ||
                actionType === 'approve_first_workplan_jobs' ||
                children.some((c) => c.readyForCustomerApproval === true))) {
            primaryReason = 'Müşteri ilk iş kartını onaylamamış.';
            expectedRole = 'customer';
            expectedAction = 'İlk İş Kartını Teklif Almaya Aç';
        }
        else if (children.some((c) => c.customerApprovedForPublishing === true &&
            c.visibleToNormalProviders !== true)) {
            primaryReason = 'Child iş yayınlanmış ancak usta görünürlüğü kapalı.';
            expectedRole = 'provider_normal';
            expectedAction = 'Takılmış İş Planını Onar';
        }
        else if (eligibleChildren.length > 0) {
            primaryReason = 'Child iş yayınlandı — normal usta teklif vermeli.';
            expectedRole = 'provider_normal';
            expectedAction = 'Teklif Gönder';
        }
        else if (status === 'implementation_workplan_active' &&
            eligibleChildren.length === 0 &&
            children.length > 0) {
            const waiting = children.every((c) => String(c.status ?? '') === 'waiting_dependency' ||
                String(c.status ?? '') === 'draft_waiting_customer_approval');
            if (waiting) {
                primaryReason = 'Child iş dependency nedeniyle henüz açılamaz.';
            }
            else {
                primaryReason =
                    'İlk child iş onaylanmış ancak yayınlanmamış veya görünürlük kapalı.';
            }
            expectedRole = 'customer';
            expectedAction = 'Takılmış İş Planını Onar';
        }
        else if (status === 'implementation_workplan_active' &&
            eligibleChildren.length === 0) {
            primaryReason =
                'Yanlış parent iş normal ustaya gösterilmeye çalışılıyor.';
            expectedRole = 'provider_normal';
            expectedAction = 'Takılmış İş Planını Onar';
        }
    }
    return {
        ok: true,
        primaryReason,
        currentStepId: step,
        currentExpectedRole: expectedRole || run.currentExpectedRole,
        currentExpectedAction: expectedAction || run.currentExpectedAction,
        parentJobId,
        jobStatus: job?.status ?? null,
        technical: {
            testRunId,
            scenarioType: run.scenarioType,
            parent: job
                ? {
                    jobId: parentJobId,
                    status: job.status,
                    discoveryStatus: job.discoveryStatus,
                    workPlanStatus: job.workPlanStatus,
                    executionModelStatus: job.executionModelStatus,
                    customerExecutionModel: job.customerExecutionModel,
                    customerActionRequired: job.customerActionRequired,
                    customerActionType: job.customerActionType,
                    childJobIds: job.childJobIds ?? children.map((c) => c.id),
                    testRunId: job.testRunId,
                    customerActorKey: job.customerActorKey,
                }
                : null,
            children: children.map((c) => ({
                childJobId: c.id,
                title: c.title,
                category: c.categoryName ?? c.category,
                service: c.serviceName ?? c.serviceId,
                phaseIndex: c.phaseIndex,
                sequenceIndex: c.sequenceIndex,
                dependencyJobIds: c.dependencyJobIds,
                canStartInParallel: c.canStartInParallel,
                status: c.status,
                offerStatus: c.offerStatus,
                visibleToNormalProviders: c.visibleToNormalProviders,
                customerApprovedForPublishing: c.customerApprovedForPublishing,
                isTestData: c.isTestData,
                testRunId: c.testRunId,
                customerActorKey: c.customerActorKey,
                isProjectChild: c.isProjectChild,
            })),
            eligibleChildJobIds: eligibleChildren.map((c) => c.id),
            childCount: children.length,
        },
    };
});
