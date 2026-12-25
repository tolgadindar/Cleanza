"use strict";
/**
 * Pure rules for approvals made by the office automation (Ofis İK), owner
 * decision 2026-12-10. The office can only APPROVE; rejecting, suspending and
 * taking an approval back stay with the owner in the CRM. Anything doubtful
 * writes nothing and goes to a human.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.REQUIRED_REVIEW_DOCS = exports.DEFAULT_DAILY_APPROVAL_LIMIT = void 0;
exports.parseReviewChecks = parseReviewChecks;
exports.reviewAccountRefusal = reviewAccountRefusal;
exports.evaluateProviderReview = evaluateProviderReview;
exports.isOfficeReviewableCategory = isOfficeReviewableCategory;
exports.planCategoryApprovals = planCategoryApprovals;
exports.dailyApprovalLimit = dailyApprovalLimit;
exports.istanbulDayKey = istanbulDayKey;
exports.DEFAULT_DAILY_APPROVAL_LIMIT = 15;
/** The three documents every usta needs, and the name the office checks each under. */
exports.REQUIRED_REVIEW_DOCS = [
    { check: 'identity', docType: 'identity_document', label: 'Kimlik Belgesi' },
    { check: 'residence', docType: 'residence_address_document', label: 'İkamet Adresi Belgesi' },
    { check: 'criminalRecord', docType: 'criminal_record_document', label: 'Adli Sicil Kaydı' },
];
/**
 * Never approved here: the product seller right has no document, and the two
 * dedicated domains have their own verification schemas.
 */
const NOT_OFFICE_CATEGORIES = new Set(['product_seller', 'pest_control', 'periodic_maintenance']);
/** Only a literal `ok: true` counts as passed. */
function parseReviewChecks(raw) {
    const source = (raw && typeof raw === 'object' ? raw : {});
    const answer = (value) => {
        if (value === undefined || value === null)
            return null;
        const v = (typeof value === 'object' ? value : {});
        return { ok: v.ok === true, note: String(v.note ?? '').trim().slice(0, 500) };
    };
    return {
        identity: answer(source.identity),
        residence: answer(source.residence),
        criminalRecord: answer(source.criminalRecord),
        professional: answer(source.professional),
    };
}
/** Whose application the office may look at at all. */
function reviewAccountRefusal(user) {
    if (!user || user.isProvider !== true)
        return 'not_provider';
    if (user.isTestAccount === true || user.isTestData === true)
        return 'test_account';
    const status = String(user.providerStatus ?? '').trim();
    if (status === 'pending_review')
        return null;
    if (status === 'approved')
        return 'already_approved';
    if (status === 'rejected' || status === 'suspended' || status === 'closed')
        return 'account_blocked';
    return 'not_pending_review';
}
/** A document counts only if the user doc lists it AND the file really exists. */
function documentProblem(user, uploadedFiles, docType) {
    const entry = user.verificationDocuments?.[docType];
    if (!entry || typeof entry !== 'object' || !uploadedFiles.has(docType))
        return 'documents_missing';
    return entry.status === 'rejected' ? 'document_rejected' : null;
}
function evaluateProviderReview(input) {
    const { user, uploadedFiles, checks, approvedToday, dailyLimit } = input;
    const refuse = (reason) => ({ approve: false, reason });
    const account = reviewAccountRefusal(user);
    if (account)
        return refuse(account);
    for (const doc of exports.REQUIRED_REVIEW_DOCS) {
        const problem = documentProblem(user, uploadedFiles, doc.docType);
        if (problem)
            return refuse(problem);
    }
    const allPassed = exports.REQUIRED_REVIEW_DOCS.every((doc) => checks[doc.check]?.ok === true);
    if (!allPassed || checks.professional?.ok === false)
        return refuse('needs_human');
    if (approvedToday >= dailyLimit)
        return refuse('daily_limit');
    return { approve: true };
}
function isOfficeReviewableCategory(request) {
    return (request.status === 'pending' &&
        request.requiredDocuments.length > 0 &&
        !NOT_OFFICE_CATEGORIES.has(request.categoryId));
}
/**
 * Which pending category requests get approved along with the account. A
 * category without its document is left pending; the account can still be
 * approved (the CRM treats the two separately as well).
 */
function planCategoryApprovals(input) {
    const approve = [];
    const skipped = [];
    for (const request of input.requests.filter(isOfficeReviewableCategory)) {
        const problem = request.requiredDocuments
            .map((docType) => documentProblem(input.user, input.uploadedFiles, docType))
            .find((p) => p !== null);
        const reason = problem ?? (input.checks.professional?.ok === true ? null : 'not_checked');
        if (!reason)
            approve.push(request);
        else
            skipped.push({ categoryId: request.categoryId, subcategoryId: request.subcategoryId, reason });
    }
    return { approve, skipped };
}
function dailyApprovalLimit(configured) {
    return typeof configured === 'number' && Number.isFinite(configured) && configured >= 0
        ? Math.floor(configured)
        : exports.DEFAULT_DAILY_APPROVAL_LIMIT;
}
/** Istanbul calendar day (UTC+3 all year). */
function istanbulDayKey(nowMs) {
    return new Date(nowMs + 3 * 3600000).toISOString().slice(0, 10);
}
