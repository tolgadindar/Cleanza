"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setVerificationDocumentStatus = exports.setProviderAccountStatus = exports.listProviderCapabilityRequests = exports.setRegulatedWorkGateMode = exports.setProviderCapabilityStatus = void 0;
/**
 * Admin review for provider regulated-work capabilities (usta belge sistemi,
 * operatör onayı 2026-08-03). Companion to
 * functions/src/marketplace/regulated_work_gate.ts, which reads the
 * providerCapabilities collection this file writes to. The provider-facing
 * submitProviderCapabilityRequest callable can only ever create a 'pending'
 * record — approval/rejection is exclusively done here, gated by the
 * existing 'providers.approve' staff permission (see DO_NOT_DUPLICATE.md —
 * CRM authorization canonical owner is staff_permissions.ts).
 */
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const staff_permissions_1 = require("./staff_permissions");
const db = () => (0, admin_sdk_1.adminFirestore)();
const VALID_STATUSES = new Set(['approved', 'rejected', 'pending']);
exports.setProviderCapabilityStatus = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'providers.approve');
    const providerId = String(request.data?.providerId ?? '').trim();
    const categoryId = String(request.data?.categoryId ?? '').trim();
    const subcategoryId = String(request.data?.subcategoryId ?? '').trim();
    const status = String(request.data?.status ?? '').trim();
    const expiryDateRaw = request.data?.expiryDate;
    const notes = String(request.data?.notes ?? '').trim();
    if (!providerId)
        throw new https_1.HttpsError('invalid-argument', 'providerId gerekli.');
    if (!categoryId)
        throw new https_1.HttpsError('invalid-argument', 'categoryId gerekli.');
    if (!VALID_STATUSES.has(status)) {
        throw new https_1.HttpsError('invalid-argument', "status 'approved', 'rejected' veya 'pending' olmalı.");
    }
    const capId = subcategoryId
        ? `${providerId}_${categoryId}_${subcategoryId}`
        : `${providerId}_${categoryId}`;
    const ref = db().collection('providerCapabilities').doc(capId);
    const existing = await ref.get();
    if (!existing.exists) {
        throw new https_1.HttpsError('not-found', 'Usta bu kategori için henüz belge göndermemiş.');
    }
    let expiryDate = null;
    if (expiryDateRaw) {
        const parsed = new Date(String(expiryDateRaw));
        if (!Number.isNaN(parsed.getTime()))
            expiryDate = parsed;
    }
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    await ref.set({
        status,
        expiryDate: expiryDate ?? null,
        reviewNotes: notes || null,
        reviewedBy: ctx.uid,
        reviewedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    // Publicly-safe summary denormalized onto the already-public users/{uid}
    // doc — only the category label, never document files/numbers — so the
    // customer-facing provider profile can show "onaylı belge" without
    // opening the staff/provider-only providerCapabilities collection to
    // wider read access (see firestore.rules match /providerCapabilities/).
    await db()
        .collection('users')
        .doc(providerId)
        .set({
        approvedCapabilityCategories: status === 'approved'
            ? FieldValue.arrayUnion(categoryId)
            : FieldValue.arrayRemove(categoryId),
    }, { merge: true });
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'provider_capability_status_changed',
        actorUid: ctx.uid,
        providerId,
        categoryId,
        subcategoryId: subcategoryId || null,
        status,
        isTestData: existing.data()?.isTestData === true,
    });
    return { ok: true };
});
const VALID_GATE_MODES = new Set(['grandfather', 'strict']);
/**
 * Toggles the regulated-work eligibility gate's rollout mode (usta belge
 * sistemi, operatör talebi 2026-08-03 — "otomatik grandfather dönemimiz
 * olsun ... sonrasında daha da sıkı olacak"). Launch default (no doc, or
 * this callable never invoked) is 'grandfather' — see
 * regulated_work_gate.ts's regulatedWorkGateMode().
 */
exports.setRegulatedWorkGateMode = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'providers.approve');
    const mode = String(request.data?.mode ?? '').trim();
    if (!VALID_GATE_MODES.has(mode)) {
        throw new https_1.HttpsError('invalid-argument', "mode 'grandfather' veya 'strict' olmalı.");
    }
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    await db().collection('system_settings').doc('regulatedWorkGate').set({
        mode,
        updatedBy: ctx.uid,
        updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'regulated_work_gate_mode_changed',
        actorUid: ctx.uid,
        mode,
    });
    return { ok: true, mode };
});
/** CRM list view: pending-first, then everything else, newest first. */
exports.listProviderCapabilityRequests = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'providers.approve');
    const statusFilter = String(request.data?.status ?? '').trim();
    let query = db().collection('providerCapabilities');
    if (VALID_STATUSES.has(statusFilter)) {
        query = query.where('status', '==', statusFilter);
    }
    const snap = await query.limit(200).get();
    const items = snap.docs.map((doc) => {
        const data = doc.data();
        return {
            id: doc.id,
            providerId: String(data.providerId ?? ''),
            categoryId: String(data.categoryId ?? ''),
            subcategoryId: data.subcategoryId ? String(data.subcategoryId) : null,
            subcategoryLabel: data.subcategoryLabel ? String(data.subcategoryLabel) : null,
            status: String(data.status ?? 'pending'),
            requiredDocuments: Array.isArray(data.requiredDocuments)
                ? data.requiredDocuments.map(String)
                : [],
            submittedAt: data.submittedAt ?? null,
            reviewedAt: data.reviewedAt ?? null,
            reviewedBy: data.reviewedBy ?? null,
            reviewNotes: data.reviewNotes ?? null,
            isTestData: data.isTestData === true,
        };
    });
    items.sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending')
            return -1;
        if (b.status === 'pending' && a.status !== 'pending')
            return 1;
        return 0;
    });
    const gateModeSnap = await db().collection('system_settings').doc('regulatedWorkGate').get();
    const gateMode = gateModeSnap.data()?.mode === 'strict' ? 'strict' : 'grandfather';
    return { ok: true, items, gateMode };
});
const VALID_ACCOUNT_STATUSES = new Set(['approved', 'rejected']);
/**
 * The actual account-level provider approval gate — separate from both
 * category-specific providerCapabilities (above) and general verification
 * documents (below). This is what flips users/{uid}.providerStatus from
 * 'pending_review' to 'approved', the field
 * marketplace/provider_offer_eligibility.ts checks before a provider can
 * submit any offer. Until this callable existed, no CRM action could ever
 * take a provider out of pending_review (usta belge sistemi genişletmesi,
 * 2026-08-17 — operatör talebi).
 */
exports.setProviderAccountStatus = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'providers.approve');
    const providerId = String(request.data?.providerId ?? '').trim();
    const status = String(request.data?.status ?? '').trim();
    const reason = String(request.data?.reason ?? '').trim();
    if (!providerId)
        throw new https_1.HttpsError('invalid-argument', 'providerId gerekli.');
    if (!VALID_ACCOUNT_STATUSES.has(status)) {
        throw new https_1.HttpsError('invalid-argument', "status 'approved' veya 'rejected' olmalı.");
    }
    if (status === 'rejected' && !reason) {
        throw new https_1.HttpsError('invalid-argument', 'Ret için neden gerekli.');
    }
    const ref = db().collection('users').doc(providerId);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.isProvider !== true) {
        throw new https_1.HttpsError('not-found', 'Usta hesabı bulunamadı.');
    }
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    const common = {
        reviewedBy: ctx.uid,
        reviewedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    };
    const payload = status === 'approved'
        ? {
            ...common,
            providerStatus: 'approved',
            isProviderApproved: true,
            approvedAt: FieldValue.serverTimestamp(),
            approvedByUid: ctx.uid,
            approvedByEmail: ctx.email,
            canBid: true,
            canSubmitOffers: true,
            canReceiveJobs: true,
            canReceiveScheduledJobs: true,
            canDoDiscovery: true,
            canReceiveEmergencyJobs: true,
        }
        : {
            ...common,
            providerStatus: 'rejected',
            isProviderApproved: false,
            rejectedAt: FieldValue.serverTimestamp(),
            rejectedByUid: ctx.uid,
            rejectedByEmail: ctx.email,
            rejectionReason: reason,
        };
    await ref.set(payload, { merge: true });
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'provider_account_status_changed',
        actorUid: ctx.uid,
        providerId,
        status,
        reason: reason || null,
        isTestData: snap.data()?.isTestData === true,
    });
    return { ok: true };
});
const VALID_DOCUMENT_STATUSES = new Set(['approved', 'rejected']);
/**
 * Approves/rejects one general verification document (identity, address,
 * criminal record, company info) uploaded via the provider's "Belgelerim"
 * screen (users/{uid}.verificationDocuments.{docType}) — separate from the
 * category-specific providerCapabilities collection above.
 */
exports.setVerificationDocumentStatus = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'providers.approve');
    const providerId = String(request.data?.providerId ?? '').trim();
    const docType = String(request.data?.docType ?? '').trim();
    const status = String(request.data?.status ?? '').trim();
    if (!providerId)
        throw new https_1.HttpsError('invalid-argument', 'providerId gerekli.');
    if (!docType)
        throw new https_1.HttpsError('invalid-argument', 'docType gerekli.');
    if (!VALID_DOCUMENT_STATUSES.has(status)) {
        throw new https_1.HttpsError('invalid-argument', "status 'approved' veya 'rejected' olmalı.");
    }
    const ref = db().collection('users').doc(providerId);
    const snap = await ref.get();
    const existing = snap.data()?.verificationDocuments;
    if (!snap.exists || !existing || typeof existing !== 'object' || !(docType in existing)) {
        throw new https_1.HttpsError('not-found', 'Usta bu belgeyi henüz yüklememiş.');
    }
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    await ref.set({
        verificationDocuments: {
            [docType]: {
                status,
                reviewedBy: ctx.uid,
                reviewedAt: FieldValue.serverTimestamp(),
            },
        },
        updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'verification_document_status_changed',
        actorUid: ctx.uid,
        providerId,
        docType,
        status,
        isTestData: snap.data()?.isTestData === true,
    });
    return { ok: true };
});
