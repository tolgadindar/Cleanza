"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PRODUCT_TAX_PLATE_MESSAGE = exports.PENDING_FINANCE_REVIEW_STATUSES = exports.FINANCE_REVIEW_STATUSES = exports.LEGAL_STATUSES = exports.PRIVATE_FINANCE_FIELDS = void 0;
exports.requiredFinanceFields = requiredFinanceFields;
exports.isCompleteFinanceProfile = isCompleteFinanceProfile;
exports.isApprovedFinanceProfile = isApprovedFinanceProfile;
exports.canInvoiceBuyer = canInvoiceBuyer;
exports.buyerFacingSeller = buyerFacingSeller;
exports.iyzicoTypeForApprovedProfile = iyzicoTypeForApprovedProfile;
exports.normalizeIban = normalizeIban;
exports.isValidTurkishIdentityNumber = isValidTurkishIdentityNumber;
exports.isValidTurkishIban = isValidTurkishIban;
exports.ibanBankName = ibanBankName;
exports.personNamesMatch = personNamesMatch;
exports.holderNameMatch = holderNameMatch;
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
/** Complete profiles that wait for a staff decision. */
exports.PENDING_FINANCE_REVIEW_STATUSES = ['pending_accounting_review', 'pending_document_review'];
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
/** Shown wherever an usta without a tax plate tries to sell a product. */
exports.PRODUCT_TAX_PLATE_MESSAGE = 'Ürün satışı için vergi levhası gerekir. Vergi levhanız varsa finans bilgilerinizden ekleyin.';
/**
 * Product sales need a seller who invoices the buyer (owner decision, 10 Dec
 * 2026): a company finance profile that accounting approved for invoicing.
 * Installation-only jobs are not affected.
 */
function canInvoiceBuyer(data) {
    return isApprovedFinanceProfile(data) && data.reviewStatus === 'approved_for_invoice';
}
/**
 * What a buyer must see about the seller before paying (Mesafeli Sözleşmeler
 * Yönetmeliği md. 5/1-b,c), from the profile accounting approved for invoicing.
 * A T.C. kimlik numarası is never shown: only a 10-digit vergi numarası is
 * passed on (a sole proprietor may have typed the 11-digit one in that field).
 */
function buyerFacingSeller(data) {
    if (!canInvoiceBuyer(data))
        return null;
    const clean = (value) => String(value ?? '')
        .replace(/(?<!\d)[1-9]\d{10}(?!\d)/g, (run) => (isValidTurkishIdentityNumber(run) ? '' : run))
        .trim();
    const taxNumber = String(data.taxNumber ?? '').replace(/\s/g, '');
    return {
        title: clean(data.legalStatus === 'PRIVATE_COMPANY' ? data.registeredTitle : data.legalCompanyTitle),
        taxNumber: /^\d{10}$/.test(taxNumber) ? taxNumber : null,
        address: clean(data.verifiedAddress),
        phone: clean(data.phoneNumber),
    };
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
// ---------------------------------------------------------------------------
// IBAN validity + account-holder name check (2026-10-03).
//
// Before this the IBAN was stored exactly as typed: a typo, a non-TR IBAN or
// somebody else's account all went to accounting looking identical. We cannot
// ask the bank who owns an IBAN, so this does what is possible server-side:
//  1. the IBAN must be a real Turkish IBAN (TR + 24 digits, mod-97 checksum);
//  2. the name the usta typed on the finance form must match the name on their
//     Cleanza account (a different person's name = a different person's IBAN is
//     the realistic mistake / fraud case) - staff see the result before approving;
//  3. the bank is shown (from the bank code) so staff can eyeball it.
// The bank-side ownership proof still happens when iyzico opens the sub-merchant.
// ---------------------------------------------------------------------------
function normalizeIban(raw) {
    return String(raw ?? '').replace(/\s+/g, '').toUpperCase();
}
/** T.C. kimlik numarası: 11 digits, first non-zero, with the two official check digits. */
function isValidTurkishIdentityNumber(raw) {
    const id = String(raw ?? '').replace(/\s+/g, '');
    if (!/^[1-9]\d{10}$/.test(id))
        return false;
    const d = id.split('').map(Number);
    const odd = d[0] + d[2] + d[4] + d[6] + d[8];
    const even = d[1] + d[3] + d[5] + d[7];
    const tenth = (((odd * 7 - even) % 10) + 10) % 10;
    if (tenth !== d[9])
        return false;
    return d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === d[10];
}
function isValidTurkishIban(raw) {
    const iban = normalizeIban(raw);
    if (!/^TR\d{24}$/.test(iban))
        return false;
    const rearranged = iban.slice(4) + iban.slice(0, 4);
    const numeric = rearranged.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
    let remainder = 0;
    for (const digit of numeric)
        remainder = (remainder * 10 + Number(digit)) % 97;
    return remainder === 1;
}
const BANK_BY_CODE = {
    '00010': 'Ziraat Bankası', '00012': 'Halkbank', '00015': 'Vakıfbank', '00046': 'Akbank',
    '00062': 'Garanti BBVA', '00064': 'İş Bankası', '00067': 'Yapı Kredi', '00111': 'QNB',
    '00134': 'DenizBank', '00032': 'TEB', '00099': 'ING', '00203': 'Albaraka Türk',
    '00205': 'Kuveyt Türk', '00206': 'Türkiye Finans', '00210': 'Vakıf Katılım',
    '00103': 'Fibabanka', '00059': 'Şekerbank', '00123': 'HSBC',
};
/** Bank name from the IBAN's bank code, or null when unknown / invalid. */
function ibanBankName(raw) {
    const iban = normalizeIban(raw);
    if (!isValidTurkishIban(iban))
        return null;
    return BANK_BY_CODE[iban.slice(4, 9)] ?? null;
}
function nameTokens(raw) {
    return String(raw ?? '')
        .replace(/İ/g, 'i')
        .replace(/I/g, 'ı')
        .toLowerCase()
        .replace(/ı/g, 'i')
        .replace(/ç/g, 'c')
        .replace(/ğ/g, 'g')
        .replace(/ö/g, 'o')
        .replace(/ş/g, 's')
        .replace(/ü/g, 'u')
        .replace(/[^a-z\s]/g, ' ')
        .split(/\s+/)
        .filter(Boolean);
}
/**
 * Two person names match when every word of the shorter name is in the longer
 * one (order and extra middle names ignored, Turkish letters folded, a lone
 * initial matches a word starting with it). Needs >= 2 words on both sides so
 * a single first name can never "match" by accident.
 */
function personNamesMatch(a, b) {
    const ta = nameTokens(a);
    const tb = nameTokens(b);
    if (ta.length < 2 || tb.length < 2)
        return false;
    const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
    return short.every((t) => long.some((u) => u === t || (t.length === 1 && u.startsWith(t)) || (u.length === 1 && t.startsWith(u))));
}
/**
 * Compares the name on the finance form with the name(s) on the usta's account.
 * 'unknown' when either side has no usable full name - never a false mismatch.
 */
function holderNameMatch(finance, user) {
    const financeName = `${finance.contactName ?? ''} ${finance.contactSurname ?? ''}`;
    if (nameTokens(financeName).length < 2)
        return 'unknown';
    const candidates = [
        user.fullName,
        user.legalName,
        `${user.firstName ?? ''} ${user.lastName ?? ''}`,
        user.displayName,
        user.publicDisplayName,
    ].filter((c) => nameTokens(c).length >= 2);
    if (!candidates.length)
        return 'unknown';
    return candidates.some((c) => personNamesMatch(financeName, c)) ? 'match' : 'mismatch';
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
        ibanValid: data.iban ? isValidTurkishIban(data.iban) : null,
        ibanBank: ibanBankName(data.iban),
        holderNameMatch: data.holderNameMatch ?? 'unknown',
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
