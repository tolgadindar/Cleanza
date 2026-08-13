"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FINANCE_REVIEW_STATUSES = exports.LEGAL_STATUSES = exports.PRIVATE_FINANCE_FIELDS = void 0;
exports.requiredFinanceFields = requiredFinanceFields;
exports.isCompleteFinanceProfile = isCompleteFinanceProfile;
exports.isApprovedFinanceProfile = isApprovedFinanceProfile;
exports.iyzicoTypeForApprovedProfile = iyzicoTypeForApprovedProfile;
exports.maskedFinanceProfile = maskedFinanceProfile;
exports.assertPrivateFinanceIsolation = assertPrivateFinanceIsolation;
exports.assertLiveFinanceOwnership = assertLiveFinanceOwnership;
exports.clientSafeFinanceResult = clientSafeFinanceResult;
const https_1 = require("firebase-functions/v2/https");
exports.PRIVATE_FINANCE_FIELDS = [
    'subMerchantType', 'legalCompanyTitle', 'taxOffice', 'taxNumber', 'iban',
    'verifiedAddress', 'contactName', 'contactSurname', 'email', 'phoneNumber',
    'subMerchantKey', 'subMerchantExternalId', 'environment', 'providerId',
    'isTestData', 'testRunId', 'legalStatus', 'registeredTitle',
    'identityNumber', 'expenseVoucherDeclaration', 'expenseVoucherConsent',
    'reviewStatus', 'paymentEligible', 'invoiceCapable', 'reviewedAt', 'reviewedBy',
];
exports.LEGAL_STATUSES = [
    'LIMITED_OR_JOINT_STOCK_COMPANY', 'PRIVATE_COMPANY', 'PERSONAL_NON_TAXPAYER',
];
exports.FINANCE_REVIEW_STATUSES = [
    'draft', 'information_incomplete', 'pending_document_review',
    'pending_accounting_review', 'approved_for_invoice',
    'approved_for_expense_voucher', 'tax_registration_required', 'rejected',
    'suspended',
];
function requiredFinanceFields(type) {
    if (type === 'LIMITED_OR_JOINT_STOCK_COMPANY')
        return [
            'legalCompanyTitle', 'taxOffice', 'taxNumber', 'iban', 'verifiedAddress',
            'contactName', 'contactSurname', 'email', 'phoneNumber',
        ];
    if (type === 'PRIVATE_COMPANY')
        return [
            'registeredTitle', 'taxOffice', 'taxNumber', 'iban', 'verifiedAddress',
            'email', 'phoneNumber',
        ];
    return [
        'contactName', 'contactSurname', 'identityNumber', 'iban',
        'verifiedAddress', 'email', 'phoneNumber', 'expenseVoucherDeclaration',
        'expenseVoucherConsent',
    ];
}
function isCompleteFinanceProfile(data) {
    const type = String(data.legalStatus ?? '');
    if (!exports.LEGAL_STATUSES.includes(type))
        return false;
    return requiredFinanceFields(type).every((key) => typeof data[key] === 'boolean' ? data[key] === true : String(data[key] ?? '').trim().length > 0);
}
function isApprovedFinanceProfile(data) {
    const legal = String(data.legalStatus ?? '');
    const review = String(data.reviewStatus ?? '');
    return isCompleteFinanceProfile(data) && ((legal !== 'PERSONAL_NON_TAXPAYER' && review === 'approved_for_invoice') ||
        (legal === 'PERSONAL_NON_TAXPAYER' && review === 'approved_for_expense_voucher'));
}
function iyzicoTypeForApprovedProfile(data) {
    if (!isApprovedFinanceProfile(data)) {
        throw new https_1.HttpsError('failed-precondition', 'Ödeme profili muhasebe tarafından onaylanmadı.');
    }
    switch (data.legalStatus) {
        case 'LIMITED_OR_JOINT_STOCK_COMPANY': return 'LIMITED_OR_JOINT_STOCK_COMPANY';
        case 'PRIVATE_COMPANY': return 'PRIVATE_COMPANY';
        case 'PERSONAL_NON_TAXPAYER': return 'PERSONAL';
        default: throw new https_1.HttpsError('failed-precondition', 'Geçersiz yasal statü.');
    }
}
function masked(value, visible = 4) {
    const normalized = String(value ?? '').replace(/\s/g, '');
    return normalized ? `****${normalized.slice(-visible)}` : null;
}
function maskedFinanceProfile(data) {
    return {
        legalStatus: data.legalStatus ?? null,
        reviewStatus: data.reviewStatus ?? 'draft',
        paymentEligible: isApprovedFinanceProfile(data),
        invoiceCapable: data.reviewStatus === 'approved_for_invoice',
        ibanMasked: masked(data.iban),
        taxNumberMasked: masked(data.taxNumber),
        identityNumberMasked: masked(data.identityNumber),
        requiredFields: exports.LEGAL_STATUSES.includes(data.legalStatus)
            ? requiredFinanceFields(data.legalStatus) : [],
        // Non-sensitive fields are returned in full so the provider can see
        // exactly what is on file (previously only masked digits were sent
        // back, so the saved company/contact info was invisible to its owner
        // after submission — a usta had no way to confirm what they'd typed).
        legalCompanyTitle: data.legalCompanyTitle ?? null,
        registeredTitle: data.registeredTitle ?? null,
        taxOffice: data.taxOffice ?? null,
        verifiedAddress: data.verifiedAddress ?? null,
        contactName: data.contactName ?? null,
        contactSurname: data.contactSurname ?? null,
        email: data.email ?? null,
        phoneNumber: data.phoneNumber ?? null,
    };
}
function assertPrivateFinanceIsolation(finance, providerId, expectedRunId) {
    const runId = String(finance.testRunId ?? '').trim();
    if (!providerId || !expectedRunId || runId !== expectedRunId || finance.providerId !== providerId || finance.isTestData !== true || finance.environment !== 'sandbox' || finance.production === true || finance.isProduction === true) {
        throw new https_1.HttpsError('permission-denied', 'Sandbox ödeme hesabı izolasyonu doğrulanamadı.');
    }
}
/**
 * Live (real-money) equivalent of assertPrivateFinanceIsolation. A real
 * payment/payout/sub-merchant request must own the finance profile it
 * targets and must never touch a sandbox-tagged (test) profile — the
 * inverse of the sandbox check above, not a relaxation of it.
 */
function assertLiveFinanceOwnership(finance, providerId) {
    if (!providerId || finance.providerId !== providerId || finance.isTestData === true || finance.environment === 'sandbox') {
        throw new https_1.HttpsError('permission-denied', 'Ödeme hesabı sahipliği doğrulanamadı.');
    }
}
function clientSafeFinanceResult(environmentName = 'sandbox') {
    return { ok: true, status: 'active', environmentName };
}
