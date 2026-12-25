"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const incomplete_signups_1 = require("./incomplete_signups");
const NOW = Date.parse('2026-12-10T12:00:00Z');
const DAY = 24 * 3600000;
function account(over) {
    return {
        uid: 'u1',
        email: 'ayse.yilmaz@gmail.com',
        providerIds: ['google.com'],
        createdAtMs: NOW - DAY,
        lastSignInMs: NOW - DAY,
        ...over,
    };
}
(0, node_test_1.describe)('CRM "Yarım kalan kayıt"', () => {
    (0, node_test_1.it)('lists only Auth accounts that have neither a profile nor a staff record, newest first', () => {
        const rows = (0, incomplete_signups_1.buildIncompleteSignups)([
            account({ uid: 'old', createdAtMs: NOW - 9 * DAY }),
            account({ uid: 'hasProfile' }),
            account({ uid: 'isStaff' }),
            account({ uid: 'new' }),
        ], new Set(['hasProfile']), new Set(['isStaff']), NOW);
        strict_1.default.deepEqual(rows.map((r) => r.uid), ['new', 'old']);
    });
    (0, node_test_1.it)('leaves out internal/test addresses, disabled accounts, anonymous ones and sign-ups still in progress', () => {
        const rows = (0, incomplete_signups_1.buildIncompleteSignups)([
            account({ uid: 'a', email: 'customer.test@cleanza.com.tr' }),
            account({ uid: 'b', email: 'x@example.com' }),
            account({ uid: 'c', disabled: true }),
            account({ uid: 'd', email: undefined, phoneNumber: undefined, providerIds: [] }),
            account({ uid: 'e', createdAtMs: NOW - 60000 }),
            account({ uid: 'phoneOnly', email: undefined, phoneNumber: '+905551112233', providerIds: ['phone'] }),
        ], new Set(), new Set(), NOW);
        strict_1.default.deepEqual(rows.map((r) => r.uid), ['phoneOnly']);
        strict_1.default.equal((0, incomplete_signups_1.isInternalOrTestEmail)('cleanza.app@gmail.com'), false);
    });
    (0, node_test_1.it)('marks a one-visit name.surname.12345 Google account as a likely test robot, and nobody else', () => {
        const robot = account({ email: 'jane.doe.48213@gmail.com' });
        strict_1.default.equal((0, incomplete_signups_1.isLikelyTestRobot)(robot), true);
        strict_1.default.equal((0, incomplete_signups_1.isLikelyTestRobot)({ ...robot, lastSignInMs: robot.createdAtMs + DAY }), false);
        strict_1.default.equal((0, incomplete_signups_1.isLikelyTestRobot)({ ...robot, phoneNumber: '+905551112233' }), false);
        strict_1.default.equal((0, incomplete_signups_1.isLikelyTestRobot)({ ...robot, providerIds: ['password'] }), false);
        strict_1.default.equal((0, incomplete_signups_1.isLikelyTestRobot)(account({})), false);
    });
    (0, node_test_1.it)('refuses a caller who is not signed in', async () => {
        await strict_1.default.rejects((0, incomplete_signups_1.listIncompleteSignupsHandler)({ data: {} }), { code: 'unauthenticated' });
    });
});
