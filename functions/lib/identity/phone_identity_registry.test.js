"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const phone_identity_registry_1 = require("./phone_identity_registry");
(0, node_test_1.describe)('phone_identity_registry', () => {
    (0, node_test_1.it)('produces stable hash key for same phone', () => {
        const a = (0, phone_identity_registry_1.phoneIdentityKey)('+905321112233');
        const b = (0, phone_identity_registry_1.phoneIdentityKey)('+905321112233');
        strict_1.default.equal(a, b);
        strict_1.default.notEqual(a, (0, phone_identity_registry_1.phoneIdentityKey)('+905321112234'));
    });
});
