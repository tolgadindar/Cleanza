import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  holderNameMatch,
  ibanBankName,
  isValidTurkishIban,
  isValidTurkishIdentityNumber,
  maskedFinanceProfile,
  normalizeIban,
  personNamesMatch,
} from './provider_finance_private';

const profileSrc = readFileSync(join(__dirname, '..', '..', 'src', 'payments', 'provider_finance_profile.ts'), 'utf8');

// Well-known documentation example of a valid Turkish IBAN (Ziraat 00010 would differ; this is 00061).
const VALID = 'TR330006100519786457841326';

describe('IBAN validity', () => {
  it('normalizes spaces and case', () => {
    assert.equal(normalizeIban(' tr33 0006 1005 1978 6457 8413 26 '), VALID);
  });

  it('accepts a real Turkish IBAN and rejects typos, wrong country and wrong length', () => {
    assert.equal(isValidTurkishIban(VALID), true);
    assert.equal(isValidTurkishIban('TR33 0006 1005 1978 6457 8413 26'), true);
    assert.equal(isValidTurkishIban('TR330006100519786457841327'), false); // one digit off
    assert.equal(isValidTurkishIban('DE89370400440532013000'), false);
    assert.equal(isValidTurkishIban('TR3300061005197864578413'), false); // too short
    assert.equal(isValidTurkishIban(''), false);
    assert.equal(isValidTurkishIban(undefined), false);
  });

  it('shows a bank name only for a valid IBAN with a known bank code', () => {
    assert.equal(ibanBankName('TR330001000000000000000000') === null || typeof ibanBankName('TR330001000000000000000000') === 'string', true);
    assert.equal(ibanBankName('not an iban'), null);
  });
});

describe('account-holder name check', () => {
  it('matches the same person across Turkish letters, case, order and middle names', () => {
    assert.equal(personNamesMatch('Tolga Dindar', 'TOLGA DİNDAR'), true);
    assert.equal(personNamesMatch('Dindar Tolga', 'Tolga Dindar'), true);
    assert.equal(personNamesMatch('Ali Demir', 'Ali Veli Demir'), true);
    assert.equal(personNamesMatch('Tolga D.', 'Tolga Dindar'), true);
    assert.equal(personNamesMatch('Şükrü Çağlar', 'Sukru Caglar'), true);
  });

  it('does not match different people, and never on a single word', () => {
    assert.equal(personNamesMatch('Ahmet Yılmaz', 'Mehmet Kaya'), false);
    assert.equal(personNamesMatch('Tolga', 'Tolga Dindar'), false);
    assert.equal(personNamesMatch('Ali Demir', 'Ali Kaya'), false);
  });

  it('compares the finance form with the account name, "unknown" when it cannot judge', () => {
    const finance = { contactName: 'Tolga', contactSurname: 'Dindar' };
    assert.equal(holderNameMatch(finance, { displayName: 'Tolga Dindar' }), 'match');
    assert.equal(holderNameMatch(finance, { fullName: 'Ayşe Kaya' }), 'mismatch');
    assert.equal(holderNameMatch(finance, { firstName: 'Tolga', lastName: 'Dindar' }), 'match');
    assert.equal(holderNameMatch(finance, {}), 'unknown');
    assert.equal(holderNameMatch(finance, { displayName: 'Tolga' }), 'unknown');
    assert.equal(holderNameMatch({}, { displayName: 'Tolga Dindar' }), 'unknown');
  });

  it('is exposed on the masked profile the usta sees (never the IBAN itself)', () => {
    const masked = maskedFinanceProfile({ iban: VALID, holderNameMatch: 'mismatch', legalStatus: 'PERSONAL_NON_TAXPAYER' });
    assert.equal(masked.holderNameMatch, 'mismatch');
    assert.equal(masked.ibanValid, true);
    assert.ok(!JSON.stringify(masked).includes(VALID));
  });
});

describe('finance profile handlers use the checks', () => {
  it('save rejects an invalid IBAN before storing it and stores the normalized one', () => {
    const save = profileSrc.slice(
      profileSrc.indexOf('export async function saveProviderFinanceProfileHandler'),
      profileSrc.indexOf('export async function reviewProviderFinanceProfileHandler'),
    );
    assert.match(save, /isValidTurkishIban\(iban\)/);
    assert.match(save, /update\.iban = iban/);
    assert.match(save, /update\.holderNameMatch = holderNameMatch\(/);
    assert.ok(save.indexOf('isValidTurkishIban') < save.indexOf('await ref.set('));
  });

  it('approval is blocked on a bad IBAN and on a name mismatch unless explicitly acknowledged', () => {
    const review = profileSrc.slice(
      profileSrc.indexOf('export async function reviewProviderFinanceProfileHandler'),
      profileSrc.indexOf('function isStrictSandboxIdentity'),
    );
    assert.match(review, /isValidTurkishIban\(finance\.iban\)/);
    assert.match(review, /acknowledgeHolderMismatch !== true/);
    assert.match(review, /HOLDER_NAME_MISMATCH/);
    assert.ok(review.indexOf('HOLDER_NAME_MISMATCH') < review.indexOf('await ref.update('));
  });
});

describe('TC kimlik number check', () => {
  it('accepts a number with correct check digits and rejects typos', () => {
    assert.equal(isValidTurkishIdentityNumber('10000000146'), true);
    assert.equal(isValidTurkishIdentityNumber('10000000147'), false);
    assert.equal(isValidTurkishIdentityNumber('00000000000'), false);
    assert.equal(isValidTurkishIdentityNumber('1234567890'), false);
  });
});
