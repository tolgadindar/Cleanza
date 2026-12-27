"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const user_name_cleanup_1 = require("./user_name_cleanup");
const user = (id, data) => ({ collection: 'users', id, data });
(0, node_test_1.describe)('user name cleanup', () => {
    const records = [
        user('c1', { displayName: 'ayşe yılmaz', userType: 'customer' }),
        user('p1', { displayName: 'TOLGA DINDAR', userType: 'provider' }),
        user('p2', { displayName: 'P P', userType: 'provider', phoneNumber: '+905550000000' }),
        user('p3', { displayName: 'KAYA İNŞAAT LTD', userType: 'provider' }),
        user('t1', { displayName: 'test kisi', isTestAccount: true }),
        user('t2', { displayName: 'sahte kisi', email: 'x@cleanza.test' }),
        user('g1', { userType: 'customer', guestCreated: true }),
        { collection: 'provider_quick_leads', id: 'l1', data: { fullName: 'mehmet kaya' } },
    ];
    (0, node_test_1.it)('lists spelling changes and unreal names apart', () => {
        const { changes, doubtful } = (0, user_name_cleanup_1.buildNameCleanup)(records);
        strict_1.default.deepEqual(changes.map((c) => c.key), ['provider_quick_leads/l1', 'users/p1', 'users/c1']);
        strict_1.default.deepEqual(changes[1].after, { displayName: 'Tolga Dindar' });
        strict_1.default.equal(changes[1].guessed, true);
        strict_1.default.equal(changes[2].guessed, false);
        strict_1.default.deepEqual(doubtful.map((d) => [d.uid, d.problem]), [['p2', 'not_a_name']]);
    });
    (0, node_test_1.it)('the token follows the list', () => {
        const a = (0, user_name_cleanup_1.buildNameCleanup)(records).changes;
        strict_1.default.equal((0, user_name_cleanup_1.cleanupToken)(a), (0, user_name_cleanup_1.cleanupToken)((0, user_name_cleanup_1.buildNameCleanup)([...records]).changes));
        strict_1.default.notEqual((0, user_name_cleanup_1.cleanupToken)(a), (0, user_name_cleanup_1.cleanupToken)(a.slice(1)));
    });
    (0, node_test_1.it)('undo keeps a name the person changed afterwards', () => {
        const change = { before: { displayName: 'ali kaya', firstName: 'ali' }, after: { displayName: 'Ali Kaya', firstName: 'Ali' } };
        strict_1.default.deepEqual((0, user_name_cleanup_1.undoPatch)({ displayName: 'Ali Kaya', firstName: 'Veli' }, change), { displayName: 'ali kaya' });
        strict_1.default.deepEqual((0, user_name_cleanup_1.undoPatch)(undefined, change), {});
    });
    (0, node_test_1.it)('a profile save is tidied once and other saves are ignored', () => {
        const patch = (0, user_name_cleanup_1.savedNamePatch)(undefined, { displayName: 'ali kaya' });
        strict_1.default.deepEqual(patch, { displayName: 'Ali Kaya' });
        strict_1.default.deepEqual((0, user_name_cleanup_1.savedNamePatch)({ displayName: 'ali kaya' }, { displayName: 'Ali Kaya' }), {});
        strict_1.default.deepEqual((0, user_name_cleanup_1.savedNamePatch)({ displayName: 'ali kaya' }, { displayName: 'ali kaya', city: 'x' }), {});
        strict_1.default.deepEqual((0, user_name_cleanup_1.savedNamePatch)({ displayName: 'a' }, undefined), {});
    });
    (0, node_test_1.it)('is closed to anyone not signed in', async () => {
        await strict_1.default.rejects((0, user_name_cleanup_1.userNameCleanupHandler)({ data: {} }), { code: 'unauthenticated' });
    });
});
