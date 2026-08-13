"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const provider_finance_private_1 = require("./provider_finance_private");
const expense_voucher_1 = require("./expense_voucher");
const company = {
    legalStatus: 'LIMITED_OR_JOINT_STOCK_COMPANY', legalCompanyTitle: 'Example',
    taxOffice: 'Office', taxNumber: '123', iban: 'TR001234', verifiedAddress: 'Address',
    contactName: 'A', contactSurname: 'B', email: 'a@example.test', phoneNumber: '+900',
};
const personal = {
    legalStatus: 'PERSONAL_NON_TAXPAYER', contactName: 'A', contactSurname: 'B',
    identityNumber: '123', iban: 'TR001234', verifiedAddress: 'Address',
    email: 'a@example.test', phoneNumber: '+900', expenseVoucherDeclaration: true,
    expenseVoucherConsent: true,
};
(0, node_test_1.default)('each legal status exposes only its required field contract', () => {
    (0, strict_1.default)((0, provider_finance_private_1.requiredFinanceFields)('LIMITED_OR_JOINT_STOCK_COMPANY').includes('legalCompanyTitle'));
    (0, strict_1.default)((0, provider_finance_private_1.requiredFinanceFields)('PRIVATE_COMPANY').includes('registeredTitle'));
    (0, strict_1.default)((0, provider_finance_private_1.requiredFinanceFields)('PERSONAL_NON_TAXPAYER').includes('expenseVoucherConsent'));
});
(0, node_test_1.default)('incomplete profiles cannot be approved or mapped', () => {
    strict_1.default.equal((0, provider_finance_private_1.isCompleteFinanceProfile)({ ...company, iban: '' }), false);
    strict_1.default.equal((0, provider_finance_private_1.isApprovedFinanceProfile)({ ...company, reviewStatus: 'pending_document_review' }), false);
    strict_1.default.throws(() => (0, provider_finance_private_1.iyzicoTypeForApprovedProfile)({ ...company, reviewStatus: 'pending_document_review' }));
});
(0, node_test_1.default)('company mapping requires invoice approval', () => {
    const approved = { ...company, reviewStatus: 'approved_for_invoice' };
    strict_1.default.equal((0, provider_finance_private_1.isApprovedFinanceProfile)(approved), true);
    strict_1.default.equal((0, provider_finance_private_1.iyzicoTypeForApprovedProfile)(approved), 'LIMITED_OR_JOINT_STOCK_COMPANY');
});
(0, node_test_1.default)('non-taxpayer never auto qualifies and maps PERSONAL only after accounting approval', () => {
    strict_1.default.equal((0, provider_finance_private_1.isApprovedFinanceProfile)({ ...personal, reviewStatus: 'pending_accounting_review' }), false);
    const approved = { ...personal, reviewStatus: 'approved_for_expense_voucher' };
    strict_1.default.equal((0, provider_finance_private_1.iyzicoTypeForApprovedProfile)(approved), 'PERSONAL');
    strict_1.default.equal((0, provider_finance_private_1.isApprovedFinanceProfile)({ ...personal, reviewStatus: 'tax_registration_required' }), false);
});
(0, node_test_1.default)('masked response leaks no sensitive values', () => {
    const result = JSON.stringify((0, provider_finance_private_1.maskedFinanceProfile)({ ...personal, taxNumber: '9876543210' }));
    strict_1.default.equal(result.includes('9876543210'), false);
    strict_1.default.equal(result.includes('TR001234'), false);
    strict_1.default.equal(result.includes('"identityNumber":"123"'), false);
});
(0, node_test_1.default)('masked response still returns non-sensitive fields in full so the owner can see what is on file', () => {
    const result = (0, provider_finance_private_1.maskedFinanceProfile)(company);
    strict_1.default.equal(result.legalCompanyTitle, 'Example');
    strict_1.default.equal(result.taxOffice, 'Office');
    strict_1.default.equal(result.verifiedAddress, 'Address');
    strict_1.default.equal(result.contactName, 'A');
    strict_1.default.equal(result.contactSurname, 'B');
    strict_1.default.equal(result.email, 'a@example.test');
    strict_1.default.equal(result.phoneNumber, '+900');
    strict_1.default.equal(result.ibanMasked, '****1234');
});
(0, node_test_1.default)('voucher math uses supplied accountant rates and no universal rate', () => {
    const value = (0, expense_voucher_1.calculateVoucher)(100000, [{ code: 'withholding', rateBasisPoints: 1250 }]);
    strict_1.default.equal(value.withheldMinor, 12500);
    strict_1.default.equal(value.netPayableMinor, 87500);
});
(0, node_test_1.default)('voucher identity is deterministic and transitions are accounting gated', () => {
    strict_1.default.equal((0, expense_voucher_1.voucherId)('p', 'j', 'pay'), (0, expense_voucher_1.voucherId)('p', 'j', 'pay'));
    strict_1.default.doesNotThrow(() => (0, expense_voucher_1.assertVoucherTransition)('draft', 'accounting_review'));
    strict_1.default.throws(() => (0, expense_voucher_1.assertVoucherTransition)('draft', 'payment_authorized'));
});
(0, node_test_1.default)('voucher issuance is blocked after the configured deadline', () => {
    strict_1.default.doesNotThrow(() => (0, expense_voucher_1.assertIssueDeadline)(2000, 1000));
    strict_1.default.throws(() => (0, expense_voucher_1.assertIssueDeadline)(1000, 2000));
});
(0, node_test_1.default)('limited company completeness rejects a missing required field', () => {
    const valid = { ...company, taxNumber: '1234567890', iban: 'TR' + '1'.repeat(24) };
    strict_1.default.equal((0, provider_finance_private_1.isCompleteFinanceProfile)(valid), true);
    strict_1.default.equal((0, provider_finance_private_1.isCompleteFinanceProfile)({ ...valid, legalCompanyTitle: '' }), false);
});
