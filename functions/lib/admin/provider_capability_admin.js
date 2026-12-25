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
exports.adminReleaseProviderActiveJobLock = exports.setVerificationDocumentStatus = exports.closeProviderAccount = exports.adminBackfillPendingProviderStatus = exports.setProviderAccountStatus = exports.listProviderCapabilityRequests = exports.setRegulatedWorkGateMode = exports.setProviderCapabilityStatus = void 0;
exports.applyProviderCapabilityStatus = applyProviderCapabilityStatus;
exports.applyProviderAccountStatus = applyProviderAccountStatus;
exports.evaluateProviderClosure = evaluateProviderClosure;
exports.applyVerificationDocumentStatus = applyVerificationDocumentStatus;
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
const admin = __importStar(require("firebase-admin"));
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
    let expiryDate = null;
    if (expiryDateRaw) {
        const parsed = new Date(String(expiryDateRaw));
        if (!Number.isNaN(parsed.getTime()))
            expiryDate = parsed;
    }
    await applyProviderCapabilityStatus({
        providerId,
        categoryId,
        subcategoryId,
        status,
        expiryDate,
        notes,
        actor: { uid: ctx.uid, email: ctx.email },
    });
    return { ok: true };
});
async function applyProviderCapabilityStatus(input) {
    const { providerId, categoryId, subcategoryId, status, expiryDate, notes, actor } = input;
    const capId = subcategoryId
        ? `${providerId}_${categoryId}_${subcategoryId}`
        : `${providerId}_${categoryId}`;
    const ref = db().collection('providerCapabilities').doc(capId);
    const existing = await ref.get();
    if (!existing.exists) {
        throw new https_1.HttpsError('not-found', 'Usta bu kategori için henüz belge göndermemiş.');
    }
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    await ref.set({
        status,
        expiryDate: expiryDate ?? null,
        reviewNotes: notes || null,
        reviewedBy: actor.uid,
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
        actorUid: actor.uid,
        providerId,
        categoryId,
        subcategoryId: subcategoryId || null,
        status,
        isTestData: existing.data()?.isTestData === true,
        ...actor.audit,
    });
}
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
const VALID_ACCOUNT_STATUSES = new Set(['approved', 'rejected', 'suspended']);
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
        throw new https_1.HttpsError('invalid-argument', "status 'approved', 'rejected' veya 'suspended' olmalı.");
    }
    if ((status === 'rejected' || status === 'suspended') && !reason) {
        throw new https_1.HttpsError('invalid-argument', 'Bu işlem için neden gerekli.');
    }
    await applyProviderAccountStatus({
        providerId,
        status,
        reason,
        actor: { uid: ctx.uid, email: ctx.email },
    });
    return { ok: true };
});
async function applyProviderAccountStatus(input) {
    const { providerId, status, reason, actor } = input;
    const ref = db().collection('users').doc(providerId);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.isProvider !== true) {
        throw new https_1.HttpsError('not-found', 'Usta hesabı bulunamadı.');
    }
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    const common = {
        reviewedBy: actor.uid,
        reviewedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    };
    const payload = status === 'approved'
        ? {
            ...common,
            providerStatus: 'approved',
            isProviderApproved: true,
            approvedAt: FieldValue.serverTimestamp(),
            approvedByUid: actor.uid,
            approvedByEmail: actor.email,
            canBid: true,
            canSubmitOffers: true,
            canReceiveJobs: true,
            canReceiveScheduledJobs: true,
            canDoDiscovery: true,
            canReceiveEmergencyJobs: true,
            // Clears the automated 8-day no-response suspension
            // (provider_onboarding_nurture.ts sets isActive:false if a
            // provider never finished onboarding) — without this, a provider
            // who gets suspended and THEN finishes their application would
            // stay permanently blocked from bidding even after approval,
            // since isActiveProvider() checks isActive before anything else.
            isActive: true,
            // Scheduling's providerEligibilityFailure() (scheduling_system.ts)
            // and providerMapProjection() (admin_operations.ts) both gate
            // offer acceptance on the aggregate documentsApproved flag — no
            // other real (non-seed) admin path ever set it, so every
            // genuinely approved live provider was silently blocked from
            // ever having an offer accepted. Account approval is the actual
            // staff review step, so it's the correct place to flip this too.
            documentsApproved: true,
            // Same gap for availableNow: providerEligibilityFailure() also
            // requires users/{uid}.availableNow === true (or emergencyAvailable,
            // which likewise is never written to this doc — only to the
            // separate provider_calendars doc). No provider-facing screen
            // ever sets this field, so every real provider defaulted to
            // permanently "unavailable" and could never have an offer
            // accepted. Default newly-approved providers to available; a
            // proper self-service busy/available toggle is a follow-up.
            availableNow: true,
        }
        : status === 'suspended'
            ? {
                ...common,
                providerStatus: 'suspended',
                isProviderApproved: false,
                // Mirror the rejection-path lockout so a suspended provider
                // can't keep bidding/receiving jobs through some other flag
                // listApprovedProvidersHandler doesn't check — suspension must
                // actually stop the account, not just drop it off one list.
                canBid: false,
                canSubmitOffers: false,
                canReceiveJobs: false,
                canReceiveScheduledJobs: false,
                canDoDiscovery: false,
                canReceiveEmergencyJobs: false,
                availableNow: false,
                suspendedAt: FieldValue.serverTimestamp(),
                suspendedByUid: actor.uid,
                suspendedByEmail: actor.email,
                suspensionReason: reason,
            }
            : {
                ...common,
                providerStatus: 'rejected',
                isProviderApproved: false,
                rejectedAt: FieldValue.serverTimestamp(),
                rejectedByUid: actor.uid,
                rejectedByEmail: actor.email,
                rejectionReason: reason,
            };
    await ref.set(payload, { merge: true });
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'provider_account_status_changed',
        actorUid: actor.uid,
        providerId,
        status,
        reason: reason || null,
        isTestData: snap.data()?.isTestData === true,
        ...actor.audit,
    });
}
/**
 * One-off backfill for accounts created by the provider quick-signup path
 * (functions/src/identity/phone_otp.ts, provisionProviderSession) before the
 * 2026-10-11 fix that made it set providerStatus on creation. Those accounts
 * had providerStatus left completely unset, which made them invisible to
 * CRM's "Bekleyen başvurular" queue forever (that query requires
 * providerStatus=='pending_review' — see firestore_service.dart
 * getPendingProviderApplications). Deliberately narrow: only moves a
 * provider OUT of "no status at all" and INTO the review queue — refuses if
 * the account already has any providerStatus (approved/rejected/suspended/
 * already pending), so it can never be used to revert a reviewed decision.
 */
exports.adminBackfillPendingProviderStatus = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'providers.approve');
    const providerId = String(request.data?.providerId ?? '').trim();
    if (!providerId)
        throw new https_1.HttpsError('invalid-argument', 'providerId gerekli.');
    const ref = db().collection('users').doc(providerId);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.isProvider !== true) {
        throw new https_1.HttpsError('not-found', 'Usta hesabı bulunamadı.');
    }
    const existingStatus = String(snap.data()?.providerStatus ?? '').trim();
    if (existingStatus) {
        throw new https_1.HttpsError('failed-precondition', `Bu hesabın zaten bir providerStatus değeri var ('${existingStatus}') — backfill sadece boş kayıtlar içindir.`);
    }
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    await ref.set({
        providerStatus: 'pending_review',
        updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'provider_pending_status_backfilled',
        actorUid: ctx.uid,
        providerId,
        isTestData: snap.data()?.isTestData === true,
    });
    return { ok: true };
});
function evaluateProviderClosure(f) {
    const fail = (message) => ({ ok: false, message });
    if (!f.user || f.user.isProvider !== true)
        return fail('Usta hesabı bulunamadı.');
    if (f.isSelf)
        return fail('Kendi hesabınızı kapatamazsınız.');
    if (f.hasStaffDoc)
        return fail('Personel hesabı bu ekrandan kapatılamaz.');
    if (f.user.isCleanzaInternalTeam === true) {
        return fail('Önce hesabı Cleanza Ekibi üyeliğinden çıkarın.');
    }
    if (f.user.isLockedByActiveJob === true || String(f.user.activeJobId ?? '').trim() || f.openJobCount > 0) {
        return fail('Ustanın devam eden bir işi var. İş bitmeden hesap kapatılamaz.');
    }
    if (f.mode === 'delete') {
        if (f.hasCustomerJobs)
            return fail('Bu hesabın müşteri geçmişi var. Silmek yerine hesabı kapatın.');
        if (f.hasProviderJobs || f.hasOffers || f.hasPayments || f.hasVouchers || f.hasSubMerchant) {
            return fail('Hesabın iş, teklif veya ödeme geçmişi var. Kalıcı silinemez; hesabı kapatın.');
        }
        return { ok: true, disableSignIn: true };
    }
    // Closing a usta who is also a customer with history must not lock the customer side.
    return { ok: true, disableSignIn: !f.hasCustomerJobs };
}
const TERMINAL_JOB_STATUSES = new Set(['completed', 'cancelled', 'canceled', 'expired', 'closed', 'refunded', 'rejected']);
exports.closeProviderAccount = (0, https_1.onCall)({ region: 'us-central1', enforceAppCheck: true }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    const providerId = String(request.data?.providerId ?? '').trim();
    const reason = String(request.data?.reason ?? '').trim();
    const mode = request.data?.mode === 'delete' ? 'delete' : 'close';
    if (!providerId)
        throw new https_1.HttpsError('invalid-argument', 'providerId gerekli.');
    if (reason.length < 5)
        throw new https_1.HttpsError('invalid-argument', 'Neden en az 5 karakter olmalı.');
    if (mode === 'delete') {
        if (!ctx.isProtectedSuperAdmin && ctx.roleTemplate !== 'super_admin') {
            throw new https_1.HttpsError('permission-denied', 'Kalıcı silme yalnızca süper yönetici içindir.');
        }
        (0, staff_permissions_1.assertRecentSignIn)(request);
    }
    else {
        (0, staff_permissions_1.assertStaffPermission)(ctx, 'providers.suspend');
    }
    const database = db();
    const userRef = database.collection('users').doc(providerId);
    const [userSnap, staffSnap, providerJobs, customerJobs, offers, payments, vouchers, finance] = await Promise.all([
        userRef.get(),
        database.collection('staff').doc(providerId).get(),
        database.collection('jobs').where('providerId', '==', providerId).limit(50).get(),
        database.collection('jobs').where('customerId', '==', providerId).limit(1).get(),
        database.collection('offers').where('providerId', '==', providerId).limit(1).get(),
        database.collection('payments').where('providerId', '==', providerId).limit(1).get(),
        database.collection('expenseVouchersPrivate').where('providerId', '==', providerId).limit(1).get(),
        database.collection('providerFinancePrivate').doc(providerId).get(),
    ]);
    const decision = evaluateProviderClosure({
        mode,
        user: userSnap.exists ? userSnap.data() : undefined,
        isSelf: providerId === ctx.uid,
        hasStaffDoc: staffSnap.exists,
        openJobCount: providerJobs.docs.filter((d) => !TERMINAL_JOB_STATUSES.has(String(d.data().status ?? ''))).length,
        hasProviderJobs: !providerJobs.empty,
        hasCustomerJobs: !customerJobs.empty,
        hasOffers: !offers.empty,
        hasPayments: !payments.empty,
        hasVouchers: !vouchers.empty,
        hasSubMerchant: Boolean(String(finance.data()?.subMerchantKey ?? '').trim()),
    });
    if (!decision.ok)
        throw new https_1.HttpsError('failed-precondition', decision.message);
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    if (mode === 'delete') {
        const batch = database.batch();
        batch.delete(userRef);
        batch.delete(database.collection('providers').doc(providerId));
        batch.delete(database.collection('providerFinancePrivate').doc(providerId));
        await batch.commit();
        try {
            await admin.auth().deleteUser(providerId);
        }
        catch (error) {
            if (error.code !== 'auth/user-not-found')
                throw error;
        }
    }
    else {
        const closed = {
            providerStatus: 'closed',
            isProviderApproved: false,
            canBid: false,
            canSubmitOffers: false,
            canReceiveJobs: false,
            canReceiveScheduledJobs: false,
            canDoDiscovery: false,
            canReceiveEmergencyJobs: false,
            availableNow: false,
            accountClosedAt: FieldValue.serverTimestamp(),
            accountClosedByUid: ctx.uid,
            accountClosedReason: reason,
            updatedAt: FieldValue.serverTimestamp(),
        };
        await userRef.set(closed, { merge: true });
        const providerDoc = database.collection('providers').doc(providerId);
        if ((await providerDoc.get()).exists)
            await providerDoc.set(closed, { merge: true });
        if (decision.disableSignIn) {
            await admin.auth().updateUser(providerId, { disabled: true });
            await admin.auth().revokeRefreshTokens(providerId);
        }
    }
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: mode === 'delete' ? 'provider_account_deleted' : 'provider_account_closed',
        actorUid: ctx.uid,
        providerId,
        reason,
        signInDisabled: decision.disableSignIn,
        isTestData: userSnap.data()?.isTestData === true,
    });
    return { ok: true, mode, signInDisabled: decision.disableSignIn };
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
    await applyVerificationDocumentStatus({
        providerId,
        docType,
        status,
        actor: { uid: ctx.uid, email: ctx.email },
    });
    return { ok: true };
});
async function applyVerificationDocumentStatus(input) {
    const { providerId, docType, status, actor } = input;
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
                reviewedBy: actor.uid,
                reviewedAt: FieldValue.serverTimestamp(),
            },
        },
        updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'verification_document_status_changed',
        actorUid: actor.uid,
        providerId,
        docType,
        status,
        isTestData: snap.data()?.isTestData === true,
        ...actor.audit,
    });
}
/**
 * Admin-only stopgap that clears a provider's active-job lock
 * (activeJobId/isLockedByActiveJob/lockReason) without going through the
 * normal confirmJobOtp completion path — for jobs left stuck by data
 * corruption (e.g. the markWorkFinished client bug fixed alongside this,
 * which used to write status:'completed' straight to Firestore, skipping
 * the OTP confirmation that's the only other place this lock is normally
 * cleared). Mirrors confirmJobOtp's exact clearing payload
 * (functions/src/payments/confirm_job_otp.ts) so the provider ends up in
 * the same state a real OTP confirmation would have left them in.
 */
exports.adminReleaseProviderActiveJobLock = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'providers.approve');
    let providerId = String(request.data?.providerId ?? '').trim();
    const email = String(request.data?.email ?? '').trim().toLowerCase();
    const reason = String(request.data?.reason ?? '').trim();
    if (!providerId && email) {
        const byEmail = await db().collection('users').where('email', '==', email).limit(1).get();
        if (byEmail.empty)
            throw new https_1.HttpsError('not-found', 'Bu e-postayla kullanıcı bulunamadı.');
        providerId = byEmail.docs[0].id;
    }
    if (!providerId || !reason)
        throw new https_1.HttpsError('invalid-argument', 'Usta ve gerekçe zorunludur.');
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    const lockPayload = {
        activeJobId: FieldValue.delete(),
        isLockedByActiveJob: false,
        lockReason: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
    };
    const userRef = db().collection('users').doc(providerId);
    const userSnap = await userRef.get();
    if (!userSnap.exists)
        throw new https_1.HttpsError('not-found', 'Usta bulunamadı.');
    await userRef.set(lockPayload, { merge: true });
    const providerRef = db().collection('providers').doc(providerId);
    if ((await providerRef.get()).exists) {
        await providerRef.set(lockPayload, { merge: true });
    }
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'provider_active_job_lock_released',
        actorUid: ctx.uid,
        providerId,
        reason,
        isTestData: userSnap.data()?.isTestData === true,
    });
    return { ok: true };
});
