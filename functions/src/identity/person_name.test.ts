import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  effectiveName,
  formatPersonName,
  isFormattableName,
  looksLikeBusinessName,
  nameFormatPatch,
  personNameProblem,
  plainLetters,
  tidyName,
} from './person_name';

const cases = JSON.parse(
  readFileSync(join(__dirname, '../../../test/fixtures/person_names.json'), 'utf8'),
) as { format: [string, string][]; accepted: string[]; rejected: string[]; business: string[] };

describe('person name', () => {
  it('writes names as "Tolga Dindar", and only once', () => {
    for (const [raw, expected] of cases.format) {
      assert.equal(formatPersonName(raw), expected, raw);
      assert.equal(formatPersonName(expected), expected, `again: ${expected}`);
    }
  });
  it('lets real names through', () => {
    for (const name of cases.accepted) assert.equal(personNameProblem(name), null, name);
  });
  it('refuses what cannot be a first and last name', () => {
    for (const name of cases.rejected) assert.notEqual(personNameProblem(name), null, name);
  });
  it('leaves firm names, e-mails and digits alone', () => {
    for (const name of cases.business) {
      assert.equal(looksLikeBusinessName(name), true, name);
      assert.equal(isFormattableName(name), false, name);
    }
    for (const name of ['Ali Tican', 'Sanem Kaya', 'Tolga Dindar']) assert.equal(looksLikeBusinessName(name), false, name);
    assert.deepEqual(nameFormatPatch({ displayName: 'tolga35', fullName: 'ABC YAPI LTD' }), {});
  });
  it('turns decorated letters into ordinary ones and nothing else', () => {
    const az = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    for (let style = 0; style < 13; style++) {
      const styled = Array.from(az, (_, i) => String.fromCodePoint(0x1d400 + style * 52 + i)).join('');
      assert.equal(plainLetters(styled), az, `style ${style}`);
    }
    for (const same of ['İıŞşĞğÇçÖöÜü', 'Мария Əli José', 'ABC™ ´ 1½ 🙂 🇹🇷 ❤️', 'tolga@gmail.com', '  a  ']) {
      assert.equal(plainLetters(same), same);
    }
    for (const sign of 'ℂℊℋℌℍℎℐℑℒℓℕℙℚℛℜℝℤℨℬℭℯℰℱℳℴ') assert.equal(plainLetters(sign), sign.normalize('NFKC'));
    // A firm keeps its capitals, but not the decoration.
    assert.equal(tidyName('𝐀𝐁𝐂 𝐄𝐥𝐞𝐤𝐭𝐫𝐢𝐤'), 'ABC Elektrik');
    assert.deepEqual(nameFormatPatch({ fullName: '𝓔𝓝𝓔𝓢 𝓐𝓡𝓥𝓐𝓢' }), { fullName: 'Enes Arvas' });
  });
  it('patches only the fields that change, never a test account or an undone record', () => {
    const data = { firstName: 'tolga', lastName: 'Dindar', displayName: 'TOLGA DİNDAR', city: 'izmir' };
    assert.deepEqual(nameFormatPatch(data), { firstName: 'Tolga', displayName: 'Tolga Dindar' });
    assert.deepEqual(nameFormatPatch({ ...data, ...nameFormatPatch(data) }), {});
    assert.deepEqual(nameFormatPatch({ ...data, isTestData: true }), {});
    assert.deepEqual(nameFormatPatch({ ...data, nameFormatKeep: true }), {});
  });
  it('reads the name people see', () => {
    assert.equal(effectiveName({ firstName: 'A', lastName: 'B', displayName: 'C' }), 'A B');
    assert.equal(effectiveName({ firstName: 'A', displayName: 'C D' }), 'C D');
  });
});
