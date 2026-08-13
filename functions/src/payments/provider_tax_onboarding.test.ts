import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isApprovedFinanceProfile, isCompleteFinanceProfile, iyzicoTypeForApprovedProfile,
  maskedFinanceProfile, requiredFinanceFields,
} from './provider_finance_private';
import {assertIssueDeadline, assertVoucherTransition, calculateVoucher, voucherId} from './expense_voucher';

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

test('each legal status exposes only its required field contract', () => {
  assert(requiredFinanceFields('LIMITED_OR_JOINT_STOCK_COMPANY').includes('legalCompanyTitle'));
  assert(requiredFinanceFields('PRIVATE_COMPANY').includes('registeredTitle'));
  assert(requiredFinanceFields('PERSONAL_NON_TAXPAYER').includes('expenseVoucherConsent'));
});
test('incomplete profiles cannot be approved or mapped', () => {
  assert.equal(isCompleteFinanceProfile({...company, iban: ''}), false);
  assert.equal(isApprovedFinanceProfile({...company, reviewStatus: 'pending_document_review'}), false);
  assert.throws(() => iyzicoTypeForApprovedProfile({...company, reviewStatus: 'pending_document_review'}));
});
test('company mapping requires invoice approval', () => {
  const approved = {...company, reviewStatus: 'approved_for_invoice'};
  assert.equal(isApprovedFinanceProfile(approved), true);
  assert.equal(iyzicoTypeForApprovedProfile(approved), 'LIMITED_OR_JOINT_STOCK_COMPANY');
});
test('non-taxpayer never auto qualifies and maps PERSONAL only after accounting approval', () => {
  assert.equal(isApprovedFinanceProfile({...personal, reviewStatus: 'pending_accounting_review'}), false);
  const approved = {...personal, reviewStatus: 'approved_for_expense_voucher'};
  assert.equal(iyzicoTypeForApprovedProfile(approved), 'PERSONAL');
  assert.equal(isApprovedFinanceProfile({...personal, reviewStatus: 'tax_registration_required'}), false);
});
test('masked response leaks no sensitive values', () => {
  const result = JSON.stringify(maskedFinanceProfile({...personal, taxNumber: '9876543210'}));
  assert.equal(result.includes('9876543210'), false);
  assert.equal(result.includes('TR001234'), false);
  assert.equal(result.includes('"identityNumber":"123"'), false);
});
test('masked response still returns non-sensitive fields in full so the owner can see what is on file', () => {
  const result = maskedFinanceProfile(company);
  assert.equal(result.legalCompanyTitle, 'Example');
  assert.equal(result.taxOffice, 'Office');
  assert.equal(result.verifiedAddress, 'Address');
  assert.equal(result.contactName, 'A');
  assert.equal(result.contactSurname, 'B');
  assert.equal(result.email, 'a@example.test');
  assert.equal(result.phoneNumber, '+900');
  assert.equal(result.ibanMasked, '****1234');
});
test('voucher math uses supplied accountant rates and no universal rate', () => {
  const value = calculateVoucher(100000, [{code: 'withholding', rateBasisPoints: 1250}]);
  assert.equal(value.withheldMinor, 12500); assert.equal(value.netPayableMinor, 87500);
});
test('voucher identity is deterministic and transitions are accounting gated', () => {
  assert.equal(voucherId('p', 'j', 'pay'), voucherId('p', 'j', 'pay'));
  assert.doesNotThrow(() => assertVoucherTransition('draft', 'accounting_review'));
  assert.throws(() => assertVoucherTransition('draft', 'payment_authorized'));
});
test('voucher issuance is blocked after the configured deadline', () => {
  assert.doesNotThrow(() => assertIssueDeadline(2000, 1000));
  assert.throws(() => assertIssueDeadline(1000, 2000));
});
test('limited company completeness rejects a missing required field', () => {
  const valid = {...company, taxNumber: '1234567890', iban: 'TR' + '1'.repeat(24)};
  assert.equal(isCompleteFinanceProfile(valid), true);
  assert.equal(isCompleteFinanceProfile({...valid, legalCompanyTitle: ''}), false);
});
