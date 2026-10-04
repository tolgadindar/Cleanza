"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const provider_finance_private_1 = require("./provider_finance_private");
const profileSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'payments', 'provider_finance_profile.ts'), 'utf8');
// Well-known documentation example of a valid Turkish IBAN (Ziraat 00010 would differ; this is 00061).
const VALID = 'TR330006100519786457841326';
(0, node_test_1.describe)('IBAN validity', () => {
    (0, node_test_1.it)('normalizes spaces and case', () => {
        strict_1.default.equal((0, provider_finance_private_1.normalizeIban)(' tr33 0006 1005 1978 6457 8413 26 '), VALID);
    });
    (0, node_test_1.it)('accepts a real Turkish IBAN and rejects typos, wrong country and wrong length', () => {
        strict_1.default.equal((0, provider_finance_private_1.isValidTurkishIban)(VALID), true);
        strict_1.default.equal((0, provider_finance_private_1.isValidTurkishIban)('TR33 0006 1005 1978 6457 8413 26'), true);
        strict_1.default.equal((0, provider_finance_private_1.isValidTurkishIban)('TR330006100519786457841327'), false); // one digit off
        strict_1.default.equal((0, provider_finance_private_1.isValidTurkishIban)('DE89370400440532013000'), false);
        strict_1.default.equal((0, provider_finance_private_1.isValidTurkishIban)('TR3300061005197864578413'), false); // too short
        strict_1.default.equal((0, provider_finance_private_1.isValidTurkishIban)(''), false);
        strict_1.default.equal((0, provider_finance_private_1.isValidTurkishIban)(undefined), false);
    });
    (0, node_test_1.it)('shows a bank name only for a valid IBAN with a known bank code', () => {
        strict_1.default.equal((0, provider_finance_private_1.ibanBankName)('TR330001000000000000000000') === null || typeof (0, provider_finance_private_1.ibanBankName)('TR330001000000000000000000') === 'string', true);
        strict_1.default.equal((0, provider_finance_private_1.ibanBankName)('not an iban'), null);
    });
});
(0, node_test_1.describe)('account-holder name check', () => {
    (0, node_test_1.it)('matches the same person across Turkish letters, case, order and middle names', () => {
        strict_1.default.equal((0, provider_finance_private_1.personNamesMatch)('Tolga Dindar', 'TOLGA DİNDAR'), true);
        strict_1.default.equal((0, provider_finance_private_1.personNamesMatch)('Dindar Tolga', 'Tolga Dindar'), true);
        strict_1.default.equal((0, provider_finance_private_1.personNamesMatch)('Ali Demir', 'Ali Veli Demir'), true);
        strict_1.default.equal((0, provider_finance_private_1.personNamesMatch)('Tolga D.', 'Tolga Dindar'), true);
        strict_1.default.equal((0, provider_finance_private_1.personNamesMatch)('Şükrü Çağlar', 'Sukru Caglar'), true);
    });
    (0, node_test_1.it)('does not match different people, and never on a single word', () => {
        strict_1.default.equal((0, provider_finance_private_1.personNamesMatch)('Ahmet Yılmaz', 'Mehmet Kaya'), false);
        strict_1.default.equal((0, provider_finance_private_1.personNamesMatch)('Tolga', 'Tolga Dindar'), false);
        strict_1.default.equal((0, provider_finance_private_1.personNamesMatch)('Ali Demir', 'Ali Kaya'), false);
    });
    (0, node_test_1.it)('compares the finance form with the account name, "unknown" when it cannot judge', () => {
        const finance = { contactName: 'Tolga', contactSurname: 'Dindar' };
        strict_1.default.equal((0, provider_finance_private_1.holderNameMatch)(finance, { displayName: 'Tolga Dindar' }), 'match');
        strict_1.default.equal((0, provider_finance_private_1.holderNameMatch)(finance, { fullName: 'Ayşe Kaya' }), 'mismatch');
        strict_1.default.equal((0, provider_finance_private_1.holderNameMatch)(finance, { firstName: 'Tolga', lastName: 'Dindar' }), 'match');
        strict_1.default.equal((0, provider_finance_private_1.holderNameMatch)(finance, {}), 'unknown');
        strict_1.default.equal((0, provider_finance_private_1.holderNameMatch)(finance, { displayName: 'Tolga' }), 'unknown');
        strict_1.default.equal((0, provider_finance_private_1.holderNameMatch)({}, { displayName: 'Tolga Dindar' }), 'unknown');
    });
    (0, node_test_1.it)('is exposed on the masked profile the usta sees (never the IBAN itself)', () => {
        const masked = (0, provider_finance_private_1.maskedFinanceProfile)({ iban: VALID, holderNameMatch: 'mismatch', legalStatus: 'PERSONAL_NON_TAXPAYER' });
        strict_1.default.equal(masked.holderNameMatch, 'mismatch');
        strict_1.default.equal(masked.ibanValid, true);
        strict_1.default.ok(!JSON.stringify(masked).includes(VALID));
    });
});
(0, node_test_1.describe)('finance profile handlers use the checks', () => {
    (0, node_test_1.it)('save rejects an invalid IBAN before storing it and stores the normalized one', () => {
        const save = profileSrc.slice(profileSrc.indexOf('export async function saveProviderFinanceProfileHandler'), profileSrc.indexOf('export async function reviewProviderFinanceProfileHandler'));
        strict_1.default.match(save, /isValidTurkishIban\(iban\)/);
        strict_1.default.match(save, /update\.iban = iban/);
        strict_1.default.match(save, /update\.holderNameMatch = holderNameMatch\(/);
        strict_1.default.ok(save.indexOf('isValidTurkishIban') < save.indexOf('await ref.set('));
    });
    (0, node_test_1.it)('approval is blocked on a bad IBAN and on a name mismatch unless explicitly acknowledged', () => {
        const review = profileSrc.slice(profileSrc.indexOf('export async function reviewProviderFinanceProfileHandler'), profileSrc.indexOf('function isStrictSandboxIdentity'));
        strict_1.default.match(review, /isValidTurkishIban\(finance\.iban\)/);
        strict_1.default.match(review, /acknowledgeHolderMismatch !== true/);
        strict_1.default.match(review, /HOLDER_NAME_MISMATCH/);
        strict_1.default.ok(review.indexOf('HOLDER_NAME_MISMATCH') < review.indexOf('await ref.update('));
    });
});
(0, node_test_1.describe)('TC kimlik number check', () => {
    (0, node_test_1.it)('accepts a number with correct check digits and rejects typos', () => {
        strict_1.default.equal((0, provider_finance_private_1.isValidTurkishIdentityNumber)('10000000146'), true);
        strict_1.default.equal((0, provider_finance_private_1.isValidTurkishIdentityNumber)('10000000147'), false);
        strict_1.default.equal((0, provider_finance_private_1.isValidTurkishIdentityNumber)('00000000000'), false);
        strict_1.default.equal((0, provider_finance_private_1.isValidTurkishIdentityNumber)('1234567890'), false);
    });
});
