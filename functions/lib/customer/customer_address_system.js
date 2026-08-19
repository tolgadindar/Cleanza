"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.archiveCustomerSavedAddress = exports.upsertCustomerSavedAddress = exports.listCustomerSavedAddresses = exports.DEFAULT_CORPORATE_ADDRESS_LIMIT = exports.DEFAULT_INDIVIDUAL_ADDRESS_LIMIT = void 0;
exports.normalizeAddressKey = normalizeAddressKey;
exports.listCustomerSavedAddressesHandler = listCustomerSavedAddressesHandler;
exports.upsertCustomerSavedAddressHandler = upsertCustomerSavedAddressHandler;
exports.archiveCustomerSavedAddressHandler = archiveCustomerSavedAddressHandler;
/**
 * Phase 20 P1 — Saved customer addresses with server-enforced limits.
 */
const crypto_1 = require("crypto");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const db = () => (0, admin_sdk_1.adminFirestore)();
exports.DEFAULT_INDIVIDUAL_ADDRESS_LIMIT = 10;
exports.DEFAULT_CORPORATE_ADDRESS_LIMIT = 25;
function addressesCol(uid) {
    return db().collection('customer_saved_addresses').doc(uid).collection('addresses');
}
function normalizeAddressKey(input) {
    // Duplicate detection must key off the actual address text (fullAddress),
    // not `street` — the client never populates that field, so keying on it
    // collapsed every address in the same city/district/neighborhood onto the
    // same key and falsely rejected genuinely different addresses as
    // already-exists (e.g. home + workplace in the same mahalle).
    const parts = [
        (0, phone_verification_core_1.text)(input.city).toLowerCase(),
        (0, phone_verification_core_1.text)(input.district).toLowerCase(),
        (0, phone_verification_core_1.text)(input.neighborhood).toLowerCase(),
        (0, phone_verification_core_1.text)(input.fullAddress ?? input.line1).toLowerCase(),
        (0, phone_verification_core_1.text)(input.buildingNo).toLowerCase(),
    ];
    return parts.join('|');
}
async function resolveAddressLimit(uid) {
    const userSnap = await db().collection('users').doc(uid).get();
    const user = userSnap.data() ?? {};
    const configSnap = await db().collection('platform_config').doc('customer_addresses').get();
    const config = configSnap.data() ?? {};
    const isCorporate = user.customerType === 'corporate' ||
        user.isCorporateCustomer === true ||
        user.accountType === 'corporate';
    if (isCorporate) {
        return Number(config.corporateLimit ?? exports.DEFAULT_CORPORATE_ADDRESS_LIMIT);
    }
    return Number(config.individualLimit ?? exports.DEFAULT_INDIVIDUAL_ADDRESS_LIMIT);
}
async function countActiveAddresses(uid) {
    const snap = await addressesCol(uid).where('status', '==', 'active').get();
    return snap.size;
}
async function listCustomerSavedAddressesHandler(request) {
    const uid = (0, phone_verification_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const snap = await addressesCol(uid).orderBy('updatedAt', 'desc').limit(50).get();
    const limit = await resolveAddressLimit(uid);
    const activeCount = snap.docs.filter((d) => d.data().status === 'active').length;
    const addresses = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return {
        ok: true,
        addresses,
        activeCount,
        limit,
        remaining: Math.max(0, limit - activeCount),
    };
}
async function upsertCustomerSavedAddressHandler(request) {
    const uid = (0, phone_verification_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const input = request.data?.address;
    if (!input || typeof input !== 'object') {
        throw new https_1.HttpsError('invalid-argument', 'Adres bilgisi gerekli.');
    }
    const addr = input;
    const city = (0, phone_verification_core_1.text)(addr.city);
    const district = (0, phone_verification_core_1.text)(addr.district);
    const fullAddress = (0, phone_verification_core_1.text)(addr.fullAddress ?? addr.line1);
    if (city.length < 2 || district.length < 2 || fullAddress.length < 8) {
        throw new https_1.HttpsError('invalid-argument', 'Adres bilgileri eksik.');
    }
    const addressId = (0, phone_verification_core_1.text)(request.data?.addressId) || addressesCol(uid).doc().id;
    const ref = addressesCol(uid).doc(addressId);
    const normKey = normalizeAddressKey(addr);
    const limit = await resolveAddressLimit(uid);
    await db().runTransaction(async (tx) => {
        const existing = await tx.get(ref);
        const activeSnap = await tx.get(addressesCol(uid).where('status', '==', 'active'));
        const activeDocs = activeSnap.docs.filter((d) => d.id !== addressId);
        const duplicate = activeDocs.find((d) => (0, phone_verification_core_1.text)(d.data().normalizedKey) === normKey);
        if (duplicate) {
            throw new https_1.HttpsError('already-exists', 'Bu adres zaten kayıtlı.');
        }
        const isNewActive = !existing.exists || existing.data()?.status !== 'active';
        if (isNewActive && activeDocs.length >= limit) {
            throw new https_1.HttpsError('resource-exhausted', `En fazla ${limit} aktif adres kaydedebilirsiniz. Eski adresleri arşivleyin.`, { reasonCode: 'address_limit_reached', limit });
        }
        tx.set(ref, {
            addressId,
            customerId: uid,
            label: (0, phone_verification_core_1.text)(addr.label) || 'Adres',
            city,
            district,
            neighborhood: (0, phone_verification_core_1.text)(addr.neighborhood) || district,
            street: (0, phone_verification_core_1.text)(addr.street),
            buildingNo: (0, phone_verification_core_1.text)(addr.buildingNo),
            fullAddress,
            normalizedKey: normKey,
            status: (0, phone_verification_core_1.text)(addr.status) === 'archived' ? 'archived' : 'active',
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
            createdAt: existing.exists ? existing.data()?.createdAt ?? firestore_1.FieldValue.serverTimestamp() : firestore_1.FieldValue.serverTimestamp(),
            correlationId: `addr_${(0, crypto_1.randomUUID)().replace(/-/g, '').slice(0, 12)}`,
        }, { merge: true });
    });
    const activeCount = await countActiveAddresses(uid);
    return { ok: true, addressId, activeCount, limit, remaining: Math.max(0, limit - activeCount) };
}
async function archiveCustomerSavedAddressHandler(request) {
    const uid = (0, phone_verification_core_1.text)(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const addressId = (0, phone_verification_core_1.text)(request.data?.addressId);
    if (!addressId)
        throw new https_1.HttpsError('invalid-argument', 'Adres kimliği gerekli.');
    const ref = addressesCol(uid).doc(addressId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Adres bulunamadı.');
    await ref.set({ status: 'archived', archivedAt: firestore_1.FieldValue.serverTimestamp(), updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
    const limit = await resolveAddressLimit(uid);
    const activeCount = await countActiveAddresses(uid);
    return { ok: true, activeCount, limit, remaining: Math.max(0, limit - activeCount) };
}
exports.listCustomerSavedAddresses = (0, https_1.onCall)({ region: 'us-central1' }, listCustomerSavedAddressesHandler);
exports.upsertCustomerSavedAddress = (0, https_1.onCall)({ region: 'us-central1' }, upsertCustomerSavedAddressHandler);
exports.archiveCustomerSavedAddress = (0, https_1.onCall)({ region: 'us-central1' }, archiveCustomerSavedAddressHandler);
