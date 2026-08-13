import assert from 'node:assert/strict';
import test from 'node:test';
import { buildVerifiedSubMerchantRequest, sanitizeSubMerchantFailure, SUBMERCHANT_SENSITIVE_FIELDS } from './iyzico_submerchant';

const user = {isProviderApproved: true, providerStatus: 'approved', isTestAccount: true, isSuperTestAccount: true, isTestData: true, activeSuperTestRunId: 'run-1'};
const finance = {providerId: 'provider', isTestData: true, testRunId: 'run-1', environment: 'sandbox', legalStatus: 'PERSONAL_NON_TAXPAYER', reviewStatus: 'approved_for_expense_voucher', expenseVoucherDeclaration: true, expenseVoucherConsent: true, contactName: 'Ayşe', contactSurname: 'Usta', email: 'a@example.test', phoneNumber: '+905300000000', verifiedAddress: 'Test adresi', iban: 'TR180006200119000006672315', identityNumber: '11111111111'};

test('server request maps only protected finance fields', () => {
  const result = buildVerifiedSubMerchantRequest('provider', {...user, iban: 'leak'}, finance);
  assert.equal(result.iban, finance.iban); assert.equal(result.subMerchantExternalId, 'cleanza_provider');
  assert.equal(SUBMERCHANT_SENSITIVE_FIELDS.includes('subMerchantKey'), true);
});
test('missing private field is rejected', () => assert.throws(() => buildVerifiedSubMerchantRequest('provider', user, {...finance, iban: ''})));
test('unapproved provider is rejected', () => assert.throws(() => buildVerifiedSubMerchantRequest('provider', {...user, isProviderApproved: false}, finance)));
test('strict Sandbox testRun isolation is required', () => {
  assert.throws(() => buildVerifiedSubMerchantRequest('provider', user, {...finance, testRunId: 'wrong'}));
  assert.throws(() => buildVerifiedSubMerchantRequest('provider', user, {...finance, isTestData: false}));
  assert.throws(() => buildVerifiedSubMerchantRequest('provider', user, {...finance, environment: 'production'}));
});

const liveUser = {isProviderApproved: true, providerStatus: 'approved'};
const liveFinance = {...finance, isTestData: undefined, testRunId: undefined, environment: undefined};

test('P0: a real (non-test) provider can create a sub-merchant with a real, approved finance profile', () => {
  assert.doesNotThrow(() => buildVerifiedSubMerchantRequest('provider', liveUser, liveFinance));
});

test('P0: a real provider is rejected if the finance profile is still sandbox-tagged (never bridge test money to a real payout, or vice versa)', () => {
  assert.throws(() => buildVerifiedSubMerchantRequest('provider', liveUser, {...liveFinance, isTestData: true}));
  assert.throws(() => buildVerifiedSubMerchantRequest('provider', liveUser, {...liveFinance, environment: 'sandbox'}));
});

test('P0: a real provider cannot claim someone else\'s finance profile', () => {
  assert.throws(() => buildVerifiedSubMerchantRequest('provider', liveUser, {...liveFinance, providerId: 'someone-else'}));
});

test('sanitized failure retains classification without protected values', () => {
  const result = sanitizeSubMerchantFailure({
    status: 'failure', errorCode: '2000', errorMessage: 'protected input',
    conversationId: 'submerchant_provider', taxNumber: 'protected-tax',
    iban: 'protected-iban', subMerchantKey: 'protected-key',
  }, 'create', 'correlation-1');
  assert.deepEqual(result, {
    httpStatus: 200,
    iyzicoStatus: 'failure',
    errorCode: '2000',
    errorMessage: 'iyzico ödeme hesabı isteğini reddetti.',
    conversationId: 'submerchant_provider',
    requestStage: 'create',
    correlationId: 'correlation-1',
  });
  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes('protected'), false);
  assert.equal(serialized.includes('subMerchantKey'), false);
});

test('network failure omits exception text and protected data', () => {
  const result = sanitizeSubMerchantFailure(
    {message: 'protected address and contact', code: 'ECONNRESET'},
    'create',
    'correlation-2',
  );
  assert.equal(result.httpStatus, null);
  assert.equal(result.errorCode, 'ECONNRESET');
  assert.equal(result.errorMessage, 'iyzico ağına güvenli bağlantı kurulamadı.');
  assert.equal(JSON.stringify(result).includes('protected address'), false);
});
