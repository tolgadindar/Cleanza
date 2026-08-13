"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const iyzico_submerchant_1 = require("./iyzico_submerchant");
const user = { isProviderApproved: true, providerStatus: 'approved', isTestAccount: true, isSuperTestAccount: true, isTestData: true, activeSuperTestRunId: 'run-1' };
const finance = { providerId: 'provider', isTestData: true, testRunId: 'run-1', environment: 'sandbox', legalStatus: 'PERSONAL_NON_TAXPAYER', reviewStatus: 'approved_for_expense_voucher', expenseVoucherDeclaration: true, expenseVoucherConsent: true, contactName: 'Ayşe', contactSurname: 'Usta', email: 'a@example.test', phoneNumber: '+905300000000', verifiedAddress: 'Test adresi', iban: 'TR180006200119000006672315', identityNumber: '11111111111' };
(0, node_test_1.default)('server request maps only protected finance fields', () => {
    const result = (0, iyzico_submerchant_1.buildVerifiedSubMerchantRequest)('provider', { ...user, iban: 'leak' }, finance);
    strict_1.default.equal(result.iban, finance.iban);
    strict_1.default.equal(result.subMerchantExternalId, 'cleanza_provider');
    strict_1.default.equal(iyzico_submerchant_1.SUBMERCHANT_SENSITIVE_FIELDS.includes('subMerchantKey'), true);
});
(0, node_test_1.default)('missing private field is rejected', () => strict_1.default.throws(() => (0, iyzico_submerchant_1.buildVerifiedSubMerchantRequest)('provider', user, { ...finance, iban: '' })));
(0, node_test_1.default)('unapproved provider is rejected', () => strict_1.default.throws(() => (0, iyzico_submerchant_1.buildVerifiedSubMerchantRequest)('provider', { ...user, isProviderApproved: false }, finance)));
(0, node_test_1.default)('strict Sandbox testRun isolation is required', () => {
    strict_1.default.throws(() => (0, iyzico_submerchant_1.buildVerifiedSubMerchantRequest)('provider', user, { ...finance, testRunId: 'wrong' }));
    strict_1.default.throws(() => (0, iyzico_submerchant_1.buildVerifiedSubMerchantRequest)('provider', user, { ...finance, isTestData: false }));
    strict_1.default.throws(() => (0, iyzico_submerchant_1.buildVerifiedSubMerchantRequest)('provider', user, { ...finance, environment: 'production' }));
});
const liveUser = { isProviderApproved: true, providerStatus: 'approved' };
const liveFinance = { ...finance, isTestData: undefined, testRunId: undefined, environment: undefined };
(0, node_test_1.default)('P0: a real (non-test) provider can create a sub-merchant with a real, approved finance profile', () => {
    strict_1.default.doesNotThrow(() => (0, iyzico_submerchant_1.buildVerifiedSubMerchantRequest)('provider', liveUser, liveFinance));
});
(0, node_test_1.default)('P0: a real provider is rejected if the finance profile is still sandbox-tagged (never bridge test money to a real payout, or vice versa)', () => {
    strict_1.default.throws(() => (0, iyzico_submerchant_1.buildVerifiedSubMerchantRequest)('provider', liveUser, { ...liveFinance, isTestData: true }));
    strict_1.default.throws(() => (0, iyzico_submerchant_1.buildVerifiedSubMerchantRequest)('provider', liveUser, { ...liveFinance, environment: 'sandbox' }));
});
(0, node_test_1.default)('P0: a real provider cannot claim someone else\'s finance profile', () => {
    strict_1.default.throws(() => (0, iyzico_submerchant_1.buildVerifiedSubMerchantRequest)('provider', liveUser, { ...liveFinance, providerId: 'someone-else' }));
});
(0, node_test_1.default)('sanitized failure retains classification without protected values', () => {
    const result = (0, iyzico_submerchant_1.sanitizeSubMerchantFailure)({
        status: 'failure', errorCode: '2000', errorMessage: 'protected input',
        conversationId: 'submerchant_provider', taxNumber: 'protected-tax',
        iban: 'protected-iban', subMerchantKey: 'protected-key',
    }, 'create', 'correlation-1');
    strict_1.default.deepEqual(result, {
        httpStatus: 200,
        iyzicoStatus: 'failure',
        errorCode: '2000',
        errorMessage: 'iyzico ödeme hesabı isteğini reddetti.',
        conversationId: 'submerchant_provider',
        requestStage: 'create',
        correlationId: 'correlation-1',
    });
    const serialized = JSON.stringify(result);
    strict_1.default.equal(serialized.includes('protected'), false);
    strict_1.default.equal(serialized.includes('subMerchantKey'), false);
});
(0, node_test_1.default)('network failure omits exception text and protected data', () => {
    const result = (0, iyzico_submerchant_1.sanitizeSubMerchantFailure)({ message: 'protected address and contact', code: 'ECONNRESET' }, 'create', 'correlation-2');
    strict_1.default.equal(result.httpStatus, null);
    strict_1.default.equal(result.errorCode, 'ECONNRESET');
    strict_1.default.equal(result.errorMessage, 'iyzico ağına güvenli bağlantı kurulamadı.');
    strict_1.default.equal(JSON.stringify(result).includes('protected address'), false);
});
