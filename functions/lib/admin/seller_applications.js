"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateCrmSellerApplication = exports.getCrmSellerApplications = void 0;
exports.sellerContactPatch = sellerContactPatch;
exports.sellerLeadPatch = sellerLeadPatch;
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const staff_permissions_1 = require("./staff_permissions");
const seller_application_funnel_1 = require("../growth/seller_application_funnel");
async function loadSellerStaff(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'crm.access');
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'seller_prospects.work');
    if (ctx.environment !== 'live')
        throw new https_1.HttpsError('permission-denied', 'Canlı satıcı kayıtlarına erişim yok.');
    return ctx;
}
exports.getCrmSellerApplications = (0, https_1.onCall)({ enforceAppCheck: true }, async (request) => {
    await loadSellerStaff(request);
    return (0, seller_application_funnel_1.readSellerApplicationFunnel)((0, admin_sdk_1.adminFirestore)(), new Date(), { staffView: true });
});
function sellerContactPatch(action, current, staffUid, now) {
    if (action === 'contacted')
        return current.contactedAt ? {} : {
            contactedAt: now, contactedBy: staffUid,
        };
    if (action === 'product_promised') {
        if (!current.contactedAt)
            throw new https_1.HttpsError('failed-precondition', 'Önce görüşmeyi kaydedin.');
        return current.productPromisedAt ? {} : {
            productPromisedAt: now, productPromisedBy: staffUid,
        };
    }
    throw new https_1.HttpsError('invalid-argument', 'Geçersiz satıcı işlemi.');
}
/**
 * "Arandı" here also goes on the lead itself: the automated callers read it
 * there and leave this applicant alone.
 */
function sellerLeadPatch(action, lead, now) {
    return action === 'contacted' && !lead.calledAt ? { calledAt: now } : {};
}
exports.updateCrmSellerApplication = (0, https_1.onCall)({ enforceAppCheck: true }, async (request) => {
    const ctx = await loadSellerStaff(request);
    const id = request.data?.leadId;
    if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,120}$/.test(id)) {
        throw new https_1.HttpsError('invalid-argument', 'Başvuru bulunamadı.');
    }
    const db = (0, admin_sdk_1.adminFirestore)();
    const ref = db.collection('provider_quick_leads').doc(id);
    const contactRef = db.collection(seller_application_funnel_1.SELLER_APPLICATION_CONTACTS).doc(id);
    await db.runTransaction(async (tx) => {
        const data = (await tx.get(ref)).data();
        if (!data?.sellerApplicationAt || data.isTestData || data.isTestAccount || data.testRunId) {
            throw new https_1.HttpsError('not-found', 'Satıcı başvurusu bulunamadı.');
        }
        const current = (await tx.get(contactRef)).data() ?? {};
        const now = new Date();
        const patch = sellerContactPatch(request.data?.action, current, ctx.uid, now);
        if (Object.keys(patch).length)
            tx.set(contactRef, patch, { merge: true });
        const leadPatch = sellerLeadPatch(request.data?.action, data, now);
        if (Object.keys(leadPatch).length)
            tx.set(ref, leadPatch, { merge: true });
    });
    return { ok: true };
});
