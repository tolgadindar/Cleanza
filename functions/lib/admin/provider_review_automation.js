"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.providerReviewDocsAutomation = exports.providerReviewAutomation = exports.OFFICE_ACTOR_ID = void 0;
exports.reviewProviderByOffice = reviewProviderByOffice;
/**
 * Office automation (Ofis İK) reviewing usta applications. Two endpoints,
 * both POST with the x-ofis-automation-key header (same key and pattern as
 * resolveCrmCaseAutomation):
 *   - providerReviewDocsAutomation: short-lived links to a pending usta's
 *     documents, so the office can look at them.
 *   - providerReviewAutomation: approve. There is no reject/suspend/undo.
 *
 * Writes go through the same core functions as the CRM callables
 * (provider_capability_admin.ts); the rules are in provider_review_policy.ts.
 * The approval notification comes from the existing users/{uid} trigger
 * (onUserProviderStatusUpdated). Daily limit:
 * system_settings/providerReviewAutomation.dailyApprovalLimit (default 15,
 * 0 switches approvals off).
 */
const storage_1 = require("firebase-admin/storage");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const crm_workspace_1 = require("./crm_workspace");
const provider_capability_admin_1 = require("./provider_capability_admin");
const provider_review_policy_1 = require("./provider_review_policy");
const staff_permissions_1 = require("./staff_permissions");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.OFFICE_ACTOR_ID = 'ofis_automation';
const OFFICE_ACTOR_LABEL = 'Ofis İK';
const DOCUMENT_LINK_MINUTES = 10;
function text(value) {
    return String(value ?? '').trim();
}
function officeActor(extra) {
    return {
        uid: exports.OFFICE_ACTOR_ID,
        email: null,
        audit: { actorType: exports.OFFICE_ACTOR_ID, actorLabel: OFFICE_ACTOR_LABEL, ...extra },
    };
}
/**
 * The usta's document files by document type, read from Storage itself — the
 * `url` on the user doc is written by the client and is never trusted.
 */
async function documentFiles(providerId) {
    const prefix = `users/${providerId}/verificationDocuments/`;
    const [files] = await (0, storage_1.getStorage)().bucket().getFiles({ prefix });
    const newestFirst = [...files].sort((a, b) => text(b.metadata.updated).localeCompare(text(a.metadata.updated)));
    const byType = new Map();
    for (const file of newestFirst) {
        const docType = file.name.slice(prefix.length).replace(/\.[^.]+$/, '');
        if (docType && !byType.has(docType))
            byType.set(docType, file);
    }
    return byType;
}
async function capabilityRequests(providerId) {
    const snap = await db().collection('providerCapabilities').where('providerId', '==', providerId).limit(50).get();
    return snap.docs.map((doc) => {
        const d = doc.data();
        return {
            categoryId: text(d.categoryId),
            subcategoryId: text(d.subcategoryId),
            status: text(d.status) || 'pending',
            requiredDocuments: Array.isArray(d.requiredDocuments) ? d.requiredDocuments.map(String) : [],
        };
    });
}
async function reviewProviderByOffice(input) {
    const { providerId, checks, note, nowMs } = input;
    const userRef = db().collection('users').doc(providerId);
    const settingsRef = db().collection('system_settings').doc('providerReviewAutomation');
    const files = await documentFiles(providerId);
    const uploadedFiles = new Set(files.keys());
    const day = (0, provider_review_policy_1.istanbulDayKey)(nowMs);
    // Decide and take one of today's slots in the same transaction.
    const claim = await db().runTransaction(async (tx) => {
        const settings = ((await tx.get(settingsRef)).data() ?? {});
        const user = (await tx.get(userRef)).data();
        const today = settings.usageDay === day && Array.isArray(settings.usageProviderIds)
            ? settings.usageProviderIds.map(String)
            : [];
        const others = today.filter((id) => id !== providerId);
        const decision = (0, provider_review_policy_1.evaluateProviderReview)({
            user,
            uploadedFiles,
            checks,
            approvedToday: others.length,
            dailyLimit: (0, provider_review_policy_1.dailyApprovalLimit)(settings.dailyApprovalLimit),
        });
        if (decision.approve) {
            tx.set(settingsRef, { usageDay: day, usageProviderIds: [...others, providerId] }, { merge: true });
        }
        return { decision, user: user ?? {} };
    });
    if (!claim.decision.approve)
        return { approved: false, reason: claim.decision.reason };
    const categories = (0, provider_review_policy_1.planCategoryApprovals)({
        user: claim.user,
        uploadedFiles,
        requests: await capabilityRequests(providerId),
        checks,
    });
    const noteByDoc = new Map(provider_review_policy_1.REQUIRED_REVIEW_DOCS.map((doc) => [doc.docType, checks[doc.check]?.note ?? '']));
    for (const request of categories.approve) {
        for (const docType of request.requiredDocuments) {
            if (!noteByDoc.has(docType))
                noteByDoc.set(docType, checks.professional?.note ?? '');
        }
    }
    for (const [docType, checkNote] of noteByDoc) {
        await (0, provider_capability_admin_1.applyVerificationDocumentStatus)({
            providerId,
            docType,
            status: 'approved',
            actor: officeActor({ note: checkNote }),
        });
    }
    for (const request of categories.approve) {
        const checkNote = checks.professional?.note ?? '';
        await (0, provider_capability_admin_1.applyProviderCapabilityStatus)({
            providerId,
            categoryId: request.categoryId,
            subcategoryId: request.subcategoryId,
            status: 'approved',
            expiryDate: null,
            notes: `${OFFICE_ACTOR_LABEL}: ${checkNote || 'belge kontrol edildi'}`,
            actor: officeActor({ note: checkNote }),
        });
    }
    // Last, so a failure above leaves the application pending and retryable.
    await (0, provider_capability_admin_1.applyProviderAccountStatus)({
        providerId,
        status: 'approved',
        reason: '',
        actor: officeActor({ note, checks }),
    });
    return {
        approved: true,
        categoriesApproved: categories.approve.map((c) => c.categoryId),
        categoriesSkipped: categories.skipped,
    };
}
/** Method + shared key + providerId; answers the request itself when invalid. */
function readOfficeRequest(req, res) {
    if (req.method !== 'POST') {
        res.status(405).send('method_not_allowed');
        return null;
    }
    const providedKey = text(req.header('x-ofis-automation-key'));
    if (!providedKey || !(0, crm_workspace_1.safeEqualStrings)(providedKey, crm_workspace_1.CRM_AUTOMATION_KEY.value())) {
        res.status(401).json({ error: 'unauthorized' });
        return null;
    }
    const body = (req.body ?? {});
    const providerId = text(body.providerId);
    if (!providerId || providerId.includes('/')) {
        res.status(400).json({ error: 'invalid_request' });
        return null;
    }
    return { providerId, body };
}
const OFFICE_ENDPOINT = { cors: false, invoker: 'public', secrets: [crm_workspace_1.CRM_AUTOMATION_KEY] };
/**
 * POST {providerId, action: 'approve', checks: {identity, residence,
 * criminalRecord, professional?}, note?}; each check is {ok, note?}.
 */
exports.providerReviewAutomation = (0, https_1.onRequest)(OFFICE_ENDPOINT, async (req, res) => {
    const request = readOfficeRequest(req, res);
    if (!request)
        return;
    const { providerId, body } = request;
    if (body.action !== 'approve') {
        res.status(400).json({ error: 'invalid_request' });
        return;
    }
    try {
        const result = await reviewProviderByOffice({
            providerId,
            checks: (0, provider_review_policy_1.parseReviewChecks)(body.checks),
            note: text(body.note).slice(0, 500),
            nowMs: Date.now(),
        });
        console.log('PROVIDER_REVIEW_AUTOMATION', {
            providerId,
            approved: result.approved,
            reason: result.approved ? null : result.reason,
        });
        res.status(200).json(result.approved
            ? { ok: true, ...result }
            : { ok: true, approved: false, skipped: result.reason, reason: result.reason });
    }
    catch (error) {
        console.error('PROVIDER_REVIEW_AUTOMATION_FAILED', {
            providerId,
            message: error instanceof Error ? error.message : String(error),
        });
        res.status(500).json({ error: 'internal' });
    }
});
/**
 * POST {providerId}. Only for an application waiting for review. The links
 * expire after 10 minutes and are never logged.
 */
exports.providerReviewDocsAutomation = (0, https_1.onRequest)(OFFICE_ENDPOINT, async (req, res) => {
    const request = readOfficeRequest(req, res);
    if (!request)
        return;
    const { providerId } = request;
    res.set('Cache-Control', 'no-store');
    try {
        const user = (await db().collection('users').doc(providerId).get()).data();
        const refusal = (0, provider_review_policy_1.reviewAccountRefusal)(user);
        if (!user || refusal) {
            res.status(200).json({ ok: true, skipped: refusal, reason: refusal });
            return;
        }
        const files = await documentFiles(providerId);
        const entries = user.verificationDocuments ?? {};
        const wanted = provider_review_policy_1.REQUIRED_REVIEW_DOCS.map((doc) => ({ docType: doc.docType, label: doc.label, categoryId: null }));
        for (const category of (await capabilityRequests(providerId)).filter(provider_review_policy_1.isOfficeReviewableCategory)) {
            for (const docType of category.requiredDocuments) {
                if (!wanted.some((w) => w.docType === docType)) {
                    wanted.push({ docType, label: docType.replace(/_/g, ' '), categoryId: category.categoryId });
                }
            }
        }
        const expires = Date.now() + DOCUMENT_LINK_MINUTES * 60000;
        const documents = [];
        const missing = [];
        for (const doc of wanted) {
            const file = files.get(doc.docType);
            const entry = entries[doc.docType];
            if (!file || !entry) {
                missing.push(doc.docType);
                continue;
            }
            const [url] = await file.getSignedUrl({ version: 'v4', action: 'read', expires });
            documents.push({
                ...doc,
                kind: doc.categoryId ? 'category' : 'required',
                status: text(entry.status) || 'pending',
                contentType: text(file.metadata.contentType),
                url,
            });
        }
        await (0, staff_permissions_1.writeStaffAudit)({
            eventType: 'provider_documents_viewed_by_automation',
            actorUid: exports.OFFICE_ACTOR_ID,
            actorType: exports.OFFICE_ACTOR_ID,
            actorLabel: OFFICE_ACTOR_LABEL,
            targetType: 'provider',
            providerId,
            docTypes: documents.map((d) => d.docType),
            isTestData: false,
        });
        res.status(200).json({
            ok: true,
            name: text(user.fullName) || `${text(user.firstName)} ${text(user.lastName)}`.trim() || text(user.displayName),
            city: text(user.serviceCity) || text(user.city),
            categories: Array.isArray(user.serviceCategories) ? user.serviceCategories.map(String) : [],
            documents,
            missing,
            expiresAt: new Date(expires).toISOString(),
        });
    }
    catch (error) {
        console.error('PROVIDER_REVIEW_DOCS_FAILED', {
            providerId,
            message: error instanceof Error ? error.message : String(error),
        });
        res.status(500).json({ error: 'internal' });
    }
});
