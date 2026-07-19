"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetPrelaunchTransactionalData = exports.PRELAUNCH_TRANSACTIONAL_COLLECTIONS = exports.PRELAUNCH_RESET_CONFIRMATION = void 0;
exports.classifyTransactionalDoc = classifyTransactionalDoc;
exports.runPrelaunchResetCore = runPrelaunchResetCore;
exports.assertConfirmationForExecution = assertConfirmationForExecution;
/**
 * Canonical pre-launch transactional reset (admin-only).
 *
 * Deletes only SAFE test/pre-launch transactional records.
 * Preserves Auth users, member profiles, approvals, catalogs, legal templates.
 * Never deletes production or unclassified records automatically.
 */
const crypto_1 = require("crypto");
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-admin/firestore");
const storage_1 = require("firebase-admin/storage");
const panel_admin_auth_1 = require("./panel_admin_auth");
const admin_sdk_1 = require("./admin_sdk");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.PRELAUNCH_RESET_CONFIRMATION = 'CONFIRM_PRELAUNCH_RESET';
const SUPER_EMAIL = 'cleanza.supertest@cleanza.com.tr';
const CREATED_FOR_VALUES = new Set([
    'cleanza_super_test',
    'cleanza_simple_test',
]);
const TEST_EMAILS = [
    SUPER_EMAIL,
    'customer.test@cleanza.com.tr',
    'provider.test@cleanza.com.tr',
    'discovery.test@cleanza.com.tr',
];
/** Server allowlist — clients cannot invent collection names. */
exports.PRELAUNCH_TRANSACTIONAL_COLLECTIONS = [
    'jobs',
    'offers',
    'payments',
    'notifications',
    'notification_reminders',
    'tasks',
    'testRuns',
    'accountingEntries',
    'auditLogs',
    'teamProjectPackages',
    'teamProjectOffers',
    'teamProjectIssues',
    'teamProjectRatings',
    'teamInvitations',
    'teamProjects',
    'job_task_logs',
    'job_locations',
    'messages',
    'chats',
    'reviews',
    'legalDocumentInstances',
    'legalAcceptances',
    'legalAuditEvents',
    'contractChangeOrders',
    'legalDisputeCases',
    'protectedPendingActions',
    'projectExecutionModelChangeRequests',
];
function parseTruthy(value) {
    if (value === true || value === 1)
        return true;
    if (typeof value === 'string') {
        const n = value.trim().toLowerCase();
        return n === 'true' || n === '1';
    }
    return false;
}
function str(value) {
    return String(value ?? '').trim();
}
/** Pure classifier — exported for unit tests. */
function classifyTransactionalDoc(data, opts) {
    if (parseTruthy(data.isProduction) ||
        parseTruthy(data.productionData) ||
        str(data.environment).toLowerCase() === 'production') {
        return { classification: 'blocked', reason: 'production_marker' };
    }
    const provider = str(data.paymentProvider).toLowerCase();
    const isMock = parseTruthy(data.isMockPayment) ||
        provider === 'mock' ||
        str(data.paymentStatus).toLowerCase() === 'mock_paid';
    if (opts.collection === 'payments' &&
        (provider === 'iyzico' || provider === 'paytr') &&
        !isMock) {
        return { classification: 'blocked', reason: 'real_payment_provider' };
    }
    if (opts.collection === 'testRuns') {
        if (parseTruthy(data.isTestData) || parseTruthy(data.isSuperTestRun)) {
            return { classification: 'safe_to_delete', reason: 'test_run' };
        }
        return { classification: 'blocked', reason: 'unclassified_test_run' };
    }
    if (parseTruthy(data.isTestData)) {
        return { classification: 'safe_to_delete', reason: 'isTestData' };
    }
    if (str(data.testRunId)) {
        return { classification: 'safe_to_delete', reason: 'testRunId' };
    }
    if (CREATED_FOR_VALUES.has(str(data.createdFor))) {
        return { classification: 'safe_to_delete', reason: 'createdFor' };
    }
    const email = str(data.createdByUserEmail ?? data.customerEmail ?? data.email).toLowerCase();
    if (TEST_EMAILS.includes(email)) {
        return { classification: 'safe_to_delete', reason: 'test_email' };
    }
    const actor = str(data.customerActorKey ?? data.requesterActorKey ?? data.createdByActorKey);
    if (actor.startsWith('supertest:')) {
        return { classification: 'safe_to_delete', reason: 'supertest_actor' };
    }
    const ownerIds = [
        str(data.customerId),
        str(data.userId),
        str(data.providerId),
        str(data.acceptedProviderId),
        str(data.createdBy),
    ].filter(Boolean);
    if (ownerIds.some((id) => opts.testUids.has(id))) {
        return { classification: 'safe_to_delete', reason: 'owned_by_test_uid' };
    }
    return { classification: 'blocked', reason: 'unclassified' };
}
async function resolveTestUids() {
    const uids = new Set();
    for (const email of TEST_EMAILS) {
        try {
            const user = await (0, admin_sdk_1.adminAuth)().getUserByEmail(email);
            uids.add(user.uid);
        }
        catch {
            // account may not exist
        }
    }
    const snap = await db()
        .collection('users')
        .where('isSuperTestAccount', '==', true)
        .limit(50)
        .get();
    for (const doc of snap.docs) {
        uids.add(doc.id);
    }
    return uids;
}
async function paginateCollection(collection, pageSize = 400) {
    const all = [];
    let last;
    for (;;) {
        let q = db()
            .collection(collection)
            .orderBy(firestore_1.FieldPath.documentId())
            .limit(pageSize);
        if (last)
            q = q.startAfter(last);
        const snap = await q.get();
        if (snap.empty)
            break;
        all.push(...snap.docs);
        last = snap.docs[snap.docs.length - 1];
        if (snap.size < pageSize)
            break;
    }
    return all;
}
async function deleteSubcollections(parent, names) {
    const deleted = [];
    for (const name of names) {
        const snap = await parent.collection(name).limit(500).get();
        for (const doc of snap.docs) {
            // one more nesting for private/* leaves
            if (name === 'private') {
                const nested = await doc.ref.listCollections();
                for (const sub of nested) {
                    const nestedSnap = await sub.limit(200).get();
                    for (const n of nestedSnap.docs) {
                        await n.ref.delete();
                        deleted.push(n.ref.path);
                    }
                }
            }
            await doc.ref.delete();
            deleted.push(doc.ref.path);
        }
    }
    return deleted;
}
async function countCollection(name) {
    try {
        const snap = await db().collection(name).count().get();
        return snap.data().count;
    }
    catch {
        const docs = await paginateCollection(name, 500);
        return docs.length;
    }
}
async function gatherIdentityCounts() {
    let authUsers = 0;
    try {
        let pageToken;
        do {
            const page = await (0, admin_sdk_1.adminAuth)().listUsers(1000, pageToken);
            authUsers += page.users.length;
            pageToken = page.pageToken;
        } while (pageToken);
    }
    catch {
        authUsers = -1;
    }
    return {
        authUsers,
        userProfiles: await countCollection('users'),
        providerDocs: await countCollection('providers'),
        staffDocs: await countCollection('staff'),
        adminDocs: await countCollection('admins'),
        legalTemplates: await countCollection('legalDocumentTemplates'),
    };
}
const TRANSACTIONAL_POINTER_CLEAR = {
    activeSuperTestRunId: firestore_1.FieldValue.delete(),
    activeSuperTestScenario: firestore_1.FieldValue.delete(),
    activeSuperTestStep: firestore_1.FieldValue.delete(),
    activeSuperTestParentJobId: firestore_1.FieldValue.delete(),
    activeCustomerJobId: firestore_1.FieldValue.delete(),
    activeCustomerProjectId: firestore_1.FieldValue.delete(),
    activeCustomerFlowType: firestore_1.FieldValue.delete(),
    hasActiveCustomerFlow: false,
    activeJobId: firestore_1.FieldValue.delete(),
    isLockedByActiveJob: false,
    activeDiscoveryJobId: firestore_1.FieldValue.delete(),
    isLockedByDiscoveryJob: false,
    lockReason: firestore_1.FieldValue.delete(),
    lockedAt: firestore_1.FieldValue.delete(),
    pendingActionId: firestore_1.FieldValue.delete(),
    pendingPaymentId: firestore_1.FieldValue.delete(),
    activeAssignmentId: firestore_1.FieldValue.delete(),
    activeWorkPackageId: firestore_1.FieldValue.delete(),
    activeProjectId: firestore_1.FieldValue.delete(),
    currentProjectId: firestore_1.FieldValue.delete(),
    currentJobId: firestore_1.FieldValue.delete(),
    superTestState: {
        customer: { activeJobId: null, activeProjectId: null, hasActiveFlow: false },
        provider: { activeJobId: null, isLocked: false },
        discoveryOperator: { activeJobId: null, isLocked: false },
    },
    updatedAt: firestore_1.FieldValue.serverTimestamp(),
};
async function clearTransactionalPointers(testUids) {
    let cleared = 0;
    for (const uid of testUids) {
        await db().collection('users').doc(uid).set(TRANSACTIONAL_POINTER_CLEAR, {
            merge: true,
        });
        await db()
            .collection('providers')
            .doc(uid)
            .set({
            activeJobId: firestore_1.FieldValue.delete(),
            isLockedByActiveJob: false,
            activeDiscoveryJobId: firestore_1.FieldValue.delete(),
            isLockedByDiscoveryJob: false,
            lockReason: firestore_1.FieldValue.delete(),
            lockedAt: firestore_1.FieldValue.delete(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        }, { merge: true });
        cleared += 1;
    }
    return cleared;
}
async function deleteStorageForJobIds(jobIds) {
    if (jobIds.length === 0)
        return 0;
    (0, admin_sdk_1.ensureAdminApp)();
    let removed = 0;
    try {
        const bucket = (0, storage_1.getStorage)().bucket();
        for (const jobId of jobIds.slice(0, 400)) {
            for (const prefix of [
                `jobs/${jobId}/`,
                `job_media/${jobId}/`,
                `evidence/${jobId}/`,
                `discovery/${jobId}/`,
            ]) {
                const [files] = await bucket.getFiles({ prefix, maxResults: 200 });
                for (const file of files) {
                    // Never touch profile / provider verification / system prefixes.
                    const name = file.name;
                    if (name.startsWith('profile/') ||
                        name.startsWith('providers/') ||
                        name.startsWith('provider_docs/') ||
                        name.startsWith('legal_templates/') ||
                        name.startsWith('system/') ||
                        name.startsWith('catalog/')) {
                        continue;
                    }
                    await file.delete({ ignoreNotFound: true });
                    removed += 1;
                }
            }
        }
    }
    catch (e) {
        console.warn('PRELAUNCH_RESET_STORAGE_PARTIAL', e);
    }
    return removed;
}
async function mintFreshSuperTestRun(superUid) {
    const runRef = db().collection('testRuns').doc();
    const testRunId = runRef.id;
    await runRef.set({
        testRunId,
        isTestData: true,
        isSuperTestRun: true,
        scenarioType: 'discovery_sequential_project',
        status: 'active',
        createdByUid: superUid,
        createdFor: 'cleanza_super_test',
        parentJobId: null,
        jobCount: 0,
        projectCount: 0,
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    });
    await db()
        .collection('users')
        .doc(superUid)
        .set({
        activeSuperTestRunId: testRunId,
        activeSuperTestScenario: 'discovery_sequential_project',
        activeSuperTestStep: 'ready',
        activeSuperTestParentJobId: firestore_1.FieldValue.delete(),
        activeTestPersona: 'customer',
        hasActiveCustomerFlow: false,
        activeCustomerJobId: firestore_1.FieldValue.delete(),
        activeCustomerProjectId: firestore_1.FieldValue.delete(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    }, { merge: true });
    return testRunId;
}
async function runPrelaunchResetCore(params) {
    (0, admin_sdk_1.ensureAdminApp)();
    const idempotencyKey = str(params.idempotencyKey) || (0, crypto_1.randomUUID)();
    const auditRef = db().collection('prelaunchResetAudits').doc();
    const testUids = await resolveTestUids();
    const identityBefore = await gatherIdentityCounts();
    const collections = {};
    const blockedSamples = [];
    const deletedSamples = [];
    const safeJobIds = [];
    let deletedTotal = 0;
    let safeTotal = 0;
    let blockedTotal = 0;
    let scannedTotal = 0;
    for (const collection of exports.PRELAUNCH_TRANSACTIONAL_COLLECTIONS) {
        collections[collection] = {
            scanned: 0,
            safe: 0,
            blocked: 0,
            deleted: 0,
        };
        let docs = [];
        try {
            docs = await paginateCollection(collection);
        }
        catch (e) {
            console.warn('PRELAUNCH_RESET_COL_SCAN_FAILED', collection, e);
            continue;
        }
        for (const doc of docs) {
            const data = (doc.data() ?? {});
            collections[collection].scanned += 1;
            scannedTotal += 1;
            const { classification, reason } = classifyTransactionalDoc(data, {
                collection,
                testUids,
            });
            if (classification === 'blocked') {
                collections[collection].blocked += 1;
                blockedTotal += 1;
                if (blockedSamples.length < 40) {
                    blockedSamples.push({ path: doc.ref.path, reason });
                }
                continue;
            }
            collections[collection].safe += 1;
            safeTotal += 1;
            if (collection === 'jobs')
                safeJobIds.push(doc.id);
            if (params.dryRun)
                continue;
            if (collection === 'jobs') {
                const subDeleted = await deleteSubcollections(doc.ref, [
                    'discoveryOperatorRequests',
                    'private',
                ]);
                deletedSamples.push(...subDeleted.slice(0, 5));
                deletedTotal += subDeleted.length;
            }
            if (collection === 'teamProjects') {
                const subDeleted = await deleteSubcollections(doc.ref, [
                    'milestones',
                    'assignments',
                    'evidence',
                    'auditLogs',
                ]);
                deletedTotal += subDeleted.length;
            }
            if (collection === 'offers') {
                const subDeleted = await deleteSubcollections(doc.ref, [
                    'admin_financials',
                ]);
                deletedTotal += subDeleted.length;
            }
            await doc.ref.delete();
            collections[collection].deleted += 1;
            deletedTotal += 1;
            if (deletedSamples.length < 80)
                deletedSamples.push(doc.ref.path);
        }
    }
    // Cascade: child jobs that reference deleted parents via parentDiscoveryJobId
    // already scanned in jobs pagination if they carry markers; additionally
    // remove orphans whose parent is gone and customer is test uid.
    if (!params.dryRun) {
        const orphanChildren = await db()
            .collection('jobs')
            .where('isProjectChild', '==', true)
            .limit(400)
            .get();
        for (const doc of orphanChildren.docs) {
            const data = (doc.data() ?? {});
            const { classification } = classifyTransactionalDoc(data, {
                collection: 'jobs',
                testUids,
            });
            if (classification !== 'safe_to_delete')
                continue;
            const parentId = str(data.parentDiscoveryJobId ?? data.parentJobId);
            if (!parentId)
                continue;
            const parent = await db().collection('jobs').doc(parentId).get();
            if (parent.exists)
                continue;
            await deleteSubcollections(doc.ref, ['discoveryOperatorRequests', 'private']);
            await doc.ref.delete();
            deletedTotal += 1;
            collections.jobs.deleted += 1;
        }
    }
    let storageObjectsRemoved = 0;
    let pointersCleared = 0;
    let freshSuperTestRunId = null;
    if (!params.dryRun) {
        storageObjectsRemoved = await deleteStorageForJobIds(safeJobIds);
        pointersCleared = await clearTransactionalPointers(testUids);
        if (params.mintFreshRun !== false) {
            try {
                const superUser = await (0, admin_sdk_1.adminAuth)().getUserByEmail(SUPER_EMAIL);
                freshSuperTestRunId = await mintFreshSuperTestRun(superUser.uid);
            }
            catch (e) {
                console.warn('PRELAUNCH_RESET_FRESH_RUN_FAILED', e);
            }
        }
    }
    const identityAfter = params.dryRun
        ? identityBefore
        : await gatherIdentityCounts();
    const identityDrift = !params.dryRun &&
        identityBefore.authUsers >= 0 &&
        identityAfter.authUsers >= 0 &&
        (identityBefore.authUsers !== identityAfter.authUsers ||
            identityBefore.userProfiles !== identityAfter.userProfiles ||
            identityBefore.providerDocs !== identityAfter.providerDocs ||
            identityBefore.staffDocs !== identityAfter.staffDocs ||
            identityBefore.adminDocs !== identityAfter.adminDocs ||
            identityBefore.legalTemplates !== identityAfter.legalTemplates);
    if (identityDrift) {
        throw new https_1.HttpsError('internal', 'Kimlik/korunan koleksiyon sayıları beklenmedik şekilde değişti. Sıfırlama durduruldu.');
    }
    const result = {
        ok: true,
        dryRun: params.dryRun,
        idempotencyKey,
        auditId: auditRef.id,
        summary: {
            scannedTotal,
            safeTotal,
            blockedTotal,
            deletedTotal,
            storageObjectsRemoved,
            pointersCleared,
        },
        collections,
        preservedIdentity: identityBefore,
        blockedSamples,
        deletedSamples,
        storageObjectsRemoved,
        pointersCleared,
        freshSuperTestRunId,
        rootCauseNote: 'Prior cleanupSuperTestData used limit(800) marker scans, skipped teamProjects without isTestData, omitted payments/legal/private/job children cascades, and UI rehydrated via SuperTestSession + customerId job streams.',
    };
    await auditRef.set({
        auditId: auditRef.id,
        idempotencyKey,
        dryRun: params.dryRun,
        actorUid: params.actorUid,
        actorEmail: params.actorEmail ?? null,
        createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        summary: result.summary,
        collections: result.collections,
        preservedIdentity: result.preservedIdentity,
        blockedSampleCount: blockedSamples.length,
        freshSuperTestRunId,
        ok: true,
    });
    return result;
}
exports.resetPrelaunchTransactionalData = (0, https_1.onCall)({ timeoutSeconds: 540, memory: '1GiB' }, async (request) => {
    await assertPanelAdminOrSuperTestResetOperator(request);
    // Default dryRun=true; execute only when dryRun === false.
    const isDryRun = request.data?.dryRun === false ? false : true;
    const confirmation = str(request.data?.confirmationToken);
    const idempotencyKey = str(request.data?.idempotencyKey) || undefined;
    const mintFreshRun = request.data?.mintFreshRun !== false;
    if (!isDryRun && confirmation !== exports.PRELAUNCH_RESET_CONFIRMATION) {
        throw new https_1.HttpsError('failed-precondition', 'Onay jetonu gerekli. dryRun=false için confirmationToken=CONFIRM_PRELAUNCH_RESET gönderin.');
    }
    return runPrelaunchResetCore({
        dryRun: isDryRun,
        actorUid: request.auth.uid,
        actorEmail: str(request.auth?.token?.email),
        idempotencyKey,
        mintFreshRun,
    });
});
/**
 * Panel admins always; Super Test account may run this pre-launch wipe only
 * (test transactional data). Never grants Auth-user deletion.
 */
async function assertPanelAdminOrSuperTestResetOperator(request) {
    try {
        await (0, panel_admin_auth_1.assertPanelAdmin)(request);
        return;
    }
    catch (e) {
        if (!(e instanceof https_1.HttpsError) || e.code !== 'permission-denied') {
            throw e;
        }
    }
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli');
    const email = str(request.auth?.token?.email).toLowerCase();
    if (email !== SUPER_EMAIL) {
        throw new https_1.HttpsError('permission-denied', 'Bu işlemi yapma yetkiniz yok.');
    }
    const snap = await db().collection('users').doc(uid).get();
    const data = (snap.data() ?? {});
    if (!parseTruthy(data.isSuperTestAccount) || !parseTruthy(data.isTestAccount)) {
        throw new https_1.HttpsError('permission-denied', 'Bu işlemi yapma yetkiniz yok.');
    }
}
/** Test helper: confirmation gate. */
function assertConfirmationForExecution(dryRun, token) {
    if (dryRun)
        return true;
    return token === exports.PRELAUNCH_RESET_CONFIRMATION;
}
