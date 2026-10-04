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
exports.purgeTestAccounts = exports.PURGE_TEST_ACCOUNTS_CONFIRMATION = void 0;
exports.evaluateTestAccountPurge = evaluateTestAccountPurge;
/**
 * Leftover test-account cleanup (2026-10-04, operatör talebi: "geçmişten kalan
 * test hesaplarını sil - usta müşteri hepsi").
 *
 * Permanent and irreversible, so it is deliberately two-step and conservative:
 *  1. `purgeTestAccounts` with `dryRun` (default) only LISTS the candidates.
 *  2. Execution needs the exact `uids` the operator chose from that list plus
 *     the confirmation token, and re-checks every account server-side.
 * A candidate must carry the server-written test markers (`isTestAccount` or
 * `isTestData` === true). Staff, the protected super admin, the caller, Cleanza
 * Ekibi members and any account with real (non-test) jobs or payments are never
 * candidates. Only the account itself (users / providers / providerFinancePrivate
 * docs + the Auth user) is removed; test jobs/offers/payments are left to the
 * existing transactional reset (reset_prelaunch_transactional.ts).
 */
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const staff_permissions_1 = require("../admin/staff_permissions");
const admin_sdk_1 = require("./admin_sdk");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.PURGE_TEST_ACCOUNTS_CONFIRMATION = 'CONFIRM_DELETE_TEST_ACCOUNTS';
function evaluateTestAccountPurge(f) {
    const no = (reason) => ({ eligible: false, reason });
    if (f.user.isTestAccount !== true && f.user.isTestData !== true)
        return no('Test işareti yok.');
    if (f.uid === staff_permissions_1.PROTECTED_SUPER_ADMIN_UID)
        return no('Korumalı süper yönetici.');
    if (f.uid === f.callerUid)
        return no('Kendi hesabınız.');
    if (f.hasStaffDoc)
        return no('Personel hesabı.');
    if (f.user.isCleanzaInternalTeam === true)
        return no('Cleanza Ekibi üyesi.');
    if (f.hasRealActivity)
        return no('Gerçek iş veya ödeme geçmişi var.');
    return { eligible: true };
}
function labelFor(uid, d) {
    const name = String(d.legalName ?? d.fullName ?? d.displayName ?? '').trim() ||
        `${String(d.firstName ?? '')} ${String(d.lastName ?? '')}`.trim();
    const role = d.isProvider === true ? 'usta' : 'müşteri';
    return `${name || uid} (${role})`;
}
async function hasRealActivity(uid) {
    const [asCustomer, asProvider, payments] = await Promise.all([
        db().collection('jobs').where('customerId', '==', uid).limit(20).get(),
        db().collection('jobs').where('providerId', '==', uid).limit(20).get(),
        db().collection('payments').where('providerId', '==', uid).limit(20).get(),
    ]);
    const real = (d) => d.data().isTestData !== true;
    const customerPayments = await db().collection('payments').where('customerId', '==', uid).limit(20).get();
    return [...asCustomer.docs, ...asProvider.docs, ...payments.docs, ...customerPayments.docs].some(real);
}
async function loadCandidates(callerUid) {
    const [byAccount, byData] = await Promise.all([
        db().collection('users').where('isTestAccount', '==', true).limit(500).get(),
        db().collection('users').where('isTestData', '==', true).limit(500).get(),
    ]);
    const docs = new Map();
    [...byAccount.docs, ...byData.docs].forEach((d) => docs.set(d.id, d));
    const out = [];
    for (const doc of docs.values()) {
        const user = doc.data();
        const [staffSnap, real] = await Promise.all([db().collection('staff').doc(doc.id).get(), hasRealActivity(doc.id)]);
        const decision = evaluateTestAccountPurge({
            uid: doc.id,
            user,
            callerUid,
            hasStaffDoc: staffSnap.exists,
            hasRealActivity: real,
        });
        out.push({
            uid: doc.id,
            label: labelFor(doc.id, user),
            eligible: decision.eligible,
            reason: decision.eligible ? null : decision.reason,
        });
    }
    out.sort((a, b) => Number(b.eligible) - Number(a.eligible) || a.label.localeCompare(b.label));
    return out;
}
exports.purgeTestAccounts = (0, https_1.onCall)({ region: 'us-central1', enforceAppCheck: true, timeoutSeconds: 540, memory: '512MiB' }, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    if (!ctx.isProtectedSuperAdmin && ctx.roleTemplate !== 'super_admin') {
        throw new https_1.HttpsError('permission-denied', 'Bu işlem yalnızca süper yönetici içindir.');
    }
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'providers.suspend');
    const candidates = await loadCandidates(ctx.uid);
    const executing = request.data?.dryRun === false;
    if (!executing) {
        return { dryRun: true, candidates, confirmationToken: exports.PURGE_TEST_ACCOUNTS_CONFIRMATION };
    }
    (0, staff_permissions_1.assertRecentSignIn)(request);
    if (String(request.data?.confirmationToken ?? '') !== exports.PURGE_TEST_ACCOUNTS_CONFIRMATION) {
        throw new https_1.HttpsError('failed-precondition', 'Onay jetonu gerekli.');
    }
    const requested = Array.isArray(request.data?.uids)
        ? [...new Set(request.data.uids.map((u) => String(u).trim()).filter(Boolean))]
        : [];
    if (requested.length === 0)
        throw new https_1.HttpsError('invalid-argument', 'Silinecek hesap seçilmedi.');
    if (requested.length > 200)
        throw new https_1.HttpsError('invalid-argument', 'En fazla 200 hesap silinebilir.');
    const eligible = new Map(candidates.filter((c) => c.eligible).map((c) => [c.uid, c]));
    const deleted = [];
    const skipped = [];
    for (const uid of requested) {
        if (!eligible.has(uid)) {
            skipped.push({ uid, reason: 'Silinebilir aday değil.' });
            continue;
        }
        try {
            const batch = db().batch();
            batch.delete(db().collection('users').doc(uid));
            batch.delete(db().collection('providers').doc(uid));
            batch.delete(db().collection('providerFinancePrivate').doc(uid));
            await batch.commit();
            try {
                await admin.auth().deleteUser(uid);
            }
            catch (error) {
                if (error.code !== 'auth/user-not-found')
                    throw error;
            }
            deleted.push(uid);
        }
        catch (error) {
            skipped.push({ uid, reason: error instanceof Error ? error.message : 'Silinemedi.' });
        }
    }
    await (0, staff_permissions_1.writeStaffAudit)({
        eventType: 'test_accounts_purged',
        actorUid: ctx.uid,
        deletedCount: deleted.length,
        skippedCount: skipped.length,
    });
    return { dryRun: false, deleted, skipped };
});
