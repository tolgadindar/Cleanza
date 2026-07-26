"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const https_1 = require("firebase-functions/v2/https");
function assertSandboxWriteIsolation(actor, environment, testRunId) {
    if (environment === 'sandbox') {
        if (actor.isProtectedSuperAdmin && testRunId) {
            return;
        }
        if (!actor.isTestData) {
            throw new https_1.HttpsError('permission-denied', 'Sandbox pazar ayarları yalnızca test personeli tarafından yönetilebilir.');
        }
        if (testRunId && actor.testRunId && testRunId !== actor.testRunId) {
            throw new https_1.HttpsError('permission-denied', 'Test izolasyonu doğrulanamadı.');
        }
        return;
    }
    if (actor.isTestData) {
        throw new https_1.HttpsError('permission-denied', 'Test personeli canlı pazar ayarlarını değiştiremez.');
    }
}
(0, node_test_1.default)('protected super admin may manage isolated sandbox fixtures with testRunId', () => {
    strict_1.default.doesNotThrow(() => assertSandboxWriteIsolation({ isTestData: false, isProtectedSuperAdmin: true, testRunId: '' }, 'sandbox', 'AeZFpUZSoFhXpJxG0pWG'));
});
(0, node_test_1.default)('live staff cannot manage sandbox fixtures without protected owner bypass', () => {
    strict_1.default.throws(() => assertSandboxWriteIsolation({ isTestData: false, isProtectedSuperAdmin: false, testRunId: '' }, 'sandbox', 'AeZFpUZSoFhXpJxG0pWG'), https_1.HttpsError);
});
(0, node_test_1.default)('sandbox test staff cannot mutate live market settings', () => {
    strict_1.default.throws(() => assertSandboxWriteIsolation({ isTestData: true, isProtectedSuperAdmin: false, testRunId: 'AeZFpUZSoFhXpJxG0pWG' }, 'live'), https_1.HttpsError);
});
(0, node_test_1.default)('sandbox tests cannot modify production settings via mismatched testRunId', () => {
    strict_1.default.throws(() => assertSandboxWriteIsolation({ isTestData: true, isProtectedSuperAdmin: false, testRunId: 'other-run' }, 'sandbox', 'AeZFpUZSoFhXpJxG0pWG'), https_1.HttpsError);
});
