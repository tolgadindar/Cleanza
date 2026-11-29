"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminCorrectProviderCategories = void 0;
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-admin/firestore");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const staff_permissions_1 = require("./staff_permissions");
const db = () => (0, admin_sdk_1.adminFirestore)();
// Mirrors lib/features/job_create/job_intake_config.dart's
// JobIntakeConfig.mainCategoryLabels — the backend has no copy of its own
// elsewhere either; keep these two lists in sync if the catalog changes.
const MAIN_CATEGORY_LABELS = [
    'Temizlik',
    'Su Tesisatı',
    'Elektrik',
    'Boya/Badana',
    'Montaj',
    'Tadilat',
    'Beyaz Eşya',
    'Kombi ve Klima',
    'Peyzaj',
    'Kapı/Pencere',
    'İlaçlama / Haşere',
    'Periyodik Bakım',
    'Çilingir',
    'Su Arıtma',
    'Demir Doğrama',
];
function text(value) {
    return String(value ?? '').trim();
}
/**
 * Staff-only correction for a provider's self-reported trade categories —
 * covers cases like a usta stating one trade at interview time (e.g.
 * "Komple Tadilat") but the account ending up with unrelated categories
 * (reported via WhatsApp support, 2026-10-10). The interview screen's own
 * selection UI is value-based (no index-mapping bug found there), so this
 * is a manual data correction, not an automated fix — hence staff-gated
 * rather than self-service.
 */
exports.adminCorrectProviderCategories = (0, https_1.onCall)({}, async (request) => {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'providers.review');
    const providerId = text(request.data?.providerId);
    const primaryCategory = text(request.data?.primaryCategory);
    const additionalCategories = Array.isArray(request.data?.additionalCategories)
        ? request.data.additionalCategories.map((c) => text(c)).filter(Boolean)
        : [];
    if (!providerId)
        throw new https_1.HttpsError('invalid-argument', 'providerId gerekli.');
    if (!primaryCategory)
        throw new https_1.HttpsError('invalid-argument', 'primaryCategory gerekli.');
    for (const c of [primaryCategory, ...additionalCategories]) {
        if (!MAIN_CATEGORY_LABELS.includes(c)) {
            throw new https_1.HttpsError('invalid-argument', `Bilinmeyen kategori: ${c}`);
        }
    }
    const ref = db().collection('users').doc(providerId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Usta bulunamadı.');
    const before = snap.data() ?? {};
    if (before.userType !== 'provider' && before.isProvider !== true) {
        throw new https_1.HttpsError('failed-precondition', 'Bu kullanıcı usta değil.');
    }
    const serviceCategories = [primaryCategory, ...additionalCategories];
    await ref.set({
        primaryCategory,
        profession: primaryCategory,
        serviceCategories,
        selectedCategories: serviceCategories,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    await db().collection('adminAuditEvents').add({
        type: 'provider_category_correction',
        actorUid: ctx.uid,
        actorEmail: ctx.email ?? null,
        providerId,
        before: {
            primaryCategory: before.primaryCategory ?? null,
            serviceCategories: before.serviceCategories ?? null,
        },
        after: { primaryCategory, serviceCategories },
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return { ok: true, primaryCategory, serviceCategories };
});
