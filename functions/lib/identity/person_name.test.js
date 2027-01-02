"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const person_name_1 = require("./person_name");
const cases = JSON.parse((0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '../../../test/fixtures/person_names.json'), 'utf8'));
(0, node_test_1.describe)('person name', () => {
    (0, node_test_1.it)('writes names as "Tolga Dindar", and only once', () => {
        for (const [raw, expected] of cases.format) {
            strict_1.default.equal((0, person_name_1.formatPersonName)(raw), expected, raw);
            strict_1.default.equal((0, person_name_1.formatPersonName)(expected), expected, `again: ${expected}`);
        }
    });
    (0, node_test_1.it)('lets real names through', () => {
        for (const name of cases.accepted)
            strict_1.default.equal((0, person_name_1.personNameProblem)(name), null, name);
    });
    (0, node_test_1.it)('refuses what cannot be a first and last name', () => {
        for (const name of cases.rejected)
            strict_1.default.notEqual((0, person_name_1.personNameProblem)(name), null, name);
    });
    (0, node_test_1.it)('leaves firm names, e-mails and digits alone', () => {
        for (const name of cases.business) {
            strict_1.default.equal((0, person_name_1.looksLikeBusinessName)(name), true, name);
            strict_1.default.equal((0, person_name_1.isFormattableName)(name), false, name);
        }
        for (const name of ['Ali Tican', 'Sanem Kaya', 'Tolga Dindar'])
            strict_1.default.equal((0, person_name_1.looksLikeBusinessName)(name), false, name);
        strict_1.default.deepEqual((0, person_name_1.nameFormatPatch)({ displayName: 'tolga35', fullName: 'ABC YAPI LTD' }), {});
    });
    (0, node_test_1.it)('turns decorated letters into ordinary ones and nothing else', () => {
        const az = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
        for (let style = 0; style < 13; style++) {
            const styled = Array.from(az, (_, i) => String.fromCodePoint(0x1d400 + style * 52 + i)).join('');
            strict_1.default.equal((0, person_name_1.plainLetters)(styled), az, `style ${style}`);
        }
        for (const same of ['İıŞşĞğÇçÖöÜü', 'Мария Əli José', 'ABC™ ´ 1½ 🙂 🇹🇷 ❤️', 'tolga@gmail.com', '  a  ']) {
            strict_1.default.equal((0, person_name_1.plainLetters)(same), same);
        }
        for (const sign of 'ℂℊℋℌℍℎℐℑℒℓℕℙℚℛℜℝℤℨℬℭℯℰℱℳℴ')
            strict_1.default.equal((0, person_name_1.plainLetters)(sign), sign.normalize('NFKC'));
        // A firm keeps its capitals, but not the decoration.
        strict_1.default.equal((0, person_name_1.tidyName)('𝐀𝐁𝐂 𝐄𝐥𝐞𝐤𝐭𝐫𝐢𝐤'), 'ABC Elektrik');
        strict_1.default.deepEqual((0, person_name_1.nameFormatPatch)({ fullName: '𝓔𝓝𝓔𝓢 𝓐𝓡𝓥𝓐𝓢' }), { fullName: 'Enes Arvas' });
    });
    (0, node_test_1.it)('patches only the fields that change, never a test account or an undone record', () => {
        const data = { firstName: 'tolga', lastName: 'Dindar', displayName: 'TOLGA DİNDAR', city: 'izmir' };
        strict_1.default.deepEqual((0, person_name_1.nameFormatPatch)(data), { firstName: 'Tolga', displayName: 'Tolga Dindar' });
        strict_1.default.deepEqual((0, person_name_1.nameFormatPatch)({ ...data, ...(0, person_name_1.nameFormatPatch)(data) }), {});
        strict_1.default.deepEqual((0, person_name_1.nameFormatPatch)({ ...data, isTestData: true }), {});
        strict_1.default.deepEqual((0, person_name_1.nameFormatPatch)({ ...data, nameFormatKeep: true }), {});
    });
    (0, node_test_1.it)('reads the name people see', () => {
        strict_1.default.equal((0, person_name_1.effectiveName)({ firstName: 'A', lastName: 'B', displayName: 'C' }), 'A B');
        strict_1.default.equal((0, person_name_1.effectiveName)({ firstName: 'A', displayName: 'C D' }), 'C D');
    });
});
