"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const legal_release_1 = require("./legal_release");
(0, node_test_1.describe)('legal_release', () => {
    (0, node_test_1.it)('sha256 is stable', () => {
        const h = legal_release_1.__legalReleaseTestHelpers.sha256('test');
        strict_1.default.equal(h.length, 64);
    });
    (0, node_test_1.it)('blocks production when KEP or ETBIS pending', () => {
        strict_1.default.throws(() => legal_release_1.__legalReleaseTestHelpers.assertLegalReleaseProductionReady(false), /LEGAL_RELEASE_NOT_READY/);
    });
    (0, node_test_1.it)('allows sandbox test data', () => {
        legal_release_1.__legalReleaseTestHelpers.assertLegalReleaseProductionReady(true);
    });
});
