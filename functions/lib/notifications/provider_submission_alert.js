"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DOCUMENT_ALERT_QUIET_MS = void 0;
exports.documentsToAnnounce = documentsToAnnounce;
exports.startsFinanceReview = startsFinanceReview;
exports.notifyStaffOfProviderDocuments = notifyStaffOfProviderDocuments;
exports.notifyStaffOfProviderFinance = notifyStaffOfProviderFinance;
/**
 * Tells CRM staff when an usta hands something in for review: verification
 * documents ("Belgelerim") or IBAN and tax details. The records themselves are
 * listed in the CRM inbox (lib/screens/crm/crm_inbox.dart).
 */
const provider_review_policy_1 = require("../admin/provider_review_policy");
const provider_finance_private_1 = require("../payments/provider_finance_private");
const staff_alert_1 = require("./staff_alert");
/** An usta uploads several documents in a row; staff hear about the first. */
exports.DOCUMENT_ALERT_QUIET_MS = 30 * 60 * 1000;
const DOCUMENT_LABELS = {
    ...Object.fromEntries(provider_review_policy_1.REQUIRED_REVIEW_DOCS.map((doc) => [doc.docType, doc.label])),
    company_info_document: 'Şirket Bilgileri',
};
/** Upload time per document that waits for review. */
function pendingUploads(user) {
    const docs = user.verificationDocuments;
    const result = new Map();
    if (!docs || typeof docs !== 'object')
        return result;
    for (const [docType, entry] of Object.entries(docs)) {
        const doc = (entry && typeof entry === 'object' ? entry : {});
        if (doc.status !== 'pending')
            continue;
        const uploadedAt = doc.uploadedAt;
        result.set(docType, uploadedAt?.toMillis?.() ?? 0);
    }
    return result;
}
/** Documents this save handed in, or [] when staff need no (new) alert. */
function documentsToAnnounce(before, after) {
    if (after.isTestData === true || after.isTestAccount === true)
        return [];
    const was = pendingUploads(before);
    const added = [...pendingUploads(after)].filter(([docType, at]) => was.get(docType) !== at);
    if (added.length === 0)
        return [];
    const newest = Math.max(...added.map(([, at]) => at));
    if ([...was.values()].some((at) => newest - at < exports.DOCUMENT_ALERT_QUIET_MS))
        return [];
    return added.map(([docType]) => DOCUMENT_LABELS[docType] ?? docType.replace(/_/g, ' '));
}
/** True when a save puts the profile in front of staff (again). */
function startsFinanceReview(before, after) {
    const waits = (status) => provider_finance_private_1.PENDING_FINANCE_REVIEW_STATUSES.includes(status);
    return waits(after) && !waits(before);
}
function nameOf(user) {
    return String(user.displayName ?? user.fullName ?? '').trim() || 'Bir usta';
}
async function notifyStaffOfProviderDocuments(userId, before, after) {
    const labels = documentsToAnnounce(before, after);
    if (labels.length === 0)
        return;
    await (0, staff_alert_1.notifyStaffOfEvent)('Usta belge yükledi', `${nameOf(after)}: ${labels.join(', ')}`, {
        type: 'provider_documents',
        userId,
    }).catch((error) => console.error('notifyStaffOfEvent(provider_documents) failed', error));
}
async function notifyStaffOfProviderFinance(userId, user) {
    await (0, staff_alert_1.notifyStaffOfEvent)('Usta ödeme bilgilerini girdi', `${nameOf(user)}: IBAN ve vergi bilgileri onay bekliyor`, {
        type: 'provider_finance',
        userId,
    }).catch((error) => console.error('notifyStaffOfEvent(provider_finance) failed', error));
}
